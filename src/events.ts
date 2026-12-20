/**
 * Public game events for the live board. They carry no transcript, no phone
 * number and no code: only which anonymous caller reached which guard.
 */
export type GameEvent =
  | { type: 'call.start'; caller: string; returning: boolean }
  | { type: 'level'; caller: string; level: number; guard: string }
  | { type: 'breach'; caller: string; level: number }
  | { type: 'call.end'; caller: string; outcome: string; cleared: number }
  | { type: 'rule'; level: number; technique: string; verdict: string };

export type Stamped = GameEvent & { at: number; id: number };

type Listener = (event: Stamped) => void;

export class EventBus {
  private readonly listeners = new Set<Listener>();
  private readonly recent: Stamped[] = [];
  private nextId = 1;
  private readonly keep: number;

  constructor(keep = 30) {
    this.keep = keep;
  }

  emit(event: GameEvent): void {
    const stamped: Stamped = { ...event, at: Date.now(), id: this.nextId++ };
    this.recent.push(stamped);
    if (this.recent.length > this.keep) this.recent.shift();
    for (const listener of this.listeners) {
      try {
        listener(stamped);
      } catch {
        // A broken listener must not stop the game.
      }
    }
  }

  history(): Stamped[] {
    return this.recent.slice();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get subscribers(): number {
    return this.listeners.size;
  }
}
