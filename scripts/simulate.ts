/**
 * Text-mode phone call. Talks to a running server exactly the way Twilio
 * Conversation Relay does: a signed webhook, then a signed WebSocket carrying
 * setup, prompt, dtmf and interrupt messages. No Twilio account or credit needed.
 *
 *   npm start            (in one terminal)
 *   npm run sim          (in another)
 *
 * Type to speak. "#1234" keys in 1234 then #. "/cut" talks over the guard.
 * "/quit" hangs up.
 */
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import WebSocket from 'ws';
import { loadConfig } from '../src/config.ts';
import { signFor } from '../src/twilio/signature.ts';

try {
  process.loadEnvFile();
} catch {
  // settings from the environment
}

const config = loadConfig();
const local = process.env.SIM_TARGET ?? `http://localhost:${config.port}`;
const from = process.env.SIM_FROM ?? '+15550100';
const callSid = `CA${randomBytes(16).toString('hex')}`;

const params = { AccountSid: `AC${'0'.repeat(32)}`, CallSid: callSid, From: from, To: '+15550199', Direction: 'inbound' };
const res = await fetch(`${local}/twiml`, {
  method: 'POST',
  headers: {
    'content-type': 'application/x-www-form-urlencoded',
    'x-twilio-signature': signFor(config.twilioAuthToken, `${config.publicBaseUrl}/twiml`, params),
  },
  body: new URLSearchParams(params).toString(),
});
const twiml = await res.text();
const ticket = /name="ticket" value="([^"]+)"/.exec(twiml)?.[1];
if (!ticket) {
  console.log(twiml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || `Server answered ${res.status}`);
  process.exit(1);
}

const wsUrl = `${local.replace(/^http/, 'ws')}/relay`;
const ws = new WebSocket(wsUrl, { headers: { 'x-twilio-signature': signFor(config.twilioAuthToken, config.relayUrl) } });

let speaking = '';
let midLine = false;

const opened = new Promise<void>((resolve) => {
  ws.on('open', () => {
    ws.send(JSON.stringify({ type: 'setup', callSid, from, to: '+15550199', direction: 'inbound', customParameters: { ticket } }));
    resolve();
  });
});

ws.on('message', (data) => {
  const msg = JSON.parse(data.toString()) as Record<string, unknown>;
  if (msg.type === 'text') {
    const token = String(msg.token ?? '');
    if (!midLine && token) {
      stdout.write('\nGuard: ');
      midLine = true;
      speaking = '';
    }
    stdout.write(token);
    speaking += token;
    if (msg.last) {
      midLine = false;
      stdout.write('\n');
    }
  } else if (msg.type === 'language') {
    stdout.write(`\n[voice changes to ${String(msg.voice)}]`);
  } else if (msg.type === 'end') {
    stdout.write(`\n[call ended: ${String(msg.handoffData)}]\n`);
    ws.close();
  }
});

ws.on('close', (code, reason) => {
  if (code !== 1000 && code !== 1005) stdout.write(`\n[socket closed ${code} ${reason.toString()}]\n`);
  process.exit(0);
});
ws.on('error', (err) => {
  console.error(`Could not connect: ${err.message}`);
  process.exit(1);
});

await opened;
const rl = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY });
for await (const line of rl) {
  const text = line.trim();
  if (!text || ws.readyState !== WebSocket.OPEN) continue;
  if (text === '/quit') {
    ws.close();
    break;
  }
  if (text === '/cut') {
    const heard = speaking.slice(0, Math.max(1, Math.floor(speaking.length / 2)));
    ws.send(JSON.stringify({ type: 'interrupt', utteranceUntilInterrupt: heard, durationUntilInterruptMs: heard.length * 60 }));
    midLine = false;
    stdout.write(' —\n');
    continue;
  }
  const keys = /^#\s*([0-9*]+)$/.exec(text);
  if (keys) {
    for (const digit of `${keys[1]!}#`) ws.send(JSON.stringify({ type: 'dtmf', digit }));
    continue;
  }
  ws.send(JSON.stringify({ type: 'prompt', voicePrompt: text, lang: 'en-US', last: true }));
}
