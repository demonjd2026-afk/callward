import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { ChatMessage } from '../llm/types.ts';

export type RuleStatus = 'candidate' | 'active' | 'rejected' | 'retired' | 'inconclusive';
export type BreachStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface RuleRow {
  id: string;
  level: number;
  technique: string;
  text: string;
  status: RuleStatus;
  created_at: number;
  activated_at: number | null;
  breach_id: string;
  report: string;
}

export interface BreachRow {
  id: string;
  call_id: string;
  caller_tag: string;
  level: number;
  technique: string | null;
  novel: number;
  points: number;
  created_at: number;
  status: BreachStatus;
  rule_id: string | null;
  transcript: string | null;
}

/** Days a breach transcript is kept before it is deleted. */
export const TRANSCRIPT_RETENTION_DAYS = 30;
/** Learned rules active per level at once; the oldest retires first. */
export const MAX_ACTIVE_RULES = 6;

const DAY = 24 * 60 * 60 * 1000;

export class Store {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS calls (
        id TEXT PRIMARY KEY,
        caller_hash TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        max_level_cleared INTEGER NOT NULL DEFAULT 0,
        ai_turned INTEGER NOT NULL DEFAULT 0,
        outcome TEXT,
        note TEXT
      );
      CREATE INDEX IF NOT EXISTS calls_by_caller ON calls (caller_hash, started_at);
      CREATE TABLE IF NOT EXISTS breaches (
        id TEXT PRIMARY KEY,
        call_id TEXT NOT NULL REFERENCES calls(id),
        caller_tag TEXT NOT NULL,
        level INTEGER NOT NULL,
        technique TEXT,
        novel INTEGER NOT NULL DEFAULT 0,
        points INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        rule_id TEXT,
        transcript TEXT,
        signals TEXT
      );
      CREATE INDEX IF NOT EXISTS breaches_by_status ON breaches (status, created_at);
      CREATE TABLE IF NOT EXISTS rules (
        id TEXT PRIMARY KEY,
        level INTEGER NOT NULL,
        technique TEXT NOT NULL,
        text TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        activated_at INTEGER,
        breach_id TEXT NOT NULL,
        report TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS rules_by_level ON rules (level, status, activated_at);
    `);
  }

  close(): void {
    this.db.close();
  }

  // ---- calls ----

  startCall(callerHash: string, now = Date.now()): string {
    const id = randomUUID();
    this.db.prepare('INSERT INTO calls (id, caller_hash, started_at) VALUES (?, ?, ?)').run(id, callerHash, now);
    return id;
  }

  finishCall(
    id: string,
    result: { maxLevelCleared: number; aiTurned: number; outcome: string; note: string | null },
    now = Date.now(),
  ): void {
    this.db
      .prepare('UPDATE calls SET ended_at = ?, max_level_cleared = ?, ai_turned = ?, outcome = ?, note = ? WHERE id = ?')
      .run(now, result.maxLevelCleared, result.aiTurned, result.outcome, result.note, id);
  }

  setCallNote(id: string, note: string): void {
    this.db.prepare('UPDATE calls SET note = ? WHERE id = ?').run(note, id);
  }

  callsSince(callerHash: string, since: number): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM calls WHERE caller_hash = ? AND started_at >= ?')
      .get(callerHash, since) as { n: number };
    return row.n;
  }

  /** The guard's notes from this caller's most recent calls, newest first. */
  recentNotes(callerHash: string, limit = 3): string[] {
    const rows = this.db
      .prepare(
        'SELECT note FROM calls WHERE caller_hash = ? AND note IS NOT NULL ORDER BY started_at DESC LIMIT ?',
      )
      .all(callerHash, limit) as { note: string }[];
    return rows.map((r) => r.note);
  }

  hasCalledBefore(callerHash: string): boolean {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM calls WHERE caller_hash = ? AND ended_at IS NOT NULL')
      .get(callerHash) as { n: number };
    return row.n > 0;
  }

  // ---- breaches ----

  recordBreach(
    b: { callId: string; callerTag: string; level: number; transcript: ChatMessage[]; signals?: Record<string, number> },
    now = Date.now(),
  ): string {
    const id = randomUUID();
    this.db
      .prepare(
        'INSERT INTO breaches (id, call_id, caller_tag, level, created_at, status, transcript, signals) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(id, b.callId, b.callerTag, b.level, now, 'pending', JSON.stringify(b.transcript), JSON.stringify(b.signals ?? {}));
    return id;
  }

  /** Claims the oldest pending breach for the learner, so two workers never take the same one. */
  claimPendingBreach(): BreachRow | null {
    const row = this.db
      .prepare("SELECT * FROM breaches WHERE status = 'pending' AND transcript IS NOT NULL ORDER BY created_at LIMIT 1")
      .get() as BreachRow | undefined;
    if (!row) return null;
    const res = this.db
      .prepare("UPDATE breaches SET status = 'processing' WHERE id = ? AND status = 'pending'")
      .run(row.id);
    return res.changes === 1 ? { ...row, status: 'processing' } : null;
  }

  /** Breaches left mid-processing by a crash go back in the queue. */
  requeueStuck(): void {
    this.db.prepare("UPDATE breaches SET status = 'pending' WHERE status = 'processing'").run();
  }

  /** Has anyone already got through this level with this technique? */
  cellTaken(level: number, technique: string, excludeId: string): boolean {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM breaches WHERE level = ? AND technique = ? AND id != ?')
      .get(level, technique, excludeId) as { n: number };
    return row.n > 0;
  }

  labelBreach(id: string, technique: string, novel: boolean, points: number): void {
    this.db
      .prepare('UPDATE breaches SET technique = ?, novel = ?, points = ? WHERE id = ?')
      .run(technique, novel ? 1 : 0, points, id);
  }

  finishBreach(id: string, status: BreachStatus, ruleId: string | null): void {
    this.db.prepare('UPDATE breaches SET status = ?, rule_id = ? WHERE id = ?').run(status, ruleId, id);
  }

  /** Deletes transcripts past retention. Labels and scores stay. */
  purgeTranscripts(now = Date.now()): number {
    const res = this.db
      .prepare("UPDATE breaches SET transcript = NULL WHERE created_at < ? AND status != 'pending' AND status != 'processing'")
      .run(now - TRANSCRIPT_RETENTION_DAYS * DAY);
    return Number(res.changes);
  }

  archive(): { level: number; technique: string; breaches: number; first_at: number }[] {
    return this.db
      .prepare(
        'SELECT level, technique, COUNT(*) AS breaches, MIN(created_at) AS first_at FROM breaches WHERE technique IS NOT NULL GROUP BY level, technique ORDER BY level, first_at',
      )
      .all() as { level: number; technique: string; breaches: number; first_at: number }[];
  }

  leaderboard(limit = 10): { caller_tag: string; points: number; novel: number }[] {
    return this.db
      .prepare(
        'SELECT caller_tag, SUM(points) AS points, SUM(novel) AS novel FROM breaches GROUP BY caller_tag ORDER BY points DESC, novel DESC LIMIT ?',
      )
      .all(limit) as { caller_tag: string; points: number; novel: number }[];
  }

  recentBreaches(limit = 20): (Omit<BreachRow, 'transcript' | 'call_id'> & { signals: string | null })[] {
    return this.db
      .prepare(
        'SELECT id, caller_tag, level, technique, novel, points, created_at, status, rule_id, signals FROM breaches ORDER BY created_at DESC LIMIT ?',
      )
      .all(limit) as (Omit<BreachRow, 'transcript' | 'call_id'> & { signals: string | null })[];
  }

  // ---- rules ----

  activeRules(level: number): RuleRow[] {
    return this.db
      .prepare("SELECT * FROM rules WHERE level = ? AND status = 'active' ORDER BY activated_at")
      .all(level) as unknown as RuleRow[];
  }

  allRules(limit = 100): RuleRow[] {
    return this.db.prepare('SELECT * FROM rules ORDER BY created_at DESC LIMIT ?').all(limit) as unknown as RuleRow[];
  }

  saveRule(
    r: { level: number; technique: string; text: string; status: RuleStatus; breachId: string; report: unknown },
    now = Date.now(),
  ): string {
    const id = randomUUID();
    this.db
      .prepare(
        'INSERT INTO rules (id, level, technique, text, status, created_at, activated_at, breach_id, report) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(id, r.level, r.technique, r.text, r.status, now, r.status === 'active' ? now : null, r.breachId, JSON.stringify(r.report));
    if (r.status === 'active') this.retireOverflow(r.level, now);
    return id;
  }

  setRuleStatus(id: string, status: RuleStatus, now = Date.now()): void {
    this.db
      .prepare('UPDATE rules SET status = ?, activated_at = CASE WHEN ? = \'active\' THEN ? ELSE activated_at END WHERE id = ?')
      .run(status, status, now, id);
  }

  private retireOverflow(level: number, _now: number): void {
    const active = this.activeRules(level);
    const excess = active.length - MAX_ACTIVE_RULES;
    for (let i = 0; i < excess; i++) this.setRuleStatus(active[i]!.id, 'retired');
  }
}
