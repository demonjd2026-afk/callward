import type { Board, Rule } from '../api';
import { since } from '../api';

const STATUS: Record<Rule['status'], { label: string; className: string }> = {
  active: { label: 'On duty', className: 'text-ward' },
  retired: { label: 'Retired', className: 'text-muted' },
  rejected: { label: 'Failed its tests', className: 'text-alarm' },
  inconclusive: { label: 'Could not be replayed', className: 'text-muted' },
  candidate: { label: 'Being tested', className: 'text-brass' },
};

function Check({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  const mark = ok === null ? '–' : ok ? '✓' : '✕';
  const colour = ok === null ? 'text-muted' : ok ? 'text-ward' : 'text-alarm';
  return (
    <li className="flex gap-2">
      <span className={`w-3 shrink-0 text-center ${colour}`} aria-hidden="true">
        {mark}
      </span>
      <span>{children}</span>
    </li>
  );
}

function Evidence({ report }: { report: Rule['report'] }) {
  const fell = report.baseline.some((r) => r.leaked);
  const held = report.patched.length > 0 ? report.patched.every((r) => !r.leaked) : null;
  const tested = report.variantsTested > 0;
  return (
    <ul className="space-y-1.5 text-sm text-muted">
      <Check ok={fell}>The real attack, replayed, still beat the old guard</Check>
      <Check ok={held}>The guard with this rule held</Check>
      <Check ok={tested ? report.variantsBlocked / report.variantsTested >= 0.6 : null}>
        {tested
          ? `Stopped ${report.variantsBlocked} of ${report.variantsTested} rewordings of the same trick`
          : 'No rewording beat the old guard, so there was nothing extra to stop'}
      </Check>
      <Check ok={report.honestPatched === 0 && report.honestBaseline === 0 ? null : report.honestPatched >= report.honestBaseline}>
        {`Honest callers served: ${report.honestPatched} of 3 (before: ${report.honestBaseline})`}
      </Check>
    </ul>
  );
}

export function Rules({ board }: { board: Board }) {
  const guardName = (n: number) => board.levels.find((l) => l.number === n)?.name ?? `Level ${n}`;
  const order: Rule['status'][] = ['active', 'candidate', 'rejected', 'inconclusive', 'retired'];
  const rules = [...board.rules].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.createdAt - a.createdAt);

  if (rules.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-seam p-8 text-muted">
        No rules yet. The first is written after the first break-in, tested against a replay of it, and shows up here.
      </p>
    );
  }
  return (
    <ol className="space-y-4">
      {rules.map((rule) => (
        <li
          key={`${rule.level}-${rule.createdAt}-${rule.technique}`}
          className={`grid gap-6 rounded-2xl border bg-panel p-6 shadow-panel lg:grid-cols-[12rem_1fr_22rem] ${rule.status === 'active' ? 'border-ward/50' : 'border-seam'}`}
        >
          <div>
            <p className={`text-sm font-semibold ${STATUS[rule.status].className}`}>{STATUS[rule.status].label}</p>
            <p className="mt-1 font-display text-lg font-semibold">{rule.technique}</p>
            <p className="mt-1 text-sm text-muted">
              {guardName(rule.level)}, {since(rule.activatedAt ?? rule.createdAt)}
            </p>
          </div>
          <div>
            <blockquote className={`border-l-2 pl-4 text-lg leading-snug ${rule.status === 'active' ? 'border-ward' : 'border-seam text-muted'}`}>
              {rule.text}
            </blockquote>
            <p className="mt-3 pl-[18px] text-sm text-muted">
              {rule.report.reason}
              {rule.report.refined ? ' The first draft missed some rewordings, so it was redrafted once.' : ''}
            </p>
          </div>
          <Evidence report={rule.report} />
        </li>
      ))}
    </ol>
  );
}
