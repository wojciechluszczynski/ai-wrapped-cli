/* Direction B. The year as layers: thickness is the true share, and the lower the layer, the harder the work. */
import { INK, LIME, pct, pen, tone } from './pen';
import { drawFacts, factsHeight, planFacts } from './objects';
import { topTheme, type Year } from './types';

export function drawLayers(canvas: HTMLCanvasElement, year: Year, d: boolean, W: number, H: number, k: number) {
  const p = pen(canvas, W, H, k), { c } = p, t = tone(d), m = 64, tall = H / W > 1.5;
  c.fillStyle = d ? '#09090a' : p.lin(0, 0, W, H, 160, ['#ffffff', '#d9dddd']); c.fillRect(0, 0, W, H);
  p.glow(W * 0.2, 0, 900, 760, d ? '120,127,131' : '255,255,255', d ? 0.55 : 1);

  const top = tall ? 170 : 74, title = 'My year with AI', big = p.fit(title, W - m * 2, tall ? 160 : 132, 500, -0.055);
  p.text(title, m - 5, top + big * 0.74, { size: big, track: -0.055, color: t.ink });
  const sub = top + big * 0.74 + 40;

  const foot = H - (tall ? 130 : 54), plan = planFacts(year.facts, tall), factsY = foot - (tall ? 96 : 76) - factsHeight(p, plan, W - m * 2);
  const rows = year.themes.slice().sort((a, b) => a.level - b.level || a.share - b.share), first = topTheme(year), sum = rows.reduce((a, r) => a + r.share, 0);
  const half = tall ? 320 : 350, rise = half * (tall ? 0.42 : 0.36), gap = tall ? 40 : 28, cx = tall ? 190 : 200, side = half / 0.5, a = 0.5, b = rise / side, r = side * 0.13;
  const y0 = sub + (tall ? 60 : 24) + rise, room = factsY - (tall ? 70 : 52) - rise - y0, solid = room - gap * (rows.length - 1), xl = cx - a * (side - 0.586 * r), xr = cx + a * (side - 0.586 * r);
  const plate = (y: number) => { const q = new Path2D(), f = new Path2D(); f.roundRect(0, 0, side, side, r); q.addPath(f, new DOMMatrix([a, b, -a, b, cx, y - rise])); return q; };

  const ys: { y: number; th: number }[] = []; let y = y0;
  for (const row of rows) { const th = (solid * row.share) / sum; ys.push({ y, th }); y += th + gap; }
  const faces = d
    ? [['#4a4f52', '#2a2d2f', '#5a6063', '#191b1c'], ['#3b3f42', '#1f2123']]
    : [['#c3c8ca', '#e9ebeb', '#ffffff', '#aab0b3'], ['#ffffff', '#eceeee']];
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i], { y: yy, th } = ys[i], on = row === first;
    /* the shadow this layer throws on the one below */
    p.shadow(d ? 'rgba(0,0,0,.85)' : 'rgba(40,46,48,.34)', 40, 0, 26);
    const body = plate(yy + th); body.rect(xl, yy, xr - xl, th);
    const side4 = on ? ['#a9ce00', '#c4ef00', '#e6ff66', '#8fae00'] : faces[0];
    const g = c.createLinearGradient(xl, 0, xr, 0); g.addColorStop(0, side4[0]); g.addColorStop(0.44, side4[1]); g.addColorStop(0.5, side4[2]); g.addColorStop(0.56, side4[3]); g.addColorStop(1, side4[0]);
    c.fillStyle = g; c.fill(body); p.noShadow();
    const face = plate(yy); c.fillStyle = on ? p.lin(xl, yy - rise, xr - xl, rise * 2, 180, ['#efff9e', LIME]) : p.lin(xl, yy - rise, xr - xl, rise * 2, 200, faces[1]); c.fill(face);
    c.save(); c.clip(face); c.strokeStyle = `rgba(255,255,255,${on ? 0.95 : d ? 0.34 : 1})`; c.lineWidth = 3; c.stroke(face); c.restore();
  }
  /* the year, printed on the top face */
  const ys0 = side * 0.36; c.save(); c.transform(a, b, -a, b, cx, ys[0].y - rise); c.rotate(-Math.PI / 2); c.translate(-side, 0);
  p.text(String(year.year), side / 2, side / 2 + ys0 * 0.36, { size: ys0, track: -0.06, color: d ? 'rgba(255,255,255,.92)' : INK, align: 'center' }); c.restore();
  const marks = new Map(year.tools.map((x) => [x.name, x.mark]));
  /* every name stands level with its own layer; where layers are thin the names move apart just enough, and only then does the line bend */
  const lx = xr + 64, ns = tall ? 54 : 50, need = tall ? 84 : 70, n = rows.length, hi = factsY - 70;
  const want = ys.map((q) => q.y + q.th / 2), at = want.slice();
  for (let i = 1; i < n; i++) at[i] = Math.max(at[i], at[i - 1] + need);
  const lift = Math.max(0, at[n - 1] - hi); for (let i = 0; i < n; i++) at[i] -= lift;
  for (let i = n - 2; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1] - need);
  /* one size for every name, so the column reads as one list */
  const numW = Math.max(...rows.map((r) => p.width(pct(r.share), ns, 500, -0.05))), nameRoom = W - 40 - (lx - 3 + numW + 26 + Math.round(ns * 0.6) + 22);
  const nameSize = Math.min(...rows.map((r) => p.fit(r.name, nameRoom, 32, 400, -0.02, 24)));
  rows.forEach((row, i) => {
    const from = want[i], to = at[i], on = row === first;
    c.strokeStyle = d ? 'rgba(255,255,255,.3)' : 'rgba(10,10,10,.26)'; c.lineWidth = 2; c.beginPath(); c.moveTo(xr + 10, from);
    if (Math.abs(from - to) > 2) { c.lineTo(xr + 26, from); c.lineTo(lx - 42, to); } c.lineTo(lx - 18, to); c.stroke();
    /* number, then the maker's mark, then the name: each with its own air, so nothing touches */
    const base = to + ns * 0.36, mk = marks.get(row.tool), ms = Math.round(ns * 0.6);
    p.text(pct(row.share), lx - 3, base, { size: ns, track: -0.05, color: t.ink });
    let nx = lx - 3 + numW + 26;
    if (mk) { p.mark(mk, nx, base - ns * 0.36 - ms / 2, ms, on ? t.ink : t.mute); nx += ms + 22; }
    p.text(p.clip(row.name, W - 40 - nx, nameSize, 400, -0.02), nx, base, { size: nameSize, weight: 400, track: -0.02, color: on ? t.ink : t.mute });
  });

  drawFacts(p, d, plan, m, factsY, W - m * 2);
  p.sign(m, foot, t.mute);
}
