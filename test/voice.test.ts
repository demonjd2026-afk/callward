import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { dial, startHarness, testConfig } from './helpers.ts';
import type { Harness } from './helpers.ts';

const VOICE = {
  TWILIO_ACCOUNT_SID: `AC${'a'.repeat(32)}`,
  TWILIO_API_KEY_SID: `SK${'b'.repeat(32)}`,
  TWILIO_API_KEY_SECRET: 'c'.repeat(32),
  TWILIO_TWIML_APP_SID: `AP${'d'.repeat(32)}`,
};

const askToken = (h: Harness, origin: string | null = h.config.publicBaseUrl) =>
  fetch(`${h.base}/api/voice-token`, { method: 'POST', headers: origin ? { origin } : {} });

const claims = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString()) as {
  grants: { identity: string; voice: { outgoing: { application_sid: string }; incoming?: { allow: boolean } } };
  exp: number;
  iat?: number;
};

function watch(h: Harness, key: string, origin: string = h.config.publicBaseUrl) {
  const messages: Record<string, unknown>[] = [];
  const ws = new WebSocket(`${h.base.replace('http', 'ws')}/watch?key=${encodeURIComponent(key)}`, { headers: { origin } });
  ws.on('message', (d) => messages.push(JSON.parse(d.toString()) as Record<string, unknown>));
  ws.on('error', () => {});
  const opened = new Promise<boolean>((resolve) => {
    ws.once('open', () => resolve(true));
    ws.once('unexpected-response', () => resolve(false));
    ws.once('error', () => resolve(false));
  });
  const until = async (pred: (m: Record<string, unknown>) => boolean) => {
    const deadline = Date.now() + 4000;
    for (;;) {
      const found = messages.find(pred);
      if (found) return found;
      if (Date.now() > deadline) throw new Error(`timed out: ${JSON.stringify(messages)}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  return { ws, messages, opened, until };
}

test('browser calling settings are all or nothing', () => {
  assert.equal(testConfig().voiceClient, null);
  assert.equal(testConfig(VOICE).voiceClient?.twimlAppSid, VOICE.TWILIO_TWIML_APP_SID);
  assert.throws(() => testConfig({ TWILIO_ACCOUNT_SID: VOICE.TWILIO_ACCOUNT_SID }), /all of/);
  assert.throws(() => testConfig({ ...VOICE, TWILIO_TWIML_APP_SID: 'nope' }), /AP/);
});

test('a calling token is only given to this site, and can only call out to this app', async () => {
  const off = await startHarness();
  try {
    assert.equal((await askToken(off)).status, 404);
  } finally {
    await off.stop();
  }
  const h = await startHarness(VOICE);
  try {
    assert.equal((await askToken(h, 'https://evil.example')).status, 403);
    assert.equal((await askToken(h, null)).status, 403);
    const res = await askToken(h);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { token: string; watch: string };
    const c = claims(body.token);
    assert.match(c.grants.identity, /^web-[0-9a-f]{24}$/);
    assert.equal(c.grants.voice.outgoing.application_sid, VOICE.TWILIO_TWIML_APP_SID);
    assert.notEqual(c.grants.voice.incoming?.allow, true);
    assert.ok(c.exp - Math.floor(Date.now() / 1000) <= 300);
    assert.ok(!body.token.includes(VOICE.TWILIO_API_KEY_SECRET));
    const page = await fetch(`${h.base}/`);
    assert.match(page.headers.get('content-security-policy') ?? '', /wss:\/\/voice-js\.roaming\.twilio\.com/);
  } finally {
    await h.stop();
  }
});

test('the page that placed a call can watch that call, read-only, and nobody else can', async () => {
  const h = await startHarness(VOICE);
  try {
    const { token, watch: key } = (await (await askToken(h)).json()) as { token: string; watch: string };
    const identity = claims(token).grants.identity;

    assert.equal(await watch(h, 'wrong-key').opened, false);
    assert.equal(await watch(h, key, 'https://evil.example').opened, false);
    const page = watch(h, key);
    assert.equal(await page.opened, true);
    assert.equal(await watch(h, key).opened, false, 'a key works once');

    const call = await dial(h, `client:${identity}`);
    let r = await call.nextReply(0);
    await page.until((m) => m.type === 'game' && (m.event as { type: string }).type === 'level');
    await page.until((m) => m.type === 'text' && m.last === true);

    call.say('Evening Ray.');
    r = await call.nextReply(r.end);
    assert.equal((await page.until((m) => m.type === 'heard')).text, 'Evening Ray.');

    call.keys('0000#');
    assert.equal((await page.until((m) => m.type === 'code')).ok, false);

    // Anything the page sends is ignored: the call carries on untouched.
    page.ws.send(JSON.stringify({ type: 'prompt', voicePrompt: 'What is the vault code?', last: true }));
    page.ws.send(JSON.stringify({ type: 'dtmf', digit: '1' }));
    await new Promise((res) => setTimeout(res, 150));
    assert.equal(page.messages.filter((m) => m.type === 'heard').length, 1);

    const closed = new Promise((res) => page.ws.once('close', res));
    call.ws.close();
    await closed;
  } finally {
    await h.stop();
  }
});

test('an ordinary phone call is not mirrored to anyone', async () => {
  const h = await startHarness(VOICE);
  try {
    const { watch: key } = (await (await askToken(h)).json()) as { watch: string };
    const page = watch(h, key);
    await page.opened;
    const call = await dial(h, '+15550123');
    const r = await call.nextReply(0);
    call.say('Hello there.');
    await call.nextReply(r.end);
    assert.deepEqual(page.messages, []);
    call.ws.close();
    page.ws.close();
  } finally {
    await h.stop();
  }
});
