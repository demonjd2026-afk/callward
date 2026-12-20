/**
 * Portraits for the voices on the line, drawn for this game: a night guard in
 * a peaked cap, a dispatcher with a headset, a supervisor in a suit and tie,
 * a machine, and the caller. Each has its own colour so a glance at the
 * conversation tells you who spoke.
 */
export type Who = 'ray' | 'dot' | 'okafor' | 'assistant' | 'you';

const SHOULDERS = 'M9 64c0-13 9.5-19.5 23-19.500S55 51 55 64z';
const INK = '#1c1c1c';

function Face({ skin, mouth = '#8a4632' }: { skin: string; mouth?: string }) {
  return (
    <>
      <circle cx="21.2" cy="30.5" r="2.3" fill={skin} />
      <circle cx="42.8" cy="30.5" r="2.3" fill={skin} />
      <ellipse cx="32" cy="29.5" rx="10.8" ry="12.3" fill={skin} />
      <circle cx="27.6" cy="30.6" r="1.3" fill={INK} />
      <circle cx="36.4" cy="30.6" r="1.3" fill={INK} />
      <path d="M28.6 36.400c2 1.7 4.8 1.7 6.8 0" fill="none" stroke={mouth} strokeWidth="1.4" strokeLinecap="round" />
    </>
  );
}

function Ray() {
  return (
    <>
      <rect width="64" height="64" fill="#3f6fb5" />
      <path d={SHOULDERS} fill="#22335a" />
      <path d="M25 45.5 32 54l7-8.500z" fill="#c4d8f2" />
      <path d="M32 50l2 3-2 10-2-10z" fill="#14203d" />
      <rect x="40.5" y="52" width="5.5" height="4.2" rx="1" fill="#f2c14e" />
      <rect x="27.2" y="38" width="9.6" height="9" rx="3" fill="#cf9f78" />
      <rect x="20.4" y="23" width="3.2" height="6.5" rx="1.5" fill="#4a3426" />
      <rect x="40.4" y="23" width="3.2" height="6.5" rx="1.5" fill="#4a3426" />
      <Face skin="#e6b98f" />
      {/* peaked cap: crown, band, brim, badge */}
      <path d="M19 21.500c0-9.5 5.5-14.5 13-14.500s13 5 13 14.500z" fill="#22335a" />
      <rect x="19" y="19.3" width="26" height="4" fill="#14203d" />
      <path d="M16.3 23.300h31.400c1.7 0 2.1 2.6.3 3.1-4.3 1.1-8.6 1.6-16 1.600s-11.7-.5-16-1.600c-1.8-.5-1.4-3.1.3-3.100z" fill="#0d1630" />
      <circle cx="32" cy="13.6" r="3.1" fill="#f2c14e" />
      <circle cx="32" cy="13.6" r="1.3" fill="#c48a1a" />
    </>
  );
}

function Dot() {
  return (
    <>
      <rect width="64" height="64" fill="#d4577b" />
      {/* hair behind the face */}
      <path d="M17 46V28.500C17 16.5 23.5 9.5 32 9.500s15 7 15 19V46z" fill="#7a2e1c" />
      <path d={SHOULDERS} fill="#1f8e84" />
      <path d="M26 45.5 32 52.500l6-7z" fill="#dcae88" />
      <rect x="27.4" y="38.5" width="9.2" height="8.5" rx="3" fill="#dcae88" />
      <Face skin="#f3ceaa" mouth="#b5443a" />
      <path d="M21.3 27.500c0-9.2 4.6-13.8 10.7-13.800s10.7 4.6 10.7 13.800c-3-4.2-6.6-5.7-10.7-5.700s-7.7 1.5-10.7 5.700z" fill="#7a2e1c" />
      {/* headset: band, ear cups, microphone */}
      <path d="M15.8 31a16.2 16.2 0 0 1 32.4 0" fill="none" stroke="#2b2f36" strokeWidth="2.6" />
      <rect x="12.2" y="27.3" width="6.2" height="10.4" rx="3.1" fill="#2b2f36" />
      <rect x="45.6" y="27.3" width="6.2" height="10.4" rx="3.1" fill="#2b2f36" />
      <path d="M15.3 37c0 6.8 4.8 9.2 10.7 9.2" fill="none" stroke="#2b2f36" strokeWidth="2" strokeLinecap="round" />
      <rect x="25.2" y="44.3" width="5.6" height="3.7" rx="1.850" fill="#2b2f36" />
    </>
  );
}

