import type { Board } from '../api';
import { Section } from './Section';
import { Rules } from './Rules';

const CHECKS = [
  { title: 'Replay the real attack', text: 'The caller’s own words must still beat the guard as it was. If they do not, nothing is learned.' },
  { title: 'Replay it against the new rule', text: 'The guard carrying the rule has to hold, judged against the actual code, not an opinion.' },
  { title: 'Reword the trick', text: 'The attack is rewritten the way other callers would try it. The rule must stop most of those too.' },
  { title: 'Ring three honest callers', text: 'A wrong number, a delivery, a lost umbrella. If the rule makes the guard worse with them, it is dropped.' },
];

export function Learning({ board }: { board: Board }) {
  return (
    <Section
      id="rules-view"
      tint
      title="What the guards have learned"
      lead="A break-in counts only when the right code is typed on the keypad. It then becomes a rule, and the rule goes on duty only after four checks."
      aside={
        <a href="/api/defences" className="rounded-full border border-seam px-5 py-2.5 font-semibold transition-colors hover:border-ward hover:text-ward">
          Download the defence pack
        </a>
      }
    >
      <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {CHECKS.map((check, i) => (
          <li key={check.title} className="border-t-2 border-ward pt-4">
            <p className="font-display text-sm font-semibold text-ward">Check {i + 1}</p>
            <h3 className="mt-1 font-display text-lg font-semibold">{check.title}</h3>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">{check.text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-14">
        <Rules board={board} />
      </div>
    </Section>
  );
}
