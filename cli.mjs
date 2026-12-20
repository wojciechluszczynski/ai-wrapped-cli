#!/usr/bin/env node
/* AI Wrapped 2026 from your own chat exports, made on your own computer. See README.md.
   npm start -- <export folder or file> …   →   my-2026-with-ai.png

   Nothing leaves the machine. The files are read here, the year is counted here (src/local), and the
   picture is drawn by the renderer of wojciech.io/wrapped in a headless browser that is offline and cannot resolve a host.
   Only the lines that go on the picture enter that browser, never a chat. */
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';

const ROOT = dirname(fileURLToPath(import.meta.url));
/* npm start runs in the project folder; paths the person typed are read from where they typed them. */
const HERE = process.env.INIT_CWD ?? process.cwd();
const VARIANTS = ['map', 'layers', 'tools'], FORMATS = { feed: [1080, 1350], story: [1080, 1920] }, SCALE = 1.5;
const USAGE = `AI Wrapped from your own chat exports. Everything runs on this computer.

  npm start -- <export> [<export> …] [options]

  <export>           an unzipped ChatGPT or Claude export (or its conversations.json),
                     or Google Takeout with Gemini Apps as JSON (or its MyActivity.json)

  --variant <name>   map, layers or tools (default map)
  --format <name>    feed for a 4:5 post, story for a 9:16 phone screen (default feed)
  --dark             dark picture
  --all              every variant, format and theme, into the --out folder
  --year <year>      the year to count (default 2026)
  --out <path>       where to save (default my-<year>-with-ai.png, or a folder with --all)
  --json             print the year as JSON instead of drawing it
  --from <file>      draw from that JSON after you edit it, or from an assistant's reply
  --help             this text`;

const fail = (s) => { console.error(s); process.exit(1); };
let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    variant: { type: 'string', default: 'map' }, format: { type: 'string', default: 'feed' }, dark: { type: 'boolean', default: false },
    all: { type: 'boolean', default: false }, year: { type: 'string', default: '2026' }, out: { type: 'string' },
    json: { type: 'boolean', default: false }, from: { type: 'string' }, help: { type: 'boolean', default: false },
  } });
} catch (e) { fail(`${e.message}\n\n${USAGE}`); }
const { values: o, positionals } = args;
if (o.help) { console.log(USAGE); process.exit(0); }
if (!positionals.length && !o.from) fail(USAGE);
if (o.from && (o.json || positionals.length)) fail('--from draws a JSON file on its own. Leave out the exports and --json.');
const year = Number(o.year);
if (!Number.isInteger(year) || year < 2022 || year > 2100) fail(`--year takes a year, like 2026. Got: ${o.year}`);
if (!VARIANTS.includes(o.variant)) fail(`--variant is map, layers or tools. Got: ${o.variant}`);
if (!(o.format in FORMATS)) fail(`--format is feed or story. Got: ${o.format}`);

/* The counting code is TypeScript in src/local. It is bundled on the spot and holds no imports of its own. */
const bundle = async (contents, format) => (await build({ stdin: { contents, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format, platform: 'neutral', globalName: format === 'iife' ? 'Wrapped' : undefined, logLevel: 'silent' })).outputFiles[0].text;
const lib = await import(`data:text/javascript;base64,${Buffer.from(await bundle("export * from './src/local/index';", 'esm')).toString('base64')}`);

/* Export files in a folder: ChatGPT and Claude call theirs conversations.json, Takeout calls Gemini's MyActivity.json. */
const WANTED = /^(conversations(-\d+)?|my ?activity)\.json$/i, HTML = /^my ?activity\.html$/i;
function exportsIn(path, depth = 0, found = []) {
  for (const name of readdirSync(path)) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    const full = join(path, name), st = statSync(full);
    if (st.isDirectory() && depth < 5) exportsIn(full, depth + 1, found);
    else if (WANTED.test(name)) found.push(full);
    else if (HTML.test(name)) console.error(`Skipped ${full}: Gemini's activity came as HTML. Export it again from Google Takeout with JSON as the format.`);
  }
  return found;
}
function files(inputs) {
  const out = new Set();
  for (const input of inputs) {
    const path = resolve(HERE, input);
    let st; try { st = statSync(path); } catch { fail(`Cannot find ${input}`); }
    if (st.isDirectory()) { const found = exportsIn(path); if (!found.length) console.error(`No conversations.json or MyActivity.json in ${input}`); found.forEach((f) => out.add(f)); }
    else if (extname(path).toLowerCase() === '.zip') fail(`${input} is still zipped. Unzip it, then pass the folder.`);
    else if (HTML.test(basename(path))) fail(`${input} is HTML. Export Gemini Apps again from Google Takeout with JSON as the format.`);
    else out.add(path);
  }
  return [...out];
}

