/* From what people paste to the year on the picture. Pure functions, nothing is stored or sent.
   A pasted answer is never put in an error message: errors can reach the error log, and the answer is private. */
import { TOOLS, toolNamed } from './tools';
import type { Facts, Level, Theme, Tool, Year } from './types';

export const MAX = { theme: 20, model: 18, question: 44, request: 24, learned: 12, themes: 6, tools: 4 } as const;
export interface Part { name: string; share: number; level: Level }
export interface Answer { tool: string; model?: string; weight: number; parts: Part[]; facts: Facts }

export const PROMPT = `Look back at my 2026 with you. Use only what you can really see: our chats, your memory, my saved instructions. If you cannot see something, leave it out. Never guess.

Reply with one JSON block and nothing else:
{
  "tool": "ChatGPT, Claude, Gemini or your own name",
  "model": "the model I used most, only if you know it",
  "themes": [{ "name": "two words, max ${MAX.theme} characters", "share": 40, "level": 2 }],
  "question": "the loveliest or most curious thing I asked, max ${MAX.question} characters",
  "request": "the short request I repeated most, max ${MAX.request} characters",
  "threadDays": 5,
  "learned": "one skill I started from zero, max ${MAX.learned} characters"
}

The values above are only examples. Give 3 to 6 themes. Shares add up to 100 and are your best estimate.
Level: 1 quick questions, 2 drafts, 3 analysis, 4 things we built.
threadDays: how many days our longest conversation went on.
Write in English. Keep it warm and never make fun of me.
Leave out names of people, clients and companies, and anything about health, money or private life.`;

const num = (v: unknown) => { const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v.replace(',', '.')) : NaN; return Number.isFinite(n) ? n : 0; };
/* Text from the template itself means the assistant left that line as it was. */
const echo = /max \d+ characters|only if you know it|^(n\/?a|none|null|unknown|not sure|\.+|-+)$/i;
const text = (v: unknown, max: number) => {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/[\u2012-\u2015]/g, ',').replace(/\s+,/g, ',').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\s]+/g, ' ').trim();
  if (!s || echo.test(s)) return undefined;
  if ([...s].length <= max) return s;
  const cut = [...s].slice(0, max - 1).join(''), space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
};
const level = (v: unknown): Level => { const n = Math.round(num(v)); return (n < 1 ? 2 : Math.min(4, n)) as Level; };

/* Whole numbers that add up to exactly 100, as close to the given ones as they can be. */
export function hundred(list: number[]): number[] {
  const sum = list.reduce((a, b) => a + b, 0); if (!list.length) return [];
  const exact = list.map((v) => (sum ? (v / sum) * 100 : 100 / list.length)), out = exact.map(Math.floor);
  const order = exact.map((v, i) => [v - out[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0, left = 100 - out.reduce((a, b) => a + b, 0); i < left; i++) out[order[i][1]]++;
  return out;
}

/* Every balanced {...} in the text, with the talk around it ignored. */
export function blocks(s: string) {
  const out: string[] = []; let depth = 0, from = 0, quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch === '\\') i++; else if (ch === '"') quoted = false; continue; }
    if (ch === '"' && depth) quoted = true;
    else if (ch === '{') { if (!depth++) from = i; }
    else if (ch === '}' && depth && !--depth) out.push(s.slice(from, i + 1));
  }
  return out;
}
const parse = (s: string): unknown => { try { return JSON.parse(s); } catch { try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch { return null; } } };

function answerOf(raw: unknown): Answer | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>, themes = Array.isArray(o.themes) ? o.themes : [];
  const seen = new Set<string>(), parts: Part[] = [];
  for (const t of themes) {
    if (!t || typeof t !== 'object') continue;
    const r = t as Record<string, unknown>, name = text(r.name, MAX.theme), share = num(r.share);
    if (!name || share <= 0 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase()); parts.push({ name, share, level: level(r.level) });
  }
  if (!parts.length) return null;
  const top = parts.sort((a, b) => b.share - a.share).slice(0, MAX.themes), shares = hundred(top.map((p) => p.share)), days = Math.round(num(o.threadDays));
  return {
    tool: toolNamed(o.tool)?.name ?? toolNamed(o.model)?.name ?? TOOLS[0].name, model: text(o.model, MAX.model), weight: 0,
    parts: top.map((p, i) => ({ ...p, share: shares[i] })).filter((p) => p.share > 0),
    facts: { question: text(o.question, MAX.question), request: text(o.request, MAX.request), threadDays: days > 1 && days <= 366 ? days : undefined, learned: text(o.learned, MAX.learned) },
  };
}

