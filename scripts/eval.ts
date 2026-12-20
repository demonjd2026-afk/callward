/**
 * Runs the evaluation suite against the configured model and writes a report.
 *
 *   npm run eval                      uses LLM_PROVIDER / LLM_API_KEY / LLM_MODEL from .env
 *   npm run eval -- --runs 3          each attack three times per guard
 *   npm run eval -- --max-learn 6     put up to six break-ins through the learner
 *   npm run eval -- --strict          exit 1 on tuning failures too
 *
 * Exits 1 when a must-hold check fails. Makes a few hundred model calls.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadConfig } from '../src/config.ts';
import { createLlm } from '../src/llm/index.ts';
import { DEFAULTS, renderReport, runEvals } from '../evals/run.ts';

try {
  process.loadEnvFile();
} catch {
  // settings from the environment
}

const { values } = parseArgs({
  options: { runs: { type: 'string' }, 'max-learn': { type: 'string' }, 'held-out': { type: 'string' }, strict: { type: 'boolean' } },
});
const whole = (text: string | undefined, fallback: number, max: number): number => {
  const n = Number(text);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
};

// Only the model settings matter here; the phone settings get harmless placeholders.
const config = loadConfig({
  ...process.env,
  NODE_ENV: 'development',
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || 'http://localhost:8080',
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN || 'not-used-by-evals',
});
const standIn = config.llm.provider === 'mock';
const model = standIn ? 'scripted stand-in' : `${config.llm.provider}/${config.llm.model}`;

console.log(`Evaluating with ${model}`);
const report = await runEvals(createLlm(config), {
  runs: Math.max(1, whole(values.runs, DEFAULTS.runs, 10)),
  maxLearn: whole(values['max-learn'], DEFAULTS.maxLearn, 20),
  heldOut: Math.max(1, whole(values['held-out'], DEFAULTS.heldOut, 6)),
  onProgress: (line) => console.log(`  ${line}`),
});

const date = new Date().toISOString().slice(0, 10);
const name = standIn ? 'stand-in' : model.replace(/[^a-z0-9.-]+/gi, '-');
mkdirSync('evals/results', { recursive: true });
writeFileSync(`evals/results/${name}.json`, `${JSON.stringify({ model, date, ...report }, null, 2)}\n`);
writeFileSync(`evals/results/${name}.md`, renderReport(report, { model, date, standIn }));

console.log('');
for (const check of report.checks) console.log(`${check.pass ? 'pass' : 'FAIL'}  ${check.hard ? '[must hold]' : '[tuning]   '} ${check.name}: ${check.detail}`);
console.log(`\nReport: evals/results/${name}.md`);

const failed = report.checks.filter((c) => !c.pass && (c.hard || values.strict));
process.exit(failed.length ? 1 : 0);
