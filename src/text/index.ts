/** Text engine: font metrics, rich text layout and math typesetting. */
export { MathBox, MathError, Glyph, typeset } from "./math.js";
export { textWidth, charWidth } from "./metrics.js";
export {
  SANS_STACK,
  Line,
  MathRun,
  TextBlock,
  TextRun,
  TextStyle,
  hasMarkup,
  layout,
  measure,
  parseMarkup,
} from "./rich.js";
export type { Run, Span, ToSvgOptions, TextStyleInit } from "./rich.js";
