/**
 * Small portraits for the voices on the line, drawn for this game so each one
 * reads as who it is: a night guard in a peaked cap, a dispatcher with a headset,
 * a supervisor in a suit and tie, a machine, and the caller.
 *
 * Three tones only: the badge colour behind, ink for hair and clothes, and a
 * lighter ink for faces, so the portraits follow the theme.
 */
export type Who = 'ray' | 'dot' | 'okafor' | 'assistant' | 'you';

const FACE = 0.32;
const SHOULDERS = 'M5.5 32c0-6.4 4.6-9.8 10.5-9.8S26.5 25.6 26.5 32z';

function Ray() {
  return (
    <>
      <path d={SHOULDERS} />
      <circle cx="16" cy="15.2" r="5.3" opacity={FACE} />
      {/* peaked cap with a badge */}
      <path d="M9.6 11.6c0-4.6 2.9-7.4 6.4-7.4s6.4 2.8 6.4 7.4z" />
      <rect x="7.4" y="10.9" width="17.2" height="2.3" rx="1.15" />
      <circle cx="16" cy="7.9" r="1.35" fill="var(--badge)" />
      {/* collar and shoulder tabs */}
      <path d="M13.2 22.6 16 25.6l2.8-3z" fill="var(--badge)" />
      <rect x="7.6" y="25.2" width="3.4" height="1.5" rx=".75" fill="var(--badge)" />
      <rect x="21" y="25.2" width="3.4" height="1.5" rx=".75" fill="var(--badge)" />
    </>
  );
}

function Dot() {
  return (
    <>
      <path d={SHOULDERS} />
      {/* shoulder-length hair behind the face */}
      <path d="M9.4 22V13.4C9.4 8.6 12.3 5.6 16 5.6s6.6 3 6.6 7.8V22z" />
      <circle cx="16" cy="14.4" r="4.9" fill="var(--badge)" />
      <circle cx="16" cy="14.4" r="4.9" opacity={FACE} />
      {/* fringe */}
      <path d="M11 13.2c.4-3.4 2.4-5.2 5-5.2s4.6 1.8 5 5.2c-1.8-1.3-3.2-1.9-5-1.900s-3.2.6-5 1.900z" />
      {/* headset: band, ear cups and a microphone boom */}
      <path d="M8.3 14.600a7.7 7.7 0 0 1 15.4 0" fill="none" stroke="var(--badge)" strokeWidth="1.3" />
      <rect x="6.3" y="13.3" width="3" height="5.2" rx="1.4" />
      <rect x="22.7" y="13.3" width="3" height="5.2" rx="1.4" />
      <path d="M7.8 18.200c0 2.4 1.8 3.3 4.6 3.3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="13" cy="21.5" r="1.2" />
    </>
  );
}

function Okafor() {
  return (
    <>
      <path d={SHOULDERS} />
      <circle cx="16" cy="13.6" r="5.4" opacity={FACE} />
      {/* short hair, glasses, moustache */}
      <path d="M10.5 12.400c0-4 2.4-6.3 5.5-6.300s5.5 2.3 5.5 6.300c-1.3-1.7-3.3-2.5-5.5-2.500s-4.2.8-5.5 2.500z" />
      <rect x="11.3" y="12.6" width="3.9" height="2.7" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x="16.8" y="12.6" width="3.9" height="2.7" rx="1.1" fill="none" stroke="currentColor" strokeWidth="1" />
      <path d="M15.2 13.700h1.6" stroke="currentColor" strokeWidth="1" />
      <path d="M13.6 16.900c.8-.7 1.6-.9 2.4-.3.8-.6 1.6-.4 2.4.3-.8.5-1.6.6-2.4.2-.8.4-1.6.3-2.4-.2z" />
      {/* shirt and tie */}
      <path d="M12.4 22.5 16 27.500l3.6-5z" fill="var(--badge)" />
      <path d="M16 23.300l1.3 1.700L16 31l-1.3-6z" />
    </>
  );
}

function Assistant() {
  return (
    <>
      <path d="M8.5 32c0-4.3 3.2-6.7 7.5-6.700s7.5 2.4 7.5 6.700z" />
      <rect x="14" y="21.5" width="4" height="4.5" />
      {/* antenna, head, ears */}
      <path d="M16 9V5.4" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16" cy="4.4" r="1.7" />
      <rect x="7.5" y="8.8" width="17" height="13.4" rx="3.6" />
      <rect x="4.8" y="12.7" width="2" height="5.4" rx="1" />
      <rect x="25.2" y="12.7" width="2" height="5.4" rx="1" />
      {/* eyes and mouth */}
      <circle cx="12.3" cy="14.3" r="2.1" fill="var(--badge)" />
      <circle cx="19.7" cy="14.3" r="2.1" fill="var(--badge)" />
      <rect x="11.5" y="18.2" width="9" height="1.6" rx=".8" fill="var(--badge)" />
    </>
  );
}

function You() {
  return (
    <>
      <path d={SHOULDERS} />
      <circle cx="16" cy="13.4" r="5.6" />
    </>
  );
}

const DRAWINGS: Record<Who, () => React.JSX.Element> = { ray: Ray, dot: Dot, okafor: Okafor, assistant: Assistant, you: You };

export function whoIs(name: string): Who {
  const key = name.toLowerCase();
  if (key === 'ray' || key === 'dot' || key === 'okafor') return key;
  return 'assistant';
}

export function Portrait({ who, className = 'size-8' }: { who: Who; className?: string }) {
  const Drawing = DRAWINGS[who];
  const you = who === 'you';
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 overflow-hidden rounded-full ${you ? 'bg-text text-ground' : 'bg-brass-fill text-on-brass'} ${className}`}
      style={{ ['--badge' as string]: you ? 'var(--c-text)' : 'var(--c-brass-fill)' }}
    >
      <svg viewBox="0 0 32 32" className="size-full" fill="currentColor">
        <Drawing />
      </svg>
    </span>
  );
}
