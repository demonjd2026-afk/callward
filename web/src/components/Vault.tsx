import { Component, Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import type { Theme } from '../theme';
import type { DoorState } from './VaultDoor';

const VaultDoor = lazy(() => import('./VaultDoor'));

/** If WebGL is missing or fails, the page simply goes without the door. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Vault({ door, theme, className }: { door: DoorState; theme: Theme; className?: string | undefined }) {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <Quiet>
        <Suspense fallback={null}>
          <VaultDoor door={door} theme={theme} still={reduce === true} />
        </Suspense>
      </Quiet>
    </div>
  );
}
