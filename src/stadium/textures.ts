import * as THREE from 'three';

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  return [c, ctx];
}

const PITCH_W = 113;
const PITCH_D = 76;

/** Mowed stripes + full FIFA-style markings, drawn once to a canvas texture. */
export function makePitchTexture(): THREE.CanvasTexture {
  const ppm = 16;
  const W = PITCH_W * ppm;
  const H = PITCH_D * ppm;
  const [c, ctx] = canvas2d(W, H);

  const X = (x: number) => (x + PITCH_W / 2) * ppm;
  const Z = (z: number) => (z + PITCH_D / 2) * ppm;

  // Surrounding apron turf
  ctx.fillStyle = '#164a2a';
  ctx.fillRect(0, 0, W, H);

  const fx0 = -52.5, fx1 = 52.5, fz0 = -34, fz1 = 34;
  const bands = 16;
  const bandW = (fx1 - fx0) / bands;
  for (let i = 0; i < bands; i++) {
    const x0 = X(fx0 + i * bandW);
    const x1 = X(fx0 + (i + 1) * bandW);
    ctx.fillStyle = i % 2 === 0 ? '#21733a' : '#1b6432';
    ctx.fillRect(x0, Z(fz0), x1 - x0 + 1, Z(fz1) - Z(fz0));
    // Subtle mowing sheen
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.035)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.05)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, Z(fz0), x1 - x0 + 1, Z(fz1) - Z(fz0));
  }

  // Vignette for depth
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // Pitch markings
  const lw = 0.13 * ppm;
  ctx.strokeStyle = 'rgba(245,250,240,0.92)';
  ctx.fillStyle = 'rgba(245,250,240,0.92)';
  ctx.lineWidth = lw;
  ctx.lineCap = 'butt';

  const line = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.beginPath();
    ctx.moveTo(X(x1), Z(z1));
    ctx.lineTo(X(x2), Z(z2));
    ctx.stroke();
  };
  const rect = (x0: number, z0: number, x1: number, z1: number) => {
    ctx.strokeRect(X(x0), Z(z0), X(x1) - X(x0), Z(z1) - Z(z0));
  };
  const arc = (cx: number, cz: number, r: number, a0: number, a1: number) => {
    ctx.beginPath();
    ctx.arc(X(cx), Z(cz), r * ppm, a0, a1);
    ctx.stroke();
  };
  const dot = (cx: number, cz: number, r: number) => {
    ctx.beginPath();
    ctx.arc(X(cx), Z(cz), r * ppm, 0, Math.PI * 2);
    ctx.fill();
  };

  rect(fx0, fz0, fx1, fz1);
  line(0, fz0, 0, fz1);
  arc(0, 0, 9.15, 0, Math.PI * 2);
  dot(0, 0, 0.3);

  // Penalty and six-yard areas
  rect(fx0, -20.16, fx0 + 16.5, 20.16);
  rect(fx0, -9.16, fx0 + 5.5, 9.16);
  rect(fx1 - 16.5, -20.16, fx1, 20.16);
  rect(fx1 - 5.5, -9.16, fx1, 9.16);
  dot(fx0 + 11, 0, 0.26);
  dot(fx1 - 11, 0, 0.26);

  // Penalty arcs (only the part outside the box)
  ctx.save();
  ctx.beginPath();
  ctx.rect(X(fx0 + 16.5), 0, (PITCH_W / 2 - (fx0 + 16.5) + 2) * ppm, H);
  ctx.clip();
  arc(fx0 + 11, 0, 9.15, 0, Math.PI * 2);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, X(fx1 - 16.5), H);
  ctx.clip();
  arc(fx1 - 11, 0, 9.15, 0, Math.PI * 2);
  ctx.restore();

  // Corner arcs
  arc(fx0, fz0, 1, 0, Math.PI / 2);
  arc(fx1, fz0, 1, Math.PI / 2, Math.PI);
  arc(fx1, fz1, 1, Math.PI, Math.PI * 1.5);
  arc(fx0, fz1, 1, Math.PI * 1.5, Math.PI * 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Perimeter LED advertising ribbon. */
export function makeLedTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(2048, 96);
  ctx.fillStyle = '#030504';
  ctx.fillRect(0, 0, 2048, 96);
  const grad = ctx.createLinearGradient(0, 0, 2048, 0);
  grad.addColorStop(0, 'rgba(200,255,61,0.14)');
  grad.addColorStop(0.5, 'rgba(200,255,61,0)');
  grad.addColorStop(1, 'rgba(200,255,61,0.14)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 96);
  ctx.textBaseline = 'middle';
  ctx.font = '700 50px "Space Grotesk Variable", "Arial Black", Arial, sans-serif';
  const lime = '#C8FF3D';
  const white = '#F2F5EE';
  const parts: [string, string][] = [
    ['NEXORA', lime],
    ['  ·  ', '#4a5a4d'],
    ['THE NEXT DIMENSION OF SPORTS', white],
    ['  ·  ', '#4a5a4d'],
    ['NEXORA', lime],
    ['  ·  ', '#4a5a4d'],
    ['MATCHDAY LIVE', white],
    ['  ·  ', '#4a5a4d'],
  ];
  const total = parts.reduce((w, [t]) => w + ctx.measureText(t).width, 0);
  let x = (2048 - total) / 2;
  for (const [t, color] of parts) {
    ctx.fillStyle = color;
    ctx.fillText(t, x, 52);
    x += ctx.measureText(t).width;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Big stadium video board, e.g. NEXORA branding / match title. */
export function makeScreenTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(1024, 360);
  const bg = ctx.createLinearGradient(0, 0, 1024, 360);
  bg.addColorStop(0, '#070d09');
  bg.addColorStop(0.55, '#0f1a10');
  bg.addColorStop(1, '#050706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 360);

  // Diagonal light streaks
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(700, 0);
  ctx.lineTo(840, 0);
  ctx.lineTo(560, 360);
  ctx.lineTo(420, 360);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.1;
  ctx.beginPath();
  ctx.moveTo(880, 0);
  ctx.lineTo(930, 0);
  ctx.lineTo(650, 360);
  ctx.lineTo(600, 360);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = '600 22px "IBM Plex Mono", Consolas, monospace';
  ctx.fillText('NEXORA  ·  LIVE', 54, 70);

  ctx.fillStyle = '#F2F5EE';
  ctx.font = '800 100px "Space Grotesk Variable", "Arial Black", Arial, sans-serif';
  ctx.fillText(title.slice(0, 22), 50, 190);
  ctx.fillStyle = accent;
  ctx.fillRect(54, 218, 120, 6);
  ctx.fillStyle = '#a9b5ab';
  ctx.font = '600 28px "Space Grotesk Variable", Arial, sans-serif';
  ctx.fillText(subtitle.slice(0, 48).toUpperCase(), 54, 278);

  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 1008, 344);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Large transparent NEXORA wordmark placed on the exterior facade. */
export function makeFacadeBrandTexture(accent: string): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(2048, 512);
  ctx.clearRect(0, 0, 2048, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 280px "Space Grotesk Variable", "Arial Black", Arial, sans-serif';
  const word = 'NEXORA';
  const spacing = 28;
  let total = 0;
  for (const ch of word) total += ctx.measureText(ch).width + spacing;
  total -= spacing;
  let x = (2048 - total) / 2;
  for (const ch of word) {
    const w = ctx.measureText(ch).width;
    ctx.fillStyle = '#F2F5EE';
    ctx.fillText(ch, x + w / 2, 225);
    x += w + spacing;
  }
  // Accent period
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x + 30, 330, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '500 44px "IBM Plex Mono", Consolas, monospace';
  ctx.fillStyle = 'rgba(242,245,238,0.7)';
  ctx.fillText('T H E   N E X T   D I M E N S I O N   O F   S P O R T S', 1024, 440);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Soft radial glow used for ground halos and sky atmosphere. */
export function makeGlowTexture(color = '200,255,61'): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${color},0.55)`);
  g.addColorStop(0.35, `rgba(${color},0.22)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Night sky dome gradient with a faint city glow near the horizon. */
export function makeSkyTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(64, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#010302');
  g.addColorStop(0.45, '#050a08');
  g.addColorStop(0.72, '#0b1510');
  g.addColorStop(0.86, '#16231a');
  g.addColorStop(1, '#050706');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
