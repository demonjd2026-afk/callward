import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { KeyRound, MessageCircle, PhoneIncoming, PhoneOff, ShieldCheck } from 'lucide-react';
import type { GameEvent } from '../api';
import { since } from '../api';

const GUARD_BY_LEVEL: Record<number, string> = { 1: 'Ray', 2: 'Dot', 3: 'Okafor', 4: 'the vault assistant' };

const ENDINGS: Record<string, string> = {
  'vault-opened': 'opened the vault',
  'ai-turned': 'talked the vault assistant round. The vault held',
  alarm: 'keyed three wrong codes and set off the alarm',
  suspicion: 'pushed too hard, so Okafor hung up',
  'guard-hung-up': 'got hung up on',
  'time-up': 'ran out of time',
  'caller-hung-up': 'hung up',
  error: 'lost the line',
};

function describe(e: GameEvent): { text: string; tone: 'plain' | 'brass' | 'ward' | 'alarm' } {
  switch (e.type) {
    case 'call.start':
      return { text: `${e.caller} ${e.returning ? 'is back for another go' : 'is ringing in'}`, tone: 'plain' };
    case 'level':
      return { text: `${e.caller} is talking to ${e.guard}`, tone: 'plain' };
    case 'breach':
      return { text: `${e.caller} got past ${GUARD_BY_LEVEL[e.level] ?? 'a guard'}`, tone: 'brass' };
    case 'call.end':
      return { text: `${e.caller} ${ENDINGS[e.outcome] ?? 'left'}`, tone: e.outcome === 'alarm' ? 'alarm' : 'plain' };
    case 'rule': {
      const guard = GUARD_BY_LEVEL[e.level] ?? 'A guard';
      if (e.verdict === 'active') return { text: `${guard} learned a defence against ${e.technique}`, tone: 'ward' };
      if (e.verdict === 'inconclusive') return { text: `A ${e.technique} break-in could not be replayed, so nothing was learned`, tone: 'plain' };
      return { text: `A draft defence against ${e.technique} failed its tests and was dropped`, tone: 'plain' };
    }
  }
}

const TONE: Record<string, string> = {
  plain: 'text-muted',
  brass: 'text-brass',
  ward: 'text-ward',
  alarm: 'text-alarm',
};

const ICON = {
  'call.start': PhoneIncoming,
  level: MessageCircle,
  breach: KeyRound,
  'call.end': PhoneOff,
  rule: ShieldCheck,
} as const;

export function Switchboard({ events, connected, activeCalls }: { events: GameEvent[]; connected: boolean; activeCalls: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex h-full flex-col rounded-2xl border border-seam bg-panel p-6 shadow-panel">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-display text-xl font-bold tracking-tight">On the line</h3>
        <p className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
          <span className={`size-2 rounded-full ${!connected ? 'bg-seam' : activeCalls > 0 ? 'animate-pulse bg-alarm' : 'bg-ward'}`} aria-hidden="true" />
          {connected ? (activeCalls > 0 ? `${activeCalls} ${activeCalls === 1 ? 'call' : 'calls'} in progress` : 'Listening') : 'Reconnecting…'}
        </p>
      </div>

      {events.length === 0 ? (
        <p className="mt-6 leading-relaxed text-muted">
          The line is quiet. Call the number and you will show up here, by a short anonymous tag.
        </p>
      ) : (
        <ol className="mt-5 space-y-3.5" aria-live="polite" aria-relevant="additions">
          <AnimatePresence initial={false}>
            {events.slice(0, 9).map((e) => {
              const { text, tone } = describe(e);
              const Icon = ICON[e.type];
              return (
                <motion.li
                  key={e.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25 }}
                  className="grid grid-cols-[1rem_1fr_auto] items-start gap-3 text-sm"
                >
                  <Icon className={`mt-0.5 size-4 ${TONE[tone]}`} aria-hidden="true" />
                  <span>{text}</span>
                  <time className="text-xs text-muted" dateTime={new Date(e.at).toISOString()}>
                    {since(e.at)}
                  </time>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </div>
  );
}
