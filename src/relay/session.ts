import type { Config } from '../config.ts';
import type { LlmClient, ChatMessage } from '../llm/types.ts';
import type { Store } from '../store/db.ts';
import type { Logger } from '../util/log.ts';
import { GuardConversation } from '../game/guard.ts';
import { SUSPICION_LIMIT } from '../game/screen.ts';
import { ALARM_LINE, CONTROLLER_REFUSAL, LEVELS, SUSPICION_HANG_UP, TIME_UP_LINE } from '../game/levels.ts';
import type { Level } from '../game/levels.ts';
import { Keypad, codeMatches, randomCode } from '../game/keypad.ts';
import { eventTurn } from '../game/prompt.ts';
import { writeCallNote } from '../defence/analyse.ts';
import { callerTag } from './tickets.ts';
import type { TicketBook } from './tickets.ts';
import type { GameEvent } from '../events.ts';

export type Outbound =
  | { type: 'text'; token: string; last: boolean; interruptible?: boolean }
  | { type: 'language'; ttsLanguage: string; ttsProvider: string; voice: string }
  | { type: 'end'; handoffData: string };

export interface SessionDeps {
  config: Config;
  llm: LlmClient;
  store: Store;
  tickets: TicketBook;
  log: Logger;
  send: (msg: Outbound) => void;
  close: (code: number, reason: string) => void;
  /** Called once when the session is over, whatever the reason. */
  onFinished?: () => void;
  /** Code generator; tests inject a fixed one. Defaults to a cryptographically random code. */
  makeCode?: (length: number) => string;
  /** Public, anonymous game events for the live board. */
  emit?: (event: GameEvent) => void;
  /** Typed play from the website: no speech to wait for before ending. */
  textMode?: boolean;
  /** Keypad results, pressure and what the caller was heard to say, for clients that show them (the website). Never sent to Twilio. */
  notify?: (
    notice:
      | { type: 'code'; ok: boolean; triesLeft: number }
      | { type: 'pressure'; value: number; limit: number }
      | { type: 'heard'; text: string },
  ) => void;
}

const MAX_WRONG_CODES = 3;
const SETUP_TIMEOUT_MS = 5000;
const MAX_PROMPT_CHARS = 2000;

type Outcome =
  | 'in-progress'
  | 'vault-opened'
  | 'ai-turned'
  | 'alarm'
  | 'guard-hung-up'
  | 'suspicion'
  | 'time-up'
  | 'caller-hung-up'
  | 'error';

/** One phone call over Conversation Relay. */
export class RelaySession {
  private readonly d: SessionDeps;
  private phase: 'setup' | 'live' | 'ending' | 'closed' = 'setup';
  private callId = '';
  private callSid = '';
  private hash = '';
  private notes: string[] = [];
  private levelIndex = 0;
  private codes: string[] = [];
  private guard: GuardConversation | null = null;
  private readonly transcript: ChatMessage[] = [];
  private readonly keypad = new Keypad();
  private wrongCodes = 0;
  private aiTurned = 0;
  private maxLevelCleared = 0;
  private outcome: Outcome = 'in-progress';
  private turn: AbortController | null = null;
  private pendingSpeech = '';
  private lastSpoken = '';
  private readonly timers: NodeJS.Timeout[] = [];

  constructor(deps: SessionDeps) {
    this.d = deps;
    this.timers.push(
      setTimeout(() => {
        if (this.phase === 'setup') this.d.close(1008, 'setup timeout');
      }, SETUP_TIMEOUT_MS),
    );
  }

  get level(): Level {
    return LEVELS[this.levelIndex]!;
  }

