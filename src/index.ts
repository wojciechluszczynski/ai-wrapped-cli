import { drawLayers } from './layers';
import { drawMakers } from './makers';
import { drawMap } from './map';
import type { Year } from './types';

/* feed: a LinkedIn post. story: a phone screen, WhatsApp or a story. */
export const FORMATS = { feed: [1080, 1350], story: [1080, 1920] } as const;
/* Three pictures of the same year: the themes as countries, the themes as layers of work, the year by tool. */
export const VARIANTS = { map: drawMap, layers: drawLayers, tools: drawMakers } as const;
export type Format = keyof typeof FORMATS;
export type Variant = keyof typeof VARIANTS;
export interface Options { variant?: Variant; format: Format; dark?: boolean; scale?: number }

/* Draws the picture on the canvas. The wojciech-io font has to be loaded before the call. */
export function drawWrapped(canvas: HTMLCanvasElement, year: Year, { variant = 'map', format, dark = false, scale = 2 }: Options) {
  const [W, H] = FORMATS[format];
  VARIANTS[variant](canvas, year, dark, W, H, scale);
}
