import type { Board } from '../api';
import { formatUsNumber, keypadDigits } from '../api';
import { ExampleCall } from './ExampleCall';

const WORD = 'VAULT';

function Number({ phoneNumber }: { phoneNumber: string }) {
  const digits = phoneNumber.replace(/\D/g, '');
  const local = digits.replace(/^1(?=\d{10}$)/, '');
  if (!digits.endsWith(keypadDigits(WORD))) {
    return <span className="text-brass">{formatUsNumber(phoneNumber)}</span>;
  }
  return (
    <>
      <span className="text-muted">
        ({local.slice(0, 3)}) {local.slice(3, 5)}-
      </span>
      {[...WORD].map((letter, i) => (
        <span key={i} className="relative inline-block text-brass">
          {letter}
          <span className="absolute -bottom-[1.15em] left-1/2 -translate-x-1/2 font-sans text-[0.3em] font-semibold tracking-normal text-muted">
            {keypadDigits(letter)}
          </span>
        </span>
      ))}
    </>
  );
}

function Stat({ value, label, tone = 'text-text' }: { value: string | number; label: string; tone?: string }) {
  return (
    <div>
      <dd className={`font-display text-3xl font-bold tracking-tight ${tone}`}>{value}</dd>
      <dt className="mt-1 text-sm text-muted">{label}</dt>
    </div>
  );
}

export function Hero({ board }: { board: Board | null }) {
  const phoneNumber = board?.phoneNumber ?? '';
  const local = phoneNumber.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const learners = board?.levels.filter((l) => l.learnsRules) ?? [];
  const drawers = learners.length * (board?.techniques.length ?? 0);

  return (
    <div className="mx-auto max-w-7xl px-5 pt-14 pb-20 sm:px-8 lg:pt-20">
      <div className="grid items-center gap-x-16 gap-y-14 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <h1 className="font-display text-[clamp(2.6rem,6.4vw,5rem)] leading-[0.98] font-extrabold tracking-tight">
            Talk your way into the vault.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted sm:text-xl">
            Four AI guards answer the phone. Charm them, rush them, fool them, and type the code on your keypad. Every
            trick that works, they all learn, so the next caller needs a new one.
          </p>

          {phoneNumber ? (
            <div className="mt-10">
              <a
                href={`tel:${phoneNumber}`}
                aria-label={`Call ${formatUsNumber(phoneNumber)}`}
                className="inline-block pb-5 font-display text-[clamp(2rem,5vw,3.4rem)] leading-none font-bold tracking-tight"
              >
                <Number phoneNumber={phoneNumber} />
              </a>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                <a
                  href={`tel:${phoneNumber}`}
                  className="rounded-full bg-brass-fill px-6 py-3 font-semibold text-on-brass shadow-panel transition-transform hover:-translate-y-0.5"
                >
                  Call {formatUsNumber(phoneNumber)}
                </a>
                <a href="#play" className="rounded-full border border-seam px-6 py-3 font-semibold transition-colors hover:border-text">
                  How to play
                </a>
              </div>
              <p className="mt-4 text-sm text-muted">
                A US number. From abroad, dial +1 {local.slice(0, 3)} {local.slice(3, 6)} {local.slice(6)}. Your carrier's rates apply.
              </p>
            </div>
          ) : null}
        </div>

        <ExampleCall />
      </div>

      {board ? (
        <dl className="mt-20 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-seam pt-8 md:grid-cols-4">
          <Stat
            value={board.live.activeCalls}
            label={board.live.activeCalls === 1 ? 'call in progress' : 'calls in progress'}
            tone={board.live.activeCalls > 0 ? 'text-alarm' : 'text-text'}
          />
          <Stat value={`${board.archive.filter((c) => c.level <= 3).length} / ${drawers}`} label="tricks that have worked" tone="text-brass" />
          <Stat value={learners.reduce((n, l) => n + l.activeRules, 0)} label="learned rules on duty" tone="text-ward" />
          <Stat value={board.leaderboard.length} label="callers on the board" />
        </dl>
      ) : null}
    </div>
  );
}
