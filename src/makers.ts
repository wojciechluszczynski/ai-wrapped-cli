/* Direction C. The year by tool: the frame is cut in true proportion and every maker's mark gets a field of its own.
   Words never enter that field. */
import { drawFacts, factsHeight, planFacts } from './objects';
import { INK, LIME, pct, pen } from './pen';
import { toolsByShare, type Year } from './types';

/* Under the name "Claude", the model "Claude Opus 5.5" becomes "Opus 5.5", so the line reads "Claude Opus 5.5" and not
   "Claude Claude Opus 5.5". Both come from the pasted answer, so this compares text and never builds a pattern from it. */
function withoutName(model: string | undefined, name: string) {
  if (!model || model.length <= name.length || model.slice(0, name.length).toLowerCase() !== name.toLowerCase()) return model;
  const rest = model.slice(name.length);
  return /^\s/.test(rest) ? rest.trimStart() : model;
}

export function drawMakers(canvas: HTMLCanvasElement, year: Year, d: boolean, W: number, H: number, k: number) {
  const p = pen(canvas, W, H, k), { c } = p, m = 64, tall = H / W > 1.5, mute = d ? '#a7adb0' : '#555b5d';
  const tools = toolsByShare(year).slice(0, 4), sum = tools.reduce((a, x) => a + x.share, 0), foot = H - (tall ? 130 : 54);
  const plan = planFacts(year.facts, tall), factsY = foot - (tall ? 96 : 76) - factsHeight(p, plan, W - m * 2), area = factsY - (tall ? 70 : 56);
  c.fillStyle = d ? '#070708' : p.lin(0, area, W, H - area, 180, ['#ffffff', '#eceeee']); c.fillRect(0, 0, W, H);
  /* the first tool takes the full width, the others share the row under it: the areas are the true shares, except that a very small one keeps room for its number */
  /* the first field is tall enough for the title, a clear gap, the big number and its name; never less */
  const big = tall ? 250 : 220, ty = tall ? 170 : 96, ts = tall ? 66 : 58, need = ty + 64 + big * 0.74 + 66 + 52;
  const rest = sum - tools[0].share, h1 = Math.max(need, area * Math.max(0.43, Math.min(0.64, tools[0].share / sum))), floor = 0.24, others = tools.slice(1).map((t) => Math.max(floor, t.share / rest)), wide = others.reduce((a, b) => a + b, 0); let x = 0;
  const parts = tools.map((tool, i) => { if (!i) return { tool, x: 0, y: 0, w: W, h: rest ? h1 : area }; const w = (W * others[i - 1]) / wide, q = { tool, x, y: h1, w, h: area - h1 }; x += w; return q; });
  const look = d
    ? [{ bg: ['#e9ff80', LIME, LIME], ink: INK, mark: INK }, { bg: ['#6a7275', '#25282a', '#141617'], ink: '#ffffff', mark: '#ffffff' }, { bg: ['#1f2223', '#0f1011'], ink: '#ffffff', mark: '#ffffff' }, { bg: ['#050505', '#050505'], ink: '#ffffff', mark: '#ffffff' }]
    : [{ bg: ['#f1ffab', LIME, LIME], ink: INK, mark: INK }, { bg: ['#ffffff', '#f4f5f5', '#dfe2e3'], ink: INK, mark: INK }, { bg: ['#d3d8d9', '#bcc2c4'], ink: INK, mark: INK }, { bg: ['#a3aaac', '#949b9e'], ink: INK, mark: INK }];
  const ns = rest ? p.fit('00%', Math.min(...parts.slice(1).map((o) => o.w)) - 72, tall ? 150 : 132, 500, -0.04) : 0;
  parts.forEach((q, i) => {
    const l = look[i], px = q.x + (q.x === 0 ? m : 40);
    c.fillStyle = p.lin(q.x, q.y, q.w, q.h, 155, l.bg); c.fillRect(q.x, q.y, q.w + 1, q.h + 1);
    const place = (x0: number, y0: number, x1: number, y1: number, right: boolean) => { const s = Math.min(x1 - x0, y1 - y0); const sx = right ? x1 - s : x0, sy = y0 + (y1 - y0 - s) / 2; if (q.tool.mark) p.mark(q.tool.mark, sx, sy, s, l.mark); else p.text(q.tool.name[0], sx + s / 2, sy + s * 0.86, { size: s, track: 0, color: l.mark, align: 'center' }); };
    if (!i) {
      const base = q.y + q.h - 52, nw = p.width(pct(q.tool.share), big, 500, -0.04);
      p.text(pct(q.tool.share), px - big * 0.04, base - 66, { size: big, track: -0.04, color: l.ink });
      const full = [q.tool.name, withoutName(q.tool.model, q.tool.name)].filter(Boolean).join(' '), fs = p.fit(full, nw + 90, 50, 500, -0.035, 34);
      p.text(p.clip(full, nw + 90, fs, 500, -0.035), px, base, { size: fs, track: -0.035, color: l.ink });
      place(Math.max(px + nw + 110, m + p.width(`My ${year.year} with AI`, ts, 500, -0.045) + 80), q.y + (tall ? 120 : 46), W - m, q.y + Math.min(q.h, 620) - 46, true);
    } else {
      const base = q.y + q.h - 46; const ts = p.fit(q.tool.name, q.x + q.w - px - 20, 46, 500, -0.035, 26); p.text(q.tool.name, px, base, { size: ts, track: -0.035, color: l.ink });
      p.text(pct(q.tool.share), px - ns * 0.04, base - 58, { size: ns, track: -0.04, color: l.ink });
      const tw = Math.max(p.width(pct(q.tool.share), ns, 500, -0.04), p.width(q.tool.name, 46, 500, -0.035)), side = q.w - (px - q.x) - tw - 60 - (q.x + q.w >= W - 1 ? m : 46), above = base - 58 - ns * 0.74 - 40 - q.y - 46;
      const edge = q.x + q.w >= W - 1 ? m : 46; /* at the frame edge a mark keeps the same margin as the type */
      if (side > above) place(q.x + q.w - edge - side, q.y + 46, q.x + q.w - edge, q.y + q.h - 46, true); else place(px, q.y + 46, q.x + q.w - edge, q.y + 46 + above, q.w > above * 1.8);
    }
  });
  p.text(`My ${year.year} with AI`, m - 2, ty, { size: ts, track: -0.045, color: INK });

  drawFacts(p, d, plan, m, factsY, W - m * 2);
  p.sign(m, foot, mute);
}