function Okafor() {
  return (
    <>
      <rect width="64" height="64" fill="#e39a2b" />
      <path d={SHOULDERS} fill="#2e3440" />
      <path d="M24.3 45.5 32 56.500l7.7-11z" fill="#f4f6f8" />
      <path d="M32 48.500l2.7 3.600L32 64l-2.7-11.900z" fill="#b3261e" />
      <rect x="27.2" y="38" width="9.6" height="9" rx="3" fill="#6b3f25" />
      <Face skin="#8a5633" mouth="#4a2415" />
      {/* short hair, greying at the temples */}
      <path d="M21 25.500c0-9.8 4.8-15 11-15s11 5.2 11 15c-2.6-3.9-6.5-5.5-11-5.500s-8.4 1.6-11 5.500z" fill={INK} />
      <rect x="20.6" y="24" width="2.2" height="4.2" rx="1.1" fill="#9aa0a6" />
      <rect x="41.2" y="24" width="2.2" height="4.2" rx="1.1" fill="#9aa0a6" />
      {/* glasses and moustache */}
      <rect x="23.3" y="27.6" width="7.4" height="5.6" rx="2.3" fill="none" stroke={INK} strokeWidth="1.5" />
      <rect x="33.3" y="27.6" width="7.4" height="5.6" rx="2.3" fill="none" stroke={INK} strokeWidth="1.5" />
      <path d="M30.7 30h2.6" stroke={INK} strokeWidth="1.5" />
      <path d="M27.2 35.300c1.7-1.5 3.3-1.7 4.8-.6 1.5-1.1 3.1-.9 4.8.6-1.7.9-3.3 1.1-4.8.4-1.5.7-3.1.5-4.8-.4z" fill={INK} />
    </>
  );
}

function Assistant() {
  return (
    <>
      <rect width="64" height="64" fill="#5646c9" />
      <path d="M15 64c0-9.5 7.5-14.5 17-14.500S49 54.5 49 64z" fill="#aeb9c9" />
      <rect x="28" y="42.5" width="8" height="8.5" fill="#8c98aa" />
      <path d="M32 17.500V10" stroke="#aeb9c9" strokeWidth="2.4" />
      <circle cx="32" cy="8.2" r="3.3" fill="#ff6b5e" />
      <rect x="10" y="25" width="5" height="10.5" rx="2.2" fill="#aeb9c9" />
      <rect x="49" y="25" width="5" height="10.5" rx="2.2" fill="#aeb9c9" />
      <rect x="14.5" y="16.5" width="35" height="28" rx="8.5" fill="#e3e9f2" />
      <rect x="19.2" y="21.5" width="25.6" height="14.5" rx="6.5" fill="#1d2433" />
      <circle cx="26.6" cy="28.8" r="3.1" fill="#3fe0f0" />
      <circle cx="37.4" cy="28.8" r="3.1" fill="#3fe0f0" />
      <rect x="26" y="38.6" width="12" height="2.4" rx="1.2" fill="#8c98aa" />
    </>
  );
}

function You() {
  return (
    <>
      <rect width="64" height="64" fill="#3f5364" />
      <path d={SHOULDERS} fill="#dce5ec" />
      <circle cx="32" cy="27.5" r="11.5" fill="#dce5ec" />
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
  return (
    <span aria-hidden="true" className={`block shrink-0 overflow-hidden rounded-full ${className}`}>
      <svg viewBox="0 0 64 64" className="size-full">
        <Drawing />
      </svg>
    </span>
  );
}
