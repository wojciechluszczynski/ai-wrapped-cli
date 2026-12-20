import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX, read } from '../src/answer';
import { chatsOf, detect, promptPrefix, type Chat } from '../src/local/chats';
import { bare, bestQuestion, longestThread, mostTyped, newSkill, safe } from '../src/local/facts';
import { modelName, report, summarize, toText, yearFromText } from '../src/local/index';
import { isPrivate, levelOf, looksLikeName, OTHER, themesOf, topicOf } from '../src/local/themes';

/* The command line AI Wrapped, on exports invented for these tests (test/fixtures). No real chat is in them. */
const load = (path: string) => JSON.parse(readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8'));
const GPT = load('chatgpt/conversations.json'), CLAUDE = load('claude/conversations.json'), GEMINI = load('gemini/Takeout/My Activity/Gemini Apps/MyActivity.json');
const gpt = chatsOf(GPT)!.chats, claude = chatsOf(CLAUDE)!.chats, gemini = chatsOf(GEMINI)!.chats, all = [...gpt, ...claude, ...gemini];
const titled = (list: Chat[], title: string) => list.find((c) => c.title === title)!;
const START = new Date(2026, 0, 1).getTime(), END = new Date(2027, 0, 1).getTime();
const in2026 = (a: { at: number }) => a.at >= START && a.at < END;
const chat = (title: string, asks: string[], more: Partial<Chat> = {}): Chat =>
  ({ tool: 'Claude', title, asks: asks.map((text, i) => ({ at: Date.UTC(2026, 4, 1, 9, i), text })), models: [], code: false, files: false, ...more });

describe('reading the exports', () => {
  it('knows each export by its shape, and nothing else', () => {
    expect([detect(GPT), detect(CLAUDE), detect(GEMINI)]).toEqual(['ChatGPT', 'Claude', 'Gemini']);
    expect(detect([])).toBeNull();
    expect(detect({ mapping: {} })).toBeNull();
    expect(detect([{ id: 1, name: 'x' }])).toBeNull();
    expect(chatsOf('not json at all')).toBeNull();
  });

  it('follows the ChatGPT branch the person kept, and skips hidden and custom instruction turns', () => {
    const toast = titled(gpt, 'Wedding toast ideas');
    expect(toast.asks.map((a) => a.text)).toEqual(['Write a short wedding toast for my sister, warm and funny', 'Make it warmer']);
    const untitled = gpt.find((c) => c.asks.some((a) => a.text.startsWith('Why do cats')))!;
    expect(untitled.title).toBe('');
    expect(untitled.asks.map((a) => a.text)).toEqual(['Why do cats knock things off tables?']);
    expect(titled(gpt, 'SQL join basics')).toMatchObject({ code: true, models: ['gpt-4o', 'gpt-4o', 'o3'] });
    expect(titled(gpt, 'SQL join basics').asks[0].at).toBe(Date.parse('2026-02-03T09:00:00Z'));
  });

  it('reads Claude messages, files and built things, and skips turns made only of tool results', () => {
    expect(titled(claude, 'Pricing page analysis')).toMatchObject({ files: true, code: false });
    const form = titled(claude, 'Signup form component');
    expect(form.code).toBe(true);
    expect(form.asks).toHaveLength(3);
    expect(form.asks.every((a) => a.text)).toBe(true);
  });

  it('turns Gemini prompts into sittings and drops the word Takeout puts in front', () => {
    expect(gemini).toHaveLength(3);
    expect(gemini[0].asks.map((a) => a.text)).toEqual(['Plan a long weekend trip to Lisbon in March', 'What should I pack for a trip to Lisbon in March?', 'Cheap places to eat near the old town on the trip']);
    expect(gemini.flatMap((c) => c.asks).some((a) => /Assistant feature/.test(a.text))).toBe(false);
  });

  it('finds the prompt word in any language', () => {
    expect(promptPrefix(['Eingegebener Prompt: Warum ist der Himmel blau?', 'Eingegebener Prompt: Was ist SQL?'])!('Eingegebener Prompt: x')).toBe('x');
    const polish = promptPrefix(['Zapytano: jak upiec chleb', 'Zapytano: co to jest SQL', 'Utworzono Gem'])!;
    expect(polish('Zapytano: jak upiec chleb')).toBe('jak upiec chleb');
    expect(polish('Utworzono Gem')).toBeNull();
    expect(promptPrefix(['Created Gem'])).toBeNull();
  });
});

describe('themes', () => {
  it('reads the theme from the title and the messages', () => {
    expect(topicOf(titled(gpt, 'Monthly signups report'))!.name).toBe('Data and SQL');
    expect(topicOf(titled(claude, 'Signup form component'))!.name).toBe('Code');
    expect(topicOf(gemini[0])!.name).toBe('Travel');
  });

  it('finds health, money and private life, and leaves them out', () => {
    const map = themesOf(gpt);
    expect(map.get(titled(gpt, 'Knee pain after running'))).toBeNull();
    expect(isPrivate('How do I lower my mortgage?')).toBe(true);
    expect(isPrivate('Make it shorter')).toBe(false);
  });

  it('makes a theme of a word that keeps coming back, but never of a name', () => {
    const bees = ['Beekeeping for beginners', 'Beekeeping in winter', 'Beekeeping tools'].map((t) => chat(t, [`My beekeeping question about ${t.toLowerCase()}`]));
    const brand = ['Brightwave call', 'Brightwave renewal', 'Brightwave notes'].map((t) => chat(t, ['Tell me about Brightwave and what to send them']));
    const map = themesOf([...bees, ...brand]);
    expect(bees.map((c) => map.get(c))).toEqual(['Beekeeping', 'Beekeeping', 'Beekeeping']);
    expect(brand.map((c) => map.get(c))).toEqual([OTHER, OTHER, OTHER]);
    expect(looksLikeName('brightwave', brand.flatMap((c) => c.asks))).toBe(true);
    expect(looksLikeName('beekeeping', bees.flatMap((c) => c.asks))).toBe(false);
  });

  it('levels a chat by how hard it worked', () => {
    expect(levelOf(chat('', ['Why is the sky blue?']))).toBe(1);
    expect(levelOf(chat('', ['Write a toast']))).toBe(2);
    expect(levelOf(chat('', ['Look at this'], { files: true }))).toBe(3);
    expect(levelOf(chat('', ['a', 'b', 'c'], { code: true }))).toBe(4);
  });
});

describe('facts', () => {
  const map = themesOf(all);

  it('keeps names, numbers, links, swearing and private things off the picture', () => {
    expect(safe('Can basil live with mint?')).toBe(true);
    expect(safe('Can I learn Italian in a year?')).toBe(true);
    expect(safe('Can Anna eat basil leaves?')).toBe(false);
    expect(safe('Anna, is this good?')).toBe(false);
    expect(safe('Is 42 the answer?')).toBe(false);
    expect(safe('Open https://example.com')).toBe(false);
    expect(safe('Why does my knee hurt?')).toBe(false);
  });

  it('picks a curious question over a work one, and never one with a name or about health', () => {
    expect(bestQuestion(gpt, map, in2026)).toBe('Can basil live with mint?');
  });

  it('counts a request with its politeness taken off', () => {
    expect(bare('Could you make it shorter please?')).toBe('make it shorter');
    expect(mostTyped(gpt, map, in2026)).toBe('Make it shorter');
    expect(mostTyped(claude, map, in2026)).toBeUndefined();
  });

  it('measures the longest chat in days, both ends counted', () => {
    expect(longestThread(gpt, in2026)).toBe(9);
    expect(longestThread(gemini, in2026)).toBeUndefined();
  });

  it('names a skill only when it is new this year, came back and was learned', () => {
    expect(newSkill(gpt, all, map, in2026, START)).toBe('SQL');
    const python = [1, 2, 3].map((i) => chat(`Python step ${i}`, ['I am learning Python, explain lists'], { tool: 'ChatGPT' }));
    expect(newSkill(python, [...all, ...python], map, in2026, START)).toBeUndefined();
    expect(newSkill(python, python, map, in2026, START)).toBe('Python');
  });
});

describe('the year', () => {
  const { replies, counts } = summarize(all, 2026);

  it('gives every assistant its themes, facts and model, counting 2026 only', () => {
    expect(replies.map((r) => r.tool)).toEqual(['ChatGPT', 'Claude', 'Gemini']);
    const [chatgpt, , g] = replies;
    expect(chatgpt).toMatchObject({ model: 'GPT-4o', question: 'Can basil live with mint?', request: 'Make it shorter', threadDays: 9, learned: 'SQL' });
    expect(chatgpt.themes[0]).toEqual({ name: 'Data and SQL', share: 43, level: 4 });
    expect(g.threadDays).toBeUndefined();
    expect(g.model).toBeUndefined();
    for (const r of replies) {
      expect(r.themes.reduce((a, t) => a + t.share, 0)).toBe(100);
      expect(r.themes.length).toBeLessThanOrEqual(MAX.themes);
      for (const t of r.themes) expect([...t.name].length).toBeLessThanOrEqual(MAX.theme);
    }
    expect(JSON.stringify(replies)).not.toMatch(/vlookup|Anna|knee/i);
    expect(counts.find((c) => c.tool === 'ChatGPT')).toMatchObject({ chats: 11, privateChats: 1 });
  });

  it('writes JSON the page reads as it is', () => {
    expect(read(toText(replies)).map((a) => a.tool)).toEqual(['ChatGPT', 'Claude', 'Gemini']);
  });

  it('weighs every assistant by its messages, or evenly when the JSON does not say', () => {
    const y = yearFromText(toText(replies), 2026)!;
    expect(y.tools.map((t) => [t.name, t.share])).toEqual([['ChatGPT', 57], ['Claude', 28], ['Gemini', 15]]);
    expect(y.facts).toEqual({ question: 'Can basil live with mint?', request: 'Make it shorter', threadDays: 9, learned: 'SQL' });
    const plain = toText(replies).replace(/"messages": \d+/g, '"messages": 0');
    expect(yearFromText(plain, 2026)!.tools.map((t) => t.share)).toEqual([34, 33, 33]);
  });

  it('draws from an edited file or an assistant reply, and the last answer of an assistant wins', () => {
    const edited = `Here you go:\n${toText(replies.slice(0, 1))}\n${JSON.stringify({ ...replies[0], themes: [{ name: 'Basil', share: 100, level: 1 }] })}`;
    const y = yearFromText(edited, 2025)!;
    expect(y.year).toBe(2025);
    expect(y.themes.map((t) => t.name)).toEqual(['Basil']);
    expect(yearFromText('no json here', 2026)).toBeNull();
  });

  it('says in plain lines what goes on the picture', () => {
    const text = report(yearFromText(toText(replies), 2026)!);
    expect(text).toContain('Data and SQL');
    expect(text).toContain('Best question   Can basil live with mint?');
    expect(text).toContain('ChatGPT 57% · Claude 28% · Gemini 15%');
    expect(text).not.toContain('\u2014');
  });

  it('names ChatGPT models the way people say them', () => {
    expect(['gpt-4o', 'gpt-4o-mini', 'gpt-5-thinking', 'o3', 'auto', 'text-davinci-002-render-sha'].map(modelName)).toEqual(['GPT-4o', 'GPT-4o mini', 'GPT-5 thinking', 'o3', undefined, 'GPT-3.5']);
  });
});

describe('nothing leaves the computer', () => {
  const dir = new URL('../src/local/', import.meta.url);
  const lib = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), 'utf8'));
  const cli = readFileSync(new URL('../cli.mjs', import.meta.url), 'utf8');

  it('the counting code imports nothing but its own files and the answer parser', () => {
    for (const src of lib) for (const [, from] of src.matchAll(/from '([^']+)'/g)) expect(from).toMatch(/^\.\.?\//);
  });

  it('builds no pattern from text it reads', () => {
    for (const src of lib) expect(src).not.toMatch(/new RegExp\(/);
  });

  it('no part of it can call out', () => {
    for (const src of [...lib, cli]) expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|node:(http|https|net|dns|tls|dgram)\b|@anthropic-ai|openai\/|from 'openai'/);
  });

  it('draws in a browser that is offline, blocks every request and resolves no host', () => {
    expect(cli).toContain('newContext({ offline: true })');
    expect(cli).toContain("route('**/*', (r) => r.abort())");
    expect(cli).toContain('--host-resolver-rules=MAP * ~NOTFOUND');
  });
});
