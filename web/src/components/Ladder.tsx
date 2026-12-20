import { LockOpen, Vault } from 'lucide-react';
import type { Level } from '../api';

/** The building, vault at the top. Shows where the caller is; the guard file beside it has the detail. */
export function Ladder({ levels, current, cleared, live }: { levels: Level[]; current: number; cleared: number; live: boolean }) {
  return (
    <ol className="flex shrink-0 flex-col-reverse gap-2">
      {levels.map((level) => {
        const done = level.number <= cleared;
        const here = live && level.number === current;
        const name = level.name.charAt(0).toUpperCase() + level.name.slice(1);
        return (
          <li
            key={level.number}
            aria-current={here ? 'step' : undefined}
            className={`rounded-xl border px-3 py-2.5 transition-colors ${here ? 'border-brass bg-panel shadow-panel' : 'border-seam bg-panel/50'}`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full font-mono text-xs font-bold ${
                  done ? 'bg-brass-fill text-on-brass' : here ? 'border-2 border-brass text-brass' : 'border border-seam text-muted'
                }`}
              >
                {done ? <LockOpen className="size-3.5" aria-label="beaten" /> : level.number === 4 ? <Vault className="size-3.5" aria-label="the vault" /> : level.number}
              </span>
              <div className="min-w-0">
                <p className="truncate font-display font-semibold">{name}</p>
                <p className="text-xs text-muted">{here ? 'On the line with you' : done ? 'You got past' : level.number === 4 ? 'The vault' : 'Waiting upstairs'}</p>
              </div>
            </div>
            {level.learnsRules && level.activeRules > 0 ? (
              <p className="mt-1 pl-10 text-xs font-medium text-ward">
                +{level.activeRules} learned {level.activeRules === 1 ? 'rule' : 'rules'}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The same ladder as a compact row, for narrow screens. */
export function Steps({ levels, current, cleared, live }: { levels: Level[]; current: number; cleared: number; live: boolean }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Guards">
      {levels.map((level) => {
        const done = level.number <= cleared;
        const here = live && level.number === current;
        return (
          <li key={level.number} aria-current={here ? 'step' : undefined} className="flex items-center gap-1.5">
            <span
              title={level.name}
              className={`grid size-6 place-items-center rounded-full font-mono text-[0.65rem] font-bold ${
                done ? 'bg-brass-fill text-on-brass' : here ? 'border-2 border-brass text-brass' : 'border border-seam text-muted'
              }`}
            >
              {done ? <LockOpen className="size-3.5" aria-label="beaten" /> : level.number === 4 ? <Vault className="size-3.5" aria-label="the vault" /> : level.number}
            </span>
            {level.number < levels.length ? <i aria-hidden="true" className={`h-px w-3 ${done ? 'bg-brass-fill' : 'bg-seam'}`} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
