/* What a year of chats was about, found with word lists and counting. No model reads the chats.
   Two passes: a fixed list of everyday themes with the words that give them away, then, for chats none of them claim,
   the words that keep coming back in their titles. Health, money and private life are found too, and then left out. */
import type { Level } from '../types';
import type { Ask, Chat } from './chats';

interface Topic { name: string; words: RegExp; private?: boolean }
/* Each list is written out whole, with the endings it may take: -s, -es, -ed, -ing. */
export const TOPICS: Topic[] = [
  { name: 'Code', words: /\b(?:code|coding|bug|debug|stack trace|exception|python|javascript|typescript|react|vue|svelte|node\.?js|npm|api|endpoint|regex|script|compile|git|github|docker|kubernetes|deploy|css|html|frontend|backend|refactor|unit test|bash|terminal|swift|kotlin|rust|golang|php|django|flask|function|repo)(?:s|es|ed|ing)?\b/gi },
  { name: 'Data and SQL', words: /\b(?:sql|query|queries|database|postgres|mysql|bigquery|snowflake|excel|spreadsheet|google sheet|formula|vlookup|xlookup|pivot|csv|dashboard|chart|metric|kpi|dataset|looker|tableau|power bi|analytics)(?:s|es|ed|ing)?\b/gi },
  { name: 'Writing', words: /\b(?:rewrite|draft|proofread|essay|article|blog|paragraph|grammar|shorter|wording|outline|sentence|tone of voice|make it warmer|make it clearer)(?:s|es|ed|ing)?\b/gi },
  { name: 'Emails', words: /\b(?:email|e-mail|reply to|respond to|follow-up|follow up|subject line|inbox)(?:s|es|ed|ing)?\b/gi },
  { name: 'Marketing', words: /\b(?:marketing|campaign|ads|advert|seo|landing page|tagline|brand|branding|newsletter|social media|linkedin|instagram|tiktok|content plan|copywriting|audience|funnel|launch)(?:s|es|ed|ing)?\b/gi },
  { name: 'Sales', words: /\b(?:sales|prospect|lead|pipeline|deal|crm|outreach|cold email|pitch|objection|discovery call|quota|hubspot|salesforce)(?:s|es|ed|ing)?\b/gi },
  { name: 'Strategy', words: /\b(?:strategy|roadmap|okr|competitor|positioning|pricing|business model|swot|go-to-market|gtm|board deck|investor|pitch deck)(?:s|es|ed|ing)?\b/gi },
  { name: 'Product', words: /\b(?:product|feature|user stor(?:y|ies)|requirement|spec|prd|ux|onboarding|user research|customer interview|survey|persona|mvp)(?:s|es|ed|ing)?\b/gi },
  { name: 'Design', words: /\b(?:design|logo|colou?r|font|typography|layout|figma|illustration|mockup|palette|icon|poster|wireframe)(?:s|es|ed|ing)?\b/gi },
  { name: 'Languages', words: /\b(?:translate|translation|italian|spanish|french|german|japanese|portuguese|chinese|mandarin|korean|dutch|vocabulary|conjugat(?:e|ion)|how do you say|pronounc(?:e|iation)|duolingo)(?:s|es|ed|ing)?\b/gi },
  { name: 'Study', words: /\b(?:homework|exam|lecture|studying|university|math|maths|algebra|calculus|physics|chemistry|biology|thesis|dissertation|quiz|textbook|assignment|school)(?:s|es|ed|ing)?\b/gi },
  { name: 'Career', words: /\b(?:cv|resume|job interview|interview question|cover letter|job offer|career|promotion|recruiter|job description|hiring|candidate)(?:s|es|ed|ing)?\b/gi },
  { name: 'Cooking', words: /\b(?:recipe|cook|bake|baking|dinner|lunch|breakfast|ingredient|oven|sourdough|sauce|meal|soup|pasta|cake|bread|vegan|vegetarian)(?:s|es|ed|ing)?\b/gi },
  { name: 'Travel', words: /\b(?:trip|travel|flight|hotel|itinerary|holiday|vacation|beach|train ticket|packing|airport|road trip|sightseeing)(?:s|es|ed|ing)?\b/gi },
  { name: 'Home and garden', words: /\b(?:garden|gardening|plant|basil|mint|tomato|soil|seed|compost|balcony|apartment|furniture|renovation|paint|repair|diy|kitchen|bathroom|cleaning)(?:s|es|ed|ing)?\b/gi },
  { name: 'Sport', words: /\b(?:running|marathon|gym|workout|training plan|cycling|bike|football|tennis|yoga|climbing|swimming|hiking|ski)(?:s|es|ed|ing)?\b/gi },
  { name: 'Music', words: /\b(?:song|music|guitar|piano|chord|playlist|melody|ukulele|drum)(?:s|es|ed|ing)?\b/gi },
  { name: 'Books and films', words: /\b(?:book|novel|film|movie|tv show|episode|anime|podcast|read next|watch next)(?:s|es|ed|ing)?\b/gi },
  { name: 'Games', words: /\b(?:game|gaming|chess|puzzle|riddle|dungeons|minecraft|board game|crossword|wordle)(?:s|es|ed|ing)?\b/gi },
  { name: 'Stories and poems', words: /\b(?:story|stories|poem|poetry|joke|limerick|haiku|bedtime|fairy tale|roleplay|lyrics|rhyme)(?:s|es|ed|ing)?\b/gi },
  { name: 'Science', words: /\b(?:universe|planet|black hole|evolution|quantum|gravity|dinosaur|ocean|atom|galax(?:y|ies)|why is the sky)(?:s|es|ed|ing)?\b/gi },
  { name: 'Tech help', words: /\b(?:laptop|iphone|android|wifi|wi-fi|router|macbook|windows|printer|bluetooth|icloud|phone setting)(?:s|es|ed|ing)?\b/gi },
  { name: 'AI and automation', words: /\b(?:prompt|chatgpt|claude|gemini|llm|gpt|ai agent|agent|automation|automate|workflow|zapier|n8n|make\.com|custom gpt|mcp|rag|embedding)(?:s|es|ed|ing)?\b/gi },
  { name: 'Research', words: /\b(?:research|sources|summari[sz]e|summary|paper|report|literature|comparison|pros and cons|analy[sz]e|analysis)(?:s|es|ed|ing)?\b/gi },
  { name: 'Contracts', words: /\b(?:contract|clause|agreement|nda|terms and conditions|gdpr|privacy policy|compliance)(?:s|es|ed|ing)?\b/gi },
  { name: 'Gifts and parties', words: /\b(?:wedding speech|birthday|party|gift|christmas|toast|invitation)(?:s|es|ed|ing)?\b/gi },
  { name: 'Pets', words: /\b(?:dog|puppy|cat|kitten|pet)(?:s|es|ed|ing)?\b/gi },
  /* Found so they can be left out: the prompt on wojciech.io/wrapped asks assistants to leave these out too. */
  { name: 'Health', private: true, words: /\b(?:doctor|symptom|pain|medication|medicine|diagnos(?:is|e)|therapy|therapist|anxiety|depression|pregnan(?:t|cy)|blood|disease|illness|sick|injur(?:y|ies)|allerg(?:y|ies)|diet|weight loss|calorie|insomnia|mental health|adhd|surgery|dentist|hospital|vaccine|cancer|knee|headache)(?:s|es|ed|ing)?\b/gi },
  { name: 'Money', private: true, words: /\b(?:budget|tax|taxes|mortgage|loan|invest|investment|stock|crypto|bitcoin|saving|salary|debt|pension|retirement|bank|credit card|insurance|rent)(?:s|es|ed|ing)?\b/gi },
  { name: 'Private life', private: true, words: /\b(?:relationship|girlfriend|boyfriend|wife|husband|divorce|dating|breakup|break up|marriage|my family|my mum|my mom|my dad|my mother|my father|my son|my daughter|my kid|parenting|lonely|religion|politic|election|lawyer|lawsuit|court|police)(?:s|es|ed|ing)?\b/gi },
];
export const PRIVATE = TOPICS.filter((t) => t.private);
export const isPrivate = (s: string) => PRIVATE.some((t) => { t.words.lastIndex = 0; return t.words.test(s); });
export const OTHER = 'Everyday questions';

