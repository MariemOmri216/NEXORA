import * as THREE from 'three';
import { perimeterLength, ringPoint, type StadiumLayoutConfig, type TierConfig } from '@shared/layout';

export interface VenueDims {
  hx: number;
  hz: number;
  r: number;
  roofY: number;
  topRowY: number;
  ringHx: number;
  ringHz: number;
  ringR: number;
  outerHx: number;
  outerHz: number;
  outerR: number;
}

/** Facade footprint and roof height derived from the top tier. */
export function getVenueDims(config: StadiumLayoutConfig): VenueDims {
  const top = config.tiers[config.tiers.length - 1];
  const outerOffset = top.rows * top.depth + 2.0;
  const hx = top.baseHx + outerOffset;
  const hz = top.baseHz + outerOffset;
  const r = top.radius + outerOffset;
  const topRowY = top.baseY + (top.rows - 1) * top.rise;
  const roofY = topRowY + 5.2;
  return {
    hx, hz, r, roofY, topRowY,
    ringHx: hx + 9.5, ringHz: hz + 9.5, ringR: r + 9.5,
    outerHx: hx + 15, outerHz: hz + 15, outerR: r + 15,
  };
}

/**
 * Sweeps a 2D profile [{offset, y}] around the rounded-rectangle bowl.
 * Used for the stepped concrete terraces underneath the seats.
 */
export function sweepProfile(
  baseHx: number,
  baseHz: number,
  radius: number,
  profile: { offset: number; y: number }[],
  samples = 200,
): THREE.BufferGeometry {
  const P = perimeterLength(baseHx, baseHz, radius);
  const cols = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= samples; i++) {
    const s = (i / samples) * P;
    for (let j = 0; j < cols; j++) {
      const p = profile[j];
      const q = ringPoint(s, baseHx, baseHz, radius, p.offset);
      positions.push(q.x, p.y, q.z);
      uvs.push(i / samples, j / (cols - 1));
    }
  }
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + j + 1;
      const d = i * cols + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Stepped concrete terrace (front wall + treads + risers) for one tier. */
export function buildTerraceGeometry(tier: TierConfig): THREE.BufferGeometry {
  const profile: { offset: number; y: number }[] = [];
  profile.push({ offset: 0, y: Math.max(0, tier.baseY - 1.3) });
  for (let j = 0; j < tier.rows; j++) {
    const y = tier.baseY + j * tier.rise - 0.1;
    if (j === 0) profile.push({ offset: 0, y });
    const outer = (j + 1) * tier.depth + (j === tier.rows - 1 ? 0.5 : 0);
    profile.push({ offset: outer, y });
    if (j < tier.rows - 1) {
      profile.push({ offset: (j + 1) * tier.depth, y: tier.baseY + (j + 1) * tier.rise - 0.1 });
    } else {
      profile.push({ offset: outer, y: y + 1.1 });
    }
  }
  const geo = sweepProfile(tier.baseHx, tier.baseHz, tier.radius, profile, 220);
  // recompute with dense samples for smooth corners
  geo.computeBoundingSphere();
  return geo;
}

/** Closed rounded-rectangle outline in the XZ plane, at a fixed height. */
export function outlinePoints(hx: number, hz: number, r: number, y: number, offset = 0, segments = 240): [number, number, number][] {
  const P = perimeterLength(hx, hz, r);
  const pts: [number, number, number][] = [];
  for (let i = 0; i < segments; i++) {
    const p = ringPoint((i / segments) * P, hx, hz, r, offset);
    pts.push([p.x, y, p.z]);
  }
  return pts;
}

/** Rounded rectangle Shape centred on the origin (x, z mapped to shape x, y). */
export function roundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  roundedRectPath(s, width, height, radius);
  return s;
}

export function roundedRectPath(path: THREE.Path, width: number, height: number, radius: number): void {
  const w = width / 2;
  const h = height / 2;
  const r = Math.max(0.01, Math.min(radius, w, h));
  path.moveTo(-w + r, -h);
  path.lineTo(w - r, -h);
  path.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  path.lineTo(w, h - r);
  path.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  path.lineTo(-w + r, h);
  path.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(-w, -h + r);
  path.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  path.closePath();
}

/** Stadium roof ring: rounded rectangle with a large rounded opening over the pitch. */
export function buildRoofGeometry(dims: VenueDims): THREE.ExtrudeGeometry {
  const outer = roundedRectShape(dims.ringHx * 2, dims.ringHz * 2, dims.ringR);
  const hole = new THREE.Path();
  roundedRectPath(hole, 106, 70, 23);
  outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 1.5, bevelEnabled: false, curveSegments: 14, steps: 1,
  });
  return geo;
}

/** Axis-aligned gate canopy boxes around the facade. */
export function gatePositions(dims: VenueDims, count = 8): { x: number; y: number; z: number; rot: number }[] {
  const P = perimeterLength(dims.hx, dims.hz, dims.r);
  const out: { x: number; y: number; z: number; rot: number }[] = [];
  for (let i = 0; i < count; i++) {
    const s = ((i + 0.5) / count) * P;
    const p = ringPoint(s, dims.hx, dims.hz, dims.r, 0);
    out.push({ x: p.x + p.nx * 2.6, y: 3.5, z: p.z + p.nz * 2.6, rot: Math.atan2(p.nx, p.nz) });
  }
  return out;
}
