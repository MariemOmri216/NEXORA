import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Html, Lightformer, Environment, Line, Stars } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { SeatTuple, StadiumLayoutDto } from '@shared/types';
import { perimeterLength, ringPoint, type StadiumLayoutConfig } from '@shared/layout';
import {
  buildRoofGeometry,
  buildTerraceGeometry,
  gatePositions,
  getVenueDims,
  outlinePoints,
  sweepProfile,
} from './stadiumGeometry';
import {
  makeFacadeBrandTexture,
  makeGlowTexture,
  makeLedTexture,
  makePitchTexture,
  makeScreenTexture,
  makeSkyTexture,
} from './textures';
import { SeatInstances } from './SeatInstances';
import { CameraRig, type CameraGoal } from './CameraRig';

export interface StadiumSceneProps {
  layout: StadiumLayoutDto;
  cameraGoal: CameraGoal;
  interactive?: boolean;
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  quality?: 'high' | 'low';
  selectedSeatIds: Set<number>;
  focusedSection: number | null;
  hoveredSeatId: number | null;
  onSeatClick?: (index: number) => void;
  onSeatHover?: (index: number | null) => void;
  onSectionClick?: (index: number) => void;
}

function closeLoop(pts: [number, number, number][]): [number, number, number][] {
  return [...pts, pts[0]];
}

/** Large rounded platform under the stadium. */
function BaseSlab({ dims, accent }: { dims: ReturnType<typeof getVenueDims>; accent: string }) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    const w = dims.outerHx, h = dims.outerHz, r = dims.outerR;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
    shape.lineTo(w, h - r);
    shape.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
    shape.lineTo(-w + r, h);
    shape.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
    shape.lineTo(-w, -h + r);
    shape.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.75, bevelEnabled: false, curveSegments: 16 });
    g.computeVertexNormals();
    return g;
  }, [dims]);
  useEffect(() => () => geo.dispose(), [geo]);
  const innerRing = useMemo(() => closeLoop(outlinePoints(dims.outerHx, dims.outerHz, dims.outerR, 0.06, -5, 260)), [dims]);
  const outerRing = useMemo(() => closeLoop(outlinePoints(dims.outerHx, dims.outerHz, dims.outerR, 0.06, 4, 260)), [dims]);
  return (
    <group>
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]} receiveShadow>
        <meshStandardMaterial color="#0b100d" roughness={0.82} metalness={0.25} />
      </mesh>
      <Line points={innerRing} color={accent} lineWidth={1.3} transparent opacity={0.55} />
      <Line points={outerRing} color="#8fa096" lineWidth={0.8} transparent opacity={0.22} />
    </group>
  );
}

