/* Direction A. The year as a map: every theme is a country, its area is its true share, and the biggest one is lit.
   A tag floats over each country, so no word ever sits on the dots. */
import { INK, LIME, pct, pen, seeded, tone, type Pen } from './pen';
import { drawFacts, factsHeight, planFacts } from './objects';
import { topTheme, type Theme, type Year } from './types';

interface Box { x: number; y: number; w: number; h: number }
interface Cell { i: number; j: number; x: number; y: number; sx: number; sy: number; z: number }
interface Tag { th: Theme; hot: boolean; w: number; h: number; x: number; y: number }

function noise(rand: () => number) {
  const p = Array.from({ length: 512 }, () => rand() * 2 - 1);
  const at = (x: number, y: number) => p[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 511];
  const s = (t: number) => t * t * (3 - 2 * t);
  const one = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  return (x: number, y: number) => one(x, y) * 0.7 + one(x * 2.1 + 9, y * 2.1) * 0.3;
}

const STEPS = 60, PITCH = 14;
const away = (keep: Box[], x: number, y: number) => Math.min(...keep.map((b) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h))));

/* The land and its countries. The coast is one calm swell; the countries are a power diagram, adjusted until every area matches its share. */
function countries(year: Year, W: number, H: number, keep: Box[], salt: number) {
  const rand = seeded(year.themes.map((t) => t.name + t.share).join('|') + salt), n = noise(rand), warp = noise(rand);
  const cols = Math.ceil(W / PITCH) + 1, rows = Math.ceil(H / PITCH) + 1, cells: Cell[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * PITCH + PITCH / 2, y = j * PITCH + PITCH / 2, a = away(keep, x, y);
    if (a < 34) continue;
    if (Math.min(1, a / 130) + n(x / 280, y / 280) * 1.1 < 0.52) continue;
    cells.push({ i, j, x, y, sx: x + warp(x / 160, y / 160) * 60, sy: y + warp(x / 160 + 40, y / 160) * 60, z: -1 });
  }
  const k = year.themes.length, want = year.themes.map((t) => Math.max(4, t.share)), sum = want.reduce((a, b) => a + b, 0);
  const cx = cells.reduce((a, c) => a + c.x, 0) / cells.length, cy = cells.reduce((a, c) => a + c.y, 0) / cells.length;
  const seeds = want.map((_, i) => { const a = i * 2.4 + rand() * 0.9, r = 90 + i * 60; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, w: 0 }; });
  const unit = (W * H) / 60;
  for (let step = 0; step < STEPS; step++) {
    const acc = seeds.map(() => ({ n: 0, x: 0, y: 0 }));
    for (const c of cells) {
      let best = Infinity, z = 0;
      for (let s = 0; s < k; s++) { const d = (c.sx - seeds[s].x) ** 2 + (c.sy - seeds[s].y) ** 2 - seeds[s].w; if (d < best) { best = d; z = s; } }
      c.z = z; acc[z].n++; acc[z].x += c.x; acc[z].y += c.y;
    }
    if (step < STEPS - 1) seeds.forEach((s, i) => { const a = acc[i]; if (a.n && step < STEPS - 18) { s.x += (a.x / a.n - s.x) * 0.35; s.y += (a.y / a.n - s.y) * 0.35; } s.w += (want[i] / sum - a.n / cells.length) * unit * 2.2; });
  }
  /* a border is a clear channel: every dot that touches another country goes, on both sides */
  const grid = new Int8Array(cols * rows).fill(-2); for (const c of cells) grid[c.j * cols + c.i] = c.z;
  const get = (i: number, j: number) => (i < 0 || j < 0 || i >= cols || j >= rows ? -2 : grid[j * cols + i]);
  const cut = cells.filter((c) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([di, dj]) => { const o = get(c.i + di, c.j + dj); return o >= 0 && o !== c.z; }));
  for (const c of cut) c.z = -1;
  for (const c of cells) grid[c.j * cols + c.i] = c.z;
  return { cells, cols, rows, get };
}

/* A tag: the maker's mark, the theme and its share, on a chip that throws a soft shadow on the map. */
function tagSize(p: Pen, th: Theme, hot: boolean, mark: boolean, most: number) {
  const fs = hot ? 54 : 30, h = hot ? 108 : 60, pad = hot ? 34 : 20, ms = hot ? 50 : 28, gap = hot ? 18 : 10;
  const num = p.width(pct(th.share), fs, 500, -0.02), room = most - pad * 2 - (mark ? ms + gap : 0) - num - gap * 1.5;
  const name = p.clip(th.name, room, fs, 500, -0.02), w = pad * 2 + (mark ? ms + gap : 0) + p.width(name, fs, 500, -0.02) + gap * 1.5 + num;
  return { fs, h, pad, ms, gap, name, w };
}

