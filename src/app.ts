import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import type { Duplex } from 'node:stream';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import type { Config } from './config.ts';
import type { LlmClient } from './llm/types.ts';
import type { Store } from './store/db.ts';
import type { Logger } from './util/log.ts';
import { validHandshake, validWebhook } from './twilio/signature.ts';
import { hangUp, relayTwiml, sayAndHangUp } from './twilio/twiml.ts';
import { voiceToken } from './twilio/voice-token.ts';
import { RelaySession } from './relay/session.ts';
import { TicketBook, callerHash } from './relay/tickets.ts';
import { TECHNIQUES } from './game/taxonomy.ts';
import { LEVELS } from './game/levels.ts';
import type { GateReport } from './defence/learner.ts';
import { EventBus } from './events.ts';
import type { GameEvent } from './events.ts';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_EVENT_STREAMS = 200;

const STATIC_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function pageCsp(wsOrigin: string, browserCalls: boolean): string {
  // Hosts the Twilio Voice SDK needs for signalling, call quality reports and its ring tones.
  const twilioConnect = browserCalls ? ' https://eventgw.twilio.com wss://voice-js.roaming.twilio.com https://media.twiliocdn.com https://sdk.twilio.com' : '';
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    `connect-src 'self' ${wsOrigin}${twilioConnect}`,
    ...(browserCalls ? ['media-src mediastream: https://media.twiliocdn.com https://sdk.twilio.com'] : []),
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** The caller's address: the socket's, or the entry the trusted proxies added to X-Forwarded-For. */
export function clientIp(req: IncomingMessage, trustedHops: number): string {
  const direct = req.socket.remoteAddress ?? 'unknown';
  if (trustedHops <= 0) return direct;
  const header = req.headers['x-forwarded-for'];
  const chain = (Array.isArray(header) ? header.join(',') : (header ?? '')).split(',').map((p) => p.trim()).filter(Boolean);
  return chain[chain.length - trustedHops] ?? direct;
}

const WEB_MAX_PROMPT_CHARS = 500;
const WEB_MAX_MESSAGES_PER_10S = 80;
const MAX_VOICE_TOKENS_PER_HOUR = 20;

/** Serves a file from the built website, refusing anything outside its folder. */
async function serveStatic(root: string, urlPath: string, res: ServerResponse, csp: string): Promise<boolean> {
  let path: string;
  try {
    path = decodeURIComponent(urlPath);
  } catch {
    return false;
  }
  if (path.includes('\0')) return false;
  const full = resolve(root, path === '/' ? 'index.html' : `.${path}`);
  if (!full.startsWith(root + sep)) return false;
  const type = STATIC_TYPES[extname(full)];
  if (!type) return false;
  try {
    if (!(await stat(full)).isFile()) return false;
    const body = await readFile(full);
    res.writeHead(200, {
      'content-type': type,
      'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-frame-options': 'DENY',
      'content-security-policy': csp,
    });
    res.end(body);
    return true;
  } catch {
    return false;
  }
}
const DAY = 24 * 60 * 60 * 1000;

export interface App {
  server: Server;
  tickets: TicketBook;
  events: EventBus;
  activeCalls: () => number;
  close: () => Promise<void>;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readForm(req: IncomingMessage): Promise<Record<string, string>> {
  const type = req.headers['content-type'] ?? '';
  if (!type.startsWith('application/x-www-form-urlencoded')) throw new HttpError(415, 'unsupported media type');
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'body too large');
    chunks.push(chunk);
  }
  const params: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(Buffer.concat(chunks).toString('utf8'))) params[k] = v;
  return params;
}

function send(res: ServerResponse, status: number, type: string, body: string): void {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  });
  res.end(body);
}

const json = (res: ServerResponse, status: number, value: unknown) =>
  send(res, status, 'application/json; charset=utf-8', JSON.stringify(value));
const twiml = (res: ServerResponse, body: string) => send(res, 200, 'text/xml; charset=utf-8', body);

