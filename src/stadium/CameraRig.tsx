import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';

export interface CameraGoal {
  position: [number, number, number];
  target: [number, number, number];
  /** Change this key to trigger a new smooth flight. */
  key: string;
}

interface Props {
  goal: CameraGoal;
  interactive: boolean;
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  minDistance?: number;
  maxDistance?: number;
}

/**
 * OrbitControls + a smooth flight controller. When `goal.key` changes the camera
 * eases to the new position and look-at target, then hands control back to the user.
 */
export function CameraRig({ goal, interactive, autoRotate = false, autoRotateSpeed = 0.42, minDistance = 6, maxDistance = 240 }: Props) {
  const controls = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const animating = useRef(true);
  const desiredPos = useRef(new THREE.Vector3(...goal.position));
  const desiredTarget = useRef(new THREE.Vector3(...goal.target));
  const lastKey = useRef<string>('');

  useEffect(() => {
    if (lastKey.current === goal.key) return;
    lastKey.current = goal.key;
    desiredPos.current.set(...goal.position);
    desiredTarget.current.set(...goal.target);
    animating.current = true;
    if (controls.current) controls.current.enabled = false;
  }, [goal.key, goal.position, goal.target]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const dt = Math.min(delta, 0.05);
    if (animating.current) {
      c.enabled = false;
      const t = 1 - Math.exp(-dt * 2.9);
      camera.position.lerp(desiredPos.current, t);
      c.target.lerp(desiredTarget.current, t);
      if (camera.position.distanceTo(desiredPos.current) < 0.12 && c.target.distanceTo(desiredTarget.current) < 0.08) {
        camera.position.copy(desiredPos.current);
        c.target.copy(desiredTarget.current);
        animating.current = false;
        c.enabled = interactive;
        c.update();
      }
    } else {
      c.enabled = interactive;
    }
    // OrbitControls' own useFrame handles autoRotate/damping when damping is enabled.
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      enablePan={false}
      enableZoom={interactive}
      enableRotate={interactive}
      autoRotate={autoRotate}
      autoRotateSpeed={autoRotateSpeed}
      minDistance={minDistance}
      maxDistance={maxDistance}
      minPolarAngle={0.1}
      maxPolarAngle={Math.PI / 2 - 0.035}
      target={goal.target}
      rotateSpeed={0.55}
      zoomSpeed={0.8}
    />
  );
}