function drawTag(p: Pen, d: boolean, t: Tag, mark: string | undefined, s: ReturnType<typeof tagSize>) {
  const { c } = p, r = s.h * 0.3;
  c.beginPath(); c.roundRect(t.x, t.y, t.w, s.h, r);
  p.shadow(d ? 'rgba(0,0,0,.8)' : 'rgba(30,34,36,.3)', t.hot ? 60 : 40, 0, t.hot ? 26 : 18);
  c.fillStyle = t.hot ? p.lin(t.x, t.y, t.w, s.h, 170, ['#efffa0', LIME]) : d ? p.lin(t.x, t.y, t.w, s.h, 170, ['#3a3e41', '#232628']) : p.lin(t.x, t.y, t.w, s.h, 170, ['#ffffff', '#f2f4f4']);
  c.fill(); p.noShadow();
  /* the thin bright top edge of the light from above */
  c.save(); c.clip(); c.strokeStyle = `rgba(255,255,255,${t.hot || !d ? 0.95 : 0.22})`; c.lineWidth = 3; c.beginPath(); c.roundRect(t.x, t.y + 1.5, t.w, s.h + 30, r); c.stroke(); c.restore();
  const ink = t.hot || !d ? INK : '#ffffff', mute = t.hot ? 'rgba(10,10,10,.58)' : d ? '#a7adb0' : '#6c7275', base = t.y + s.h / 2 + s.fs * 0.35;
  let x = t.x + s.pad;
  if (mark) { p.mark(mark, x, t.y + (s.h - s.ms) / 2, s.ms, ink); x += s.ms + s.gap; }
  x += p.text(s.name, x, base, { size: s.fs, track: -0.02, color: ink }) + s.gap * 1.5;
  p.text(pct(t.th.share), x, base, { size: s.fs, track: -0.02, color: mute });
}

/* The last maps, so a change of colours or of a fact does not look for the coast again. Kept in memory only. */
const drawn = new Map<string, unknown>();

