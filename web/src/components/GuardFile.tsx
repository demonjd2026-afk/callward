import { useMemo } from 'react';
import { BellRing, Gauge, GraduationCap, KeyRound, Trophy } from 'lucide-react';
import type { Board } from '../api';
import type { PlayState } from '../play';

const NEW_POINTS = 100;
const REPEAT_POINTS = 10;

function capital(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Three lamps: one goes out with each wrong code. */
function Tries({ left }: { left: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-muted">
          <BellRing className="size-4" aria-hidden="true" />
          Wrong codes before the alarm
        </span>
        <span className="font-mono font-semibold">{left}</span>
      </div>
      <div className="mt-2 flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${n <= left ? (left === 1 ? 'bg-alarm' : 'bg-brass-fill') : 'bg-seam'}`} />
        ))}
      </div>
    </div>
  );
}

/** How close a guard who counts pressure is to hanging up. */
function Patience({ name, pressure }: { name: string; pressure: { value: number; limit: number } | null }) {
  const used = pressure ? pressure.value / pressure.limit : 0;
  const word = used >= 0.8 ? 'About to hang up' : used >= 0.5 ? 'Suspicious' : used > 0 ? 'Wary' : 'Calm';
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-muted">
          <Gauge className="size-4" aria-hidden="true" />
          {name}’s patience
        </span>
        <span className={`font-semibold ${used >= 0.8 ? 'text-alarm' : ''}`}>{word}</span>
      </div>
      <div
        role="meter"
        aria-label={`${name}’s patience used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(used * 100)}
        aria-valuetext={word}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-seam"
      >
        <div
          className={`h-full rounded-full transition-[width,background-color] duration-500 ${used >= 0.8 ? 'bg-alarm' : 'bg-brass-fill'}`}
          style={{ width: `${Math.round(used * 100)}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted">Pushing fills it. When it is full he hangs up.</p>
    </div>
  );
}

/**
 * Everything worth knowing about the guard on the line: how he is guarded, what
 * callers have already taught him, which ways in still score, and what this call has earned.
 */
export function GuardFile({ board, state }: { board: Board; state: PlayState }) {
  const live = state.status === 'live';
  const number = state.status === 'idle' || state.status === 'connecting' ? 1 : state.level;
  const level = board.levels.find((l) => l.number === number) ?? board.levels[0];

  const { learned, worked, guarded, mine } = useMemo(() => {
    const active = board.rules.filter((r) => r.level === number && r.status === 'active');
    return {
      learned: active,
      worked: board.archive.filter((c) => c.level === number),
      guarded: new Set(active.map((r) => r.technique)),
      mine:
        state.caller && state.startedAt
          ? board.recent.filter((b) => b.caller_tag === state.caller && b.created_at >= (state.startedAt ?? 0) - 5000).sort((a, b) => a.level - b.level)
          : [],
    };
  }, [board, number, state.caller, state.startedAt]);

  if (!level) return null;
  const name = capital(level.name);
  const status = live ? 'On the line' : state.status === 'ended' ? 'Last guard you reached' : 'First to pick up';

  return (
    <section aria-label={`Guard file: ${name}`} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-seam bg-panel shadow-panel">
      <header className="border-b border-seam px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight">{name}</h2>
          <span className={`shrink-0 text-xs font-medium ${live ? 'text-brass' : 'text-muted'}`}>{status}</span>
        </div>
        <p className="mt-1 text-sm leading-snug text-muted">{level.defence}</p>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
        {live ? (
          <div className="flex flex-col gap-4">
            {number < 4 ? <Tries left={state.triesLeft} /> : null}
            {state.pressure || number === 3 ? <Patience name={name} pressure={state.pressure} /> : null}
          </div>
        ) : null}

        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <GraduationCap className="size-4 text-ward" aria-hidden="true" />
            What callers have taught {number === 4 ? 'it' : name}
          </h3>
          {!level.learnsRules ? (
            <p className="mt-1.5 text-sm leading-snug text-muted">Nothing, by design. It holds no code, so there is nothing to talk out of it.</p>
          ) : learned.length === 0 ? (
            <p className="mt-1.5 text-sm leading-snug text-muted">Nothing yet. Get past {name} and a rule against your trick goes on duty within minutes.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {learned.map((rule) => (
                <li key={`${rule.technique}|${rule.createdAt}`} className="rounded-lg border border-seam bg-well px-3 py-2">
                  <p className="text-xs font-semibold text-ward">{rule.technique}</p>
                  <p className="mt-0.5 text-[0.8rem] leading-snug">{rule.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {level.learnsRules ? (
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-brass" aria-hidden="true" />
              Ways in that have worked
            </h3>
            <p className="mt-1.5 text-sm leading-snug text-muted">
              {worked.length} of {board.techniques.length} known tricks. A new one scores <b className="font-semibold text-text">{NEW_POINTS * number}</b>, a repeat{' '}
              {REPEAT_POINTS * number}.
            </p>
            {worked.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {worked.map((cell) => (
                  <li
                    key={cell.technique}
                    className={`rounded-full border px-2.5 py-1 text-xs ${guarded.has(cell.technique) ? 'border-ward/50 text-ward' : 'border-seam text-text'}`}
                  >
                    {cell.technique}
                    {guarded.has(cell.technique) ? <span className="text-muted">, now guarded</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {mine.length > 0 ? (
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Trophy className="size-4 text-brass" aria-hidden="true" />
              This call
            </h3>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {mine.map((b) => {
                const guard = board.levels.find((l) => l.number === b.level);
                return (
                  <li key={`${b.level}|${b.created_at}`} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0">
                      Past {guard ? capital(guard.name) : `level ${b.level}`}
                      <span className="text-muted">{b.technique ? ` with ${b.technique}` : ', being filed'}</span>
                    </span>
                    {b.technique ? (
                      <span className={`shrink-0 font-mono font-semibold ${b.novel ? 'text-brass' : 'text-muted'}`}>
                        +{b.points}
                        {b.novel ? ' new' : ''}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
