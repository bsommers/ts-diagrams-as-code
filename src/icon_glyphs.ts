/**
 * SVG bodies for the built-in icons, drawn on a 24x24 grid.
 *
 * Each glyph takes the stroke/fill color and stroke width and returns the
 * markup that `ShapeLibrary.renderIcon` wraps in a positioned `<g>`.
 * Icon names, domains and descriptions live in `ShapeLibrary._ICON_CATALOG`.
 *
 * The glyph bodies are generated (`src/data/icon_glyphs.ts`, by
 * `tools/corpus/data_icons.py`): every one is a plain template of the color and
 * the stroke width, with no arithmetic on either.
 */
import { GLYPH_TEMPLATES, MANUAL_GLYPHS } from "./data/icon_glyphs.js";
import { pyStr } from "./py/format.js";

/**
 * A glyph function. Python interpolates the stroke width with `f"{stroke_width}"`;
 * every caller in the library passes the float default `2.0` (or a float), so
 * `strokeWidthIsFloat` defaults to true and `2` prints as `2.0`. Pass `false` to
 * reproduce a Python call made with an int.
 */
export type GlyphFn = (color: string, strokeWidth: number, strokeWidthIsFloat?: boolean) => string;

const COLOR = "\u0001C\u0001";
const WIDTH = "\u0001S\u0001";

function makeGlyph(template: string): GlyphFn {
  const parts = template.split(WIDTH).map((p) => p.split(COLOR));
  return (color, strokeWidth, strokeWidthIsFloat = true) => {
    const sw = pyStr(strokeWidth, strokeWidthIsFloat);
    return parts.map((p) => p.join(color)).join(sw);
  };
}

/** Glyph name to function, in the order of the Python `GLYPHS` dict. */
export const GLYPHS: Map<string, GlyphFn> = new Map(
  GLYPH_TEMPLATES.map(([name, template]): [string, GlyphFn] => [name, makeGlyph(template)]),
);

if (MANUAL_GLYPHS.length > 0) {
  throw new Error(`icon_glyphs: hand-ported glyphs missing: ${MANUAL_GLYPHS.join(", ")}`);
}
