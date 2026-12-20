/* Chat exports, read on the person's own computer. Pure functions over JSON that is already parsed: no files, no network.
   No vendor publishes a schema for these files. The shapes below follow what the exports hold in practice, and every
   field is optional here, so a file with a field missing still reads.

   ChatGPT, conversations.json: [{ title, create_time, mapping: { id: { message, parent, children } }, current_node }]
   Claude, conversations.json:  [{ name, created_at, chat_messages: [{ sender, text, content, created_at, files, attachments }] }]
   Gemini, Takeout MyActivity.json: [{ header, title: "Prompted …", time, safeHtmlItem: [{ html }], attachedFiles }] */

export type Source = 'ChatGPT' | 'Claude' | 'Gemini';
/** One message the person typed. `at` is milliseconds since 1970. */
export interface Ask { at: number; text: string }
export interface Chat {
  tool: Source;
  /** The title the app gave the chat, or '' when it has none. */
  title: string;
  /** The person's messages, oldest first. Replies are not kept: only whether they carried code. */
  asks: Ask[];
  /** The model of each reply, when the export says (ChatGPT does, Claude and Gemini do not). */
  models: string[];
  /** A reply or a message carried code. */
  code: boolean;
  /** The person attached a file or a picture. */
  files: boolean;
}

type O = Record<string, unknown>;
const obj = (v: unknown): v is O => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/* ChatGPT writes seconds with a fraction; a few tools that re-save the file write milliseconds. */
const unix = (v: unknown) => { const n = typeof v === 'number' ? v : NaN; return Number.isFinite(n) && n > 0 ? (n > 1e11 ? n : n * 1000) : NaN; };
const iso = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : NaN);
const FENCE = /```|<pre\b|<code\b/i;
const DEFAULT_TITLE = /^(new chat|untitled|new conversation)$/i;

/* Which export this is, by its shape. Null when it is none of the three. */
export function detect(data: unknown): Source | null {
  const items = list(data).filter(obj).slice(0, 25);
  if (items.some((x) => 'mapping' in x)) return 'ChatGPT';
  if (items.some((x) => 'chat_messages' in x)) return 'Claude';
  if (items.some((x) => 'safeHtmlItem' in x || ('header' in x && 'time' in x && 'title' in x))) return 'Gemini';
  return null;
}

/* ChatGPT keeps every edit as a branch. The chat the person saw is the line from current_node back to the root. */
function gptLine(c: O) {
  const map = obj(c.mapping) ? c.mapping : {}, out: O[] = [], seen = new Set<string>();
  for (let id = str(c.current_node); id && obj(map[id]) && !seen.has(id); id = str((map[id] as O).parent)) { seen.add(id); out.push(map[id] as O); }
  if (out.length) return out.reverse();
  return Object.values(map).filter(obj).sort((a, b) => (unix((a.message as O)?.create_time) || 0) - (unix((b.message as O)?.create_time) || 0));
}

function fromChatGPT(data: unknown[]): Chat[] {
  const out: Chat[] = [];
  for (const c of data.filter(obj)) {
    const start = unix(c.create_time), chat: Chat = { tool: 'ChatGPT', title: str(c.title).trim(), asks: [], models: [], code: false, files: false };
    for (const node of gptLine(c)) {
      const m = node.message; if (!obj(m)) continue;
      const meta = obj(m.metadata) ? m.metadata : {}, content = obj(m.content) ? m.content : {}, type = str(content.content_type), role = str((m.author as O)?.role);
      if (meta.is_visually_hidden_from_conversation || meta.is_user_system_message || type === 'user_editable_context') continue;
      const parts = list(content.parts), text = [...parts.filter((p): p is string => typeof p === 'string'), str(content.text)].join('\n').trim();
      if (role === 'user') {
        if (parts.some(obj) || list(meta.attachments).length) chat.files = true;
        chat.asks.push({ at: unix(m.create_time) || start, text });
      } else if (role === 'assistant') {
        if (str(meta.model_slug)) chat.models.push(str(meta.model_slug));
        if (type === 'code' || FENCE.test(text)) chat.code = true;
      } else if (role === 'tool' && type === 'execution_output') chat.code = true;
    }
    if (DEFAULT_TITLE.test(chat.title)) chat.title = '';
    chat.asks = chat.asks.filter((a) => Number.isFinite(a.at)).sort((a, b) => a.at - b.at);
    if (chat.asks.length) out.push(chat);
  }
  return out;
}

function fromClaude(data: unknown[]): Chat[] {
  const out: Chat[] = [];
  for (const c of data.filter(obj)) {
    const start = iso(c.created_at), chat: Chat = { tool: 'Claude', title: str(c.name).trim(), asks: [], models: str(c.model) ? [str(c.model)] : [], code: false, files: false };
    for (const m of list(c.chat_messages).filter(obj)) {
      const blocks = list(m.content).filter(obj), said = blocks.filter((b) => b.type === 'text').map((b) => str(b.text)).join('\n');
      const text = (str(m.text) || said).trim();
      if (m.sender === 'human') {
        /* A human turn made only of tool results is the app talking to itself, not the person. */
        if (blocks.length && blocks.every((b) => b.type === 'tool_result')) continue;
        if (list(m.files).length || list(m.attachments).length) chat.files = true;
        chat.asks.push({ at: iso(m.created_at) || start, text });
      } else if (m.sender === 'assistant') {
        if (FENCE.test(text) || blocks.some((b) => b.type === 'tool_use' && /artifact|repl|code|file|bash|str_replace/i.test(str(b.name)))) chat.code = true;
      }
    }
    if (DEFAULT_TITLE.test(chat.title)) chat.title = '';
    chat.asks = chat.asks.filter((a) => Number.isFinite(a.at)).sort((a, b) => a.at - b.at);
    if (chat.asks.length) out.push(chat);
  }
  return out;
}

/* Takeout puts a word in front of every prompt, in the language of the account: "Prompted " in English,
   "Eingegebener Prompt: " in German. The word is whatever most titles start with. */
const KNOWN = [/^Prompted\s+/, /^Eingegebener Prompt:\s*/];
/** Cuts the prompt word off a title, or gives null when the title is not a prompt ("Used an Assistant feature"). */
export type Cut = (title: string) => string | null;
export function promptPrefix(titles: string[]): Cut | null {
  for (const k of KNOWN) if (titles.filter((t) => k.test(t)).length >= titles.length / 2) return (t) => (k.test(t) ? t.replace(k, '') : null);
  const count = new Map<string, number>();
  for (const t of titles) {
    const words = t.split(' '), colon = t.indexOf(': '), seen = new Set<string>();
    if (colon > 0 && colon <= 40) seen.add(t.slice(0, colon + 2));
    if (words.length > 1) seen.add(`${words[0]} `);
    if (words.length > 2) seen.add(`${words[0]} ${words[1]} `);
    for (const s of seen) count.set(s, (count.get(s) ?? 0) + 1);
  }
  let best = '', n = 0;
  for (const [s, k] of count) if (k > n || (k === n && s.length > best.length)) { best = s; n = k; }
  return best && n >= Math.max(2, titles.length / 2) ? (t) => (t.startsWith(best) ? t.slice(best.length) : null) : null;
}

/* Gemini keeps no chats, only prompts. Prompts less than half an hour apart are read as one sitting. */
const SITTING = 30 * 60 * 1000;
function fromGemini(data: unknown[]): Chat[] {
  const items = data.filter(obj).filter((e) => !list(e.products).length || list(e.products).some((p) => /gemini/i.test(str(p))));
  const cut = promptPrefix(items.map((e) => str(e.title)));
  if (!cut) return [];
  const prompts = items
    .filter((e) => cut(str(e.title)) !== null && Number.isFinite(iso(e.time)))
    .map((e) => ({ at: iso(e.time), text: cut(str(e.title))!.trim(), code: list(e.safeHtmlItem).some((h) => FENCE.test(str((h as O)?.html))), files: list(e.attachedFiles).length > 0 }))
    .sort((a, b) => a.at - b.at);
  const out: Chat[] = [];
  for (const p of prompts) {
    const last = out.at(-1);
    if (!last || p.at - last.asks.at(-1)!.at > SITTING) out.push({ tool: 'Gemini', title: '', asks: [], models: [], code: false, files: false });
    const chat = out.at(-1)!;
    chat.asks.push({ at: p.at, text: p.text }); chat.code ||= p.code; chat.files ||= p.files;
  }
  return out;
}

/* The chats in one parsed export file, with the app they came from. Null when the file is not one of the three. */
export function chatsOf(data: unknown): { tool: Source; chats: Chat[] } | null {
  const tool = detect(data);
  if (!tool) return null;
  const items = list(data);
  return { tool, chats: tool === 'ChatGPT' ? fromChatGPT(items) : tool === 'Claude' ? fromClaude(items) : fromGemini(items) };
}
