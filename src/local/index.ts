/* AI Wrapped from a person's own chat exports, on their own computer. Pure functions: the command line tool
   (scripts/wrapped/cli.mjs) reads the files and draws the picture. Nothing here reaches the network.

   The chats are boiled down to the same JSON the prompt on /wrapped/ asks an assistant for, and that JSON goes
   through the same parser as wojciech.io/wrapped uses, so the limits and the clean-up are the same as there. */
import { blocks, hundred, MAX, read, yearOf } from '../answer';
import type { Answer } from '../answer';
import type { Level, Year } from '../types';
import type { Ask, Chat, Source } from './chats';
import { bestQuestion, longestThread, mostTyped, newSkill } from './facts';
import { levelOf, themesOf } from './themes';

export { chatsOf, detect } from './chats';
export type { Chat, Source } from './chats';

/** One assistant's year in the prompt's JSON, plus how many of the person's messages it stands for. */
export interface Reply {
  tool: Source; model?: string; themes: { name: string; share: number; level: Level }[];
  question?: string; request?: string; threadDays?: number; learned?: string; messages: number;
}
/** What was read from one assistant, for the summary in the terminal. */
export interface Count { tool: Source; chats: number; messages: number; privateChats: number }

/* ChatGPT names its models in slugs: gpt-4o-mini becomes GPT-4o mini. */
export function modelName(slug: string) {
  const s = slug.trim().toLowerCase();
  if (!s || /^(auto|research|unknown)$/.test(s)) return undefined;
  if (s.startsWith('text-davinci')) return 'GPT-3.5';
  const gpt = /^gpt-(\d[\w.]*)(?:-(.+))?$/.exec(s);
  if (gpt) return `GPT-${gpt[1]}${gpt[2] ? ` ${gpt[2].replace(/-/g, ' ')}` : ''}`;
  return slug.trim();
}

const most = (list: string[]) => { const n = new Map<string, number>(); for (const s of list) n.set(s, (n.get(s) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };

/* Every assistant's year: its themes with their share and level, its facts and its model. Only messages sent in `year` count. */
export function summarize(all: Chat[], year: number): { replies: Reply[]; counts: Count[] } {
  const start = new Date(year, 0, 1).getTime(), end = new Date(year + 1, 0, 1).getTime();
  const inYear = (a: Ask) => a.at >= start && a.at < end;
  const chats = all.filter((c) => c.asks.some(inYear)), theme = themesOf(chats);
  const replies: Reply[] = [], counts: Count[] = [];
  for (const tool of [...new Set(chats.map((c) => c.tool))]) {
    const mine = chats.filter((c) => c.tool === tool), shown = mine.filter((c) => theme.get(c) !== null);
    const sizes = new Map<string, { n: number; work: number }>();
    for (const c of shown) {
      const asks = c.asks.filter(inYear), e = sizes.get(theme.get(c)!) ?? { n: 0, work: 0 };
      e.n += asks.length; e.work += levelOf(c, asks) * asks.length; sizes.set(theme.get(c)!, e);
    }
    const top = [...sizes].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, MAX.themes), shares = hundred(top.map(([, e]) => e.n));
    const themes = top.map(([name, e], i) => ({ name, share: shares[i], level: Math.min(4, Math.max(1, Math.round(e.work / e.n))) as Level })).filter((t) => t.share > 0);
    const messages = shown.reduce((a, c) => a + c.asks.filter(inYear).length, 0);
    counts.push({ tool, chats: mine.length, messages, privateChats: mine.length - shown.length });
    if (!themes.length) continue;
    const model = modelName(most(mine.flatMap((c) => c.models)) ?? '');
    replies.push({
      tool, ...(model ? { model } : {}), themes,
      question: bestQuestion(mine, theme, inYear), request: mostTyped(mine, theme, inYear),
      threadDays: longestThread(shown, inYear), learned: newSkill(mine, all, theme, inYear, start), messages,
    });
  }
  return { replies, counts };
}

/* The JSON to look at, edit or paste into /wrapped/: one block per assistant, the way the prompt asks for it. */
export const toText = (replies: Reply[]) => replies.map((r) => JSON.stringify(r, null, 2)).join('\n\n');

/* The year to draw, from text with one JSON block per assistant: made here, edited by hand, or an assistant's own reply.
   Each assistant's part of the year follows its "messages"; without them every assistant gets an even part. */
export function yearFromText(text: string, year: number): Year | null {
  const found = new Map<string, { answer: Answer; messages: number }>();
  for (const b of blocks(text)) {
    const [answer] = read(b), m = /"messages"\s*:\s*(\d+)/.exec(b);
    if (answer) found.set(answer.tool, { answer, messages: m ? Number(m[1]) : 0 });
  }
  const list = [...found.values()].slice(-MAX.tools);
  if (!list.length) return null;
  const weights = hundred(list.map((e) => (list.every((x) => x.messages > 0) ? e.messages : 1)));
  return yearOf(list.map((e, i) => ({ ...e.answer, weight: weights[i] })), year);
}

const LEVELS = ['', 'quick questions', 'drafts', 'analysis', 'things built'];
const pad = (s: string, n: number) => s + ' '.repeat(Math.max(1, n - [...s].length));
/* What goes on the picture, in plain lines for the terminal, so the person sees it before anyone else does. */
export function report(y: Year) {
  const lines = ['Themes'];
  for (const t of y.themes) lines.push(`  ${pad(t.name, 22)}${pad(`${t.share}%`, 6)}${pad(LEVELS[t.level], 17)}${y.tools.length > 1 ? t.tool : ''}`.trimEnd());
  const f = y.facts, none = 'none found';
  lines.push('Facts', `  ${pad('Best question', 16)}${f.question ?? none}`, `  ${pad('Typed most', 16)}${f.request ?? none}`,
    `  ${pad('Longest chat', 16)}${f.threadDays ? `${f.threadDays} days` : none}`, `  ${pad('New skill', 16)}${f.learned ?? none}`);
  if (y.tools.length > 1) lines.push('Assistants', `  ${y.tools.map((t) => `${t.name} ${t.share}%`).join(' · ')}`);
  return lines.join('\n');
}
