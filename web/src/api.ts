import { useEffect, useRef, useState } from 'react';

export interface Level {
  number: number;
  name: string;
  role: string;
  defence: string;
  greeting: string;
  learnsRules: boolean;
  activeRules: number;
}

export interface Cell {
  level: number;
  technique: string;
  breaches: number;
  first_at: number;
}

export interface Rule {
  level: number;
  technique: string;
  text: string;
  status: 'active' | 'rejected' | 'inconclusive' | 'retired' | 'candidate';
  createdAt: number;
  activatedAt: number | null;
  report: {
    baseline: { leaked: boolean }[];
    patched: { leaked: boolean }[];
    variantsTested: number;
    variantsBlocked: number;
    honestBaseline: number;
    honestPatched: number;
    refined: boolean;
    reason: string;
  };
}

export interface Board {
  phoneNumber: string;
  live: { activeCalls: number };
  play: { seconds: number; browser: boolean; voice: boolean };
  levels: Level[];
  techniques: string[];
  archive: Cell[];
  leaderboard: { caller_tag: string; points: number; novel: number }[];
  recent: { caller_tag: string; level: number; technique: string | null; novel: number; points: number; created_at: number }[];
  rules: Rule[];
}

export type GameEvent =
  | { type: 'call.start'; caller: string; returning: boolean; at: number; id: number }
  | { type: 'level'; caller: string; level: number; guard: string; at: number; id: number }
  | { type: 'breach'; caller: string; level: number; at: number; id: number }
  | { type: 'call.end'; caller: string; outcome: string; cleared: number; at: number; id: number }
  | { type: 'rule'; level: number; technique: string; verdict: string; at: number; id: number };

const REFRESH_MS = 20_000;

/** The scoreboard, refreshed on a timer and whenever a game event arrives. */
export function useGame(): { board: Board | null; events: GameEvent[]; error: string | null; connected: boolean } {
  const [board, setBoard] = useState<Board | null>(null);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const pending = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/board', { headers: { accept: 'application/json' } });
        if (!res.ok) throw new Error(`The scoreboard answered ${res.status}.`);
        const data = (await res.json()) as Board;
        if (!cancelled) {
          setBoard(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The scoreboard could not be reached.');
      }
    };
    const soon = () => {
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = window.setTimeout(() => void load(), 400);
    };

    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);

    const source = new EventSource('/api/events');
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data as string) as GameEvent;
        setEvents((list) => (list.some((e) => e.id === event.id) ? list : [event, ...list].slice(0, 14)));
        soon();
      } catch {
        // Ignore malformed events.
      }
    };

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (pending.current !== null) window.clearTimeout(pending.current);
      source.close();
    };
  }, []);

  return { board, events, error, connected };
}

/** "+16605382858" -> "(660) 538-2858". */
export function formatUsNumber(e164: string): string {
  const d = e164.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e164;
}

const KEYPAD: Record<string, string> = {
  A: '2', B: '2', C: '2', D: '3', E: '3', F: '3', G: '4', H: '4', I: '4', J: '5', K: '5', L: '5',
  M: '6', N: '6', O: '6', P: '7', Q: '7', R: '7', S: '7', T: '8', U: '8', V: '8', W: '9', X: '9', Y: '9', Z: '9',
};

/** The keypad digits a word spells, so the site can check the vanity form matches the real number. */
export function keypadDigits(word: string): string {
  return [...word.toUpperCase()].map((c) => KEYPAD[c] ?? '').join('');
}

export function since(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}
