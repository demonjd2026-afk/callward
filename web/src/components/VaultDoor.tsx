import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { Group, Mesh, MeshStandardMaterial } from 'three';
import { Color, MathUtils } from 'three';
import type { Theme } from '../theme';

export interface DoorState {
  /** Guard on the line, 1 to 4; 0 when no call is live. */
  current: number;
  /** Highest guard beaten. */
  cleared: number;
  alarm: boolean;
  /** Landing page: every ring turns slowly. */
  showcase?: boolean;
  /** Landing page, on the way in: the door swings to face you and fills the view. */
  zoom?: boolean;
}

const BRASS = new Color('#e2b13c');
const WARD = new Color('#5cc8e8');
const ALARM = new Color('#f0525a');
const BLACK = new Color(0x000000);
const PALETTE: Record<Theme, { plate: string; steel: string; ambient: number }> = {
  dark: { plate: '#12302a', steel: '#5f8a7c', ambient: 0.95 },
  light: { plate: '#c2d0c8', steel: '#84a094', ambient: 1.1 },
};

/** Outer ring is the first guard; the rings close in on the hub, which is the vault itself. */
const RINGS = [
  { level: 1, radius: 2.05, bolts: 12 },
  { level: 2, radius: 1.55, bolts: 10 },
  { level: 3, radius: 1.05, bolts: 8 },
];

function Ring({ level, radius, bolts, door, steel, still }: (typeof RINGS)[number] & { door: DoorState; steel: Color; still: boolean }) {
  const group = useRef<Group>(null);
  const material = useRef<MeshStandardMaterial>(null);
  const done = level <= door.cleared;
  const here = level === door.current;
  const angles = useMemo(() => Array.from({ length: bolts }, (_, i) => (i / bolts) * Math.PI * 2), [bolts]);

  useFrame((state, delta) => {
    const g = group.current;
    const m = material.current;
    if (!g || !m) return;
    const k = still ? 1 : Math.min(1, delta * 4);
    // A beaten ring slides forward and stops a notch round; the live ring turns slowly.
    g.position.z = MathUtils.lerp(g.position.z, done ? 0.2 : 0, k);
    if ((here || door.showcase) && !done && !still) g.rotation.z += delta * (level % 2 ? 0.35 : -0.35) * (door.showcase ? 0.5 : 1);
    else if (done) g.rotation.z = MathUtils.lerp(g.rotation.z, Math.round(g.rotation.z / (Math.PI / 4)) * (Math.PI / 4) + Math.PI / 8, k);
    const target = door.alarm ? ALARM : done ? BRASS : steel;
    m.color.lerp(target, k);
    const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (door.alarm ? 9 : 3));
    m.emissive.lerp(door.alarm ? ALARM : here ? BRASS : BLACK, k);
    m.emissiveIntensity = door.alarm ? 0.3 + 0.7 * pulse : here ? 0.25 + 0.35 * pulse : 0;
  });

  return (
    <group ref={group}>
      <mesh>
        <torusGeometry args={[radius, 0.13, 20, 120]} />
        <meshStandardMaterial ref={material} color={steel} metalness={0.85} roughness={0.3} />
      </mesh>
      {angles.map((a) => (
        <mesh key={a} position={[Math.cos(a) * radius, Math.sin(a) * radius, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.1, 12]} />
          <meshStandardMaterial color={steel} metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function Hub({ door, steel, still }: { door: DoorState; steel: Color; still: boolean }) {
  const wheel = useRef<Group>(null);
  const core = useRef<Mesh>(null);
  const here = door.current === 4;

  useFrame((state, delta) => {
    if (wheel.current && !still) wheel.current.rotation.z -= delta * (here ? 0.9 : 0.15);
    const m = core.current?.material as MeshStandardMaterial | undefined;
    if (!m) return;
    const pulse = still ? 0.6 : 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 2.2);
    m.emissive.copy(door.alarm ? ALARM : WARD);
    m.emissiveIntensity = door.alarm ? 0.4 + 0.6 * pulse : here ? 0.5 + 0.6 * pulse : 0.25 + 0.15 * pulse;
  });

  return (
    <group position={[0, 0, 0.16]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.22, 64]} />
        <meshStandardMaterial color={steel} metalness={0.9} roughness={0.3} />
      </mesh>
      <mesh ref={core} position={[0, 0, 0.13]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.26, 0.26, 0.08, 48]} />
        <meshStandardMaterial color="#0b2620" metalness={0.4} roughness={0.4} />
      </mesh>
      <group ref={wheel} position={[0, 0, 0.2]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
            <boxGeometry args={[1.5, 0.07, 0.07]} />
            <meshStandardMaterial color={BRASS} metalness={0.9} roughness={0.25} />
          </mesh>
        ))}
        <mesh>
          <torusGeometry args={[0.75, 0.045, 12, 64]} />
          <meshStandardMaterial color={BRASS} metalness={0.9} roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
}