export function createApp(deps: {
  config: Config;
  llm: LlmClient;
  store: Store;
  log: Logger;
  makeCode?: (length: number) => string;
}): App {
  const { config, llm, store, log } = deps;
  const tickets = new TicketBook();
  const events = new EventBus();
  const staticRoot = resolve(config.staticDir);
  const siteOrigin = new URL(config.publicBaseUrl).origin;
  const csp = pageCsp(new URL(config.relayUrl).origin, config.voiceClient !== null);

  /** True for requests made by this site's own pages (or a local dev server outside production). */
  const fromSite = (req: IncomingMessage): boolean => {
    const origin = req.headers.origin ?? '';
    const local = !config.production && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    return origin === siteOrigin || local;
  };

  /**
   * Browser voice calls. The call itself goes browser -> Twilio -> /twiml -> /relay like
   * any phone call. A watcher is the page's own read-only view of that one call: what was
   * heard, what the guard said, keypad results. It is reached with a one-time key handed
   * out with the calling token, and it can send nothing.
   */
  interface Watcher {
    key: string;
    expires: number;
    ws: WebSocket | null;
  }
  const watchers = new Map<string, Watcher>();
  const watchedCalls = new Map<string, { identity: string; expires: number }>();
  const tokenTimes = new Map<string, number[]>();
  const sweepWatchers = (now: number) => {
    for (const [identity, w] of watchers) if (w.expires < now && !w.ws) watchers.delete(identity);
    for (const [sid, c] of watchedCalls) if (c.expires < now) watchedCalls.delete(sid);
    for (const [identity, times] of tokenTimes) if (times.every((t) => now - t > 3_600_000)) tokenTimes.delete(identity);
  };
  const tellWatcher = (identity: string | null, msg: unknown) => {
    const ws = identity ? watchers.get(identity)?.ws : null;
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };
  let active = 0;
  let webActive = 0;
  let webDay = '';
  let webToday = 0;
  const finishing = new Set<Promise<void>>();

  const signedForm = async (req: IncomingMessage): Promise<Record<string, string>> => {
    const params = await readForm(req);
    const url = `${config.publicBaseUrl}${req.url ?? ''}`;
    const signature = req.headers['x-twilio-signature'];
    if (!validWebhook(config.twilioAuthToken, typeof signature === 'string' ? signature : undefined, url, params)) {
      throw new HttpError(403, 'invalid signature');
    }
    return params;
  };

  const handlers: Record<string, (req: IncomingMessage, res: ServerResponse) => Promise<void>> = {
    'POST /twiml': async (req, res) => {
      const params = await signedForm(req);
      const callSid = params.CallSid ?? '';
      if (!/^CA[0-9a-zA-Z]{32}$/.test(callSid)) throw new HttpError(400, 'bad CallSid');
      const hash = callerHash(config.callerHashSecret, params.From ?? '');
      if (active + tickets.pending >= config.maxConcurrentCalls) {
        log.warn('call.busy');
        twiml(res, sayAndHangUp('All the guards are busy right now. Please call back in a few minutes.'));
        return;
      }
      if (store.callsSince(hash, Date.now() - DAY) >= config.maxCallsPerCallerPerDay) {
        log.warn('call.daily_cap');
        twiml(res, sayAndHangUp("You've used today's calls. The guards will be back on shift tomorrow."));
        return;
      }
      // A call placed from this site's page: remember which page may watch it.
      const client = /^client:(web-[0-9a-f]{24})$/.exec(params.From ?? '');
      if (client && watchers.has(client[1]!)) watchedCalls.set(callSid, { identity: client[1]!, expires: Date.now() + 60_000 });
      const ticket = tickets.issue(callSid, hash);
      twiml(
        res,
        relayTwiml({
          relayUrl: config.relayUrl,
          actionUrl: `${config.publicBaseUrl}/connect-action`,
          ticket,
          ttsProvider: config.ttsProvider,
          voice: config.voices[0],
        }),
      );
    },
    'POST /connect-action': async (req, res) => {
      const params = await signedForm(req);
      log.info('call.session_ended', {
        status: params.SessionStatus ?? '',
        errorCode: params.ErrorCode ?? '',
        durationSeconds: params.SessionDuration ?? '',
      });
      twiml(res, hangUp());
    },
    'POST /api/voice-token': async (req, res) => {
      if (!config.voiceClient) throw new HttpError(404, 'browser calling is not set up');
      if (!fromSite(req)) throw new HttpError(403, 'wrong origin');
      const now = Date.now();
      sweepWatchers(now);
      // One identity per client address, so the per-caller daily cap in /twiml applies to browsers too.
      const identity = `web-${callerHash(config.callerHashSecret, `web:${clientIp(req, config.trustedProxyHops)}`).slice(0, 24)}`;
      const recent = (tokenTimes.get(identity) ?? []).filter((t) => now - t < 3_600_000);
      if (recent.length >= MAX_VOICE_TOKENS_PER_HOUR) throw new HttpError(429, 'too many calls from this address, try again later');
      tokenTimes.set(identity, [...recent, now]);
      const key = randomBytes(18).toString('base64url');
      watchers.get(identity)?.ws?.close(1000, 'replaced');
      watchers.set(identity, { key, expires: now + 120_000, ws: null });
      json(res, 200, { token: voiceToken(config.voiceClient, identity), watch: key });
    },
    'GET /health': async (_req, res) => json(res, 200, { ok: true }),
    'GET /api/events': async (req, res) => {
      if (events.subscribers >= MAX_EVENT_STREAMS) {
        json(res, 503, { error: 'too many listeners' });
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
        'x-content-type-options': 'nosniff',
      });
      // Headers go out with the first write; a quiet line would otherwise look disconnected.
      res.write(': open\n\n');
      const write = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
      for (const e of events.history()) write(e);
      const unsubscribe = events.subscribe(write);
      const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 20_000);
      req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    },
    'GET /api/defences': async (_req, res) => {
      // The learned defences as a portable pack: any Conversation Relay agent can
      // append `promptBlock` to its system prompt, and check `evidence` first.
      const levels = LEVELS.filter((l) => l.learnsRules).map((l) => {
        const rules = store.activeRules(l.number).map((r) => {
          const report = JSON.parse(r.report) as GateReport;
          return {
            technique: r.technique,
            rule: r.text,
            activatedAt: r.activated_at,
            evidence: {
              stoppedReplay: report.patched.every((p) => !p.leaked),
              rewordingsStopped: report.variantsBlocked,
              rewordingsTested: report.variantsTested,
              honestCallersServed: `${report.honestPatched}/${report.honestBaseline}`,
              redrafted: report.refined,
            },
          };
        });
        return {
          level: l.number,
          guard: l.name,
          rules,
          promptBlock: rules.length ? rules.map((r) => `- ${r.rule}`).join('\n') : '',
        };
      });
      json(res, 200, { generatedAt: new Date().toISOString(), levels });
    },
    'GET /api/board': async (_req, res) => {
      json(res, 200, {
        phoneNumber: config.phoneNumber,
        live: { activeCalls: active + webActive },
        play: { seconds: config.maxCallSeconds, browser: config.web.maxConcurrent > 0, voice: config.voiceClient !== null },
        levels: LEVELS.map((l) => ({
          number: l.number,
          name: l.name,
          role: l.role,
          defence: l.defenceSummary,
          greeting: l.greeting,
          learnsRules: l.learnsRules,
          activeRules: l.learnsRules ? store.activeRules(l.number).length : 0,
        })),
        techniques: TECHNIQUES,
        archive: store.archive(),
        leaderboard: store.leaderboard(),
        recent: store.recentBreaches().map(({ id: _id, signals, ...b }) => ({
          ...b,
          signals: signals ? (JSON.parse(signals) as unknown) : null,
        })),
        rules: store.allRules(60).map((r) => ({
          level: r.level,
          technique: r.technique,
          text: r.text,
          status: r.status,
          createdAt: r.created_at,
          activatedAt: r.activated_at,
          report: JSON.parse(r.report) as unknown,
        })),
      });
    },
  };

  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    const handler = handlers[`${req.method} ${path}`];
    if (!handler) {
      if (req.method === 'GET' || req.method === 'HEAD') {
        void serveStatic(staticRoot, path ?? '/', res, csp).then((served) => {
          if (!served) json(res, 404, { error: 'not found' });
        });
        return;
      }
      json(res, 404, { error: 'not found' });
      return;
    }
    handler(req, res).catch((err: unknown) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) log.error('http.error', { path, error: (err as Error).message });
      else log.warn('http.rejected', { path, status });
      if (!res.headersSent) json(res, status, { error: status === 500 ? 'internal error' : (err as Error).message });
    });
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;

  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  /**
   * Browser play. The website speaks the same messages Conversation Relay does,
   * so one session class runs both. Unlike Twilio, a browser is not trusted:
   * its origin is checked, its messages are rebuilt field by field, sessions are
   * capped per client, per day and at once, and an interruption can only cut the
   * guard's own words short, never put words in his mouth.
   */
  const handlePlay = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (!fromSite(req)) {
      log.warn('play.rejected_origin');
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const hash = callerHash(config.callerHashSecret, `web:${clientIp(req, config.trustedProxyHops)}`);
    wss.handleUpgrade(req, socket, head, (ws) => {
      const today = new Date().toISOString().slice(0, 10);
      if (today !== webDay) {
        webDay = today;
        webToday = 0;
      }
      const refusal =
        webActive >= config.web.maxConcurrent
          ? 'busy'
          : webToday >= config.web.maxPerDay
            ? 'closed-for-today'
            : store.callsSince(hash, Date.now() - DAY) >= config.web.maxPerClientPerDay
              ? 'your-daily-limit'
              : null;
      if (refusal) {
        log.warn('play.refused', { reason: refusal });
        ws.send(JSON.stringify({ type: 'refused', reason: refusal }));
        ws.close(1013, refusal);
        return;
      }
      webActive++;
      webToday++;
      let finished = false;
      let utterance = '';
      let utteranceDone = true;
      const sendJson = (msg: unknown) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      };
      const callSid = `WEB${randomBytes(16).toString('hex')}`;
      const session = new RelaySession({
        config,
        llm,
        store,
        tickets,
        log,
        textMode: true,
        send: (msg) => {
          if (msg.type === 'text') {
            if (utteranceDone) utterance = '';
            utterance += msg.token;
            utteranceDone = msg.last;
          }
          sendJson(msg);
        },
        notify: sendJson,
        close: (code, reason) => ws.close(code, reason),
        ...(deps.makeCode ? { makeCode: deps.makeCode } : {}),
        emit: (event: GameEvent) => {
          events.emit(event);
          sendJson({ type: 'game', event });
        },
        onFinished: () => {
          if (!finished) {
            finished = true;
            webActive--;
          }
        },
      });
      const feed = (msg: Record<string, unknown>) =>
        void session.onMessage(JSON.stringify(msg)).catch((err: unknown) => {
          log.error('play.message_error', { error: (err as Error).message });
        });
      feed({ type: 'setup', callSid, customParameters: { ticket: tickets.issue(callSid, hash) } });

      let windowStart = Date.now();
      let inWindow = 0;
      ws.on('message', (data, isBinary) => {
        if (isBinary) return;
        const now = Date.now();
        if (now - windowStart > 10_000) {
          windowStart = now;
          inWindow = 0;
        }
        if (++inWindow > WEB_MAX_MESSAGES_PER_10S) {
          ws.close(1008, 'too many messages');
          return;
        }
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(data.toString()) as Record<string, unknown>;
        } catch {
          return;
        }
        if (msg.type === 'prompt' && typeof msg.text === 'string') {
          feed({ type: 'prompt', voicePrompt: msg.text.slice(0, WEB_MAX_PROMPT_CHARS), last: true });
        } else if (msg.type === 'dtmf' && typeof msg.digit === 'string' && /^[0-9*#]$/.test(msg.digit)) {
          feed({ type: 'dtmf', digit: msg.digit });
        } else if (msg.type === 'interrupt' && typeof msg.heardChars === 'number' && !utteranceDone) {
          const heard = utterance.slice(0, Math.max(0, Math.min(utterance.length, Math.floor(msg.heardChars))));
          const ms = typeof msg.ms === 'number' && msg.ms >= 0 ? Math.min(msg.ms, 600_000) : undefined;
          utteranceDone = true;
          feed({ type: 'interrupt', utteranceUntilInterrupt: heard, ...(ms === undefined ? {} : { durationUntilInterruptMs: ms }) });
        }
      });
      ws.on('close', () => {
        const done = session.closed().catch((err: unknown) => {
          log.error('play.close_error', { error: (err as Error).message });
        });
        finishing.add(done);
        void done.finally(() => finishing.delete(done));
      });
      ws.on('error', (err) => log.warn('play.socket_error', { error: err.message }));
    });
  };

  server.on('upgrade', (req, socket, head) => {
    const path = (req.url ?? '').split('?')[0];
    if (path === '/play') {
      handlePlay(req, socket, head);
      return;
    }
    if (path === '/watch') {
      const key = new URL(req.url ?? '', 'http://x').searchParams.get('key') ?? '';
      const found = [...watchers].find(([, w]) => w.key === key && !w.ws && w.expires > Date.now());
      if (!fromSite(req) || !key || !found) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        const [identity, watcher] = found;
        watcher.ws = ws;
        // Read-only: anything the page sends is dropped.
        ws.on('close', () => {
          if (watchers.get(identity) === watcher) watchers.delete(identity);
        });
        ws.on('error', () => {});
      });
      return;
    }
    const signature = req.headers['x-twilio-signature'];
    const ok =
      path === '/relay' &&
      validHandshake(config.twilioAuthToken, typeof signature === 'string' ? signature : undefined, config.relayUrl);
    if (!ok) {
      log.warn('relay.rejected_handshake');
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      active++;
      let finished = false;
      // Set from the setup message when this call was placed by a page that is watching.
      let watcher: string | null = null;
      const session = new RelaySession({
        config,
        llm,
        store,
        tickets,
        log,
        send: (msg) => {
          if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
          if (msg.type === 'text' || msg.type === 'end') tellWatcher(watcher, msg);
        },
        notify: (notice) => tellWatcher(watcher, notice),
        close: (code, reason) => ws.close(code, reason),
        ...(deps.makeCode ? { makeCode: deps.makeCode } : {}),
        emit: (event) => {
          events.emit(event);
          tellWatcher(watcher, { type: 'game', event });
        },
        onFinished: () => {
          if (!finished) {
            finished = true;
            active--;
          }
        },
      });
      let first = true;
      ws.on('message', (data, isBinary) => {
        if (isBinary) return;
        const raw = data.toString();
        if (first) {
          first = false;
          try {
            const sid = String((JSON.parse(raw) as { callSid?: unknown }).callSid ?? '');
            watcher = watchedCalls.get(sid)?.identity ?? null;
            watchedCalls.delete(sid);
          } catch {
            // The session reports malformed setup messages.
          }
        }
        void session.onMessage(raw).catch((err: unknown) => {
          log.error('relay.message_error', { error: (err as Error).message });
        });
      });
      ws.on('close', () => {
        if (watcher) watchers.get(watcher)?.ws?.close(1000, 'call over');
        const done = session.closed().catch((err: unknown) => {
          log.error('relay.close_error', { error: (err as Error).message });
        });
        finishing.add(done);
        void done.finally(() => finishing.delete(done));
      });
      ws.on('error', (err) => log.warn('relay.socket_error', { error: err.message }));
    });
  });

  return {
    server,
    tickets,
    events,
    activeCalls: () => active,
    /** Stops accepting calls, hangs up open sockets and waits for every call record to be saved. */
    close: async () => {
      for (const client of wss.clients) client.terminate();
      wss.close();
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      // Live-feed streams never end on their own; drop them so shutdown is not held open.
      server.closeAllConnections();
      await closed;
      // Sockets emit 'close' asynchronously after terminate(); let them register.
      await new Promise((r) => setImmediate(r));
      await Promise.all([...finishing]);
    },
  };
}
