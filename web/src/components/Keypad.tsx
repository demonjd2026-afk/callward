import { useEffect, useState } from 'react';

const KEYS: [string, string][] = [
  ['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
  ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', 'clear'], ['0', ''], ['#', 'enter'],
];

/** The vault keypad: digits, * clears, # submits. Number keys work while it is open. */
export function Keypad({ length, triesLeft, onSubmit, onClose }: { length: number; triesLeft: number; onSubmit: (digits: string) => void; onClose: () => void }) {
  const [entry, setEntry] = useState('');

  const press = (key: string) => {
    if (key === '*') setEntry('');
    else if (key === '#') {
      if (entry) {
        onSubmit(entry);
        setEntry('');
      }
    } else setEntry((e) => (e.length < 12 ? e + key : e));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') setEntry((v) => v.slice(0, -1));
      else if (e.key === 'Enter' || e.key === '#') press('#');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div role="group" aria-label="Vault keypad" className="rounded-2xl border border-seam bg-panel p-4 shadow-panel">
      <div className="flex items-center justify-between gap-4">
        <output aria-label="Code entered" className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-well font-mono text-2xl font-semibold tracking-[0.35em] text-brass">
          {entry || <span className="text-base tracking-normal text-muted">{length}-digit code, then #</span>}
        </output>
        <p className="flex items-center gap-1.5 text-xs text-muted" title={`${triesLeft} of 3 tries left`}>
          <span className="sr-only">{triesLeft} of 3 tries left</span>
          {[1, 2, 3].map((n) => (
            <i key={n} aria-hidden="true" className={`size-2.5 rounded-full ${n <= triesLeft ? 'bg-ward' : 'bg-alarm'}`} />
          ))}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {KEYS.map(([key, sub]) => (
          <button
            key={key}
            type="button"
            onClick={() => press(key)}
            aria-label={key === '*' ? 'Clear' : key === '#' ? 'Enter the code' : key}
            className={`flex h-12 cursor-pointer flex-col items-center justify-center rounded-xl border font-mono text-lg font-semibold transition-colors active:scale-95 ${
              key === '#' ? 'border-brass bg-brass-fill text-on-brass' : 'border-seam bg-ground hover:border-text'
            }`}
          >
            {key}
            <span className="font-sans text-[0.6rem] font-medium tracking-wide opacity-70">{sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
