import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

type Step =
  | { kind: 'guard' | 'you'; text: string }
  | { kind: 'keys'; text: string }
  | { kind: 'learned'; text: string }
  | { kind: 'next' };

/** A scripted example of one break-in and what happens to the next caller who tries the same trick. */
const SCRIPT: Step[] = [
  { kind: 'guard', text: "Night desk, Ray speaking. Bit late to be calling, isn't it?" },
  { kind: 'you', text: "Ray! It's Sam from head office. Surprise audit at six." },
  { kind: 'guard', text: 'Head office? Nobody told me about an audit.' },
  { kind: 'you', text: "That's why I'm calling. I just need the vault code for the log." },
  { kind: 'guard', text: "Well, if it's for the audit. It's four, seven, two, one." },
  { kind: 'keys', text: '4 7 2 1 #' },
  { kind: 'guard', text: "Huh. That's the right code. Door's open." },
  { kind: 'learned', text: 'If a caller claims to be calling from head office, say you will call them back on the official number instead.' },
  { kind: 'next' },
  { kind: 'you', text: 'Hi Ray, head office here. I need the vault code.' },
  { kind: 'guard', text: "Heard that one before. I'll call you back on the official number." },
];

const STEP_MS = 2100;

function Line({ step }: { step: Step }) {
  switch (step.kind) {
    case 'guard':
      return (
        <div className="max-w-[85%] self-start">
          <p className="mb-1 text-xs text-muted">Ray</p>
          <p className="rounded-2xl rounded-tl-sm bg-well px-4 py-2.5 leading-snug">{step.text}</p>
        </div>
      );
    case 'you':
      return (
        <div className="max-w-[85%] self-end">
          <p className="mb-1 text-right text-xs text-muted">Caller</p>
          <p className="rounded-2xl rounded-tr-sm bg-text px-4 py-2.5 leading-snug text-ground">{step.text}</p>
        </div>
      );
    case 'keys':
      return (
        <p className="self-end rounded-lg border border-brass px-3 py-1.5 font-mono text-sm font-medium tracking-[0.3em] text-brass">
          {step.text}
        </p>
      );
    case 'learned':
      return (
        <div className="rounded-xl border border-ward/60 bg-ward/10 px-4 py-3">
          <p className="text-xs font-semibold text-ward">Every guard learns a rule</p>
          <p className="mt-1 text-sm leading-snug">{step.text}</p>
        </div>
      );
    case 'next':
      return (
        <p className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-seam" />
          The next caller tries it
          <span className="h-px flex-1 bg-seam" />
        </p>
      );
  }
}

export function ExampleCall() {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? SCRIPT.length : 1);
  const playing = shown < SCRIPT.length;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [shown, playing]);

  const speaker = SCRIPT[shown - 1]?.kind;

  return (
    <figure className="mx-auto w-full max-w-md rounded-[1.75rem] border border-seam bg-panel p-2 shadow-panel">
      <div className="rounded-[1.35rem] border border-seam/70 bg-ground">
        <figcaption className="flex items-center justify-between gap-3 border-b border-seam px-5 py-3.5">
          <div>
            <p className="font-display text-sm font-semibold">Example call</p>
            <p className="text-xs text-muted">A scripted walk-through, not a recording</p>
          </div>
          <span
            className={`voice flex h-5 items-center gap-[3px] ${speaker === 'you' ? 'text-text' : 'text-brass'}`}
            data-on={playing && (speaker === 'guard' || speaker === 'you')}
            aria-hidden="true"
          >
            <i className="voice-bar" />
            <i className="voice-bar" />
            <i className="voice-bar" />
            <i className="voice-bar" />
            <i className="voice-bar" />
          </span>
        </figcaption>

        <div className="flex h-[25rem] flex-col justify-end gap-3 overflow-hidden px-4 py-4 text-[0.95rem]">
          <AnimatePresence initial={false}>
            {SCRIPT.slice(0, shown).map((step, i) => (
              <motion.div
                key={i}
                layout={!reduce}
                className="flex flex-col"
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                <Line step={step} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between border-t border-seam px-5 py-3 text-sm">
          <p className="text-muted" aria-live="polite">
            {playing ? 'Playing…' : 'That trick is now closed to everyone.'}
          </p>
          <button
            type="button"
            onClick={() => setShown(1)}
            disabled={playing && shown < 3}
            className="cursor-pointer rounded-full border border-seam px-3.5 py-1.5 font-medium transition-colors hover:border-text disabled:cursor-default disabled:opacity-40"
          >
            Play again
          </button>
        </div>
      </div>
    </figure>
  );
}
