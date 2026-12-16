import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ThreeEvent } from '@react-three/fiber';
import type { SeatTuple, SeatCategory } from '@shared/types';

interface Props {
  seats: SeatTuple[];
  sections: { category: SeatCategory }[];
  selectedIds: Set<number>;
  focusedSection: number | null;
  hoveredSeatId: number | null;
  interactive?: boolean;
  onSeatClick?: (index: number) => void;
  onSeatHover?: (index: number | null) => void;
}

const AVAILABLE_COLOR: Record<SeatCategory, string> = {
  standard: '#8fa8c8',
  premium: '#c8ff3d',
  vip: '#ffc857',
};
const DIM_COLOR: Record<SeatCategory, string> = {
  standard: '#34414f',
  premium: '#4f6520',
  vip: '#5f5030',
};

function buildSeatGeometry(): THREE.BufferGeometry {
  const pan = new THREE.BoxGeometry(0.5, 0.085, 0.44);
  pan.translate(0, 0.43, 0.03);
  const back = new THREE.BoxGeometry(0.5, 0.5, 0.075);
  back.rotateX(-0.14);
  back.translate(0, 0.71, -0.2);
  const support = new THREE.BoxGeometry(0.2, 0.38, 0.16);
  support.translate(0, 0.19, -0.03);
  const merged = mergeGeometries([pan, back, support], false);
  pan.dispose();
  back.dispose();
  support.dispose();
  if (!merged) throw new Error('Could not build seat geometry');
  merged.computeBoundingSphere();
  return merged;
}

/**
 * All individual seats rendered as one InstancedMesh (one draw call per stadium).
 * Instance colors come from live availability: available / reserved / blocked / selected.
 */
export function SeatInstances({
  seats, sections, selectedIds, focusedSection, hoveredSeatId, interactive = true, onSeatClick, onSeatHover,
}: Props) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => buildSeatGeometry(), []);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.32, envMapIntensity: 0.85 }),
    [],
  );
  const lastHover = useRef<number | null>(null);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  // Matrices + initial colors
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      dummy.position.set(s[4], s[5], s[6]);
      dummy.rotation.set(0, s[7], 0);
      dummy.scale.set(0.94, 0.94, 0.94);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      paintSeat(color, i, false);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats]);

  // Recolor when selection / hover / focus changes
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !mesh.instanceColor) return;
    const color = new THREE.Color();
    for (let i = 0; i < seats.length; i++) {
      paintSeat(color, i, true);
      mesh.setColorAt(i, color);
    }
    mesh.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, selectedIds, focusedSection, hoveredSeatId]);

  function paintSeat(color: THREE.Color, index: number, _update: boolean) {
    const s = seats[index];
    const state = s[8];
    if (selectedIds.has(s[0])) {
      color.set('#ffffff');
      return;
    }
    if (state === 1) {
      color.set('#101613');
      return;
    }
    if (state === 2) {
      color.set('#35211e');
      return;
    }
    const sec = sections[s[1]];
    const cat: SeatCategory = sec?.category ?? 'standard';
    if (hoveredSeatId === s[0]) {
      color.set('#f7ffe6');
      return;
    }
    if (focusedSection !== null && s[1] !== focusedSection) {
      color.set(DIM_COLOR[cat]);
      return;
    }
    color.set(AVAILABLE_COLOR[cat]);
    // Slight tonal variation makes the seat wall feel less synthetic.
    const variation = 0.9 + ((s[0] * 13) % 7) * 0.017;
    color.multiplyScalar(variation);
  }

  function handleMove(e: ThreeEvent<PointerEvent>) {
    if (!interactive) return;
    e.stopPropagation();
    const idx = e.instanceId;
    if (idx === undefined) return;
    if (lastHover.current !== idx) {
      lastHover.current = idx;
      onSeatHover?.(idx);
    }
  }
  function handleOut() {
    if (!interactive) return;
    if (lastHover.current !== null) {
      lastHover.current = null;
      onSeatHover?.(null);
    }
  }
  function handleClick(e: ThreeEvent<MouseEvent>) {
    if (!interactive) return;
    e.stopPropagation();
    if (e.delta > 6) return;
    if (e.instanceId !== undefined) onSeatClick?.(e.instanceId);
  }

  if (seats.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, seats.length]}
      frustumCulled={false}
      receiveShadow
      castShadow={false}
      onPointerMove={interactive ? handleMove : undefined}
      onPointerOut={interactive ? handleOut : undefined}
      onClick={interactive ? handleClick : undefined}
    />
  );
}
