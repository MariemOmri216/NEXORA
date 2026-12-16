// Deterministic procedural stadium bowl generator.
// The same code produces the section + seat records stored in PostgreSQL,
// so the 3D scene always renders from real database rows.

import type { SeatCategory, TierKey } from './types.js';

export interface TierConfig {
  key: TierKey;
  rows: number;
  baseHx: number;
  baseHz: number;
  radius: number;
  baseY: number;
  rise: number;
  depth: number;
  spacing: number;
  sections: number;
  aisle: number;
  prices: Record<SeatCategory, number>; // euro cents
}

export interface StadiumLayoutConfig {
  pitchLength: number;
  pitchWidth: number;
  tiers: TierConfig[];
}

export const STADIUM_LAYOUTS: Record<string, StadiumLayoutConfig> = {
  'nexora-arena': {
    pitchLength: 105,
    pitchWidth: 68,
    tiers: [
      {
        key: 'lower', rows: 12, baseHx: 59.5, baseHz: 39.5, radius: 15,
        baseY: 1.3, rise: 0.42, depth: 0.82, spacing: 0.56, sections: 24, aisle: 0.8,
        prices: { standard: 4500, premium: 6500, vip: 6500 },
      },
      {
        key: 'premium', rows: 8, baseHx: 65, baseHz: 45, radius: 18,
        baseY: 8.6, rise: 0.5, depth: 0.9, spacing: 0.64, sections: 16, aisle: 0.9,
        prices: { standard: 9000, premium: 9500, vip: 19000 },
      },
      {
        key: 'upper', rows: 13, baseHx: 71, baseHz: 51, radius: 21,
        baseY: 15.0, rise: 0.56, depth: 0.9, spacing: 0.68, sections: 24, aisle: 0.9,
        prices: { standard: 3500, premium: 5500, vip: 3500 },
      },
    ],
  },
  'lumen-park': {
    pitchLength: 105,
    pitchWidth: 68,
    tiers: [
      {
        key: 'lower', rows: 10, baseHx: 58, baseHz: 39, radius: 15,
        baseY: 1.3, rise: 0.42, depth: 0.82, spacing: 0.6, sections: 20, aisle: 0.8,
        prices: { standard: 4000, premium: 6000, vip: 6000 },
      },
      {
        key: 'premium', rows: 7, baseHx: 63.5, baseHz: 44.5, radius: 18,
        baseY: 8.0, rise: 0.5, depth: 0.9, spacing: 0.68, sections: 14, aisle: 0.9,
        prices: { standard: 8000, premium: 8500, vip: 16500 },
      },
      {
        key: 'upper', rows: 11, baseHx: 69, baseHz: 50, radius: 21,
        baseY: 13.6, rise: 0.56, depth: 0.9, spacing: 0.74, sections: 20, aisle: 0.9,
        prices: { standard: 3200, premium: 5000, vip: 3200 },
      },
    ],
  },
  'estadio-prisma': {
    pitchLength: 105,
    pitchWidth: 68,
    tiers: [
      {
        key: 'lower', rows: 9, baseHx: 58.5, baseHz: 39, radius: 16,
        baseY: 1.3, rise: 0.43, depth: 0.82, spacing: 0.62, sections: 18, aisle: 0.8,
        prices: { standard: 4200, premium: 6200, vip: 6200 },
      },
      {
        key: 'premium', rows: 6, baseHx: 64, baseHz: 44.5, radius: 19,
        baseY: 7.4, rise: 0.5, depth: 0.9, spacing: 0.7, sections: 12, aisle: 0.9,
        prices: { standard: 8500, premium: 9000, vip: 17500 },
      },
      {
        key: 'upper', rows: 10, baseHx: 69.5, baseHz: 50, radius: 22,
        baseY: 12.5, rise: 0.56, depth: 0.9, spacing: 0.76, sections: 18, aisle: 0.9,
        prices: { standard: 3400, premium: 5200, vip: 3400 },
      },
    ],
  },
};

interface PerimeterPoint {
  x: number;
  z: number;
  nx: number; // outward normal
  nz: number;
}

