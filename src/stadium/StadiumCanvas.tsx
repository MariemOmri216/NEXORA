import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { StadiumScene, type StadiumSceneProps } from './StadiumScene';

export default function StadiumCanvas(props: StadiumSceneProps) {
  const mobile = useMemo(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false), []);
  const quality = props.quality ?? (mobile ? 'low' : 'high');
  const initial = props.cameraGoal.position;

  return (
    <Canvas
      className="nx-canvas"
      shadows={quality !== 'low'}
      dpr={mobile ? [1, 1.35] : [1, 1.75]}
      camera={{ position: initial, fov: props.autoRotate ? 37 : 40, near: 0.5, far: 1300 }}
      gl={{ antialias: !mobile, powerPreference: 'high-performance', alpha: false, stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.06;
      }}
    >
      <StadiumScene {...props} quality={quality} />
    </Canvas>
  );
}
