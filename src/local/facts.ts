/* The four small facts under the picture, counted from the person's own messages.
   Anything that could name someone or say something private is skipped: the picture is made to be shared. */
import { MAX } from '../answer';
import type { Ask, Chat } from './chats';
import { isPrivate, OTHER } from './themes';

const chars = (s: string) => [...s].length;
/* Capitals a question may carry in the middle without naming anyone. */
const PLAIN_CAPS = new Set(['I', 'AI', 'SQL', 'CSS', 'HTML', 'API', 'UX', 'UI', 'PDF', 'CV', 'TV', 'DNA', 'OK', 'SEO', 'CEO']);
const PEOPLE_OF = /^(english|italian|spanish|french|german|japanese|portuguese|chinese|korean|dutch|greek|latin|mandarin|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|christmas|easter)$/i;
const RUDE = /\b(fuck\w*|shit\w*|damn|bitch\w*|asshole|crap|wtf|stupid|idiot)\b/i;

/* True when the text can go on a picture: no digits, links, code, names, swearing or anything private. */
export function safe(s: string) {
  if (!s || /[\d@#*_<>{}[\]|\\/=;`~$%^&]|https?:|www\./i.test(s) || RUDE.test(s) || isPrivate(s)) return false;
  const words = s.split(/\s+/);
  if (/,$/.test(words[0] ?? '')) return false;
  return words.slice(1).every((w) => { const bare = w.replace(/^[^\p{L}]+|[^\p{L}']+$/gu, ''); return !/^\p{Lu}/u.test(bare) || PLAIN_CAPS.has(bare) || /^I'/.test(bare) || PEOPLE_OF.test(bare); });
}

const CURIOUS = new Set(['Science', 'Cooking', 'Home and garden', 'Stories and poems', 'Books and films', 'Games', 'Music', 'Pets', 'Travel', 'Languages', 'Sport', 'Gifts and parties', OTHER]);
const WORK = new Set(['Code', 'Data and SQL', 'Sales', 'Marketing', 'Strategy', 'Product', 'Contracts', 'Emails', 'Career', 'Research']);
const WONDER = /^(why|what if|is it true|can|do|does|is|are|would|could|how come|will)\b/i;

/* The best question: short, asked out of curiosity rather than for work, and safe to show. */
export function bestQuestion(chats: Chat[], theme: Map<Chat, string | null>, inYear: (a: Ask) => boolean) {
  let best: { s: string; score: number; at: number } | undefined;
  for (const c of chats) {
    const t = theme.get(c); if (t === null) continue;
    c.asks.forEach((a, i) => {
      const s = a.text.trim();
      if (!inYear(a) || /\n/.test(s) || !s.endsWith('?') || chars(s) < 12 || chars(s) > MAX.question || !safe(s)) return;
      const n = chars(s);
      const score = (t && CURIOUS.has(t) ? 3 : 0) - (t && WORK.has(t) ? 2 : 0) + (WONDER.test(s) ? 2 : 0) + (/\byou\b/i.test(s) ? 1 : 0) + (n >= 22 && n <= 40 ? 1 : 0) + (i === 0 ? 1 : 0);
      if (!best || score > best.score || (score === best.score && a.at < best.at)) best = { s, score, at: a.at };
    });
  }
  return best?.s;
}

const ACKS = new Set(['ok', 'okay', 'k', 'thanks', 'thank you', 'thx', 'ty', 'yes', 'yeah', 'yep', 'yup', 'no', 'nope', 'hi', 'hello', 'hey', 'great', 'cool', 'nice', 'perfect', 'good', 'sure', 'awesome', 'got it', 'i see', 'wow', 'lol', 'haha', 'hmm', 'done', 'right', 'correct', 'exactly', 'agreed', 'fine']);
const QUESTION_WORD = /^(why|what|how|who|when|where|which|is|are|do|does|did|can|could|would|should|will)\b/i;
/* A request without the politeness around it: "Could you make it shorter please?" and "make it shorter" are one request. */
export const bare = (s: string) => s.trim().replace(/[\s.!?…:;,)]+$/u, '').replace(/^(please|pls|plz|can you|could you|would you|now)[\s,]+/i, '').replace(/[\s,]+(please|pls|plz|thanks|thank you)$/i, '').replace(/\s+/g, ' ').trim();

/* The short request typed most often, three times at least. */
export function mostTyped(chats: Chat[], theme: Map<Chat, string | null>, inYear: (a: Ask) => boolean) {
  const count = new Map<string, { n: number; shown: Map<string, number> }>();
  for (const c of chats) {
    if (theme.get(c) === null) continue;
    for (const a of c.asks) {
      if (!inYear(a) || /\n/.test(a.text.trim())) continue;
      const s = bare(a.text), key = s.toLowerCase();
      if (chars(s) < 3 || chars(s) > MAX.request || !/\p{L}/u.test(s) || ACKS.has(key) || QUESTION_WORD.test(s) || !safe(s)) continue;
      const e = count.get(key) ?? { n: 0, shown: new Map() };
      e.n++; e.shown.set(s, (e.shown.get(s) ?? 0) + 1); count.set(key, e);
    }
  }
  const [[, top] = []] = [...count].filter(([, e]) => e.n >= 3).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
  if (!top) return undefined;
  const s = [...top.shown].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
/* How many days the longest chat went on: from the first message of the year to the last, both days counted. */
export function longestThread(chats: Chat[], inYear: (a: Ask) => boolean) {
  let most = 0;
  for (const c of chats) { const asks = c.asks.filter(inYear); if (asks.length > 1) most = Math.max(most, day(asks.at(-1)!.at) - day(asks[0].at) + 1); }
  return most > 1 ? Math.min(most, 366) : undefined;
}

/* Skills a person can start from zero, with the words that name them. Names fit the picture: twelve characters at most. */
const SKILLS: [string, RegExp][] = [
  ['SQL', /\b(?:sql)\b/i], ['Python', /\b(?:python)\b/i], ['JavaScript', /\b(?:javascript)\b/i], ['TypeScript', /\b(?:typescript)\b/i], ['Excel', /\b(?:excel)\b/i],
  ['Figma', /\b(?:figma)\b/i], ['Regex', /\b(?:regex|regular expressions?)\b/i], ['Git', /\b(?:git)\b/i], ['Docker', /\b(?:docker)\b/i], ['React', /\b(?:react)\b/i],
  ['Swift', /\b(?:swift|swiftui)\b/i], ['Rust', /\b(?:rust)\b/i], ['Italian', /\b(?:italian)\b/i], ['Spanish', /\b(?:spanish)\b/i], ['French', /\b(?:french)\b/i],
  ['German', /\b(?:german)\b/i], ['Japanese', /\b(?:japanese)\b/i], ['Portuguese', /\b(?:portuguese)\b/i], ['Korean', /\b(?:korean)\b/i], ['Dutch', /\b(?:dutch)\b/i],
  ['Mandarin', /\b(?:mandarin|chinese)\b/i], ['Guitar', /\b(?:guitar)\b/i], ['Piano', /\b(?:piano)\b/i], ['Ukulele', /\b(?:ukulele)\b/i], ['Chess', /\b(?:chess)\b/i],
  ['Sourdough', /\b(?:sourdough)\b/i], ['Baking', /\b(?:bak(?:e|ing))\b/i], ['Knitting', /\b(?:knit(?:ting)?)\b/i], ['Crochet', /\b(?:crochet)\b/i], ['Sewing', /\b(?:sewing)\b/i],
  ['Pottery', /\b(?:pottery)\b/i], ['Photography', /\b(?:photography)\b/i], ['Drawing', /\b(?:drawing)\b/i], ['Watercolour', /\b(?:watercolou?r)\b/i], ['Gardening', /\b(?:garden(?:ing)?)\b/i],
  ['Running', /\b(?:running)\b/i], ['Climbing', /\b(?:climbing)\b/i], ['Woodworking', /\b(?:woodworking)\b/i], ['Blender', /\b(?:blender 3d|in blender)\b/i], ['Photoshop', /\b(?:photoshop)\b/i],
  ['Statistics', /\b(?:statistics)\b/i], ['Calculus', /\b(?:calculus)\b/i], ['Prompting', /\b(?:prompting|prompt engineering)\b/i], ['n8n', /\b(?:n8n)\b/i], ['Copywriting', /\b(?:copywriting)\b/i],
];
const LEARNING = /\b(learn|learning|beginner|teach me|new to|from scratch|for dummies|basics|tutorial|lesson|practi[cs]e|getting started|how do i start|first time)\b/i;

/* One skill started from zero: first named this year, never before, in three chats or more, and asked about like a beginner at least once. */
export function newSkill(chats: Chat[], everything: Chat[], theme: Map<Chat, string | null>, inYear: (a: Ask) => boolean, start: number) {
  let best: { name: string; n: number } | undefined;
  for (const [name, re] of SKILLS) {
    if (everything.some((c) => c.asks.some((a) => a.at < start && re.test(a.text)))) continue;
    const used = chats.filter((c) => theme.get(c) !== null && c.asks.some((a) => inYear(a) && re.test(a.text)));
    const learning = used.some((c) => c.asks.some((a) => inYear(a) && re.test(a.text) && LEARNING.test(a.text)));
    if (used.length >= 3 && learning && (!best || used.length > best.n)) best = { name, n: used.length };
  }
  return best?.name;
}
