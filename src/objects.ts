/* The fun facts under the picture: a ledger of words under thin rules, and one object, the prompt field with the line typed most often.
   One object only: four different ones in a row read as a sticker sheet. */
import { INK, LIME, tone, type Pen } from './pen';
import type { Facts } from './types';

interface Cell { label: string; value: string; wide?: boolean; prompt?: boolean }
export interface FactsPlan { rows: Cell[][]; tall: boolean }
interface Placed { cell: Cell; x: number; w: number; size: number; lines: string[] }

const LABEL = 27, UNDER = 46, AFTER = 22, ROWS = 46, BOX = { feed: 100, tall: 120 };

/* The question takes a row of its own; the prompt field and the two short facts share the next one (on a phone the field gets its own). */
export function planFacts(f: Facts, tall: boolean): FactsPlan {
  const q: Cell[] = f.question ? [{ label: 'Best question', value: `\u201c${f.question}\u201d`, wide: true }] : [];
  const ask: Cell[] = f.request ? [{ label: 'Typed most', value: f.request, prompt: true }] : [];
  const small: Cell[] = [...(f.threadDays ? [{ label: 'Longest chat', value: `${f.threadDays} days` }] : []), ...(f.learned ? [{ label: 'New skill', value: f.learned }] : [])];
  const rows = tall ? [q, small, ask] : [q, [...ask, ...small]];
  return { rows: rows.filter((r) => r.length), tall };
}

/* Widths, sizes and line breaks of one row. The question may take two lines; everything else stays on one. */
function placeRow(p: Pen, row: Cell[], w: number, tall: boolean): Placed[] {
  const gap = 40, flex = row.map((c) => (c.prompt && row.length > 1 ? 2 : 1)), sum = flex.reduce((a, b) => a + b, 0), room = w - gap * (row.length - 1);
  let x = 0;
  return row.map((cell, i) => {
    const cw = (room * flex[i]) / sum, most = cell.wide ? (tall ? 76 : 60) : 52; let size = most, lines = [cell.value];
    if (cell.wide) for (; size > 34; size -= 2) { lines = p.even(cell.value, cw, size, 500, -0.04); if ((lines.length === 1 || size <= (tall ? 64 : 46)) && lines.every((l) => p.width(l, size, 500, -0.04) <= cw) && !lines.some((l) => l.endsWith('\u2026'))) break; }
    else if (!cell.prompt) { size = p.fit(cell.value, cw, most, 500, -0.04, 30); lines = [p.clip(cell.value, cw, size, 500, -0.04)]; }
    const out = { cell, x, w: cw, size, lines }; x += cw + gap; return out;
  });
}
const box = (tall: boolean) => (tall ? BOX.tall : BOX.feed);
const rowHeight = (row: Placed[], tall: boolean) => UNDER + AFTER + Math.max(...row.map((c) => (c.cell.prompt ? box(tall) : c.lines.length * c.size * 1.04)));

export function factsHeight(p: Pen, plan: FactsPlan, w: number) {
  const rows = plan.rows.map((r) => rowHeight(placeRow(p, r, w, plan.tall), plan.tall));
  return rows.reduce((a, h) => a + h, 0) + ROWS * Math.max(0, rows.length - 1);
}

export function drawFacts(p: Pen, d: boolean, plan: FactsPlan, x: number, y: number, w: number) {
  const t = tone(d), { c } = p, bh = box(plan.tall);
  for (const r of plan.rows) {
    const row = placeRow(p, r, w, plan.tall), withBox = row.some((q) => q.cell.prompt);
    for (const q of row) {
      c.fillStyle = t.line; c.fillRect(x + q.x, y, q.w, 2);
      p.text(q.cell.label, x + q.x, y + UNDER - 6, { size: LABEL, weight: 400, track: -0.015, color: t.mute });
      const top = y + UNDER + AFTER;
      if (q.cell.prompt) { prompt(p, d, x + q.x, top, q.w, bh, q.cell.value); continue; }
      const first = withBox ? top + bh / 2 + q.size * 0.36 : top + q.size * 0.8;
      q.lines.forEach((l, i) => p.text(l, x + q.x - q.size * 0.03, first + i * q.size * 1.04, { size: q.size, track: -0.04, color: t.ink }));
    }
    y += rowHeight(row, plan.tall) + ROWS;
  }
}

/* The prompt field, drawn the way the assistants draw theirs: one calm line, a caret, a lime send key. */
export function prompt(p: Pen, d: boolean, x: number, y: number, w: number, h: number, s: string) {
  const { c } = p, r = h * 0.3, b = h - 28, ink = d ? '#ffffff' : INK;
  c.beginPath(); c.roundRect(x, y, w, h, r);
  p.shadow(d ? 'rgba(0,0,0,.7)' : 'rgba(30,34,36,.16)', 44, 0, 18); c.fillStyle = d ? p.lin(x, y, w, h, 180, ['#26292b', '#1b1d1e']) : '#ffffff'; c.fill(); p.noShadow();
  c.lineWidth = 2; c.strokeStyle = d ? 'rgba(255,255,255,.12)' : 'rgba(10,10,10,.09)'; c.stroke();
  if (d) { c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.roundRect(x, y + 1, w, h + 30, r); c.stroke(); c.restore(); }
  const room = w - b - 96, size = p.fit(s, room, h * 0.36, 400, -0.025, 26), line = p.clip(s, room, size, 400, -0.025);
  const tw = p.text(line, x + 40, y + h / 2 + size * 0.35, { size, weight: 400, track: -0.025, color: ink });
  c.fillStyle = ink; c.fillRect(x + 40 + tw + 8, y + h / 2 - size * 0.5, 3, size);
  const bx = x + w - b - 14, by = y + 14;
  c.beginPath(); c.roundRect(bx, by, b, b, r * 0.62); c.fillStyle = p.lin(bx, by, b, b, 170, ['#e8ff7a', LIME]); c.fill();
  c.strokeStyle = INK; c.lineWidth = b * 0.075; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(bx + b / 2, by + b * 0.72); c.lineTo(bx + b / 2, by + b * 0.29); c.moveTo(bx + b * 0.31, by + b * 0.47); c.lineTo(bx + b / 2, by + b * 0.28); c.lineTo(bx + b * 0.69, by + b * 0.47); c.stroke(); c.lineCap = 'butt';
}
