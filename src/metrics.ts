/** Text metrics shared by layout and rendering, so spacing and drawing agree. */
import { pyLen, pySplit } from "./text/pystr.js";

/** Distance from a shape's bottom edge to the baseline of a label drawn below it. */
export const LABEL_BELOW_OFFSET = 14.0;

/**
 * Room layout reserves under a shape whose label is drawn below it
 * (offset plus one line of 10-12px text).
 */
export const LABEL_BELOW_EXTRA = LABEL_BELOW_OFFSET + 10.0;

/** Break label text into lines of at most `maxChars` at word boundaries. */
export function wrapText(text: string, maxChars = 15): string[] {
  const words = text ? pySplit(text) : [];
  const lines: string[] = [];
  let curr: string[] = [];
  let currLen = 0;
  for (const w of words) {
    const addition = pyLen(w) + (curr.length > 0 ? 1 : 0);
    if (currLen + addition <= maxChars) {
      curr.push(w);
      currLen += addition;
    } else {
      if (curr.length > 0) lines.push(curr.join(" "));
      curr = [w];
      currLen = pyLen(w);
    }
  }
  if (curr.length > 0) lines.push(curr.join(" "));
  return lines;
}