const hits = (re: RegExp, s: string) => Math.min(3, s.match(re)?.length ?? 0);
/* What the chat is about, by points: a word in the title counts three, a word in a message one, at most three a message.
   A chat with a title needs two points; one without (every Gemini sitting) needs one. */
export function topicOf(chat: Chat): Topic | null {
  let best: Topic | null = null, top = 0;
  for (const t of TOPICS) {
    let score = 3 * hits(t.words, chat.title);
    for (const a of chat.asks.slice(0, 20)) score += hits(t.words, a.text.slice(0, 4000));
    if (score > top) { best = t; top = score; }
  }
  return top >= (chat.title ? 2 : 1) ? best : null;
}

/* Words a title is made of that say nothing about the theme. */
const STOP = new Set(('a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having here how i if in into is it its just me more most my no nor not now of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your ' +
  'help please make write need want give tell explain using use new chat question list best good idea tip way guide example create get getting going know think like look find see work working used better first last next part time today year week day number text word point version update overview summary request issue problem plan review check simple quick short long great change add remove fix improve compare difference meaning definition ideas tips ways questions examples things thing something anything really still again each every much many own both whether without within across around assistance assist understanding understand options option choose choosing advice suggestions suggest help-with discussion').split(/\s+/));
const FLAT = /[^\p{L}\s'-]/gu;

/* The words that stand for a chat: its title, or the start of its first message when it has none. Pairs of words count too. */
function termsOf(chat: Chat) {
  const source = (chat.title || chat.asks[0]?.text.split(/\s+/).slice(0, 12).join(' ') || '').toLowerCase().replace(FLAT, ' ');
  const kept = source.split(/\s+/).filter((w) => [...w].length >= 4 && !STOP.has(w) && !/^['-]|['-]$/.test(w));
  const out = new Set(kept);
  for (let i = 1; i < kept.length; i++) out.add(`${kept[i - 1]} ${kept[i]}`);
  return out;
}

/* A word the person writes with a capital in the middle of a sentence is a name of someone, some company or some place.
   Names never go on the picture. A word with no evidence either way is treated as a name. */
export function looksLikeName(term: string, asks: Ask[]) {
  let capital = 0, all = 0;
  for (const a of asks) {
    const text = a.text.slice(0, 4000);
    for (const m of text.matchAll(/[\p{L}'-]+/gu)) {
      if (m[0].toLowerCase() !== term) continue;
      const before = text.slice(0, m.index).trimEnd();
      if (!before || /[.!?:]$/.test(before)) continue;
      all++; if (/^\p{Lu}/u.test(m[0])) capital++;
    }
  }
  return !all || capital / all >= 0.5;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* Every chat gets a theme name, or null when it is about health, money or private life. */
export function themesOf(chats: Chat[]): Map<Chat, string | null> {
  const out = new Map<Chat, string | null>(), rest: Chat[] = [];
  for (const c of chats) { const t = topicOf(c); if (t) out.set(c, t.private ? null : t.name); else rest.push(c); }
  /* The chats no theme claimed: a word that comes back in enough of their titles becomes a theme of its own. */
  const least = Math.max(3, Math.ceil(chats.length * 0.01)), terms = new Map(rest.map((c) => [c, termsOf(c)]));
  const asks = rest.flatMap((c) => c.asks);
  for (let found = 0, left = rest; found < 6 && left.length;) {
    const count = new Map<string, number>();
    for (const c of left) for (const t of terms.get(c)!) count.set(t, (count.get(t) ?? 0) + 1);
    const ranked = [...count].filter(([t, n]) => n >= least && [...t].length <= 20 && !isPrivate(t)).sort((a, b) => b[1] * (b[0].includes(' ') ? 1.5 : 1) - a[1] * (a[0].includes(' ') ? 1.5 : 1) || a[0].localeCompare(b[0]));
    const pick = ranked.find(([t]) => !t.split(' ').some((w) => looksLikeName(w, asks)));
    if (!pick) break;
    const name = capital(pick[0]);
    left = left.filter((c) => (terms.get(c)!.has(pick[0]) ? (out.set(c, name), false) : true));
    found++;
  }
  for (const c of rest) if (!out.has(c)) out.set(c, isPrivate(`${c.title}\n${c.asks.map((a) => a.text).join('\n')}`) ? null : OTHER);
  return out;
}

const ANALYSIS = /\b(analy[sz]e|analysis|compare|evaluate|assess|pros and cons|breakdown|forecast|review)\b/i;
const DRAFT = /\b(write|rewrite|draft|edit|polish|shorten|shorter|email|post|letter|outline|translate)\b/i;
/* How hard a chat made the assistant work: 1 quick questions, 2 drafts, 3 analysis, 4 things built together. */
export function levelOf(chat: Chat, asks: Ask[] = chat.asks): Level {
  const n = asks.length, said = asks.map((a) => a.text).join('\n');
  if (chat.code && n >= 3) return 4;
  if (chat.files || asks.some((a) => a.text.length >= 1200) || (n >= 4 && ANALYSIS.test(said))) return 3;
  if (n >= 3 || DRAFT.test(said)) return 2;
  return 1;
}