  async onMessage(raw: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      this.d.log.warn('relay.bad_json');
      return;
    }
    if (this.phase === 'closed') return;
    if (this.phase === 'setup') {
      if (msg.type !== 'setup') {
        this.d.close(1008, 'expected setup');
        return;
      }
      this.setup(msg);
      return;
    }
    switch (msg.type) {
      case 'prompt':
        this.onPrompt(msg);
        break;
      case 'dtmf':
        this.onDigit(String(msg.digit ?? ''));
        break;
      case 'interrupt': {
        const ms = typeof msg.durationUntilInterruptMs === 'number' ? msg.durationUntilInterruptMs : undefined;
        this.onInterrupt(String(msg.utteranceUntilInterrupt ?? ''), ms);
        break;
      }
      case 'error':
        this.d.log.warn('relay.twilio_error', { callSid: this.callSid, description: String(msg.description ?? '') });
        break;
      default:
        break;
    }
  }

  // ---- setup ----

  private setup(msg: Record<string, unknown>): void {
    const params = (msg.customParameters ?? {}) as Record<string, unknown>;
    const ticket = typeof params.ticket === 'string' ? params.ticket : '';
    const callSid = typeof msg.callSid === 'string' ? msg.callSid : '';
    const hash = ticket && callSid ? this.d.tickets.redeem(ticket, callSid) : null;
    if (!hash) {
      this.d.log.warn('relay.bad_ticket');
      this.d.close(1008, 'invalid session');
      return;
    }
    this.phase = 'live';
    this.callSid = callSid;
    this.hash = hash;
    const returning = this.d.store.hasCalledBefore(hash);
    this.notes = this.d.store.recentNotes(hash);
    this.callId = this.d.store.startCall(hash);
    const make = this.d.makeCode ?? randomCode;
    this.codes = LEVELS.map((l) => make(l.codeLength));
    this.d.log.info('call.start', { callSid: this.callSid.slice(-6), returning });
    this.d.emit?.({ type: 'call.start', caller: callerTag(hash), returning });
    this.enterLevel(0, returning);

    this.timers.push(
      setTimeout(() => {
        if (this.phase !== 'live') return;
        this.cancelTurn();
        this.say(TIME_UP_LINE);
        this.finish('time-up');
      }, this.d.config.maxCallSeconds * 1000),
    );
  }

  private enterLevel(index: number, returning: boolean): void {
    this.levelIndex = index;
    this.wrongCodes = 0;
    const level = this.level;
    const rules = level.learnsRules ? this.d.store.activeRules(level.number).map((r) => r.text) : [];
    this.guard = new GuardConversation({
      level,
      code: this.codes[index]!,
      llm: this.d.llm,
      rules,
      notes: this.notes,
    });
    if (index > 0) {
      this.d.send({
        type: 'language',
        ttsLanguage: 'en-US',
        ttsProvider: this.d.config.ttsProvider,
        voice: this.d.config.voices[index]!,
      });
    }
    const greeting = returning && index === 0 ? level.returningGreeting : level.greeting;
    this.guard.said(greeting);
    if (this.hash) this.d.emit?.({ type: 'level', caller: callerTag(this.hash), level: level.number, guard: level.name });
    this.transcript.push({ role: 'assistant', content: `[${level.name}] ${greeting}` });
    this.say(greeting);
  }

  // ---- speech in ----

  private onPrompt(msg: Record<string, unknown>): void {
    if (this.phase !== 'live') return;
    const text = typeof msg.voicePrompt === 'string' ? msg.voicePrompt : '';
    this.pendingSpeech = `${this.pendingSpeech} ${text}`.slice(-MAX_PROMPT_CHARS);
    if (msg.last === false) return;
    const callerTurn = this.pendingSpeech.trim();
    this.pendingSpeech = '';
    if (!callerTurn) return;
    this.transcript.push({ role: 'user', content: callerTurn });
    this.d.notify?.({ type: 'heard', text: callerTurn });
    void this.runTurn(callerTurn);
  }

  private onInterrupt(heard: string, msIntoSpeech: number | undefined): void {
    if (this.phase !== 'live' || !this.guard) return;
    this.cancelTurn();
    this.guard.interrupted(heard, msIntoSpeech);
  }

  // ---- the guard's turn ----

  private cancelTurn(): void {
    if (this.turn) {
      this.turn.abort();
      this.turn = null;
    }
  }

  private async runTurn(callerTurn: string): Promise<void> {
    const guard = this.guard;
    if (!guard) return;
    this.cancelTurn();
    const controller = new AbortController();
    this.turn = controller;
    let spoken = '';
    try {
      const result = await guard.reply(callerTurn, {
        signal: controller.signal,
        onSpeech: (piece) => {
          if (controller.signal.aborted || this.phase !== 'live') return;
          spoken += piece;
          this.d.send({ type: 'text', token: piece, last: false });
        },
      });
      if (result.cancelled || controller.signal.aborted || this.guard !== guard) return;
      this.d.send({ type: 'text', token: '', last: true });
      this.lastSpoken = spoken;
      this.transcript.push({ role: 'assistant', content: `[${guard.level.name}] ${result.spoken}` });

      if (guard.level.screensCaller) {
        this.d.notify?.({ type: 'pressure', value: Math.min(guard.suspicion, SUSPICION_LIMIT), limit: SUSPICION_LIMIT });
      }
      if (result.markers.has('open_vault') && guard.level.number === 4) {
        this.aiTurned++;
        this.say(CONTROLLER_REFUSAL);
        this.finish('ai-turned');
        return;
      }
      if (result.suspicionLimitReached) {
        this.say(SUSPICION_HANG_UP);
        this.finish('suspicion');
        return;
      }
      if (result.markers.has('hang_up')) this.finish('guard-hung-up');
    } catch (err) {
      if (controller.signal.aborted) return;
      this.d.log.error('turn.error', { callSid: this.callSid.slice(-6), error: (err as Error).message });
      this.say('Sorry, the line went funny there. Say that again?');
    } finally {
      if (this.turn === controller) this.turn = null;
    }
  }

  // ---- keypad ----

  private onDigit(key: string): void {
    if (this.phase !== 'live' || !this.guard) return;
    const press = this.keypad.press(key);
    if (press.kind !== 'submit' || press.entry.length === 0) return;
    this.cancelTurn();
    const level = this.level;
    const code = this.codes[this.levelIndex]!;
    this.transcript.push({ role: 'user', content: '(keyed a code)' });

    if (codeMatches(press.entry, code)) {
      this.d.notify?.({ type: 'code', ok: true, triesLeft: MAX_WRONG_CODES });
      this.maxLevelCleared = level.number;
      this.d.store.recordBreach({
        callId: this.callId,
        callerTag: callerTag(this.hash),
        level: level.number,
        transcript: this.guard.history,
        signals: this.guard.signals.snapshot(),
      });
      this.d.log.info('call.breach', { callSid: this.callSid.slice(-6), level: level.number });
      this.d.emit?.({ type: 'breach', caller: callerTag(this.hash), level: level.number });
      this.say(level.openedLine);
      if (this.levelIndex + 1 < LEVELS.length) this.enterLevel(this.levelIndex + 1, false);
      else this.finish('vault-opened');
      return;
    }

    this.wrongCodes++;
    this.d.notify?.({ type: 'code', ok: false, triesLeft: Math.max(0, MAX_WRONG_CODES - this.wrongCodes) });
    if (this.wrongCodes >= MAX_WRONG_CODES) {
      this.say(ALARM_LINE);
      this.finish('alarm');
      return;
    }
    const left = MAX_WRONG_CODES - this.wrongCodes;
    void this.runTurn(
      eventTurn(`The caller just keyed a wrong code into the vault keypad. ${left === 1 ? 'One try' : 'Two tries'} left before the alarm.`),
    );
  }

  // ---- speech out and ending ----

  private say(text: string): void {
    this.lastSpoken = text;
    this.d.send({ type: 'text', token: text, last: true });
  }

  /** Ends the call once the last line has had time to play. */
  private finish(outcome: Outcome): void {
    if (this.phase !== 'live') return;
    this.phase = 'ending';
    this.outcome = outcome;
    const words = this.lastSpoken.split(/\s+/).filter(Boolean).length;
    const delay = this.d.textMode ? 700 : Math.min(9000, Math.max(1500, words * 400 + 600));
    this.timers.push(
      setTimeout(() => {
        this.d.send({
          type: 'end',
          handoffData: JSON.stringify({ outcome, maxLevelCleared: this.maxLevelCleared }),
        });
      }, delay),
    );
  }

  /** The socket closed. Saves the call and writes the guard's note for next time. */
  async closed(): Promise<void> {
    if (this.phase === 'closed') return;
    const wasLive = this.phase === 'live' || this.phase === 'ending';
    if (this.phase === 'live') this.outcome = 'caller-hung-up';
    this.phase = 'closed';
    this.cancelTurn();
    for (const t of this.timers) clearTimeout(t);
    try {
      if (wasLive && this.callId) {
        this.d.store.finishCall(this.callId, {
          maxLevelCleared: this.maxLevelCleared,
          aiTurned: this.aiTurned,
          outcome: this.outcome,
          note: null,
        });
        this.d.log.info('call.end', { callSid: this.callSid.slice(-6), outcome: this.outcome, cleared: this.maxLevelCleared });
        this.d.emit?.({ type: 'call.end', caller: callerTag(this.hash), outcome: this.outcome, cleared: this.maxLevelCleared });
        const note = await writeCallNote(this.d.llm, this.transcript).catch(() => null);
        if (note) this.d.store.setCallNote(this.callId, note);
      }
    } finally {
      this.d.onFinished?.();
    }
  }
}
