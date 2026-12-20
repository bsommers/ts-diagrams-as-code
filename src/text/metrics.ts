/** Text measurement from bundled advance-width tables. */
import * as sans from "../data/sans_metrics.js";
import { pySum } from "../py/format.js";
import { isCombining, isWide, ord } from "./pystr.js";

const UPM = sans.UNITS_PER_EM;

/** Fractions of the font size. */
export const ASCENT = sans.ASCENT / UPM;
export const DESCENT = sans.DESCENT / UPM;
export const CAP_HEIGHT = sans.CAP_HEIGHT / UPM;
export const X_HEIGHT = sans.X_HEIGHT / UPM;

const FALLBACK = 0.556; // advance of an average lowercase letter

/** Advance of one character as a fraction of the font size. */
export function charWidth(ch: string, bold = false): number {
  const table = bold ? sans.BOLD : sans.REGULAR;
  const w = table.get(ord(ch));
  if (w !== undefined) return w / UPM;
  if (isCombining(ch)) return 0.0;
  if (isWide(ch)) return 1.0;
  return FALLBACK * (bold ? 1.06 : 1.0);
}

/** Width of `text` set in the sans font at `size` px. */
export function textWidth(text: string, size: number, bold = false): number {
  const ws: number[] = [];
  for (const ch of text) ws.push(charWidth(ch, bold));
  return pySum(ws) * size;
}
