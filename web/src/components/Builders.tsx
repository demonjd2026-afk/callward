import { useEffect, useState } from 'react';
import { Section } from './Section';

interface Pack {
  levels: { level: number; guard: string; promptBlock: string }[];
}

const USES = [
  {
    status: 'Live now',
    title: 'A defence pack you can take',
    text: 'Every rule on duty, with the evidence it passed, as JSON and as a block of text for your own agent’s prompt.',
  },
  {
    status: 'Live now',
    title: 'Pressure you can measure',
    text: 'Interruptions and leading questions are counted from call events in code, so they cannot be argued with.',
  },
  {
    status: 'Planned',
    title: 'Point the callers at your agent',
    text: 'The same loop, aimed at a voice agent you run: real attempts in, tested rules out. Not built yet.',
  },
];

export function Builders() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [copied, setCopied] = useState(false);
  const command = `curl ${window.location.origin}/api/defences`;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/defences')
      .then((res) => (res.ok ? (res.json() as Promise<Pack>) : null))
      .then((data) => {
        if (!cancelled) setPack(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const block = pack?.levels.find((l) => l.promptBlock)?.promptBlock;

  return (
    <Section
      id="builders-view"
      title="For people who build voice agents"
      lead="The game is the training ground. What comes out of it is the useful part: defences that real callers have already tried to beat."
    >
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <ul className="space-y-5">
          {USES.map((use) => (
            <li key={use.title} className="rounded-2xl border border-seam bg-panel p-6 shadow-panel">
              <p className={`text-sm font-semibold ${use.status === 'Planned' ? 'text-muted' : 'text-ward'}`}>{use.status}</p>
              <h3 className="mt-1 font-display text-xl font-semibold">{use.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{use.text}</p>
            </li>
          ))}
        </ul>

        <div className="self-start overflow-hidden rounded-2xl border border-seam bg-well shadow-panel">
          <div className="flex items-center justify-between gap-4 border-b border-seam px-5 py-3">
            <p className="text-sm text-muted">Fetch the rules on duty</p>
            <button
              type="button"
              onClick={() => void copy()}
              className="cursor-pointer rounded-full border border-seam px-3.5 py-1 text-sm font-medium transition-colors hover:border-text"
            >
              {copied ? 'Copied' : 'Copy command'}
            </button>
          </div>
          <pre className="overflow-x-auto px-5 py-4 font-mono text-sm leading-relaxed">
            <code>{command}</code>
          </pre>
          <div className="border-t border-seam px-5 py-4">
            <p className="text-sm text-muted">The prompt block it returns right now</p>
            <pre className="mt-3 font-mono text-sm leading-relaxed whitespace-pre-wrap">
              <code>{block ?? 'No rules on duty yet. This fills in after the first rule passes its checks.'}</code>
            </pre>
          </div>
        </div>
      </div>
    </Section>
  );
}