export function drawMap(canvas: HTMLCanvasElement, year: Year, d: boolean, W: number, H: number, k: number) {
  const p: Pen = pen(canvas, W, H, k), { c } = p, t = tone(d), m = 64, tall = H / W > 1.5;
  c.fillStyle = d ? '#09090a' : p.lin(0, 0, W, H, 170, ['#ffffff', '#e1e4e4']); c.fillRect(0, 0, W, H);
  p.glow(W * 0.62, tall ? 120 : 0, 900, 720, d ? '120,127,131' : '255,255,255', d ? 0.5 : 1);

  const top = tall ? 170 : 76, big = tall ? 164 : 146, lead = big * 0.97;
  const t1 = `My ${year.year}`, t2 = 'with AI', tw = Math.max(p.width(t1, big, 500, -0.055), p.width(t2, big, 500, -0.055));
  const foot = H - (tall ? 130 : 54), plan = planFacts(year.facts, tall), factsY = foot - (tall ? 96 : 76) - factsHeight(p, plan, W - m * 2);
  /* on a phone the land starts under the title: a thin strip of land beside it reads as a mistake */
  const title: Box = { x: -400, y: -400, w: tall ? W + 800 : 400 + m + tw + 20, h: 400 + top + big * 0.74 + lead + (tall ? 0 : 24) };
  const keep: Box[] = [title, { x: -400, y: factsY - 30, w: W + 800, h: H }];
  const first = topTheme(year), marks = new Map(year.tools.map((x) => [x.name, x.mark]));
  const sizes = year.themes.map((th) => tagSize(p, th, th === first, !!marks.get(th.tool), W - m * 2));

  /* Several coastlines are tried; the one where every tag floats over its own country, clear of the others, wins. Same data, same map. */
  const attempt = (salt: number) => {
    const { cells, cols, rows, get } = countries(year, W, H, keep, salt);
    /* how deep inside its own country every dot lies */
    const deep = new Float32Array(cols * rows);
    let edge: [number, number][] = []; for (const q of cells) { const z = q.z; if (z < 0) continue; const own = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => get(q.i + a, q.j + b) === z); deep[q.j * cols + q.i] = own ? 0 : 1; if (!own) edge.push([q.i, q.j]); }
    for (let level = 2; edge.length && level < 60; level++) { const next: [number, number][] = []; for (const [i, j] of edge) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, z = get(u, v); if (z >= 0 && z === get(i, j) && !deep[v * cols + u]) { deep[v * cols + u] = level; next.push([u, v]); } } edge = next; }
    const order = year.themes.map((th, z) => ({ th, z })).sort((a, b) => b.th.share - a.th.share), tags: Tag[] = []; let score = 0;
    for (const { th, z } of order) {
      const s = sizes[z], own = cells.filter((q) => q.z === z), hot = th === first;
      const ranked = own.map((q) => ({ q, v: deep[q.j * cols + q.i] })).sort((a, b) => b.v - a.v).slice(0, 160);
      let pick: Tag | null = null, best = -Infinity;
      for (const { q, v } of ranked) {
        const x = Math.max(m, Math.min(W - m - s.w, q.x - s.w / 2)), y = Math.max(m * 0.6, Math.min(factsY - 70 - s.h, q.y - s.h / 2));
        const hit = tags.some((o) => x < o.x + o.w + 28 && o.x < x + s.w + 28 && y < o.y + o.h + 28 && o.y < y + s.h + 28) || (x < title.x + title.w + 10 && y < title.y + title.h + 10);
        let inside = 0, other = 0, all = 0; for (let a = x; a <= x + s.w; a += PITCH * 2) for (let b = y; b <= y + s.h; b += PITCH) { all++; const g = get(Math.floor(a / PITCH), Math.floor(b / PITCH)); if (g === z) inside++; else if (g >= 0) other++; }
        /* a tag over somebody else's country would name the wrong land */
        const val = (hit ? -10 : 0) + inside / all - (other / all) * 1.4 + Math.min(v, 12) / 24 - Math.hypot(x + s.w / 2 - q.x, y + s.h / 2 - q.y) / 400;
        if (val > best) { best = val; pick = { th, hot, w: s.w, h: s.h, x, y }; }
      }
      tags.push(pick!); score += best * (hot ? 2 : 1);
    }
    return { cells, tags, score };
  };
  const id = JSON.stringify([year.themes, year.tools, W, H, factsY, Math.round(tw)]);
  let pick = drawn.get(id) as ReturnType<typeof attempt> | undefined;
  if (!pick) {
    pick = attempt(0); for (let i = 1; i < 40; i++) { const next = attempt(i); if (next.score > pick.score) pick = next; }
    if (drawn.size > 7) drawn.delete(drawn.keys().next().value!);
    drawn.set(id, pick);
  }
  const { cells, tags } = pick, main = year.themes.indexOf(first);

  /* the lit country glows from under the dots on paper, and only its dots light up at night */
  const hotCells = cells.filter((q) => q.z === main);
  if (hotCells.length) {
    const xs = hotCells.map((q) => q.x), ys = hotCells.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const gx = hotCells.reduce((a, q) => a + q.x, 0) / hotCells.length, gy = hotCells.reduce((a, q) => a + q.y, 0) / hotCells.length;
    p.glow(gx, gy, (x1 - x0) * 0.62 + 60, (y1 - y0) * 0.62 + 60, '210,255,0', d ? 0.14 : 0.95);
  }
  /* every other country has its own grey: the bigger the share, the deeper the tone */
  const greys = d ? ['#9aa1a4', '#7c8386', '#646a6d', '#505558', '#42464a'] : ['#6f777a', '#8d9497', '#a6adb0', '#babfc1', '#c9cdcf'];
  const rank = year.themes.map((th) => year.themes.filter((o) => o !== first && o.share > th.share).length);
  year.themes.forEach((th, z) => {
    if (z === main) return;
    c.beginPath(); for (const q of cells) if (q.z === z) { c.moveTo(q.x + 4, q.y); c.arc(q.x, q.y, 4, 0, Math.PI * 2); }
    c.fillStyle = greys[Math.min(greys.length - 1, rank[z])]; c.fill();
  });
  c.beginPath(); for (const q of hotCells) { c.moveTo(q.x + 5, q.y); c.arc(q.x, q.y, 5, 0, Math.PI * 2); }
  c.fillStyle = d ? LIME : INK; c.fill();

  /* a layout from the cache holds the themes of an earlier, equal year: find each one again by name */
  const at = (th: Theme) => year.themes.findIndex((o) => o.name === th.name);
  for (const tag of [...tags.filter((x) => !x.hot), ...tags.filter((x) => x.hot)]) drawTag(p, d, tag, marks.get(tag.th.tool), sizes[at(tag.th)]);

  p.text(t1, m - 6, top + big * 0.74, { size: big, track: -0.055, color: t.ink });
  p.text(t2, m - 6, top + big * 0.74 + lead, { size: big, track: -0.055, color: t.ink });

  drawFacts(p, d, plan, m, factsY, W - m * 2);
  p.sign(m, foot, t.mute);
}
