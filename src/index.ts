/**
 * diagrams-as-code for TypeScript: a port of the Python reference implementation.
 * The public surface grows wave by wave (see docs/PLAN.md).
 */
export * from "./py/format.js";
export * from "./py/math.js";
export * from "./errors.js";
export * from "./geometry.js";
export * from "./metrics.js";
export * as text from "./text/index.js";
export * from "./theme.js";
export * from "./style.js";
export { GLYPHS as ICON_GLYPHS, type GlyphFn } from "./icon_glyphs.js";
export * as spec from "./spec/index.js";
export * from "./drawing.js";
export * from "./labels.js";
export * from "./shapes.js";
export * from "./elements.js";
export * from "./groups.js";
export * from "./constraints.js";
export * from "./arrange.js";
export * as context from "./context.js";
export * from "./connections.js";
export * from "./primitives.js";
export * from "./solids.js";