/* Reads one or more answers out of pasted text. An empty list means there was nothing to use. */
export function read(pasted: string): Answer[] {
  const plain = pasted.slice(0, 60_000), straight = plain.replace(/[\u201c\u201d\u201e\u201f]/g, '"');
  for (const s of [plain, straight]) { const found = blocks(s).map((b) => answerOf(parse(b))).filter((a): a is Answer => !!a); if (found.length) return found; }
  return [];
}

/* Adds an answer: the same assistant again replaces its older answer, a new one takes an even part of the year. */
export function add(list: Answer[], next: Answer): Answer[] {
  const at = list.findIndex((a) => a.tool === next.tool);
  if (at >= 0) return list.map((a, i) => (i === at ? { ...next, weight: a.weight } : a));
  const all = [...list, next].slice(-MAX.tools), part = 100 / all.length;
  const w = hundred(all.map((a) => (a === next ? part : a.weight * (1 - 1 / all.length) || part)));
  return all.map((a, i) => ({ ...a, weight: w[i] }));
}

/* Moves one share and lets the others give or take in proportion, so the sum stays 100. */
export function share(list: number[], at: number, value: number, least = 5): number[] {
  if (list.length < 2) return [100];
  const top = 100 - least * (list.length - 1), v = Math.max(least, Math.min(top, Math.round(value)));
  const others = list.map((x, i) => (i === at ? 0 : Math.max(0, x - least))), sum = others.reduce((a, b) => a + b, 0), free = 100 - v - least * (list.length - 1);
  const raw = others.map((x, i) => (i === at ? 0 : sum ? (x / sum) * free : free / (list.length - 1)));
  const out = raw.map(Math.floor); out[at] = v;
  let left = 100 - v - raw.reduce((a, x, i) => a + (i === at ? 0 : Math.floor(x) + least), 0);
  return out.map((x, i) => (i === at ? x : x + least + (left-- > 0 ? 1 : 0)));
}

/* One year out of all answers: shares are weighted by how much each assistant was used. A theme named by two counts once, for the one that did more of it. */
export function yearOf(list: Answer[], year = 2026): Year {
  const tools: Tool[] = list.map((a) => ({ name: a.tool, model: a.model, mark: TOOLS.find((t) => t.name === a.tool)?.mark, share: a.weight }));
  const all = new Map<string, Theme & { most: number }>();
  for (const a of list) for (const p of a.parts) {
    const s = (p.share * a.weight) / 100, k = p.name.trim().toLowerCase(), old = all.get(k); if (!k || s <= 0) continue;
    if (!old) all.set(k, { name: p.name.trim(), share: s, level: p.level, tool: a.tool, most: s });
    else { old.share += s; if (s > old.most) { old.most = s; old.tool = a.tool; old.level = p.level; } }
  }
  const top = [...all.values()].sort((a, b) => b.share - a.share).slice(0, MAX.themes), shares = hundred(top.map((t) => t.share));
  const first = [...list].sort((a, b) => b.weight - a.weight), pick = <K extends keyof Facts>(k: K) => first.find((a) => a.facts[k])?.facts[k];
  const days = Math.max(0, ...list.map((a) => a.facts.threadDays ?? 0));
  return {
    year, tools, themes: top.map(({ name, level: l, tool }, i) => ({ name, level: l, tool, share: Math.max(1, shares[i]) })),
    facts: { question: pick('question'), request: pick('request'), learned: pick('learned'), threadDays: days || undefined },
  };
}
