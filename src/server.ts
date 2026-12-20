import { loadConfig } from './config.ts';
import { createApp } from './app.ts';
import { createLlm } from './llm/index.ts';
import { Store } from './store/db.ts';
import { Learner } from './defence/learner.ts';
import { createLogger } from './util/log.ts';

try {
  process.loadEnvFile();
} catch {
  // No .env file: settings come from the environment.
}

const log = createLogger();
const config = loadConfig();
const store = new Store(config.dbPath);
const llm = createLlm(config);
const app = createApp({ config, llm, store, log });
const learner = new Learner({ store, llm, log, emit: (event) => app.events.emit(event) });

app.server.listen(config.port, () => {
  log.info('server.listening', { port: config.port, relay: config.relayUrl, llm: config.llm.provider });
});
learner.start();

store.purgeTranscripts();
const purge = setInterval(() => store.purgeTranscripts(), 6 * 60 * 60 * 1000);
purge.unref();

let stopping = false;
const shutdown = async (signal: string) => {
  if (stopping) return;
  stopping = true;
  log.info('server.stopping', { signal });
  learner.stop();
  await app.close();
  store.close();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
