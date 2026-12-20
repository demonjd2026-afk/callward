import { formatUsNumber, useGame } from './api';
import { useTheme } from './theme';
import { Hero } from './components/Hero';
import { HowToPlay } from './components/HowToPlay';
import { Guards } from './components/Guards';
import { Section } from './components/Section';
import { Wall } from './components/Wall';
import { Switchboard } from './components/Switchboard';
import { Learning } from './components/Learning';
import { Leaderboard } from './components/Leaderboard';
import { Builders } from './components/Builders';

const REPO = 'https://github.com/demonjd2026-afk/callward';

const LINKS = [
  { href: '#play', label: 'How to play' },
  { href: '#guards', label: 'Guards' },
  { href: '#live', label: 'Live board' },
  { href: '#learned', label: 'Learned rules' },
  { href: '#builders', label: 'For builders' },
];

function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="#0D1B2A" />
        <rect x="7.5" y="7.5" width="17" height="17" rx="3" fill="none" stroke="#E0B04A" strokeWidth="2.5" />
        <circle cx="16" cy="16" r="3.5" fill="#E0B04A" />
      </svg>
      <span className="font-display text-xl font-bold tracking-tight">Callward</span>
    </a>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const next = theme === 'dark' ? 'day shift (light theme)' : 'night shift (dark theme)';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next}`}
      title={`Switch to ${next}`}
      className="grid size-10 cursor-pointer place-items-center rounded-full border border-seam transition-colors hover:border-text"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        {theme === 'dark' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
          </>
        ) : (
          <path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2Z" strokeLinejoin="round" />
        )}
      </svg>
    </button>
  );
}

export function App() {
  const { board, events, error, connected } = useGame();
  const activeCalls = board?.live.activeCalls ?? 0;
  const phone = board?.phoneNumber ?? '';

  return (
    <div id="top">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-text focus:px-3 focus:py-2 focus:text-ground">
        Skip to the content
      </a>
      <header className="sticky top-0 z-40 border-b border-seam bg-ground/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Logo />
          <nav aria-label="Sections" className="hidden items-center gap-7 text-[0.95rem] text-muted lg:flex">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} className="transition-colors hover:text-text">
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            {phone ? (
              <a href={`tel:${phone}`} className="hidden rounded-full bg-text px-4 py-2 text-sm font-semibold text-ground sm:block">
                Call {formatUsNumber(phone)}
              </a>
            ) : null}
          </div>
        </div>
      </header>

      <main id="main">
        <Hero board={board} />

        {error && !board ? (
          <p role="alert" className="mx-auto max-w-7xl px-5 pb-20 text-alarm sm:px-8">
            {error} The page will try again in a few seconds.
          </p>
        ) : null}

        <HowToPlay />

        {board ? (
          <>
            <Guards board={board} />
            <Section
              id="live"
              tint
              title="The live board"
              lead="One drawer for each of the 43 ways to talk someone round, for each guard who learns. Watch it change while someone is on the phone."
            >
              <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
                <Wall board={board} />
                <Switchboard events={events} connected={connected} activeCalls={activeCalls} />
              </div>
            </Section>
            <Leaderboard board={board} />
            <Learning board={board} />
          </>
        ) : null}

        <Builders />
      </main>

      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-12 text-sm text-muted sm:px-8">
        <Logo />
        <p className="max-w-md">Phone numbers are never stored. Callers appear only as a short anonymous tag. Built on Twilio Conversation Relay.</p>
        <a className="font-semibold text-text underline decoration-seam underline-offset-4 hover:decoration-text" href={REPO} rel="noreferrer">
          Source code on GitHub
        </a>
      </footer>
    </div>
  );
}
