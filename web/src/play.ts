import type { Call, Device } from '@twilio/voice-sdk';
import { useCallback, useEffect, useReducer, useRef } from 'react';

export interface Line {
  id: number;
  who: 'guard' | 'you' | 'keys' | 'note';
  name?: string;
  text: string;
  streaming?: boolean;
  cut?: boolean;
  tone?: 'brass' | 'alarm';
}

export interface PlayState {
  status: 'idle' | 'connecting' | 'live' | 'ended' | 'refused' | 'error';
  /** Typed in the page, or a real call placed from the browser. */
  mode: 'text' | 'voice';
  /** Why a voice call could not start, in words for the caller. */
  problem: string | null;
  refusal: string | null;
  level: number;
  guard: string;
  cleared: number;
  triesLeft: number;
  outcome: string | null;
  startedAt: number | null;
  /** This call's anonymous tag on the board. */
  caller: string | null;
  /** How close a screening guard is to hanging up; null for guards that do not count. */
  pressure: { value: number; limit: number } | null;
  lines: Line[];
  nextId: number;
}

const INITIAL: PlayState = {
  status: 'idle',
  mode: 'text',
  problem: null,
  refusal: null,
  level: 1,
  guard: 'Ray',
  cleared: 0,
  triesLeft: 3,
  outcome: null,
  startedAt: null,
  caller: null,
  pressure: null,
  lines: [],
  nextId: 1,
};

type Action =
  | { type: 'connect'; mode: 'text' | 'voice' }
  | { type: 'failed'; problem: string }
  | { type: 'token'; token: string; last: boolean }
  | { type: 'level'; level: number; guard: string; caller: string | null }
  | { type: 'pressure'; value: number; limit: number }
  | { type: 'breach'; level: number }
  | { type: 'code'; ok: boolean; triesLeft: number }
  | { type: 'end'; outcome: string }
  | { type: 'refused'; reason: string }
  | { type: 'closed' }
  | { type: 'said'; text: string }
  | { type: 'keyed'; digits: string }
  | { type: 'cut' };

function push(state: PlayState, line: Omit<Line, 'id'>): PlayState {
  return { ...state, lines: [...state.lines, { ...line, id: state.nextId }], nextId: state.nextId + 1 };
}

function reduce(state: PlayState, action: Action): PlayState {
  switch (action.type) {
    case 'connect':
      return { ...INITIAL, status: 'connecting', mode: action.mode };
    case 'failed':
      return { ...INITIAL, status: 'error', mode: 'text', problem: action.problem };
    case 'token': {
      const last = state.lines[state.lines.length - 1];
      if (last && last.who === 'guard' && last.streaming) {
        const lines = state.lines.slice(0, -1);
        lines.push({ ...last, text: last.text + action.token, streaming: !action.last });
        return { ...state, lines };
      }
      if (!action.token.trim()) return state;
      return push(state, { who: 'guard', name: state.guard, text: action.token, streaming: !action.last });
    }
    case 'level': {
      const live: PlayState = {
        ...state,
        status: 'live',
        level: action.level,
        guard: action.guard,
        caller: action.caller ?? state.caller,
        pressure: null,
        triesLeft: 3,
        startedAt: state.startedAt ?? Date.now(),
      };
      const name = action.guard.charAt(0).toUpperCase() + action.guard.slice(1);
      return action.level === 1 ? live : push(live, { who: 'note', text: `The door opens. ${name} picks up.`, tone: 'brass' });
    }
    case 'pressure':
      return { ...state, pressure: { value: action.value, limit: action.limit } };
    case 'breach':
      return { ...state, cleared: Math.max(state.cleared, action.level) };
    case 'code':
      return action.ok
        ? state
        : push(
            { ...state, triesLeft: action.triesLeft },
            {
              who: 'note',
              tone: 'alarm',
              text:
                action.triesLeft === 0
                  ? 'Wrong code. That was the last try.'
                  : `Wrong code. ${action.triesLeft === 1 ? 'One try' : `${action.triesLeft} tries`} left before the alarm.`,
            },
          );
    case 'end':
      return { ...state, status: 'ended', outcome: action.outcome };
    case 'refused':
      return { ...state, status: 'refused', refusal: action.reason };
    case 'closed':
      if (state.status === 'live') return { ...state, status: 'ended', outcome: state.outcome ?? 'caller-hung-up' };
      if (state.status === 'connecting') return { ...state, status: 'error' };
      return state;
    case 'said':
      return push(state, { who: 'you', text: action.text });
    case 'keyed':
      return push(state, { who: 'keys', text: action.digits });
    case 'cut': {
      const last = state.lines[state.lines.length - 1];
      if (!last || last.who !== 'guard' || !last.streaming) return state;
      return { ...state, lines: [...state.lines.slice(0, -1), { ...last, streaming: false, cut: true }] };
    }
  }
}

