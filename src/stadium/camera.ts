import type { SeatTuple, SectionSummaryDto } from '@shared/types';
import type { CameraGoal } from './CameraRig';

export type PresetKey = 'overview' | 'aerial' | 'inside' | 'pitchside';

export const CAMERA_PRESETS: Record<PresetKey, { label: string; hint: string; position: [number, number, number]; target: [number, number, number] }> = {
  overview: { label: 'Overview', hint: 'Elevated bowl view', position: [102, 74, 132], target: [0, 3, 0] },
  aerial: { label: 'Aerial', hint: 'Top-down stadium', position: [0, 170, 92], target: [0, 0, 2] },
  inside: { label: 'Inside', hint: 'From the upper deck', position: [-22, 23, 46], target: [0, 1.2, 4] },
  pitchside: { label: 'Pitchside', hint: 'At the touchline', position: [56.4, 5.8, 30], target: [-26, 2, 2] },
};

export function presetGoal(key: PresetKey, nonce = 0): CameraGoal {
  const p = CAMERA_PRESETS[key];
  return { position: p.position, target: p.target, key: `preset:${key}:${nonce}` };
}

export function heroGoal(): CameraGoal {
  return { position: [112, 60, 124], target: [-2, 6, 0], key: 'hero' };
}

export function sectionGoal(section: SectionSummaryDto, nonce: number): CameraGoal {
  return {
    position: section.focus,
    target: [0, 1.5, 0],
    key: `section:${section.id}:${nonce}`,
  };
}

/** Spectator-eye view calculated from the currently selected seats. */
export function seatsGoal(seats: SeatTuple[], nonce: number): CameraGoal {
  if (seats.length === 0) {
    return { position: CAMERA_PRESETS.overview.position, target: CAMERA_PRESETS.overview.target, key: `seats:none:${nonce}` };
  }
  const n = seats.length;
  const x = seats.reduce((s, t) => s + t[4], 0) / n;
  const y = seats.reduce((s, t) => s + t[5], 0) / n + 1.22;
  const z = seats.reduce((s, t) => s + t[6], 0) / n;
  return { position: [x, y, z], target: [0, 1.5, 0], key: `seats:${seats.map((s) => s[0]).join('-')}:${nonce}` };
}
