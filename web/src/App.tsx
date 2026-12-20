import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Activity, Code, KeyRound, Lock, Moon, Phone, Radio, ShieldCheck, Sun } from 'lucide-react';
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
      const apply = () => {
        setView(currentView());
        window.scrollTo({ top: 0 });
      };
      // Where the browser can, the page change is animated as one move rather than a jump.
      const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
      if (doc.startViewTransition) doc.startViewTransition(() => flushSync(apply));
      else apply();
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
        <rect width="32" height="32" rx="7" fill="#14121D" />
        <rect x="7.5" y="7.5" width="17" height="17" rx="3" fill="none" stroke="#F0B545" strokeWidth="2.5" />
        <circle cx="16" cy="16" r="3.5" fill="#F0B545" />
      </svg>
      <span className="flex flex-col">
        <span className="font-display text-xl leading-none font-bold tracking-tight">Callward</span>
        <span className="mt-1 hidden text-xs leading-none text-muted sm:block">A phone heist with guards that learn</span>
      </span>
    </a>
  );
}

/**
 * The view switch, built like a row of switchboard jacks: a brass plug slides to
 * the view you pick, the jack under it lights, and keys 1 to 4 do the same.
 */
function Tabs({ view, live }: { view: View; live: boolean }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || target?.closest('input, textarea, select, [contenteditable]')) return;
      const picked = VIEWS[Number(e.key) - 1];
      if (picked) window.location.hash = picked.id;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <nav aria-label="Views" className="box relative hidden items-stretch gap-1 rounded-full p-1 md:flex">
      {VIEWS.map((v, i) => {
        const on = view === v.id;
        return (
          <a
            key={v.id}
            href={`#${v.id}`}
            aria-current={on ? 'page' : undefined}
            aria-keyshortcuts={String(i + 1)}
            title={`${v.label} (press ${i + 1})`}
            className={`group relative flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-200 ${on ? 'text-on-brass' : 'text-muted hover:text-text'}`}
          >
            {on ? (
              <motion.span
                layoutId="plug"
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-brass-fill shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_6px_18px_-6px_var(--c-brass-fill)]"
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <v.Icon className="relative size-4" aria-hidden="true" />
            <span className="relative">{v.label}</span>
            {v.id === 'play' && live ? <span className={`relative size-1.5 animate-pulse rounded-full ${on ? 'bg-on-brass' : 'bg-alarm'}`} aria-label="call in progress" /> : null}
            <kbd
              aria-hidden="true"
              className={`relative hidden rounded border px-1 font-mono text-[0.65rem] leading-4 font-medium lg:block ${on ? 'border-on-brass/30 text-on-brass/70' : 'border-seam text-muted'}`}
            >
              {i + 1}
            </kbd>
          </a>
        );
      })}
    </nav>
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
      return localStorage.getItem('callward-sound') === 'on';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('callward-sound', readAloud ? 'on' : 'off');
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
  }, [readAloud]);
  const { state, start, startVoice, say, keyIn, hangUp, mute } = usePlay(readAloud);
  const activeCalls = board?.live.activeCalls ?? 0;
  const phone = board?.phoneNumber ?? '';
  const live = state.status === 'live';
  const { theme, toggle } = useTheme();
  const learners = board?.levels.filter((l) => l.learnsRules) ?? [];

  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      <header className="sticky top-0 z-40 bg-ground/75 backdrop-blur-xl">
        <div className="shell flex h-16 items-center justify-between gap-4">
          <Logo />
          <Tabs view={view} live={live} />
          <div className="flex items-center gap-2.5">
            <p
              className="hidden items-center gap-2 rounded-full border border-seam px-3 py-1.5 text-xs font-medium text-muted xl:flex"
              aria-live="polite"
              title="Calls in progress right now"
            >
              <Radio className={`size-3.5 ${activeCalls > 0 ? 'animate-pulse text-alarm' : connected ? 'text-ward' : ''}`} aria-hidden="true" />
              {activeCalls > 0 ? `${activeCalls} on the line` : connected ? 'Line open' : 'Reconnecting'}
            </p>
            {phone ? (
              <a
                href={`tel:${phone}`}
                className="hidden items-center gap-2 rounded-full border border-seam px-3 py-1.5 text-sm font-medium transition-colors hover:border-brass lg:flex"
              >
                <Phone className="size-3.5 text-brass" aria-hidden="true" />
                <span className="font-mono">{formatUsNumber(phone)}</span>
              </a>
            ) : null}
            <ThemeToggle theme={theme} toggle={toggle} />
          </div>
        </div>
        {/* A hairline that is brass under the logo and fades out along the bar. */}
        <div aria-hidden="true" className="h-px bg-gradient-to-r from-brass-fill/70 via-seam to-transparent" />
      </header>

      <main className="flex-1 [view-transition-name:page]">
        {error && !board ? (
          <p role="alert" className="shell py-6 text-alarm">
            {error} The page will try again in a few seconds.
          </p>
        ) : null}

        {view === 'home' ? (
          <Landing
            board={board}
            theme={theme}
            onEnter={() => {
              window.location.hash = 'play';
              if (live || state.status === 'connecting') return;
              if (board?.play.voice) void startVoice();
              else start();
            }}
          />
        ) : null}

        {/* The call stays mounted so switching views never drops it. */}
        <div hidden={view !== 'play'} className="shell py-3 sm:py-5">
          <div className="grid h-[calc(100dvh-10rem)] min-h-[30rem] gap-5 md:h-[calc(100dvh-9.1rem)] lg:grid-cols-[clamp(20rem,22vw,30rem)_1fr] xl:grid-cols-[clamp(20rem,22vw,30rem)_1fr_clamp(22rem,24vw,32rem)]">
            <aside aria-label="The guards" className="hidden min-h-0 flex-col gap-3 lg:flex">
              {board ? <GuardFile board={board} state={state} /> : null}
              {board ? <Ladder levels={board.levels} current={state.level} cleared={state.cleared} live={live} /> : null}
            </aside>
            <div className="flex min-h-0 min-w-0 flex-col">
              <CallPanel board={board} state={state} readAloud={readAloud} onReadAloud={setReadAloud} onStart={start} onStartVoice={() => void startVoice()} onMute={mute} onSay={say} onKeyIn={keyIn} onHangUp={hangUp} />
            </div>
            <aside aria-label="Live" className="hidden min-h-0 flex-col gap-4 overflow-y-auto xl:flex">
              {board ? (
                <dl className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl box p-4">
                    <dd className="font-display text-2xl font-bold text-brass">
                      {board.archive.filter((c) => c.level <= 3).length}
                      <span className="text-sm font-medium text-muted"> / {learners.length * board.techniques.length}</span>
                    </dd>
                    <dt className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      <KeyRound className="size-3.5" aria-hidden="true" />
                      tricks that have worked
                    </dt>
                  </div>
                  <div className="rounded-xl box p-4">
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

      </main>

      <footer className={`${view === 'play' || view === 'home' ? 'hidden md:block' : ''} bg-ground/75 backdrop-blur-xl`}>
        <div aria-hidden="true" className="h-px bg-gradient-to-r from-transparent via-seam to-brass-fill/70" />
        <div className="shell flex min-h-10 flex-wrap items-center justify-between gap-x-8 gap-y-2 py-2 text-xs text-muted">
          <p className="flex items-center gap-2">
            <span className="font-display text-sm font-bold text-text">Callward</span>
            Built on Twilio Conversation Relay for the Twilio Voice AI Hackathon
          </p>
          <p className="flex items-center gap-2">
            <Lock className="size-3.5" aria-hidden="true" />
            No phone numbers stored. Players appear only as a short anonymous tag.
          </p>
          <p className="flex items-center gap-4">
            <a className="font-semibold text-text hover:text-brass" href={REPO} rel="noreferrer">
              Source on GitHub
            </a>
            <span>MIT licence</span>
          </p>
        </div>
      </footer>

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
