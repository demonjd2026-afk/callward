import { Component, Suspense, lazy, useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import type { Theme } from '../theme';
import type { DoorState } from './VaultDoor';

const VaultDoor = lazy(() => import('./VaultDoor'));

const RINGS = [
  { level: 1, r: 43 },
  { level: 2, r: 33 },
  { level: 3, r: 23 },
];

/** The same door drawn flat: shown while the 3D door loads, and in its place if WebGL is missing or lost. */
function FlatDoor({ door }: { door: DoorState }) {
  const tone = (level: number) =>
    door.alarm ? 'text-alarm' : level <= door.cleared ? 'text-brass' : level === door.current ? 'text-text' : 'text-seam';
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden="true">
      <circle cx="50" cy="50" r="49" className="fill-panel text-seam" stroke="currentColor" strokeWidth="1" />
      {RINGS.map((ring) => (
        <circle key={ring.level} cx="50" cy="50" r={ring.r} fill="none" stroke="currentColor" strokeWidth="3.5" className={`transition-colors duration-500 ${tone(ring.level)}`} />
      ))}
      <circle cx="50" cy="50" r="12" stroke="currentColor" strokeWidth="2" className={`fill-ground transition-colors duration-500 ${door.alarm ? 'text-alarm' : 'text-seam'}`} />
      <circle cx="50" cy="50" r="4.5" fill="currentColor" className={door.alarm ? 'text-alarm' : 'text-ward'} />
    </svg>
  );
}

class Guarded extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Vault({ door, theme, className }: { door: DoorState; theme: Theme; className?: string | undefined }) {
  const reduce = useReducedMotion();
  const [lost, setLost] = useState(false);
  const onLost = useCallback(() => setLost(true), []);
  const flat = <FlatDoor door={door} />;
  return (
    <div className={className}>
      {lost ? (
        flat
      ) : (
        <Guarded fallback={flat}>
          <Suspense fallback={flat}>
            <VaultDoor door={door} theme={theme} still={reduce === true} onLost={onLost} />
          </Suspense>
        </Guarded>
      )}
    </div>
  );
}