/** Rounded-rectangle perimeter, starting at the middle of the +X side and moving toward +Z. */
function perimeterPoint(s: number, hx: number, hz: number, r: number): PerimeterPoint {
  const straightX = Math.max(0, hx - r);
  const straightZ = Math.max(0, hz - r);
  const lenX = 2 * straightX;
  const lenZ = 2 * straightZ;
  const arc = (Math.PI / 2) * r;
  const P = 2 * lenX + 2 * lenZ + 4 * arc;
  let t = ((s % P) + P) % P;

  // 1. +X straight: from (hx, 0) to (hx, straightZ)
  if (t < straightZ) return { x: hx, z: t, nx: 1, nz: 0 };
  t -= straightZ;
  // 2. corner (+X, +Z)
  if (t < arc) {
    const a = r > 0 ? t / r : 0;
    return { x: straightX + r * Math.cos(a), z: straightZ + r * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) };
  }
  t -= arc;
  // 3. +Z straight: from (straightX, hz) to (-straightX, hz)
  if (t < lenX) return { x: straightX - t, z: hz, nx: 0, nz: 1 };
  t -= lenX;
  // 4. corner (-X, +Z)
  if (t < arc) {
    const a = Math.PI / 2 + (r > 0 ? t / r : 0);
    return { x: -straightX + r * Math.cos(a), z: straightZ + r * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) };
  }
  t -= arc;
  // 5. -X straight
  if (t < lenZ) return { x: -hx, z: straightZ - t, nx: -1, nz: 0 };
  t -= lenZ;
  // 6. corner (-X, -Z)
  if (t < arc) {
    const a = Math.PI + (r > 0 ? t / r : 0);
    return { x: -straightX + r * Math.cos(a), z: -straightZ + r * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) };
  }
  t -= arc;
  // 7. -Z straight
  if (t < lenX) return { x: -straightX + t, z: -hz, nx: 0, nz: -1 };
  t -= lenX;
  // 8. corner (+X, -Z)
  if (t < arc) {
    const a = (3 * Math.PI) / 2 + (r > 0 ? t / r : 0);
    return { x: straightX + r * Math.cos(a), z: -straightZ + r * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) };
  }
  t -= arc;
  // 9. +X straight back to start
  return { x: hx, z: -straightZ + t, nx: 1, nz: 0 };
}

export function perimeterLength(hx: number, hz: number, r: number): number {
  const straightX = Math.max(0, hx - r);
  const straightZ = Math.max(0, hz - r);
  return 4 * straightX + 4 * straightZ + 2 * Math.PI * r;
}

/** Point on a rounded rectangle at arc position s, offset outward by `offset`. */
export function ringPoint(s: number, baseHx: number, baseHz: number, radius: number, offset = 0): PerimeterPoint {
  return perimeterPoint(s, baseHx + offset, baseHz + offset, radius + offset);
}

/** Deterministic section category from its position around the bowl. */
export function categoryForSection(tier: TierKey, index: number, count: number): SeatCategory {
  const d0 = Math.min(index, count - index);
  const half = count / 2;
  const dHalf = Math.abs(index - half);
  const d = Math.min(d0, dHalf);
  if (tier === 'premium') return d <= 1 ? 'vip' : 'premium';
  if (tier === 'lower') return d === 0 ? 'premium' : 'standard';
  return d === 0 ? 'premium' : 'standard';
}

/** Row labels: A..Z without I and O, then AA, AB... */
export function rowLabel(index: number): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (index < letters.length) return letters[index];
  const second = index % letters.length;
  const first = Math.floor(index / letters.length) - 1;
  return letters[first] + letters[second];
}

export interface GeneratedSeat {
  row: string;
  number: number;
  x: number;
  y: number;
  z: number;
  rot: number;
}

export interface GeneratedSection {
  code: string;
  tier: TierKey;
  category: SeatCategory;
  priceCents: number;
  sortOrder: number;
  center: [number, number, number];
  seats: GeneratedSeat[];
}

