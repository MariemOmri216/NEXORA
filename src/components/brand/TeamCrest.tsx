import { useId } from 'react';

interface Props {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  name?: string;
  className?: string;
}

function readableText(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.42 ? '#050706' : '#FFFFFF';
}

/** Brand-safe monogram crest for a team (no third-party logo assets). */
export function TeamCrest({ shortName, primaryColor, secondaryColor, name, className = 'h-11 w-11' }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const text = readableText(primaryColor);
  return (
    <svg viewBox="0 0 64 68" className={className} role="img" aria-label={name ? `${name} crest` : `${shortName} crest`}>
      <defs>
        <clipPath id={`crest-${id}`}>
          <path d="M32 3 57 11v20c0 16-10.5 26-25 31C17.5 57 7 47 7 31V11z" />
        </clipPath>
        <linearGradient id={`shine-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.28" />
        </linearGradient>
      </defs>
      <path d="M32 3 57 11v20c0 16-10.5 26-25 31C17.5 57 7 47 7 31V11z" fill={primaryColor} />
      <g clipPath={`url(#crest-${id})`}>
        <path d="M-4 46 46 -4h14L10 46z" fill={secondaryColor} opacity="0.9" />
        <path d="M18 60 64 14v10L28 60z" fill={secondaryColor} opacity="0.9" />
        <rect width="64" height="68" fill={`url(#shine-${id})`} />
        <text
          x="32" y="38.5" textAnchor="middle" fontFamily="Space Grotesk Variable, Arial, sans-serif"
          fontWeight="800" fontSize={shortName.length > 3 ? 13 : 16} letterSpacing="-0.5"
          fill={text} stroke={text === '#FFFFFF' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.3)'} strokeWidth="0.9"
          paintOrder="stroke"
        >
          {shortName}
        </text>
      </g>
      <path d="M32 3 57 11v20c0 16-10.5 26-25 31C17.5 57 7 47 7 31V11z" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="1.6" />
    </svg>
  );
}
