import type { StadiumLayoutDto } from '@shared/types';
import { CATEGORY_META } from '@shared/layout';

interface Props {
  layout: StadiumLayoutDto;
  focusedSection: number | null;
  selectedSeatIds: Set<number>;
  onSelectSection: (index: number) => void;
}

/**
 * Fully interactive 2D stadium map shown when WebGL is unavailable.
 * It uses the same live section data and drives the same seat-selection panel.
 */
export function FallbackStadium2D({ layout, focusedSection, selectedSeatIds, onSelectSection }: Props) {
  const selectedSections = new Set<number>();
  for (const s of layout.seats) {
    if (selectedSeatIds.has(s[0])) selectedSections.add(s[1]);
  }
  const maxX = Math.max(...layout.sections.map((s) => Math.abs(s.center[0])), 70);
  const maxZ = Math.max(...layout.sections.map((s) => Math.abs(s.center[2])), 50);
  const scale = Math.min(330 / maxX, 235 / maxZ);

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#11241a_0%,#060a07_55%,#030504_100%)] p-4 pt-24 md:p-10">
      <div className="pointer-events-none absolute left-6 top-24 hidden max-w-xs md:block">
        <div className="eyebrow">2D stadium map</div>
        <p className="mt-3 text-sm leading-relaxed text-ash">
          3D graphics are not available on this device. The full bowl and every seat are still selectable below.
        </p>
      </div>
      <svg viewBox="0 0 900 640" className="h-full w-full max-h-[680px]" role="group" aria-label="Interactive 2D stadium section map">
        <defs>
          <radialGradient id="nx2d-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c8ff3d" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#c8ff3d" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="nx2d-turf" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1f6d38" />
            <stop offset="0.5" stopColor="#247840" />
            <stop offset="1" stopColor="#1d6936" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="900" height="640" fill="url(#nx2d-glow)" />
        {/* Outer bowl footprint */}
        <rect x="60" y="55" width="780" height="530" rx="120" fill="none" stroke="#1e2b22" strokeWidth="2" />
        <rect x="120" y="100" width="660" height="440" rx="100" fill="rgba(255,255,255,0.018)" stroke="#243329" strokeWidth="1.5" />

        {/* Pitch */}
        <g transform="translate(450 320)">
          <rect x="-150" y="-92" width="300" height="184" rx="4" fill="url(#nx2d-turf)" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <line x1="0" y1="-92" x2="0" y2="92" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <circle cx="0" cy="0" r="26" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <circle cx="0" cy="0" r="2.5" fill="rgba(255,255,255,0.8)" />
          <rect x="-150" y="-46" width="44" height="92" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <rect x="106" y="-46" width="44" height="92" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <rect x="-150" y="-20" width="16" height="40" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <rect x="134" y="-20" width="16" height="40" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <text x="0" y="0" textAnchor="middle" dy="62" fill="#f2f5ee" fontSize="13" fontFamily="IBM Plex Mono, monospace" letterSpacing="3" opacity="0.8">PITCH</text>
        </g>

        {/* Sections */}
        {layout.sections.map((s, i) => {
          const cx = 450 + s.center[0] * scale;
          const cy = 320 + s.center[2] * scale;
          const color = CATEGORY_META[s.category].color;
          const dim = focusedSection !== null && focusedSection !== i;
          const soldOut = s.available === 0;
          return (
            <g
              key={s.id}
              transform={`translate(${cx} ${cy})`}
              role="button"
              tabIndex={0}
              aria-label={`Section ${s.code}, ${CATEGORY_META[s.category].label}, ${s.available} available`}
              onClick={() => onSelectSection(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSection(i);
                }
              }}
              style={{ cursor: 'pointer', opacity: soldOut ? 0.35 : dim ? 0.42 : 1, outline: 'none' }}
            >
              <rect
                x="-27" y="-15" width="54" height="30" rx="9"
                fill={focusedSection === i ? color : 'rgba(8,12,9,0.86)'}
                stroke={focusedSection === i || selectedSections.has(i) ? color : color}
                strokeWidth={focusedSection === i || selectedSections.has(i) ? 2.6 : 1.4}
              />
              <text x="0" y="1" textAnchor="middle" dominantBaseline="middle" fontSize="12" fontWeight="700"
                fontFamily="IBM Plex Mono, monospace" fill={focusedSection === i ? '#050706' : color} letterSpacing="0.5">
                {s.code}
              </text>
              <text x="0" y="25" textAnchor="middle" fontSize="9" fontFamily="Manrope, sans-serif" fill="#93a096">
                {s.available > 0 ? `${s.available} left` : 'Sold out'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
