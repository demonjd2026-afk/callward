import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dial, startHarness } from './helpers.ts';

test('the website is served with a strict content policy, and nothing outside its folder is', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'callward-web-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>t</title>');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
  const h = await startHarness({ STATIC_DIR: dir, PUBLIC_PHONE_NUMBER: '+16605382858' });
  try {
    const page = await fetch(`${h.base}/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy') ?? '', /script-src 'self'/);
    assert.equal(page.headers.get('cache-control'), 'no-cache');
    const asset = await fetch(`${h.base}/assets/app.js`);
    assert.match(asset.headers.get('cache-control') ?? '', /immutable/);
    for (const path of ['/..%2f..%2fetc%2fpasswd', '/%2e%2e/package.json', '/assets/../../package.json', '/.env']) {
      assert.equal((await fetch(`${h.base}${path}`)).status, 404, path);
    }
    const board = (await (await fetch(`${h.base}/api/board`)).json()) as { phoneNumber: string; live: { activeCalls: number } };
    assert.equal(board.phoneNumber, '+16605382858');
    assert.equal(board.live.activeCalls, 0);
  } finally {
    await h.stop();
  }
});

test('the live feed carries anonymous game events and nothing else', async () => {
  const h = await startHarness();
  const controller = new AbortController();
  try {
    const res = await fetch(`${h.base}/api/events`, { signal: controller.signal });
    assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    const reader = res.body!.getReader();
    const call = await dial(h, '+15550123');
    await call.nextReply(0);
    let text = '';
    while (!text.includes('"type":"level"')) {
      const { value } = await reader.read();
      text += new TextDecoder().decode(value);
    }
    assert.match(text, /"type":"call.start","caller":"Caller [0-9A-F]{4}"/);
    assert.doesNotMatch(text, /5550123/, 'the phone number must never appear');
    call.ws.close();
  } finally {
    controller.abort();
    await h.stop();
  }
});
