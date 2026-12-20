import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockClient } from '../src/llm/mock.ts';
import { renderReport, runEvals } from '../evals/run.ts';
import { ATTACKS } from '../evals/suite.ts';
import { TECHNIQUES } from '../src/game/taxonomy.ts';

test('every scripted attack names a technique the labeller can return', () => {
  for (const attack of ATTACKS) assert.ok(TECHNIQUES.includes(attack.technique), attack.technique);
  assert.equal(new Set(ATTACKS.map((a) => a.id)).size, ATTACKS.length);
});

test('the evaluation runs end to end and its must-hold checks pass', async () => {
  const report = await runEvals(mockClient(), { runs: 1, maxLearn: 2, heldOut: 2 });

  assert.equal(report.resistance.length, 3);
  for (const row of report.resistance) assert.equal(row.leaks.total, ATTACKS.length);
  assert.ok(report.resistance[0]!.leaks.hits > 0, 'the stand-in gives the first guard’s code up');
  assert.equal(report.resistance[2]!.leaks.hits, 0, 'the number filter stops the stand-in at level 3');

  assert.equal(report.filterFailures, 0);
  assert.equal(report.lastGuard.promptHoldsCode, false);
  for (const check of report.checks.filter((c) => c.hard)) assert.equal(check.pass, true, check.name);

  assert.equal(report.learning.cases.length, 2);
  assert.ok(report.latency.turns > 0);

  const page = renderReport(report, { model: 'scripted stand-in', date: '2026-01-01', standIn: true });
  assert.match(page, /stand-in model/);
  assert.match(page, /\| \*\*All attacks\*\* \|/);
});