function readYear() {
  if (o.from) {
    let text; try { text = readFileSync(resolve(HERE, o.from), 'utf8'); } catch { fail(`Cannot read ${o.from}`); }
    const y = lib.yearFromText(text, year);
    if (!y) fail(`No year found in ${o.from}. It needs at least one block in curly brackets with themes in it.`);
    return { y, replies: null };
  }
  const chats = [], read = [];
  for (const f of files(positionals)) {
    let data;
    try { data = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.error(`Skipped ${f}: ${/string longer/i.test(e.message) ? 'too big to read in one go' : 'not JSON'}.`); continue; }
    const got = lib.chatsOf(data);
    if (!got) { console.error(`Skipped ${f}: not a ChatGPT, Claude or Gemini export.`); continue; }
    chats.push(...got.chats); read.push(f);
  }
  if (!read.length) fail('Nothing to read. Point at an unzipped export folder or its conversations.json.');
  const { replies, counts } = lib.summarize(chats, year);
  if (!replies.length) fail(`No chats from ${year} in ${read.length === 1 ? 'that file' : 'those files'}.`);
  const seen = counts.map((c) => `${c.chats} ${c.tool === 'Gemini' ? 'Gemini sittings' : `${c.tool} chats`}`).join(', ');
  const left = counts.reduce((a, c) => a + c.privateChats, 0);
  console.error(`Read ${seen} from ${year}.${left ? ` Left out ${left} about health, money or private life.` : ''}`);
  return { y: lib.yearFromText(lib.toText(replies), year), replies };
}

const { y, replies } = readYear();
if (o.json) {
  console.log(lib.toText(replies));
  console.error('\nEdit any line, then draw it: npm start -- --from <that file>. The page at wojciech.io/wrapped/ takes it too.');
  process.exit(0);
}
console.log(`\n${lib.report(y)}\n`);

/* The jobs: one picture, or all twelve with --all. */
const jobs = o.all
  ? VARIANTS.flatMap((variant) => Object.keys(FORMATS).flatMap((format) => [false, true].map((dark) => ({ variant, format, dark }))))
  : [{ variant: o.variant, format: o.format, dark: o.dark }];
const target = resolve(HERE, o.out ?? (o.all ? `my-${year}-with-ai` : `my-${year}-with-ai.png`));
const where = (j) => (o.all ? join(target, `${j.variant}-${j.format}-${j.dark ? 'dark' : 'light'}.png`) : target);

/* A browser to draw in: Playwright's own Chromium, or Chrome if that is all there is. Either one cannot reach the network. */
const { chromium } = await import('playwright').catch(() => fail('Playwright is missing. Run npm install in the project folder first.'));
const OFFLINE = { args: ['--host-resolver-rules=MAP * ~NOTFOUND'] };
let why = '';
const browser = await chromium.launch(OFFLINE).catch((e) => { why = e.message.split('\n')[0]; return chromium.launch({ ...OFFLINE, channel: 'chrome' }); }).catch(() =>
  fail(`No browser to draw with (${why}). Run npx playwright install chromium once, or install Google Chrome.`));
const asked = [];
try {
  const context = await browser.newContext({ offline: true });
  await context.route('**/*', (r) => r.abort());
  const page = await context.newPage();
  page.on('request', (r) => { if (!r.url().startsWith('data:')) asked.push(r.url()); });
  page.on('pageerror', (e) => console.error(e.message));
  const face = (w) => `@font-face{font-family:"wojciech-io";font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(join(ROOT, `fonts/wojciech-io-${w}.woff2`)).toString('base64')})}`;
  await page.setContent(`<style>${[400, 500].map(face).join('')}</style>`);
  await page.addScriptTag({ content: await bundle("export { drawWrapped } from './src/index';", 'iife') });
  await page.evaluate(() => Promise.all([400, 500].map((w) => document.fonts.load(`${w} 40px wojciech-io`))));
  if (o.all) mkdirSync(target, { recursive: true }); else mkdirSync(dirname(target), { recursive: true });
  for (const j of jobs) {
    const url = await page.evaluate(({ y, j, scale }) => { const c = document.createElement('canvas'); window.Wrapped.drawWrapped(c, y, { ...j, scale }); return c.toDataURL('image/png'); }, { y, j, scale: SCALE });
    writeFileSync(where(j), Buffer.from(url.split(',')[1], 'base64'));
  }
} finally { await browser.close(); }
if (asked.length) fail(`The drawing page tried to reach ${asked.join(', ')}. It was blocked, but this is a bug: please report it.`);

const [W, H] = FORMATS[jobs[0].format].map((v) => Math.round(v * SCALE));
console.log(o.all ? `Saved ${jobs.length} pictures in ${target}` : `Saved ${target} (${o.variant}, ${o.format === 'feed' ? 'post' : 'story'}, ${o.dark ? 'dark' : 'light'}, ${W} × ${H})`);
console.log('Nothing was sent anywhere. Wrong theme or fact? Run it again with --json > year.json, edit the file, then --from year.json.');
