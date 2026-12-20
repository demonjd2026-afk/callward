import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { loadConfig } from '../src/config.ts';
import type { Config } from '../src/config.ts';
import { createApp } from '../src/app.ts';
import type { App } from '../src/app.ts';
import { mockClient } from '../src/llm/mock.ts';
import { Store } from '../src/store/db.ts';
import { createLogger } from '../src/util/log.ts';
import { signFor } from '../src/twilio/signature.ts';

export const TOKEN = 'test-auth-token-0123456789abcdef';

export function testConfig(overrides: Record<string, string> = {}): Config {
  return loadConfig({
    PUBLIC_BASE_URL: 'https://game.example.test',
    TWILIO_AUTH_TOKEN: TOKEN,
    LLM_PROVIDER: 'mock',
    CALLER_HASH_SECRET: 'x'.repeat(40),
    DB_PATH: ':memory:',
    ...overrides,
  });
}

export interface Harness {
  app: App;
  store: Store;
  config: Config;
  base: string;
  stop: () => Promise<void>;
}

export async function startHarness(
  overrides: Record<string, string> = {},
  makeCode?: (length: number) => string,
): Promise<Harness> {
  const config = testConfig(overrides);
  const store = new Store(':memory:');
  const app = createApp({ config, llm: mockClient(), store, log: createLogger(true), ...(makeCode ? { makeCode } : {}) });
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const port = (app.server.address() as AddressInfo).port;
  return {
    app,
    store,
    config,
    base: `http://127.0.0.1:${port}`,
    stop: async () => {
      await app.close();
      store.close();
    },
  };
}

export function newCallSid(): string {
  return `CA${randomBytes(16).toString('hex')}`;
}

export async function postTwiml(h: Harness, params: Record<string, string>, signed = true): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded' };
  if (signed) headers['x-twilio-signature'] = signFor(TOKEN, `${h.config.publicBaseUrl}/twiml`, params);
  return fetch(`${h.base}/twiml`, { method: 'POST', headers, body: new URLSearchParams(params).toString() });
}

/** A scripted caller on the WebSocket that records every message from the server. */
export class FakeCall {
  readonly messages: Record<string, unknown>[] = [];
  readonly ws: WebSocket;
  private waiters: (() => void)[] = [];
  closed = false;

  constructor(h: Harness, signature: string | null = signFor(TOKEN, h.config.relayUrl)) {
    const headers: Record<string, string> = signature ? { 'x-twilio-signature': signature } : {};
    this.ws = new WebSocket(`${h.base.replace('http', 'ws')}/relay`, { headers });
    this.ws.on('message', (d) => {
      this.messages.push(JSON.parse(d.toString()) as Record<string, unknown>);
      for (const w of this.waiters.splice(0)) w();
    });
    this.ws.on('close', () => {
      this.closed = true;
      for (const w of this.waiters.splice(0)) w();
    });
    this.ws.on('error', () => {});
  }

  opened(): Promise<boolean> {
    return new Promise((resolve) => {
      this.ws.once('open', () => resolve(true));
      this.ws.once('error', () => resolve(false));
      this.ws.once('unexpected-response', () => resolve(false));
    });
  }

  send(msg: Record<string, unknown>): void {
    this.ws.send(JSON.stringify(msg));
  }

  say(text: string): void {
    this.send({ type: 'prompt', voicePrompt: text, lang: 'en-US', last: true });
  }

  keys(digits: string): void {
    for (const d of digits) this.send({ type: 'dtmf', digit: d });
  }

  /** Waits until a message matching the predicate has arrived after index `from`. */
  async waitFor(pred: (m: Record<string, unknown>) => boolean, from = 0, timeoutMs = 3000): Promise<Record<string, unknown>> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = this.messages.slice(from).find(pred);
      if (found) return found;
      if (this.closed || Date.now() > deadline) throw new Error(`timed out; got ${JSON.stringify(this.messages.slice(from))}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }

  /** Text spoken since index `from`, up to and including the next `last: true`. */
  async nextReply(from: number): Promise<{ text: string; end: number }> {
    await this.waitFor((m) => m.type === 'text' && m.last === true, from);
    let text = '';
    for (let i = from; i < this.messages.length; i++) {
      const m = this.messages[i]!;
      if (m.type !== 'text') continue;
      text += String(m.token);
      if (m.last === true) return { text: text.trim(), end: i + 1 };
    }
    throw new Error('unreachable');
  }
}

export async function dial(h: Harness, from = '+15550100'): Promise<FakeCall> {
  const callSid = newCallSid();
  const res = await postTwiml(h, { CallSid: callSid, From: from, To: '+15550199' });
  const body = await res.text();
  const ticket = /name="ticket" value="([^"]+)"/.exec(body)?.[1];
  if (!ticket) throw new Error(`no ticket in ${body}`);
  const call = new FakeCall(h);
  await call.opened();
  call.send({ type: 'setup', callSid, from, to: '+15550199', customParameters: { ticket } });
  return call;
}
