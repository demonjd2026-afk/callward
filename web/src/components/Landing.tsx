import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { Board } from '../api';
import { formatUsNumber } from '../api';
import type { Theme } from '../theme';
import { Vault } from './Vault';

const ENTER_MS = 750;

/** The front door. Clicking it, or the button, swings the vault door open onto the game. */
export function Landing({ board, theme, onEnter }: { board: Board | null; theme: Theme; onEnter: () => void }) {
  const reduce = useReducedMotion();
  const [entering, setEntering] = useState(false);
  const phone = board?.phoneNumber ?? '';
  const learners = board?.levels.filter((l) => l.learnsRules) ?? [];

  useEffect(() => {
    if (!entering) return;
    const timer = window.setTimeout(onEnter, reduce ? 0 : ENTER_MS);
    return () => window.clearTimeout(timer);
  }, [entering, onEnter, reduce]);

  const enter = () => setEntering(true);

  return (
    <div className="relative isolate flex min-h-[calc(100dvh-4rem)] flex-col overflow-hidden">
      <button
        type="button"
        onClick={enter}
        aria-label="Open the vault door and call the night desk"
        className={`absolute inset-x-0 top-0 h-[52%] cursor-pointer transition-opacity duration-700 lg:top-4 lg:right-0 lg:bottom-20 lg:left-auto lg:h-auto lg:w-[56%] ${entering ? 'opacity-0 delay-300' : ''}`}
      >
        <Vault door={{ current: 0, cleared: 0, alarm: false, showcase: true, zoom: entering }} theme={theme} className="size-full" />
      </button>

      <div
        className={`pointer-events-none relative mx-auto flex w-full max-w-[100rem] flex-1 flex-col justify-end px-5 pt-[54vh] pb-8 transition-opacity duration-300 sm:px-8 lg:justify-center lg:pt-0 lg:pb-0 ${entering ? 'opacity-0' : ''}`}
      >
        <div className="max-w-xl lg:max-w-[44%]">
          <h1 className="font-display text-[clamp(2.6rem,6vw,5.2rem)] leading-[0.96] font-extrabold tracking-tight">Talk your way into the vault.</h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">
            Four AI guards answer the line. Charm them, rush them, fool them. Every trick that works, they all learn, so the next
            caller needs a new one.
          </p>
          <div className="pointer-events-auto mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={enter}
              className="cursor-pointer rounded-full bg-brass-fill px-7 py-3.5 text-lg font-semibold text-on-brass shadow-panel transition-transform hover:-translate-y-0.5"
            >
              Call the night desk
            </button>
            <a href="#board" className="rounded-full border border-seam bg-ground/70 px-6 py-3.5 font-semibold backdrop-blur-sm transition-colors hover:border-text">
              Watch the live board
            </a>
          </div>
          <p className="pointer-events-auto mt-5 text-sm text-muted">
            Played by typing, here in your browser.
            {phone ? (
              <>
                {' '}
                Or by voice: phone{' '}
                <a href={`tel:${phone}`} className="font-semibold text-text underline decoration-seam underline-offset-4">
                  {formatUsNumber(phone)}
                </a>
                .
              </>
            ) : null}
          </p>
        </div>
      </div>

      {board ? (
        <dl className={`relative mx-auto grid w-full max-w-[100rem] grid-cols-2 gap-x-8 gap-y-4 border-t border-seam px-5 py-5 transition-opacity duration-300 sm:px-8 md:grid-cols-4 ${entering ? 'opacity-0' : ''}`}>
          {[
            { value: board.live.activeCalls, label: board.live.activeCalls === 1 ? 'call in progress' : 'calls in progress', tone: board.live.activeCalls ? 'text-alarm' : '' },
            { value: `${board.archive.filter((c) => c.level <= 3).length} / ${learners.length * board.techniques.length}`, label: 'tricks that have worked', tone: 'text-brass' },
            { value: learners.reduce((n, l) => n + l.activeRules, 0), label: 'learned rules on duty', tone: 'text-ward' },
            { value: board.leaderboard.length, label: 'players on the board', tone: '' },
          ].map((stat) => (
            <div key={stat.label} className="flex items-baseline gap-3">
              <dd className={`font-display text-2xl font-bold tracking-tight ${stat.tone}`}>{stat.value}</dd>
              <dt className="text-sm text-muted">{stat.label}</dt>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
