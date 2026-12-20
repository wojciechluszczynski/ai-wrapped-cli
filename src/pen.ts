/* Small drawing kit over a 2D canvas. No canvas filters: Safari does not have them, and the picture is made in the visitor's browser. */
export const LIME = '#D2FF00';
export const INK = '#0a0a0a';
const FACE = 'wojciech-io, system-ui, sans-serif';
const WL = 'M11.4 26h7.6V39.5a4.6 4.6 0 0 0 9.2 0V26h7.6V39.5a4.6 4.6 0 0 0 9.2 0V11.5h7.6V39.5A12.2 12.2 0 0 1 32 48.348A12.2 12.2 0 0 1 11.4 39.5z';

export interface TextStyle { size?: number; weight?: number; track?: number; color?: string | CanvasGradient; align?: 'left' | 'right' | 'center' }
type Stop = string | [string, number];
export type Pen = ReturnType<typeof pen>;

export function pen(canvas: HTMLCanvasElement, W: number, H: number, k: number) {
  canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.setTransform(k, 0, 0, k, 0, 0); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const spaced: boolean = 'letterSpacing' in c;
  const font = (size: number, weight: number, track: number) => { c.font = `${weight} ${size}px ${FACE}`; if (spaced) c.letterSpacing = `${track * size}px`; };
  /* Tight tracking is for display sizes only; the smaller the type, the more air it gets, whatever the caller asked for. */
  const air = (size: number, track: number) => Math.max(track, size >= 120 ? -0.05 : size >= 80 ? -0.035 : size >= 50 ? -0.022 : size >= 34 ? -0.012 : -0.005);
  const width = (s: string, size: number, weight = 500, track = -0.03) => { track = air(size, track); font(size, weight, track); const w = c.measureText(s).width; return spaced ? w - track * size : w + track * size * (s.length - 1); };
  const text = (s: string, x: number, y: number, o: TextStyle = {}) => {
    const { size = 40, weight = 500, color = INK, align = 'left' } = o, track = air(size, o.track ?? -0.03);
    const w = width(s, size, weight, track); const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    c.fillStyle = color;
    if (spaced) c.fillText(s, x0, y); else { let cx = x0; for (const ch of s) { c.fillText(ch, cx, y); cx += c.measureText(ch).width + track * size; } }
    return w;
  };
  /* The largest size at which the text fits the width. */
  const fit = (s: string, max: number, size: number, weight = 500, track = -0.03, min = 20) => { let z = size; while (z > min && width(s, z, weight, track) > max) z -= 1; return z; };
  const clip = (s: string, max: number, size: number, weight = 500, track = -0.03) => { if (width(s, size, weight, track) <= max) return s; let t = s; while (t.length > 1 && width(`${t.trimEnd()}…`, size, weight, track) > max) t = t.slice(0, -1); return `${t.trimEnd()}…`; };
  const wrap = (s: string, max: number, size: number, weight = 400, track = -0.02, most = 3) => {
    const out: string[] = []; let line = '';
    for (const word of s.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (width(next, size, weight, track) <= max || !line) line = next; else { out.push(line); line = word; } }
    if (line) out.push(line);
    if (out.length > most) { out.length = most; out[most - 1] = clip(`${out[most - 1]}…`, max, size, weight, track); }
    return out;
  };
  /* One line when it fits, otherwise two lines of about the same length. */
  const even = (s: string, max: number, size: number, weight = 500, track = -0.035) => {
    if (width(s, size, weight, track) <= max) return [s];
    const words = s.split(/\s+/); let best = [clip(s, max, size, weight, track)], low = Infinity;
    for (let i = 1; i < words.length; i++) { const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], wide = Math.max(...two.map((l) => width(l, size, weight, track))); if (wide < low) { low = wide; best = two; } }
    return best.map((l) => clip(l, max, size, weight, track));
  };
  const lin = (x: number, y: number, w: number, h: number, deg: number, stops: Stop[]) => {
    const a = (deg * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(w * dx) + Math.abs(h * dy), cx = x + w / 2, cy = y + h / 2;
    const g = c.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
    stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[1], s[0]) : g.addColorStop(i / (stops.length - 1), s)));
    return g;
  };
  /* A soft light. rgb = 'r,g,b'; x, y is the centre. */
  const glow = (x: number, y: number, rx: number, ry: number, rgb: string, a = 1) => {
    c.save(); c.translate(x, y); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    ([[0, 1], [0.25, 0.86], [0.45, 0.56], [0.65, 0.26], [0.82, 0.08], [1, 0]] as const).forEach(([o, v]) => g.addColorStop(o, `rgba(${rgb},${a * v})`));
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  };
  const shadow = (color: string, blur: number, ox = 0, oy = 0) => { c.shadowColor = color; c.shadowBlur = blur * k; c.shadowOffsetX = ox * k; c.shadowOffsetY = oy * k; };
  const noShadow = () => { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0; };
  const mark = (d: string, x: number, y: number, size: number, color: string | CanvasGradient, grid = 24) => { c.save(); c.translate(x, y); c.scale(size / grid, size / grid); c.fillStyle = color; c.fill(new Path2D(d)); c.restore(); };
  /* The signature: the small mark and the address, nothing more. */
  const sign = (x: number, y: number, color: string) => { mark(WL, x - 7, y - 33, 44, color, 64); text('wojciech.io/wrapped', x + 46, y, { size: 30, weight: 400, track: -0.015, color }); };
  return { c, W, H, k, width, text, fit, clip, wrap, even, lin, glow, shadow, noShadow, mark, sign };
}

export const tone = (d: boolean) => ({ ink: d ? '#ffffff' : INK, mute: d ? '#a7adb0' : '#555b5d', line: d ? 'rgba(255,255,255,.2)' : 'rgba(10,10,10,.16)' });
export const pct = (n: number) => `${Math.round(n)}%`;

/* Seeded numbers: the same year always gives the same picture. */
export function seeded(s: string) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
