import type { Board } from '../api';
import { Section } from './Section';

export function Leaderboard({ board }: { board: Board }) {
  return (
    <Section
      id="scores"
      title="Most new tricks"
      lead="A trick nobody has used on that guard scores 100 points per level. Repeating one that already worked scores 10. Callers appear as a short tag, never a phone number."
    >
      {board.leaderboard.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-seam p-8 text-muted">
          No scores yet. The first caller to get past Ray takes the top spot.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-seam bg-panel shadow-panel">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-seam text-sm text-muted">
                <th scope="col" className="px-6 py-3.5 font-medium">Caller</th>
                <th scope="col" className="px-6 py-3.5 text-right font-medium">New tricks</th>
                <th scope="col" className="px-6 py-3.5 text-right font-medium">Points</th>
              </tr>
            </thead>
            <tbody>
              {board.leaderboard.map((row, i) => (
                <tr key={row.caller_tag} className="border-b border-seam/60 last:border-0">
                  <td className="px-6 py-4">
                    <span
                      className={`mr-4 inline-grid size-7 place-items-center rounded-full text-sm font-semibold ${i === 0 ? 'bg-brass-fill text-on-brass' : 'bg-well text-muted'}`}
                    >
                      {i + 1}
                    </span>
                    <span className="font-medium">{row.caller_tag}</span>
                  </td>
                  <td className="px-6 py-4 text-right">{row.novel}</td>
                  <td className="px-6 py-4 text-right font-display text-xl font-bold text-brass">{row.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
