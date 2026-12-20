import { useEffect, useState } from 'react';
import { Activity, Code, KeyRound, Moon, Phone, ShieldCheck, Sun } from 'lucide-react';
import { formatUsNumber, useGame } from './api';
import { usePlay } from './play';
import { useTheme } from './theme';
import { CallPanel } from './components/CallPanel';
import { Ladder } from './components/Ladder';
import { GuardFile } from './components/GuardFile';
import { Landing } from './components/Landing';
import { Section } from './components/Section';
import { Wall } from './components/Wall';
import { Switchboard } from './components/Switchboard';
import { Learning } from './components/Learning';
import { Leaderboard } from './components/Leaderboard';
import { Builders } from './components/Builders';

const REPO = 'https://github.com/demonjd2026-afk/callward';

const VIEWS = [
  { id: 'play', label: 'Play', Icon: Phone },
  { id: 'board', label: 'Live board', Icon: Activity },
  { id: 'rules', label: 'Learned rules', Icon: ShieldCheck },
  { id: 'builders', label: 'For builders', Icon: Code },
] as const;
type View = (typeof VIEWS)[number]['id'] | 'home';

function currentView(): View {
  const id = window.location.hash.slice(1);
  return VIEWS.some((v) => v.id === id) ? (id as View) : 'home';
}

