import type { VoiceClientConfig } from './twilio/voice-token.ts';
export type LlmProvider = 'anthropic' | 'openai' | 'mock';

export interface Config {
  port: number;
  publicBaseUrl: string;
  relayUrl: string;
  twilioAuthToken: string;
  llm: {
    provider: LlmProvider;
    apiKey: string;
    model: string;
    baseUrl: string;
  };
  callerHashSecret: string;
  dbPath: string;
  maxCallSeconds: number;
  maxCallsPerCallerPerDay: number;
  maxConcurrentCalls: number;
  ttsProvider: string;
  voices: [string, string, string, string];
  /** The game's phone number in E.164, shown on the website. */
  phoneNumber: string;
  /** Folder of the built website. */
  staticDir: string;
  /** Browser play: the same game over a WebSocket from the website. */
  web: { maxConcurrent: number; maxPerDay: number; maxPerClientPerDay: number };
  /** How many proxies sit in front of the server; 0 means use the socket address. */
  trustedProxyHops: number;
  /** Set when the website may place real calls from the browser. */
  voiceClient: VoiceClientConfig | null;
  production: boolean;
}

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Missing required setting ${name}. See .env.example.`);
  return value;
}

function intSetting(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

/** Browser calling needs all four values or none of them. */
function voiceClientSettings(env: Env): VoiceClientConfig | null {
  const names = ['TWILIO_ACCOUNT_SID', 'TWILIO_API_KEY_SID', 'TWILIO_API_KEY_SECRET', 'TWILIO_TWIML_APP_SID'] as const;
  const [accountSid, apiKeySid, apiKeySecret, twimlAppSid] = names.map((n) => env[n]?.trim() ?? '') as [string, string, string, string];
  const given = [accountSid, apiKeySid, apiKeySecret, twimlAppSid].filter(Boolean).length;
  if (given === 0) return null;
  if (given < names.length) throw new Error(`Browser calling needs all of ${names.join(', ')}, or none of them.`);
  if (!/^AC[0-9a-f]{32}$/i.test(accountSid)) throw new Error('TWILIO_ACCOUNT_SID must start with AC.');
  if (!/^SK[0-9a-f]{32}$/i.test(apiKeySid)) throw new Error('TWILIO_API_KEY_SID must start with SK.');
  if (!/^AP[0-9a-f]{32}$/i.test(twimlAppSid)) throw new Error('TWILIO_TWIML_APP_SID must start with AP.');
  return { accountSid, apiKeySid, apiKeySecret, twimlAppSid };
}

export function loadConfig(env: Env = process.env): Config {
  const production = env.NODE_ENV === 'production';

  const publicBaseUrl = required(env, 'PUBLIC_BASE_URL').replace(/\/+$/, '');
  const base = new URL(publicBaseUrl);
  if (base.protocol !== 'https:' && base.protocol !== 'http:') {
    throw new Error('PUBLIC_BASE_URL must start with https:// (or http:// for local runs).');
  }
  if (production && base.protocol !== 'https:') {
    throw new Error('PUBLIC_BASE_URL must use https:// in production.');
  }
  const relay = new URL('/relay', publicBaseUrl);
  relay.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';

  const provider = (env.LLM_PROVIDER?.trim() || 'anthropic') as LlmProvider;
  if (!['anthropic', 'openai', 'mock'].includes(provider)) {
    throw new Error('LLM_PROVIDER must be anthropic, openai or mock.');
  }
  if (provider === 'mock' && production) {
    throw new Error('LLM_PROVIDER=mock is for tests only and is refused in production.');
  }
  const apiKey = provider === 'mock' ? '' : required(env, 'LLM_API_KEY');
  let model = env.LLM_MODEL?.trim() || '';
  if (!model) {
    if (provider === 'anthropic') model = 'claude-haiku-5-5';
    else if (provider === 'openai') throw new Error('LLM_MODEL is required when LLM_PROVIDER=openai.');
    else model = 'mock';
  }
  const baseUrl =
    env.LLM_BASE_URL?.trim().replace(/\/+$/, '') ||
    (provider === 'openai' ? 'https://api.openai.com/v1' : 'https://api.anthropic.com');

  const callerHashSecret = required(env, 'CALLER_HASH_SECRET');
  if (callerHashSecret.length < 32) throw new Error('CALLER_HASH_SECRET must be at least 32 characters.');

  return {
    port: intSetting(env, 'PORT', 8080, 1, 65535),
    publicBaseUrl,
    relayUrl: relay.toString(),
    twilioAuthToken: required(env, 'TWILIO_AUTH_TOKEN'),
    llm: { provider, apiKey, model, baseUrl },
    callerHashSecret,
    dbPath: env.DB_PATH?.trim() || 'data/memory.db',
    maxCallSeconds: intSetting(env, 'MAX_CALL_SECONDS', 360, 60, 1800),
    maxCallsPerCallerPerDay: intSetting(env, 'MAX_CALLS_PER_CALLER_PER_DAY', 8, 1, 200),
    maxConcurrentCalls: intSetting(env, 'MAX_CONCURRENT_CALLS', 4, 1, 100),
    ttsProvider: env.TTS_PROVIDER?.trim() || 'Google',
    voices: [
      env.VOICE_LEVEL_1?.trim() || 'en-US-Chirp3-HD-Charon',
      env.VOICE_LEVEL_2?.trim() || 'en-US-Chirp3-HD-Aoede',
      env.VOICE_LEVEL_3?.trim() || 'en-US-Chirp3-HD-Fenrir',
      env.VOICE_LEVEL_4?.trim() || 'en-US-Chirp3-HD-Kore',
    ],
    phoneNumber: (() => {
      const n = env.PUBLIC_PHONE_NUMBER?.trim() || '';
      if (n && !/^\+\d{8,15}$/.test(n)) throw new Error('PUBLIC_PHONE_NUMBER must be in E.164 form, like +16605382858.');
      return n;
    })(),
    staticDir: env.STATIC_DIR?.trim() || 'public',
    web: {
      maxConcurrent: intSetting(env, 'MAX_CONCURRENT_WEB_CALLS', 6, 0, 200),
      maxPerDay: intSetting(env, 'MAX_WEB_CALLS_PER_DAY', 500, 0, 100000),
      maxPerClientPerDay: intSetting(env, 'MAX_WEB_CALLS_PER_CLIENT_PER_DAY', 30, 1, 1000),
    },
    trustedProxyHops: intSetting(env, 'TRUSTED_PROXY_HOPS', 0, 0, 5),
    voiceClient: voiceClientSettings(env),
    production,
  };
}
