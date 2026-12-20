export interface Logger {
  info(event: string, fields?: Record<string, unknown>): void;
  warn(event: string, fields?: Record<string, unknown>): void;
  error(event: string, fields?: Record<string, unknown>): void;
}

/** E.164 numbers, the form Twilio sends caller IDs in. */
const PHONE = /\+\d{7,15}\b/g;

/** Structured JSON logs. Anything that looks like a phone number is masked. */
export function createLogger(silent = false): Logger {
  const write = (level: string, event: string, fields?: Record<string, unknown>) => {
    if (silent) return;
    const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...fields });
    process.stdout.write(`${line.replace(PHONE, '[number]')}\n`);
  };
  return {
    info: (e, f) => write('info', e, f),
    warn: (e, f) => write('warn', e, f),
    error: (e, f) => write('error', e, f),
  };
}