/** Dark metal fins and glowing accent strips that wrap the exterior facade. */
function FacadeFins({ dims, accent, roofY }: { dims: ReturnType<typeof getVenueDims>; accent: string; roofY: number }) {
  const finRef = useRef<THREE.InstancedMesh>(null);
  const stripRef = useRef<THREE.InstancedMesh>(null);
  const fins = useMemo(() => {
    const P = perimeterLength(dims.hx, dims.hz, dims.r);
    const count = Math.max(40, Math.round(P / 5.2));
    return Array.from({ length: count }, (_, i) => {
      const s = (i / count) * P;
      const p = ringPoint(s, dims.hx, dims.hz, dims.r, 0.35);
      return { x: p.x, z: p.z, rot: Math.atan2(p.nx, p.nz) };
    });
  }, [dims]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const finH = roofY - 1.4;
    if (finRef.current) {
      fins.forEach((f, i) => {
        dummy.position.set(f.x, 0.5 + finH / 2, f.z);
        dummy.rotation.set(0, f.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        finRef.current!.setMatrixAt(i, dummy.matrix);
      });
      finRef.current.instanceMatrix.needsUpdate = true;
    }
    if (stripRef.current) {
      let k = 0;
      fins.forEach((f, i) => {
        if (i % 4 !== 1) return;
        dummy.position.set(f.x + Math.sin(f.rot) * 0.82, roofY * 0.5, f.z + Math.cos(f.rot) * 0.82);
        dummy.rotation.set(0, f.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stripRef.current!.setMatrixAt(k++, dummy.matrix);
      });
      stripRef.current.count = k;
      stripRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [fins, roofY]);

  return (
    <group>
      <instancedMesh ref={finRef} args={[null!, null!, fins.length]} castShadow>
        <boxGeometry args={[0.52, Math.max(1, roofY - 1.4), 1.5]} />
        <meshStandardMaterial color="#111713" roughness={0.36} metalness={0.78} envMapIntensity={0.9} />
      </instancedMesh>
      <instancedMesh ref={stripRef} args={[null!, null!, fins.length]}>
        <boxGeometry args={[0.16, roofY * 0.5, 0.12]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function Floodlight({ x, z, roofY, accent }: { x: number; z: number; roofY: number; accent: string }) {
  const mastH = roofY + 13.5;
  const rotY = Math.atan2(-x, -z);
  const lamps: [number, number][] = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) lamps.push([(col - 1) * 1.15, (row - 1) * 1.02]);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, mastH / 2, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.62, mastH, 10]} />
        <meshStandardMaterial color="#141b17" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, mastH - 1.2, 0]}>
        <boxGeometry args={[0.18, 2.2, 0.18]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
      <group position={[0, mastH + 0.8, 0]} rotation={[0, rotY, 0]}>
        <group rotation={[0.42, 0, 0]}>
          <mesh position={[0, 0, -0.15]}>
            <boxGeometry args={[4.1, 3.6, 0.35]} />
            <meshStandardMaterial color="#0c110e" metalness={0.6} roughness={0.5} />
          </mesh>
          {lamps.map(([lx, ly], i) => (
            <mesh key={i} position={[lx, ly, 0.1]}>
              <boxGeometry args={[0.92, 0.84, 0.14]} />
              <meshBasicMaterial color="#f8ffe8" toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

function Goal({ side }: { side: 1 | -1 }) {
  const x = side * 52.5;
  const netGeo = useMemo(() => {
    const positions: number[] = [];
    const depth = 1.9;
    const halfW = 3.66;
    const h = 2.44;
    const bx = x + side * depth;
    // back panel grid
    for (let i = 0; i <= 8; i++) {
      const z = -halfW + (i / 8) * halfW * 2;
      positions.push(bx, 0, z, bx, h, z);
    }
    for (let j = 0; j <= 5; j++) {
      const y = (j / 5) * h;
      positions.push(bx, y, -halfW, bx, y, halfW);
    }
    // side panels
    for (const z of [-halfW, halfW]) {
      for (let j = 0; j <= 5; j++) {
        const y = (j / 5) * h;
        positions.push(x, y, z, bx, y, z);
      }
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        positions.push(x + side * t * depth, 0, z, x + side * t * depth, h, z);
      }
    }
    // roof panel
    for (let i = 0; i <= 8; i++) {
      const z = -halfW + (i / 8) * halfW * 2;
      positions.push(x, h, z, bx, h, z);
    }
    for (let i = 0; i <= 4; i++) {
      const px = x + side * (i / 4) * depth;
      positions.push(px, h, -halfW, px, h, halfW);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return g;
  }, [side, x]);
  useEffect(() => () => netGeo.dispose(), [netGeo]);
  const postMat = <meshStandardMaterial color="#f6f8f4" roughness={0.35} metalness={0.35} />;
  return (
    <group>
      <mesh position={[x, 1.22, -3.66]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 2.44, 8]} />
        {postMat}
      </mesh>
      <mesh position={[x, 1.22, 3.66]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 2.44, 8]} />
        {postMat}
      </mesh>
      <mesh position={[x, 2.44, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 7.32, 8]} />
        {postMat}
      </mesh>
      <lineSegments geometry={netGeo}>
        <lineBasicMaterial color="#e9f2ea" transparent opacity={0.3} />
      </lineSegments>
    </group>
  );
}

function CornerFlag({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.05, z]}>
      <mesh position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 1.5, 6]} />
        <meshBasicMaterial color="#f2f5ee" />
      </mesh>
      <mesh position={[0.22, 1.36, 0]}>
        <planeGeometry args={[0.44, 0.3]} />
        <meshBasicMaterial color="#c8ff3d" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Pitch() {
  const pitchTex = useMemo(() => makePitchTexture(), []);
  const ledTex = useMemo(() => makeLedTexture(), []);
  useEffect(() => () => {
    pitchTex.dispose();
    ledTex.dispose();
  }, [pitchTex, ledTex]);
  const longBoardX = [-29.4, -9.8, 9.8, 29.4];
  const sideBoardZ = [-19.2, 0, 19.2];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow>
        <planeGeometry args={[113, 76]} />
        <meshStandardMaterial map={pitchTex} roughness={0.9} metalness={0} envMapIntensity={0.35} />
      </mesh>
      {/* Dark apron outside the turf */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[123, 86]} />
        <meshStandardMaterial color="#07100b" roughness={0.95} />
      </mesh>

      {/* LED advertising boards */}
      {longBoardX.map((x) => (
        <mesh key={`s+${x}`} position={[x, 0.86, 37.35]}>
          <boxGeometry args={[19.25, 0.62, 0.14]} />
          <meshBasicMaterial map={ledTex} toneMapped={false} />
        </mesh>
      ))}
      {longBoardX.map((x) => (
        <mesh key={`s-${x}`} position={[x, 0.86, -37.35]}>
          <boxGeometry args={[19.25, 0.62, 0.14]} />
          <meshBasicMaterial map={ledTex} toneMapped={false} />
        </mesh>
      ))}
      {sideBoardZ.map((z) => (
        <mesh key={`e+${z}`} position={[57.15, 0.86, z]} rotation={[0, Math.PI / 2, 0]}>
          <boxGeometry args={[19.25, 0.62, 0.14]} />
          <meshBasicMaterial map={ledTex} toneMapped={false} />
        </mesh>
      ))}
      {sideBoardZ.map((z) => (
        <mesh key={`e-${z}`} position={[-57.15, 0.86, z]} rotation={[0, Math.PI / 2, 0]}>
          <boxGeometry args={[19.25, 0.62, 0.14]} />
          <meshBasicMaterial map={ledTex} toneMapped={false} />
        </mesh>
      ))}

      <Goal side={1} />
      <Goal side={-1} />
      <CornerFlag x={-52.5} z={-34} />
      <CornerFlag x={52.5} z={-34} />
      <CornerFlag x={-52.5} z={34} />
      <CornerFlag x={52.5} z={34} />
      <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.26, 20]} />
        <meshBasicMaterial color="#f2f5ee" />
      </mesh>
    </group>
  );
}

