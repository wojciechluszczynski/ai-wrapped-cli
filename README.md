# AI Wrapped on your own computer

One picture of your year with ChatGPT, Claude and Gemini, made from your own chat exports. The page at [wojciech.io/wrapped](https://wojciech.io/wrapped/) asks your assistant to describe your year. This tool skips the assistant. It reads the export you download from ChatGPT, Claude or Gemini and draws the same picture the page makes.

Nothing leaves your computer. No model reads your chats and no file is uploaded. Word lists and arithmetic do the counting.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer and git. Once:

```bash
git clone https://github.com/wojciechluszczynski/ai-wrapped-cli.git
cd ai-wrapped-cli
npm install
npx playwright install chromium
```

The last line downloads the browser that draws the picture. If you have Google Chrome, the tool can use that instead.

Then point it at one or more unzipped exports:

```bash
npm start -- ~/Downloads/chatgpt-export ~/Downloads/claude-export
```

It prints what goes on the picture and saves `my-2026-with-ai.png` (1620 × 2025) in the folder you ran it from.

To see a picture before you have an export, use the invented one that the tests run on:

```bash
npm start -- test/fixtures
```

| Option | What it does |
|---|---|
| `--variant map` | `map`, `layers` or `tools`. Default `map` |
| `--format feed` | `feed` is a 4:5 post, `story` a 9:16 phone screen |
| `--dark` | dark picture |
| `--all` | all twelve pictures into one folder |
| `--year 2026` | the year to count |
| `--out <path>` | where to save |
| `--json` | print the year as JSON instead of drawing it |
| `--from <file>` | draw from that JSON |

## Get your export

- **ChatGPT:** Settings, Data controls, Export data. The email brings a zip with `conversations.json`.
- **Claude:** Settings, Privacy, Export data. The email brings a zip with `conversations.json`.
- **Gemini:** at [takeout.google.com](https://takeout.google.com), Deselect all, tick My Activity, click All activity data included, Deselect all again and tick Gemini Apps. Under Multiple formats, set My Activity to JSON. The file is `MyActivity.json` in the Gemini Apps folder.

Unzip first. The tool looks through the folder for `conversations.json` and `MyActivity.json`.

## Fix what it got wrong

The picture is made to be shared, so check it first:

```bash
npm start -- ~/Downloads/chatgpt-export --json > year.json
```

Rename a theme, delete a fact, change a share. Then draw the file:

```bash
npm start -- --from year.json
```

The JSON has the shape the prompt on wojciech.io/wrapped asks for, so you can also paste it into [wojciech.io/wrapped](https://wojciech.io/wrapped/). `--from` also reads an assistant's own reply to that prompt.

## What it can tell, and what it cannot

The tool counts words and does not understand them. Each part of the picture rests on one of the rules below.

| On the picture | How it is counted | Where it goes wrong |
|---|---|---|
| **Themes** | Each chat gets one theme from 27 word lists: Code, Data and SQL, Writing, Cooking, Travel and so on. A word in the title counts three times. Chats no list claims are grouped by a word that keeps coming back in their titles, like Beekeeping. The rest is Everyday questions. | The lists are English. Chats in other languages mostly go to Everyday questions or in themes named after title words. A chat about two things counts for one. |
| **Share** | Your messages in that theme, out of your messages in the top six. | A long back and forth weighs more than a quick question, which is the point, but a chat where you pasted ten short lines counts ten. |
| **Level** | Each chat gets one, and a theme takes the average, weighted by messages. 1 quick questions: one or two messages. 2 drafts: three or more, or a writing request. 3 analysis: files, a long paste or four messages asking to compare or review. 4 things built: code in the replies and three messages or more. | It sees the shape of a chat, not how hard it was. |
| **Assistant share** | Your messages to each assistant in the year. | |
| **Model** | The model ChatGPT names most often in its replies. | Claude and Gemini exports do not say which model answered, so those get no model. |
| **Best question** | One of your own messages that ends in a question mark, 44 characters at most, Questions from curious themes like Cooking or Science beat work ones, and opening questions and ones that start with why or can score higher. | It cannot tell lovely from dull. It can tell short and curious. |
| **Typed most** | Your short messages, 24 characters at most, with please and the full stop taken off, counted. It needs three repeats. | "ok" and "thanks" never count. |
| **Longest chat** | Days from your first message in a chat to your last one that year, both days counted. | Gemini keeps no chats, only prompts, so Gemini never has one. |
| **New skill** | A skill from a list of about 45 (SQL, Python, Italian, Guitar, Sourdough and others) that you first named this year and came back to in three chats or more. At least once you asked about it like a beginner. | It cannot know what you learned. If your export starts this year, "first named" only means first in the file. A skill outside the list is never found. |

## What it leaves out

- **Health, money and private life.** A chat whose best theme is one of these is left out of the themes and facts, and the tool tells you how many it left out. A message that mentions one of them never becomes a fact.
- **Names.** A word you write with a capital in the middle of a sentence is taken for a name, so it never becomes a theme. A question or a request with such a word, or with digits, a link or code, never goes on the picture.
- **Other years.** Only messages from the year you ask for count.

These filters are word lists too. They catch most things, not everything. Read the summary before you post.

## How it keeps your chats here

- The files are read and counted in Node by `src/local`, which imports nothing but its own files and the answer parser in `src/answer.ts`.
- The picture is drawn by the renderer in `src/` in a headless browser. The browser is offline, every request is aborted and it cannot resolve a host name. Only the lines on the picture go into it, never a chat.
- A test fails if any of that code gains a way to call the network. The only network use is yours, when you install.

## Export formats

No vendor publishes a schema for these files. The tool follows what the exports hold, checked against the public parsers people have written for them, and every field is optional.

- **ChatGPT `conversations.json`:** a list of chats. Each has `title`, `create_time` in seconds and a `mapping` of messages that branches on every edit. The tool follows `current_node` back to the start, the branch you kept. It reads `author.role`, `content.parts`, `create_time` and `metadata.model_slug`, and skips hidden messages and custom instructions.
- **Claude `conversations.json`:** a list of chats with `name`, `created_at` and `chat_messages`. Each message has `sender` (`human` or `assistant`), `text`, `content` blocks, `created_at`, `files` and `attachments`. Human turns made only of tool results are skipped.
- **Gemini `MyActivity.json`:** a list of prompts with `title`, `time` and `safeHtmlItem`. The title starts with a word in the language of your account, "Prompted" in English. There are no chats, so prompts less than half an hour apart are read as one sitting. The HTML version of the file is not read.

Exports over about 500 MB are too big to read in one go. Split the year out with `jq` first.

## Code

- `cli.mjs`: reads the files, prints the summary, draws.
- `src/local/chats.ts`: the three export formats.
- `src/local/themes.ts`: word lists, theme finding, levels.
- `src/local/facts.ts`: best question, typed most, longest chat, new skill.
- `src/local/index.ts`: the year per assistant and the JSON.
- `src/index.ts` and the files next to it: the drawing.

`npm test` runs the tests on invented exports in `test/fixtures`. The command line tests need the browser from the steps above.

## Licence

MIT, see `LICENSE`. The fonts and the makers' marks have their own terms, see `NOTICE.md`.
