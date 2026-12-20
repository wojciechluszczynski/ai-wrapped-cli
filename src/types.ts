/* One table describes the year: every theme says how big it was, how hard, and which tool did it. */
export type Level = 1 | 2 | 3 | 4;
export interface Theme { name: string; share: number; level: Level; tool: string }
/** `share` is set when the person said how much of the year went to each tool; otherwise it is counted from the themes. */
export interface Tool { name: string; model?: string; mark?: string; share?: number }
/* The small facts under the map. Any of them may be missing. */
export interface Facts {
  /** The best question of the year, in quotes. */ question?: string;
  /** The request typed most often, drawn in a prompt field. */ request?: string;
  /** How many days the longest conversation went on. */ threadDays?: number;
  /** One skill started from zero. */ learned?: string;
}
export interface Year { year: number; tools: Tool[]; themes: Theme[]; facts: Facts }

export const topTheme = (y: Year) => y.themes.reduce((a, t) => (t.share > a.share ? t : a));
export const shareOf = (y: Year, test: (t: Theme) => boolean) => y.themes.filter(test).reduce((a, t) => a + t.share, 0);
/* The tools by their part of the year: the share someone set, or the sum of the themes each one did. */
export const toolsByShare = (y: Year) =>
  y.tools.map((t) => ({ ...t, share: t.share ?? shareOf(y, (x) => x.tool === t.name) })).filter((t) => t.share > 0).sort((a, b) => b.share - a.share);