export interface GeneratedLayout {
  sections: GeneratedSection[];
  seatCount: number;
}

const round = (n: number, digits = 3) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

export function generateStadiumLayout(config: StadiumLayoutConfig): GeneratedLayout {
  const sections: GeneratedSection[] = [];
  let sortOrder = 0;
  let seatCount = 0;

  for (const tier of config.tiers) {
    const P = perimeterLength(tier.baseHx, tier.baseHz, tier.radius);
    const span = P / tier.sections;
    const prefix = tier.key === 'lower' ? 'L' : tier.key === 'premium' ? 'P' : 'U';
    const rowsTotal = tier.rows;

    for (let i = 0; i < tier.sections; i++) {
      const code = `${prefix}${String(i + 1).padStart(2, '0')}`;
      const category = categoryForSection(tier.key, i, tier.sections);
      const sCenter = i * span;
      const usableSpan = span - tier.aisle * 2 - 0.35;
      const seats: GeneratedSeat[] = [];

      for (let row = 0; row < rowsTotal; row++) {
        const offset = row * tier.depth;
        const sStart = sCenter - usableSpan / 2;
        // Outer rows are longer on the rounded corners; compute count with this row's own perimeter.
        const Prow = perimeterLength(tier.baseHx + offset, tier.baseHz + offset, tier.radius + offset);
        const scale = Prow / P;
        const rowSpan = usableSpan * scale;
        const count = Math.max(1, Math.floor(rowSpan / tier.spacing));
        const used = count * tier.spacing;
        const start = sCenter - used / 2 + tier.spacing / 2;
        const y = tier.baseY + row * tier.rise;
        for (let k = 0; k < count; k++) {
          const s = sStart + (start - sStart) + k * tier.spacing;
          const p = ringPoint(s, tier.baseHx, tier.baseHz, tier.radius, offset);
          // Seat local +Z points toward the pitch.
          const rot = Math.atan2(-p.nx, -p.nz);
          seats.push({
            row: rowLabel(row),
            number: k + 1,
            x: round(p.x),
            y: round(y),
            z: round(p.z),
            rot: round(rot, 5),
          });
          seatCount++;
        }
      }

      // Visual center of the section (for camera focus and labels).
      const cx = tier.baseHx + (rowsTotal - 1) * tier.depth * 0.52;
      const cz = tier.baseHz + (rowsTotal - 1) * tier.depth * 0.52;
      const cr = tier.radius + (rowsTotal - 1) * tier.depth * 0.52;
      const c = ringPoint(sCenter, cx, cz, cr, 0);
      const cy = tier.baseY + (rowsTotal - 1) * tier.rise * 0.5;

      sections.push({
        code,
        tier: tier.key,
        category,
        priceCents: tier.prices[category],
        sortOrder: sortOrder++,
        center: [round(c.x, 2), round(cy + 2.2, 2), round(c.z, 2)],
        seats,
      });
    }
  }

  return { sections, seatCount };
}

// ── Shared presentation metadata ──────────────────────────────────

export const CATEGORY_META: Record<SeatCategory, { label: string; color: string; blurb: string }> = {
  standard: { label: 'Standard', color: '#8FA8C8', blurb: 'Great sightlines from the main bowl.' },
  premium: { label: 'Premium', color: '#C8FF3D', blurb: 'Closer to the action with elevated comfort.' },
  vip: { label: 'VIP', color: '#FFC857', blurb: 'Halfway-line luxury with the best view in the house.' },
};

export const TIER_LABEL: Record<TierKey, string> = {
  lower: 'Lower Bowl',
  premium: 'Club Level',
  upper: 'Upper Deck',
};

export const TIER_ORDER: TierKey[] = ['lower', 'premium', 'upper'];

export function categoryColor(category: SeatCategory): string {
  return CATEGORY_META[category].color;
}

export function eventPrice(basePriceCents: number, priceFactor: number): number {
  // Ticket prices are rounded to whole euros so every price on the site is clean.
  return Math.round((basePriceCents * priceFactor) / 10000) * 100;
}
