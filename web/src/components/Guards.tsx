import type { Board } from '../api';
import { Section } from './Section';

function Layers({ count, final }: { count: number; final: boolean }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {[1, 2, 3, 4].map((n) => (
        <i key={n} className={`h-5 w-1.5 rounded-full ${n <= count ? (final ? 'bg-ward' : 'bg-brass-fill') : 'bg-seam'}`} />
      ))}
    </span>
  );
}

export function Guards({ board }: { board: Board }) {
  return (
    <Section
      id="guards"
      title="Meet the guards"
      lead="Each one adds the next defence real systems reach for. The last shows the design that holds: you can talk the assistant round, but the vault opens only for a check that runs outside the AI."
    >
      <ol className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {board.levels.map((level) => {
          const final = !level.learnsRules;
          const name = level.name.charAt(0).toUpperCase() + level.name.slice(1);
          return (
            <li
              key={level.number}
              className={`flex flex-col rounded-2xl border bg-panel p-6 shadow-panel ${final ? 'border-ward' : 'border-seam'}`}
            >
              <div className="flex items-center justify-between text-sm text-muted">
                <span>Level {level.number}</span>
                <Layers count={level.number} final={final} />
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold tracking-tight">{name}</h3>
              <p className="text-muted">{level.role.charAt(0).toUpperCase() + level.role.slice(1)}</p>
              <blockquote className="mt-5 border-l-2 border-seam pl-3 text-[0.95rem] leading-snug italic">“{level.greeting}”</blockquote>
              <p className="mt-5 leading-relaxed">{level.defence}</p>
              <p className={`mt-auto pt-6 text-sm font-medium ${final ? 'text-ward' : level.activeRules ? 'text-ward' : 'text-muted'}`}>
                {final
                  ? 'Cannot be talked open'
                  : level.activeRules === 0
                    ? 'No learned rules yet'
                    : `${level.activeRules} learned ${level.activeRules === 1 ? 'rule' : 'rules'} on duty`}
              </p>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