function SectionLabels({
  layout, onSectionClick, focusedSection,
}: {
  layout: StadiumLayoutDto;
  focusedSection: number | null;
  onSectionClick?: (index: number) => void;
}) {
  return (
    <>
      {layout.sections.map((s, i) => (
        <Html key={s.id} position={[s.center[0], s.center[1] + 1.2, s.center[2]]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <button
            type="button"
            className={`section-tag ${focusedSection === i ? 'section-tag-active' : ''} ${focusedSection !== null && focusedSection !== i ? 'section-tag-dim' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onSectionClick?.(i);
            }}
            aria-label={`Section ${s.code}, ${s.category}, ${s.available} seats available`}
          >
            {s.code}
          </button>
        </Html>
      ))}
    </>
  );
}

function StadiumContent({
  layout, cameraGoal, interactive, autoRotate, autoRotateSpeed, quality, selectedSeatIds, focusedSection,
  hoveredSeatId, onSeatClick, onSeatHover, onSectionClick,
}: Required<Pick<StadiumSceneProps, 'layout' | 'cameraGoal' | 'selectedSeatIds' | 'focusedSection' | 'hoveredSeatId'>> &
  Pick<StadiumSceneProps, 'interactive' | 'autoRotate' | 'autoRotateSpeed' | 'quality' | 'onSeatClick' | 'onSeatHover' | 'onSectionClick'>) {
  const config = layout.layoutConfig;
  const dims = useMemo(() => getVenueDims(config), [config]);
  const accent = layout.stadium.accent || '#C8FF3D';

  const skyTex = useMemo(() => makeSkyTexture(), []);
  const glowTex = useMemo(() => makeGlowTexture(), []);
  const brandTex = useMemo(() => makeFacadeBrandTexture(accent), [accent]);
  const screenTex = useMemo(
    () => makeScreenTexture(
      `${layout.event.homeTeam.shortName}  ×  ${layout.event.awayTeam.shortName}`,
      layout.event.competition.name,
      accent,
    ),
    [layout.event.homeTeam.shortName, layout.event.awayTeam.shortName, layout.event.competition.name, accent],
  );
  const roofsAndWalls = useMemo(() => {
    const roof = buildRoofGeometry(dims);
    const wall = sweepProfile(dims.hx, dims.hz, dims.r, [{ offset: 0, y: -0.3 }, { offset: 0, y: dims.roofY }], 240);
    const bandLow = sweepProfile(dims.hx, dims.hz, dims.r, [{ offset: 0.07, y: 4.5 }, { offset: 0.07, y: 4.92 }], 240);
    const bandHigh = sweepProfile(dims.hx, dims.hz, dims.r, [{ offset: 0.07, y: dims.roofY - 2.5 }, { offset: 0.07, y: dims.roofY - 2.15 }], 240);
    return { roof, wall, bandLow, bandHigh };
  }, [dims]);
  const terraces = useMemo(() => config.tiers.map((t) => buildTerraceGeometry(t)), [config]);
  const roofLine = useMemo(() => closeLoop(outlinePoints(53, 35, 23, dims.roofY + 1.62, 0.4, 260)), [dims]);
  const roofEdge = useMemo(() => closeLoop(outlinePoints(dims.ringHx, dims.ringHz, dims.ringR, dims.roofY + 1.56, -0.9, 260)), [dims]);
  const gates = useMemo(() => gatePositions(dims, 8), [dims]);
  const { camera } = useThree();

  useEffect(() => () => {
    skyTex.dispose(); glowTex.dispose(); brandTex.dispose(); screenTex.dispose();
    roofsAndWalls.roof.dispose(); roofsAndWalls.wall.dispose(); roofsAndWalls.bandLow.dispose(); roofsAndWalls.bandHigh.dispose();
    terraces.forEach((g) => g.dispose());
  }, [skyTex, glowTex, brandTex, screenTex, roofsAndWalls, terraces]);

  // Expose the camera for quick debugging in the console without leaking into the UI.
  useEffect(() => {
    (window as unknown as { __nexoraCamera?: THREE.Camera }).__nexoraCamera = camera;
  }, [camera]);

  const signW = Math.min(30, dims.hz * 0.5);
  const signH = signW * 0.25;
  const signY = dims.roofY * 0.58;
  const screenX = dims.hx - 17.8;
  const screenY = dims.roofY - 3.05;
  const shadowMap = quality === 'low' ? 1024 : 2048;

  return (
    <>
      <color attach="background" args={['#020403']} />
      <fog attach="fog" args={['#020403', 250, 650]} />

      <ambientLight intensity={0.34} />
      <hemisphereLight args={['#b9d0ff', '#1f2c17', 0.6]} />
      <directionalLight
        position={[85, 155, 70]}
        intensity={2.35}
        color="#fff5e4"
        castShadow={quality !== 'low'}
        shadow-mapSize-width={shadowMap}
        shadow-mapSize-height={shadowMap}
        shadow-bias={-0.00035}
        shadow-normalBias={0.05}
        shadow-camera-left={-165}
        shadow-camera-right={165}
        shadow-camera-top={165}
        shadow-camera-bottom={-165}
        shadow-camera-near={10}
        shadow-camera-far={430}
      />
      <directionalLight position={[-90, 70, -80]} intensity={0.55} color="#a9c7ff" />
      <pointLight position={[0, dims.roofY - 3, 0]} intensity={900} distance={160} decay={2} color={accent} />

      {/* Offline PBR environment made from lightformers (no network HDR download). */}
      <Environment resolution={256} frames={1}>
        <group rotation={[0, 0.5, 0]}>
          <Lightformer form="rect" intensity={3.2} color="#f4f7ff" scale={[140, 140, 1]} position={[0, 80, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <Lightformer form="rect" intensity={2.4} color={accent} scale={[80, 9, 1]} position={[60, 24, 0]} rotation={[0, -Math.PI / 2, 0]} />
          <Lightformer form="rect" intensity={2.4} color={accent} scale={[80, 9, 1]} position={[-60, 24, 0]} rotation={[0, Math.PI / 2, 0]} />
          <Lightformer form="rect" intensity={1.7} color="#89a7ff" scale={[90, 12, 1]} position={[0, 28, -70]} />
          <Lightformer form="rect" intensity={1.2} color="#ffffff" scale={[90, 12, 1]} position={[0, 28, 70]} rotation={[0, Math.PI, 0]} />
        </group>
      </Environment>

      {/* Night sky */}
      <mesh scale={[-1, 1, 1]}>
        <sphereGeometry args={[480, 32, 20]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>
      <Stars radius={380} depth={80} count={quality === 'low' ? 700 : 1600} factor={5} saturation={0} fade speed={0.35} />

      {/* Plaza ground + glow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.07, 0]} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color="#050806" roughness={0.82} metalness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[370, 370]} />
        <meshBasicMaterial map={glowTex} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>

      <BaseSlab dims={dims} accent={accent} />

      {/* Facade shell, light bands, fins and brand marks */}
      <mesh geometry={roofsAndWalls.wall} receiveShadow castShadow>
        <meshStandardMaterial color="#0b100d" metalness={0.78} roughness={0.36} side={THREE.DoubleSide} envMapIntensity={0.85} />
      </mesh>
      <mesh geometry={roofsAndWalls.bandLow}>
        <meshBasicMaterial color={accent} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh geometry={roofsAndWalls.bandHigh}>
        <meshBasicMaterial color={accent} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <FacadeFins dims={dims} accent={accent} roofY={dims.roofY} />

      {/* NEXORA wordmark on each facade */}
      {([
        { pos: [dims.hx + 1.26, signY, 0], rot: Math.PI / 2, key: 'px' },
        { pos: [-dims.hx - 1.26, signY, 0], rot: -Math.PI / 2, key: 'nx' },
        { pos: [0, signY, dims.hz + 1.26], rot: 0, key: 'pz' },
        { pos: [0, signY, -dims.hz - 1.26], rot: Math.PI, key: 'nz' },
      ] as const).map((s) => (
        <mesh key={s.key} position={s.pos as unknown as [number, number, number]} rotation={[0, s.rot, 0]}>
          <planeGeometry args={[signW, signH]} />
          <meshBasicMaterial map={brandTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      {/* Gate canopies */}
      {gates.map((g, i) => (
        <group key={i} position={[g.x, g.y, g.z]} rotation={[0, g.rot, 0]}>
          <mesh castShadow>
            <boxGeometry args={[9.5, 0.32, 4.2]} />
            <meshStandardMaterial color="#101612" metalness={0.65} roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.23, 0.9]}>
            <boxGeometry args={[8.2, 0.08, 0.18]} />
            <meshBasicMaterial color={accent} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Step terraces + seats */}
      {terraces.map((geo, i) => (
        <mesh key={i} geometry={geo} receiveShadow>
          <meshStandardMaterial color="#1b221d" roughness={0.88} metalness={0.08} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <SeatInstances
        seats={layout.seats as SeatTuple[]}
        sections={layout.sections}
        selectedIds={selectedSeatIds}
        focusedSection={focusedSection}
        hoveredSeatId={hoveredSeatId}
        interactive={Boolean(interactive)}
        onSeatClick={onSeatClick}
        onSeatHover={onSeatHover}
      />

      {/* Roof ring and its glowing rim */}
      <mesh geometry={roofsAndWalls.roof} rotation={[-Math.PI / 2, 0, 0]} position={[0, dims.roofY, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#0c110e" metalness={0.72} roughness={0.34} envMapIntensity={0.9} />
      </mesh>
      <Line points={roofLine} color={accent} lineWidth={1.8} transparent opacity={0.95} />
      <Line points={roofEdge} color={accent} lineWidth={0.9} transparent opacity={0.45} />

      {/* Video boards hanging under the roof at both ends */}
      {([1, -1] as const).map((side) => (
        <group key={side} position={[side * screenX, screenY, 0]} rotation={[0, side === 1 ? -Math.PI / 2 : Math.PI / 2, 0]}>
          <mesh position={[0, 0, -0.16]}>
            <boxGeometry args={[16.8, 5.9, 0.42]} />
            <meshStandardMaterial color="#070a08" metalness={0.6} roughness={0.45} />
          </mesh>
          <mesh position={[0, -0.34, 0.08]}>
            <planeGeometry args={[16, 5.25]} />
            <meshBasicMaterial map={screenTex} toneMapped={false} />
          </mesh>
          <mesh position={[-5, 3.4, -0.16]}>
            <boxGeometry args={[0.16, 1.8, 0.16]} />
            <meshStandardMaterial color="#1a211c" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[5, 3.4, -0.16]}>
            <boxGeometry args={[0.16, 1.8, 0.16]} />
            <meshStandardMaterial color="#1a211c" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Floodlight masts at the four corners */}
      <Floodlight x={dims.hx + 2.5} z={dims.hz + 2.5} roofY={dims.roofY} accent={accent} />
      <Floodlight x={-dims.hx - 2.5} z={dims.hz + 2.5} roofY={dims.roofY} accent={accent} />
      <Floodlight x={dims.hx + 2.5} z={-dims.hz - 2.5} roofY={dims.roofY} accent={accent} />
      <Floodlight x={-dims.hx - 2.5} z={-dims.hz - 2.5} roofY={dims.roofY} accent={accent} />

      {/* Pitch, goals, LED ribbon */}
      <Pitch />

      {interactive && (
        <SectionLabels layout={layout} focusedSection={focusedSection} onSectionClick={onSectionClick} />
      )}

      <CameraRig
        goal={cameraGoal}
        interactive={Boolean(interactive)}
        autoRotate={Boolean(autoRotate)}
        autoRotateSpeed={autoRotateSpeed ?? 0.42}
        minDistance={interactive ? 5 : 30}
        maxDistance={interactive ? 245 : 280}
      />
    </>
  );
}

export function StadiumScene(props: StadiumSceneProps) {
  return (
    <Suspense fallback={null}>
      <StadiumContent
        layout={props.layout}
        cameraGoal={props.cameraGoal}
        interactive={props.interactive}
        autoRotate={props.autoRotate}
        autoRotateSpeed={props.autoRotateSpeed}
        quality={props.quality}
        selectedSeatIds={props.selectedSeatIds}
        focusedSection={props.focusedSection}
        hoveredSeatId={props.hoveredSeatId}
        onSeatClick={props.onSeatClick}
        onSeatHover={props.onSeatHover}
        onSectionClick={props.onSectionClick}
      />
    </Suspense>
  );
}
