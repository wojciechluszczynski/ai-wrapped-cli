import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/* The whole tool on the invented exports in test/fixtures: read, count, draw, save. It needs a browser to draw in. */
const root = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env, INIT_CWD: root };
const cli = (...args: string[]) => execFileSync(process.execPath, ['cli.mjs', ...args], { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 90_000 });
const size = (file: string) => { const png = readFileSync(file); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };

describe('the command line', { timeout: 120_000 }, () => {
  let dir = '';
  beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'wrapped-cli-')); });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('reads the exports and saves the picture', () => {
    const out = join(dir, 'story.png');
    const said = cli('test/fixtures', '--format', 'story', '--dark', '--variant', 'tools', '--out', out);
    expect(said).toContain('Best question   Can basil live with mint?');
    expect(said).toContain('Nothing was sent anywhere');
    expect(size(out)).toEqual([1620, 2880]);
  });

  it('prints JSON to edit, and draws the edited JSON', () => {
    const json = cli('test/fixtures/chatgpt', '--json');
    expect(JSON.parse(json)).toMatchObject({ tool: 'ChatGPT', learned: 'SQL', threadDays: 9 });
    const edited = join(dir, 'year.json'), out = join(dir, 'edited.png');
    writeFileSync(edited, json.replace('"Data and SQL"', '"Monthly reports"'));
    expect(cli('--from', edited, '--out', out)).toContain('Monthly reports');
    expect(size(out)).toEqual([1620, 2025]);
  });

  it('saves every variant, format and theme with --all', () => {
    cli('test/fixtures/claude', '--all', '--out', join(dir, 'all'));
    expect(readdirSync(join(dir, 'all'))).toHaveLength(12);
  });
});
