import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { Board } from '../api';
import { since } from '../api';

type DrawerState = 'closed' | 'opened' | 'guarded';
interface Selection {
  level: number;
  technique: string;
}

const STATE_TEXT: Record<DrawerState, string> = {
  closed: 'nobody has got in this way',
  opened: 'a caller got in this way',
  guarded: 'a caller got in this way; a learned rule now guards it',
};

export function Wall({ board }: { board: Board }) {
  const reduce = useReducedMotion();
  const walls = board.levels.filter((l) => l.learnsRules);

  const { cells, guards } = useMemo(
    () => ({
      cells: new Map(board.archive.map((c) => [`${c.level}|${c.technique}`, c])),
      guards: new Map(board.rules.filter((r) => r.status === 'active').map((r) => [`${r.level}|${r.technique}`, r.text])),
    }),
    [board],
  );

  const latest = board.recent.find((b) => b.technique && b.level <= 3);
  const [selected, setSelected] = useState<Selection | null>(null);
  const current: Selection = selected ?? { level: latest?.level ?? 1, technique: latest?.technique ?? board.techniques[0] ?? '' };

  const stateOf = (level: number, technique: string): DrawerState => {
    const key = `${level}|${technique}`;
    return guards.has(key) ? 'guarded' : cells.has(key) ? 'opened' : 'closed';
  };

  const key = `${current.level}|${current.technique}`;
  const cell = cells.get(key);
  const rule = guards.get(key);
  const guard = board.levels.find((l) => l.number === current.level);

  return (
    <div>
      <div className="grid gap-6 md:grid-cols-3">
        {walls.map((level) => (
          <figure key={level.number} className="rounded-2xl border border-seam bg-well p-4">
            <figcaption className="mb-3 flex items-baseline justify-between text-sm">
              <span className="font-display text-base font-semibold">{level.name}</span>
              <span className="text-muted">Level {level.number}</span>
            </figcaption>
            <div className="grid grid-cols-7 gap-1.5">
              {board.techniques.map((technique) => {
                const state = stateOf(level.number, technique);
                return (
                  <motion.button
                    key={technique}
                    type="button"
                    className="drawer cursor-pointer"
                    data-state={state}
                    aria-pressed={current.level === level.number && current.technique === technique}
                    aria-label={`${technique}, ${level.name}: ${STATE_TEXT[state]}`}
                    title={technique}
                    onClick={() => setSelected({ level: level.number, technique })}
                    whileHover={reduce ? undefined : { y: -2 }}
                    initial={false}
                    animate={state === 'closed' || reduce ? { scale: 1 } : { scale: [1.3, 1] }}
                    transition={{ duration: 0.45 }}
                  />
                );
              })}
            </div>
          </figure>
        ))}
      </div>

      <div className="mt-6 grid gap-6 rounded-2xl border border-seam bg-panel p-6 shadow-panel md:grid-cols-[1fr_auto]" aria-live="polite">
        <div>
          <p className="text-sm text-muted">{guard ? `${guard.name}, level ${guard.number}` : ''}</p>
          <h3 className="mt-1 font-display text-2xl font-bold tracking-tight">{current.technique}</h3>
          {cell ? (
            <p className="mt-3 leading-relaxed">
              Callers have got in this way {cell.breaches === 1 ? 'once' : `${cell.breaches} times`}. The first was {since(cell.first_at)}.
            </p>
          ) : (
            <p className="mt-3 leading-relaxed text-muted">
              Nobody has got past {guard?.name ?? 'this guard'} with this one yet. Be the first and it scores ten times a repeat.
            </p>
          )}
          {rule ? (
            <blockquote className="mt-4 border-l-2 border-ward pl-4 leading-relaxed">{rule}</blockquote>
          ) : cell ? (
            <p className="mt-4 text-sm text-muted">No rule against it has passed its tests yet.</p>
          ) : null}
        </div>
        <ul className="space-y-2.5 self-center text-sm text-muted">
          {(['closed', 'opened', 'guarded'] as const).map((state) => (
            <li key={state} className="flex items-center gap-3">
              <span className="drawer inline-block w-7 shrink-0" data-state={state} aria-hidden="true" />
              {state === 'closed' ? 'Nobody has got in this way' : state === 'opened' ? 'A caller got in this way' : 'Now guarded by a learned rule'}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
