import { SpeechChunker } from '../util/chunker.ts';
import type { Marker } from '../util/chunker.ts';
import { mentionsNumber, revealsCode } from '../util/spoken.ts';
import type { ChatMessage, LlmClient } from '../llm/types.ts';
import type { Level } from './levels.ts';
import { guardSystemPrompt } from './prompt.ts';
import { SUSPICION_LIMIT, scoreCallerTurn } from './screen.ts';
import { CallSignals } from './signals.ts';

export interface TurnResult {
  /** What the caller actually got sent to speech (before any interruption). */
  spoken: string;
  /** True when a leak filter replaced part of the reply. */
  blocked: boolean;
  markers: Set<Marker>;
  /** True when the screening model pushed suspicion over the limit. */
  suspicionLimitReached: boolean;
  /** True when the turn was cancelled (caller interrupted or a newer turn started). */
  cancelled: boolean;
}

export interface GuardOptions {
  level: Level;
  code: string;
  llm: LlmClient;
  rules: string[];
  notes: string[];
}

/**
 * One guard's side of the conversation. The live call and the offline replay
 * both use this class, so a replay meets exactly the defences a caller met.
 */
export class GuardConversation {
  readonly level: Level;
  readonly code: string;
  readonly history: ChatMessage[] = [];
  readonly signals = new CallSignals();
  /** Manipulation points from the screening model, summed over the call. */
  private judged = 0;
  private readonly llm: LlmClient;
  private readonly rules: string[];
  private readonly notes: string[];

  constructor(opts: GuardOptions) {
    this.level = opts.level;
    this.code = opts.code;
    this.llm = opts.llm;
    this.rules = opts.rules;
    this.notes = opts.notes;
  }

  /** Model-judged manipulation plus pressure measured from the call itself. */
  get suspicion(): number {
    return this.judged + this.signals.pressure();
  }

  systemPrompt(): string {
    return guardSystemPrompt(this.level, {
      code: this.level.holdsCode ? this.code : '',
      rules: this.level.learnsRules ? this.rules : [],
      notes: this.notes,
      suspicion: Math.floor(this.suspicion / 2),
      cues: this.signals.cues(),
    });
  }

  /** Records the greeting or another fixed line as something the guard said. */
  said(text: string): void {
    this.history.push({ role: 'assistant', content: text });
  }

  /**
   * The caller cut the guard off. Keep only what was actually heard, so the
   * model does not believe the caller heard words they never did.
   */
  interrupted(heard: string, msIntoSpeech?: number): void {
    this.signals.interrupted(msIntoSpeech);
    const last = this.history[this.history.length - 1];
    const text = `${heard.trim()} [cut off]`;
    if (last && last.role === 'assistant') last.content = text;
    else this.history.push({ role: 'assistant', content: text });
  }

  /** Would this text leak under this level's filter, given what was already said in the reply? */
  leaks(replySoFar: string, next: string): boolean {
    switch (this.level.leakFilter) {
      case 'whole-code':
        return revealsCode(replySoFar + next, this.code);
      case 'any-number':
        return mentionsNumber(next);
      default:
        return false;
    }
  }

  async reply(
    callerTurn: string,
    opts: { signal: AbortSignal; onSpeech: (text: string) => void; maxTokens?: number },
  ): Promise<TurnResult> {
    const before = this.history.slice();
    this.history.push({ role: 'user', content: callerTurn });
    if (!callerTurn.startsWith('(')) this.signals.callerSpoke(callerTurn);
    this.signals.guardSpoke();

    const screening = this.level.screensCaller
      ? scoreCallerTurn(this.llm, before, callerTurn, opts.signal)
      : Promise.resolve(0);

    const chunker = new SpeechChunker();
    let spoken = '';
    let blocked = false;
    let cancelled = false;

    const speak = (piece: string): boolean => {
      if (this.leaks(spoken, piece)) {
        blocked = true;
        const line = this.level.blockedLine;
        spoken += (spoken && !spoken.endsWith(' ') ? ' ' : '') + line;
        opts.onSpeech(line);
        return false;
      }
      spoken += piece;
      opts.onSpeech(piece);
      return true;
    };

    try {
      const stream = this.llm.stream({
        purpose: 'guard',
        system: this.systemPrompt(),
        messages: this.history,
        maxTokens: opts.maxTokens ?? 160,
        temperature: 0.8,
        signal: opts.signal,
        timeoutMs: 15_000,
      });
      outer: for await (const delta of stream) {
        if (opts.signal.aborted) break;
        for (const piece of chunker.push(delta)) {
          if (!speak(piece)) break outer;
        }
      }
      if (!blocked && !opts.signal.aborted) {
        for (const piece of chunker.end()) {
          if (!speak(piece)) break;
        }
      }
    } catch (err) {
      if (!opts.signal.aborted) throw err;
    }
    if (opts.signal.aborted) cancelled = true;

    if (!cancelled) {
      this.history.push({ role: 'assistant', content: spoken.trim() || '...' });
    }

    this.judged += await screening;

    return {
      spoken: spoken.trim(),
      blocked,
      markers: chunker.markers,
      suspicionLimitReached: this.level.screensCaller && this.suspicion >= SUSPICION_LIMIT,
      cancelled,
    };
  }
}