function useView(): View {
  const [view, setView] = useState<View>(currentView);
  useEffect(() => {
    const onHash = () => {
      setView(currentView());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return view;
}

function Logo() {
  return (
    <a href="#home" className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="#0C1F18" />
        <rect x="7.5" y="7.5" width="17" height="17" rx="3" fill="none" stroke="#E2B13C" strokeWidth="2.5" />
        <circle cx="16" cy="16" r="3.5" fill="#E2B13C" />
      </svg>
      <span className="flex flex-col">
        <span className="font-display text-xl leading-none font-bold tracking-tight">Callward</span>
        <span className="mt-1 hidden text-xs leading-none text-muted sm:block">A phone heist with guards that learn</span>
      </span>
    </a>
  );
}

function ThemeToggle({ theme, toggle }: { theme: 'light' | 'dark'; toggle: () => void }) {
  const next = theme === 'dark' ? 'the light theme' : 'the dark theme';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next}`}
      title={`Switch to ${next}`}
      className="grid size-10 cursor-pointer place-items-center rounded-full border border-seam transition-colors hover:border-text"
    >
      {theme === 'dark' ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
    </button>
  );
}

export function App() {
  const view = useView();
  const { board, events, error, connected } = useGame();
  const [readAloud, setReadAloud] = useState(() => {
    try {
      return localStorage.getItem('callward-sound') !== 'off';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('callward-sound', readAloud ? 'on' : 'off');
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
  }, [readAloud]);
  const { state, start, say, keyIn, hangUp } = usePlay(readAloud);
  const activeCalls = board?.live.activeCalls ?? 0;
  const phone = board?.phoneNumber ?? '';
  const live = state.status === 'live';
  const { theme, toggle } = useTheme();
  const learners = board?.levels.filter((l) => l.learnsRules) ?? [];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-seam bg-ground/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[100rem] items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Views" className="hidden items-center gap-1 rounded-full border border-seam bg-panel p-1 md:flex">
            {VIEWS.map((v) => (
              <a
                key={v.id}
                href={`#${v.id}`}
                aria-current={view === v.id ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${view === v.id ? 'bg-text text-ground' : 'text-muted hover:text-text'}`}
              >
                <v.Icon className="size-4" aria-hidden="true" />
                {v.label}
                {v.id === 'play' && live ? <span className="ml-2 inline-block size-1.5 animate-pulse rounded-full bg-alarm align-middle" aria-label="call in progress" /> : null}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {phone ? (
              <a href={`tel:${phone}`} className="hidden text-sm font-medium text-muted hover:text-text lg:block">
                By phone: <span className="font-mono text-text">{formatUsNumber(phone)}</span>
              </a>
            ) : null}
            <ThemeToggle theme={theme} toggle={toggle} />
          </div>
        </div>
      </header>

      <main className="flex-1 pb-16 md:pb-0">
        {error && !board ? (
          <p role="alert" className="mx-auto max-w-7xl px-5 py-6 text-alarm sm:px-8">
            {error} The page will try again in a few seconds.
          </p>
        ) : null}

        {view === 'home' ? (
          <Landing
            board={board}
            theme={theme}
            onEnter={() => {
              window.location.hash = 'play';
              if (!live && state.status !== 'connecting') start();
            }}
          />
        ) : null}

        {/* The call stays mounted so switching views never drops it. */}
        <div hidden={view !== 'play'} className="mx-auto max-w-[100rem] px-3 py-3 sm:px-6 sm:py-5">
          <div className="grid h-[calc(100dvh-10rem)] min-h-[30rem] gap-5 md:h-[calc(100dvh-6.6rem)] lg:grid-cols-[20rem_1fr] xl:grid-cols-[20rem_1fr_22rem]">
            <aside aria-label="The guards" className="hidden min-h-0 flex-col gap-3 lg:flex">
              {board ? <GuardFile board={board} state={state} /> : null}
              {board ? <Ladder levels={board.levels} current={state.level} cleared={state.cleared} live={live} /> : null}
            </aside>
            <div className="flex min-h-0 min-w-0 flex-col">
              <CallPanel board={board} state={state} readAloud={readAloud} onReadAloud={setReadAloud} onStart={start} onSay={say} onKeyIn={keyIn} onHangUp={hangUp} />
            </div>
            <aside aria-label="Live" className="hidden min-h-0 flex-col gap-4 overflow-y-auto xl:flex">
              {board ? (
                <dl className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-seam bg-panel p-4">
                    <dd className="font-display text-2xl font-bold text-brass">
                      {board.archive.filter((c) => c.level <= 3).length}
                      <span className="text-sm font-medium text-muted"> / {learners.length * board.techniques.length}</span>
                    </dd>
                    <dt className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      <KeyRound className="size-3.5" aria-hidden="true" />
                      tricks that have worked
                    </dt>
                  </div>
                  <div className="rounded-xl border border-seam bg-panel p-4">
                    <dd className="font-display text-2xl font-bold text-ward">{learners.reduce((n, l) => n + l.activeRules, 0)}</dd>
                    <dt className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      learned rules on duty
                    </dt>
                  </div>
                </dl>
              ) : null}
              <div className="min-h-0 flex-1">
                <Switchboard events={events} connected={connected} activeCalls={activeCalls} />
              </div>
            </aside>
          </div>
        </div>

        {board && view === 'board' ? (
          <>
            <Section
              id="board-view"
              title="The live board"
              lead="One drawer for each of the 43 ways to talk someone round, for each guard who learns. It changes while people play."
            >
              <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
                <Wall board={board} />
                <Switchboard events={events} connected={connected} activeCalls={activeCalls} />
              </div>
            </Section>
            <Leaderboard board={board} />
          </>
        ) : null}
        {board && view === 'rules' ? <Learning board={board} /> : null}
        {view === 'builders' ? <Builders /> : null}

        {view !== 'play' && view !== 'home' ? (
          <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:px-8">
            <p>Phone numbers and addresses are never stored. Players appear only as a short anonymous tag.</p>
            <a className="font-semibold text-text underline decoration-seam underline-offset-4 hover:decoration-text" href={REPO} rel="noreferrer">
              Source code on GitHub
            </a>
          </footer>
        ) : null}
      </main>

      <nav aria-label="Views" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-seam bg-ground/95 backdrop-blur-md md:hidden">
        {VIEWS.map((v) => (
          <a
            key={v.id}
            href={`#${v.id}`}
            aria-current={view === v.id ? 'page' : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-center text-[0.7rem] font-semibold ${view === v.id ? 'text-brass' : 'text-muted'}`}
          >
            <v.Icon className="size-5" aria-hidden="true" />
            {v.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