/** A failure with a message that is safe to show the caller as it is. */
class Problem extends Error {}

export function stopSpeech(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function speak(text: string, level: number): void {
  if (!('speechSynthesis' in window) || !text.trim()) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.pitch = [0.8, 1.25, 0.6, 1][level - 1] ?? 1;
  utterance.rate = level === 2 ? 1.12 : 1;
  window.speechSynthesis.speak(utterance);
}

/** One browser call to the guards, over the same messages the phone line uses. */
export function usePlay(readAloud: boolean) {
  const [state, dispatch] = useReducer(reduce, INITIAL);
  const socket = useRef<WebSocket | null>(null);
  const speaking = useRef<{ since: number; text: string } | null>(null);
  const level = useRef(1);
  const phone = useRef<{ device: Device; call: Call | null } | null>(null);
  const attemptId = useRef(0);
  const aloud = useRef(readAloud);
  aloud.current = readAloud;

  // Turning the sound off silences the guard mid-sentence.
  useEffect(() => {
    if (!readAloud) stopSpeech();
  }, [readAloud]);

  const hangUp = useCallback(() => {
    attemptId.current += 1;
    endVoice();
    socket.current?.close();
    stopSpeech();
  }, []);

  /** Handles what the server sends about a call, whether it is typed or a real call being watched. */
  const attach = (ws: WebSocket, voice: boolean) => {
    ws.onmessage = (message) => {
      if (socket.current !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(message.data as string) as Record<string, unknown>;
      } catch {
        return;
      }
      if (msg.type === 'text') {
        const token = String(msg.token ?? '');
        const last = msg.last === true;
        speaking.current ??= { since: Date.now(), text: '' };
        speaking.current.text += token;
        // Each piece is a whole phrase, so the guard starts talking before the reply is finished.
        // On a real call the guard's voice arrives in the call itself.
        if (!voice && aloud.current) speak(token, level.current);
        if (last) speaking.current = null;
        dispatch({ type: 'token', token, last });
      } else if (msg.type === 'heard' && voice) {
        dispatch({ type: 'cut' });
        dispatch({ type: 'said', text: String(msg.text ?? '').slice(0, 2000) });
      } else if (msg.type === 'game') {
        const event = msg.event as { type: string; level?: number; guard?: string; caller?: string };
        if (event.type === 'level' && event.level && event.guard) {
          level.current = event.level;
          dispatch({ type: 'level', level: event.level, guard: event.guard, caller: typeof event.caller === 'string' ? event.caller : null });
        } else if (event.type === 'breach' && event.level) {
          dispatch({ type: 'breach', level: event.level });
        }
      } else if (msg.type === 'pressure') {
        const limit = Number(msg.limit);
        const value = Number(msg.value);
        if (limit > 0 && value >= 0) dispatch({ type: 'pressure', value: Math.min(value, limit), limit });
      } else if (msg.type === 'code') {
        dispatch({ type: 'code', ok: msg.ok === true, triesLeft: Number(msg.triesLeft ?? 0) });
      } else if (msg.type === 'end') {
        let outcome = 'caller-hung-up';
        try {
          outcome = String((JSON.parse(String(msg.handoffData)) as { outcome?: string }).outcome ?? outcome);
        } catch {
          // keep the default
        }
        dispatch({ type: 'end', outcome });
        if (!voice) ws.close();
      } else if (msg.type === 'refused') {
        dispatch({ type: 'refused', reason: String(msg.reason ?? '') });
      }
    };
    ws.onclose = () => {
      if (socket.current === ws) dispatch({ type: 'closed' });
    };
  };

  const endVoice = () => {
    const live = phone.current;
    phone.current = null;
    try {
      live?.call?.disconnect();
      live?.device.destroy();
    } catch {
      // Already gone.
    }
  };

  const start = useCallback(() => {
    socket.current?.close();
    endVoice();
    speaking.current = null;
    dispatch({ type: 'connect', mode: 'text' });
    const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${scheme}://${window.location.host}/play`);
    socket.current = ws;
    attach(ws, false);
  }, []);

  /** Places a real call from the browser: same line, same voices, your microphone. */
  const startVoice = useCallback(async () => {
    socket.current?.close();
    endVoice();
    stopSpeech();
    speaking.current = null;
    dispatch({ type: 'connect', mode: 'voice' });
    const attempt = (attemptId.current += 1);
    const stale = () => attemptId.current !== attempt;
    try {
      const res = await fetch('/api/voice-token', { method: 'POST' });
      if (res.status === 429) throw new Problem('You have placed a lot of calls in the last hour. Try again later, or type instead.');
      if (!res.ok) throw new Problem('Voice calls are not available right now. Type instead.');
      const { token, watch } = (await res.json()) as { token: string; watch: string };
      if (stale()) return;

      const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${scheme}://${window.location.host}/watch?key=${encodeURIComponent(watch)}`);
      socket.current = ws;
      attach(ws, true);

      const { Device } = await import('@twilio/voice-sdk');
      if (stale()) return;
      const device = new Device(token, { logLevel: 'silent' });
      phone.current = { device, call: null };
      const call = await device.connect();
      if (stale() || phone.current?.device !== device) {
        call.disconnect();
        device.destroy();
        return;
      }
      phone.current.call = call;
      const over = () => {
        if (phone.current?.device === device) phone.current = null;
        device.destroy();
        ws.close();
      };
      call.on('disconnect', over);
      call.on('cancel', over);
      call.on('error', over);
    } catch (err) {
      if (stale()) return;
      endVoice();
      socket.current?.close();
      socket.current = null;
      const name = (err as { name?: string }).name ?? '';
      const problem =
        err instanceof Problem
          ? err.message
          : name === 'NotAllowedError' || /permission|denied/i.test(String((err as Error).message))
            ? 'The microphone is blocked for this page. Allow it in the address bar and call again, or type instead.'
            : 'The call could not be placed. Check your connection, or type instead.';
      dispatch({ type: 'failed', problem });
    }
  }, []);

  const mute = useCallback((on: boolean) => {
    phone.current?.call?.mute(on);
  }, []);

  const send = (msg: Record<string, unknown>) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  };

  /** Sending while the guard is still talking cuts him off, as it would on the phone. */
  const say = useCallback((text: string) => {
    const clean = text.trim().slice(0, 500);
    if (!clean) return;
    stopSpeech();
    if (speaking.current) {
      send({ type: 'interrupt', heardChars: speaking.current.text.length, ms: Date.now() - speaking.current.since });
      speaking.current = null;
      dispatch({ type: 'cut' });
    }
    send({ type: 'prompt', text: clean });
    dispatch({ type: 'said', text: clean });
  }, []);

  const keyIn = useCallback((digits: string) => {
    if (!/^\d{1,12}$/.test(digits)) return;
    // On a real call the digits travel as keypad tones, exactly as from a phone.
    if (phone.current?.call) phone.current.call.sendDigits(`${digits}#`);
    else for (const digit of `${digits}#`) send({ type: 'dtmf', digit });
    dispatch({ type: 'keyed', digits });
  }, []);

  useEffect(() => () => {
    attemptId.current += 1;
    endVoice();
    socket.current?.close();
    stopSpeech();
  }, []);

  return { state, start, startVoice, say, keyIn, hangUp, mute };
}