function Door({ door, theme, still }: { door: DoorState; theme: Theme; still: boolean }) {
  const root = useRef<Group>(null);
  const palette = PALETTE[theme];
  const steel = useMemo(() => new Color(palette.steel), [palette.steel]);
  const invalidate = useThree((three) => three.invalidate);

  // With motion reduced the canvas only draws on demand, so ask for a frame when the door changes.
  useEffect(() => {
    invalidate();
  }, [invalidate, door.current, door.cleared, door.alarm, theme]);

  useFrame((state, delta) => {
    const g = root.current;
    if (!g || still) return;
    // The door leans a little towards the pointer and drifts when left alone.
    const k = Math.min(1, delta * 3);
    if (door.zoom) {
      const z = Math.min(1, delta * 5);
      g.rotation.y = MathUtils.lerp(g.rotation.y, 0, z);
      g.rotation.x = MathUtils.lerp(g.rotation.x, 0, z);
      g.scale.setScalar(MathUtils.lerp(g.scale.x, 3.4, Math.min(1, delta * 2.6)));
      return;
    }
    g.rotation.y = MathUtils.lerp(g.rotation.y, state.pointer.x * 0.35 + Math.sin(state.clock.elapsedTime * 0.4) * 0.06, k);
    g.rotation.x = MathUtils.lerp(g.rotation.x, -state.pointer.y * 0.25 + 0.05, k);
  });

  return (
    <group ref={root} rotation={[0.05, -0.3, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.22]}>
        <cylinderGeometry args={[2.4, 2.4, 0.36, 120]} />
        <meshStandardMaterial color={palette.plate} metalness={0.7} roughness={0.45} />
      </mesh>
      {RINGS.map((ring) => (
        <Ring key={ring.level} {...ring} door={door} steel={steel} still={still} />
      ))}
      <Hub door={door} steel={steel} still={still} />
    </group>
  );
}

/** The vault door. Each ring is a guard: the live one glows and turns, a beaten one unlocks. */
export default function VaultDoor({ door, theme, still, onLost }: { door: DoorState; theme: Theme; still: boolean; onLost: () => void }) {
  const label = door.alarm ? 'The vault door, alarm sounding' : 'The vault door';
  return (
    <Canvas
      role="img"
      aria-label={label}
      dpr={[1, 2]}
      frameloop={still ? 'demand' : 'always'}
      camera={{ position: [0, 0, 6.6], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => {
        // If the browser takes the graphics context away, fall back to the flat door.
        gl.domElement.addEventListener('webglcontextlost', onLost, { once: true });
      }}
    >
      <ambientLight intensity={PALETTE[theme].ambient} />
      <directionalLight position={[3, 4, 6]} intensity={2.2} />
      <pointLight position={[-3.5, -2, 3]} intensity={30} color="#e2b13c" />
      <pointLight position={[3, -3, 2.5]} intensity={14} color="#5cc8e8" />
      <Door door={door} theme={theme} still={still} />
    </Canvas>
  );
}
