import { useId } from 'react';

type Variant = 'arena' | 'lumen' | 'prisma';

interface Props {
  variant?: Variant;
  accent?: string;
  className?: string;
}

const PALETTES: Record<Variant, { accent: string; top: string; bottom: string; mid: string }> = {
  arena: { accent: '#C8FF3D', top: '#0B1A12', mid: '#07100c', bottom: '#020403' },
  lumen: { accent: '#6FD6FF', top: '#0A1826', mid: '#060f18', bottom: '#020406' },
  prisma: { accent: '#FFB86B', top: '#24140A', mid: '#100a06', bottom: '#040302' },
};

export function posterVariantForSlug(slug: string): Variant {
  if (slug.includes('lumen')) return 'lumen';
  if (slug.includes('prisma')) return 'prisma';
  return 'arena';
}

/**
 * Brand-illustrated stadium poster used for cards, editorial panels and
 * fallbacks. It is decorative vector art — the real stadium is fully 3D.
 */
export function StadiumPoster({ variant = 'arena', accent, className = '' }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const p = PALETTES[variant];
  const a = accent || p.accent;

  const beams = [
    { from: [110, 70], to: [560, 500] },
    { from: [1090, 70], to: [640, 500] },
    { from: [235, 40], to: [585, 490] },
    { from: [965, 40], to: [615, 490] },
  ] as const;

  const roofLights = Array.from({ length: 28 }, (_, i) => {
    const theta = (i / 28) * Math.PI * 2;
    return { x: 600 + Math.cos(theta) * 500, y: 505 + Math.sin(theta) * 194, o: 0.3 + ((i * 7) % 5) * 0.13 };
  });

  return (
    <svg viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.top} />
          <stop offset="0.52" stopColor={p.mid} />
          <stop offset="1" stopColor={p.bottom} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`} cx="50%" cy="66%" r="60%">
          <stop offset="0" stopColor={a} stopOpacity="0.34" />
          <stop offset="0.45" stopColor={a} stopOpacity="0.1" />
          <stop offset="1" stopColor={a} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`beam-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="0.6" stopColor={a} stopOpacity="0.05" />
          <stop offset="1" stopColor={a} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`turf-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1b6b37" />
          <stop offset="0.5" stopColor="#268044" />
          <stop offset="1" stopColor="#1a6333" />
        </linearGradient>
        <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.mid} stopOpacity="0" />
          <stop offset="0.55" stopColor={p.bottom} stopOpacity="0.5" />
          <stop offset="1" stopColor={p.bottom} stopOpacity="0.96" />
        </linearGradient>
        <radialGradient id={`roof-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0.55" stopColor="#060b08" stopOpacity="0" />
          <stop offset="0.82" stopColor="#121b15" stopOpacity="0.9" />
          <stop offset="1" stopColor="#0a100c" stopOpacity="0.2" />
        </radialGradient>
        <filter id={`blur-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
      </defs>

      <rect width="1200" height="760" fill={`url(#bg-${uid})`} />
      <rect width="1200" height="760" fill={`url(#glow-${uid})`} />

      {/* distant city / horizon haze */}
      <g opacity="0.55">
        {Array.from({ length: 42 }, (_, i) => {
          const x = (i * 137) % 1200;
          const h = 12 + ((i * 29) % 44);
          return <rect key={i} x={x} y={512 - h} width={12 + ((i * 7) % 22)} height={h} fill="#0b120e" />;
        })}
        {Array.from({ length: 36 }, (_, i) => (
          <circle key={i} cx={(i * 173 + 40) % 1200} cy={480 + ((i * 17) % 34)} r="1.3" fill={i % 3 === 0 ? a : '#ffffff'} opacity={0.2 + (i % 4) * 0.1} />
        ))}
      </g>

      {/* floodlight beams */}
      {beams.map((b, i) => (
        <polygon
          key={i}
          points={`${b.from[0]},${b.from[1]} ${b.from[0] - 34},${b.from[1]} ${b.to[0] - 90},${b.to[1]} ${b.to[0] + 90},${b.to[1]} ${b.from[0] + 34},${b.from[1]}`}
          fill={`url(#beam-${uid})`}
          opacity={i < 2 ? 0.8 : 0.5}
        />
      ))}

      {/* accent halo under the stadium */}
      <ellipse cx="600" cy="560" rx="520" ry="200" fill={a} opacity="0.2" filter={`url(#blur-${uid})`} />

      {/* Outer facade and ribs */}
      <ellipse cx="600" cy="508" rx="536" ry="216" fill="#070c09" stroke="#1b2720" strokeWidth="2" />
      <ellipse cx="600" cy="508" rx="528" ry="208" fill="none" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="24" strokeDasharray="3 12" />
      <ellipse cx="600" cy="508" rx="536" ry="216" fill="none" stroke={a} strokeOpacity="0.55" strokeWidth="2" strokeDasharray="180 500" />

      {/* Roof ring */}
      <ellipse cx="600" cy="492" rx="478" ry="190" fill="#0d1510" stroke="#243329" strokeWidth="2" />
      <ellipse cx="600" cy="492" rx="474" ry="186" fill="none" stroke={a} strokeOpacity="0.5" strokeWidth="2.5" />
      <ellipse cx="600" cy="494" rx="430" ry="170" fill="#050906" />
      <ellipse cx="600" cy="490" rx="452" ry="180" fill="none" stroke="#0b120e" strokeWidth="26" opacity="0.85" />

      {/* Seat tiers (dashed rings suggest individual sections) */}
      <ellipse cx="600" cy="516" rx="386" ry="146" fill="#070d0a" />
      <ellipse cx="600" cy="510" rx="350" ry="132" fill="none" stroke="#8fa8c8" strokeOpacity="0.27" strokeWidth="34" strokeDasharray="17 5" />
      <ellipse cx="600" cy="510" rx="292" ry="108" fill="none" stroke="#c8ff3d" strokeOpacity="0.55" strokeWidth="30" strokeDasharray="15 5" />
      <ellipse cx="600" cy="510" rx="236" ry="86" fill="none" stroke="#8fa8c8" strokeOpacity="0.62" strokeWidth="26" strokeDasharray="13 4" />
      <ellipse cx="600" cy="510" rx="410" ry="158" fill={`url(#roof-${uid})`} />

      {/* Pitch */}
      <g transform="translate(600 516) scale(1 0.46) rotate(-6)">
        <rect x="-214" y="-140" width="428" height="280" rx="10" fill="#0b2416" />
        <rect x="-196" y="-126" width="392" height="252" rx="5" fill={`url(#turf-${uid})`} stroke="rgba(255,255,255,0.72)" strokeWidth="2.4" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={-196 + i * (392 / 12)} y="-126" width={392 / 12} height="252" fill={i % 2 === 0 ? '#ffffff' : '#000000'} opacity={i % 2 === 0 ? 0.045 : 0.045} />
        ))}
        <line x1="0" y1="-126" x2="0" y2="126" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" />
        <circle cx="0" cy="0" r="38" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" />
        <circle cx="0" cy="0" r="3.2" fill="rgba(255,255,255,0.85)" />
        <rect x="-196" y="-66" width="58" height="132" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" />
        <rect x="138" y="-66" width="58" height="132" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" />
        <rect x="-196" y="-28" width="20" height="56" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" />
        <rect x="176" y="-28" width="20" height="56" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" />
        <circle cx="-140" cy="0" r="3" fill="rgba(255,255,255,0.85)" />
        <circle cx="140" cy="0" r="3" fill="rgba(255,255,255,0.85)" />
      </g>

      {/* Roof lights */}
      {roofLights.map((l, i) => (
        <circle key={i} cx={l.x} cy={l.y} r={i % 4 === 0 ? 3.2 : 2} fill={i % 5 === 0 ? '#ffffff' : a} opacity={l.o} />
      ))}

      {/* Foreground haze + a few warm sparks */}
      <rect x="0" y="470" width="1200" height="290" fill={`url(#fade-${uid})`} />
      {Array.from({ length: 22 }, (_, i) => (
        <circle key={i} cx={(i * 211 + 90) % 1200} cy={600 + ((i * 47) % 130)} r={0.8 + (i % 3) * 0.7} fill={i % 2 ? a : '#ffffff'} opacity={0.15 + (i % 4) * 0.08} />
      ))}
    </svg>
  );
}
