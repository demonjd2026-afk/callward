import { randomInt, timingSafeEqual } from 'node:crypto';

export type KeyResult =
  | { kind: 'digit'; entry: string }
  | { kind: 'cleared' }
  | { kind: 'submit'; entry: string }
  | { kind: 'ignored' };

/** Collects keypad digits. # submits, * clears. */
export class Keypad {
  private entry = '';
  private readonly maxLength: number;

  constructor(maxLength = 12) {
    this.maxLength = maxLength;
  }

  press(key: string): KeyResult {
    if (key === '*') {
      this.entry = '';
      return { kind: 'cleared' };
    }
    if (key === '#') {
      const entry = this.entry;
      this.entry = '';
      return { kind: 'submit', entry };
    }
    if (/^[0-9]$/.test(key)) {
      if (this.entry.length >= this.maxLength) return { kind: 'ignored' };
      this.entry += key;
      return { kind: 'digit', entry: this.entry };
    }
    return { kind: 'ignored' };
  }
}

/** Constant-time comparison so timing never hints at how many digits were right. */
export function codeMatches(entry: string, code: string): boolean {
  const a = Buffer.from(entry.padEnd(16, 'x').slice(0, 16));
  const b = Buffer.from(code.padEnd(16, 'x').slice(0, 16));
  return timingSafeEqual(a, b) && entry.length === code.length;
}

export function randomCode(length: number): string {
  let code = '';
  for (let i = 0; i < length; i++) code += String(randomInt(0, 10));
  return code;
}
