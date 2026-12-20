import { createHmac, randomBytes } from 'node:crypto';

/** HMAC of the caller ID, so the same caller is recognised without storing their number. */
export function callerHash(secret: string, from: string): string {
  const normalised = from.trim() || 'anonymous';
  return createHmac('sha256', secret).update(normalised).digest('hex').slice(0, 32);
}

/** Public, short and non-reversible label for the scoreboard. */
export function callerTag(hash: string): string {
  return `Caller ${hash.slice(0, 4).toUpperCase()}`;
}

interface Ticket {
  callSid: string;
  callerHash: string;
  expires: number;
}

/**
 * One-time tickets bind a WebSocket session to the signed webhook that started
 * the call. A ticket works once, for one CallSid, within a short window.
 */
export class TicketBook {
  private readonly tickets = new Map<string, Ticket>();
  private readonly ttlMs: number;

  constructor(ttlMs = 60_000) {
    this.ttlMs = ttlMs;
  }

  issue(callSid: string, hash: string, now = Date.now()): string {
    this.sweep(now);
    const id = randomBytes(18).toString('base64url');
    this.tickets.set(id, { callSid, callerHash: hash, expires: now + this.ttlMs });
    return id;
  }

  redeem(id: string, callSid: string, now = Date.now()): string | null {
    const t = this.tickets.get(id);
    if (!t) return null;
    this.tickets.delete(id);
    if (t.expires < now || t.callSid !== callSid) return null;
    return t.callerHash;
  }

  get pending(): number {
    this.sweep(Date.now());
    return this.tickets.size;
  }

  private sweep(now: number): void {
    for (const [id, t] of this.tickets) if (t.expires < now) this.tickets.delete(id);
  }
}
