/**
 * Line elements up and space them out.
 *
 * These helpers add ordinary placement constraints, so they compose with
 * `at()`, `rightOf()` and the rest, and are resolved when the diagram is
 * solved. The first element is the reference; position it yourself.
 */
import { AlignConstraint, RelativeConstraint } from "./elements.js";
import type { Element } from "./elements.js";
import { ValueError } from "./errors.js";
import { pyStrRepr, toPx } from "./geometry.js";
import { pyRound } from "./py/format.js";

const EDGES: ReadonlyMap<string, readonly [string, string]> = new Map([
  ["left", ["left", "x"]],
  ["right", ["right", "x"]],
  ["center", ["center", "x"]],
  ["top", ["top", "y"]],
  ["bottom", ["bottom", "y"]],
  ["middle", ["center", "y"]],
]);

/**
 * Give every element the same `edge` as the first.
 *
 * `edge` is left, center or right (same x) or top, middle or bottom (same y).
 */
export function align<E extends Element>(elements: Iterable<E>, edge: string = "top"): E[] {
  const found = EDGES.get(edge);
  if (found === undefined) {
    const names = [...EDGES.keys()].sort();
    throw new ValueError(`edge must be one of [${names.map((n) => pyStrRepr(n)).join(", ")}], got ${pyStrRepr(edge)}`);
  }
  const [how, axis] = found;
  const items = [...elements];
  for (const el of items.slice(1)) {
    el.constraints.push(new AlignConstraint({ target: items[0], align: how, axis }));
  }
  return items;
}

/**
 * Place each element `gap` beyond the one before it, going `direction`.
 *
 * `direction` is right, left, below or above. `align` is how each lines up
 * with its predecessor across the direction of travel (`null` means center).
 */
export function distribute<E extends Element>(
  elements: Iterable<E>,
  direction: string = "right",
  gap: number | string = 40.0,
  align: string | null = "center",
): E[] {
  if (!["right", "left", "below", "above"].includes(direction)) {
    throw new ValueError(`direction must be right, left, below or above, got ${pyStrRepr(direction)}`);
  }
  const items = [...elements];
  for (let i = 1; i < items.length; i++) {
    items[i]!.constraints.push(
      new RelativeConstraint({ target: items[i - 1], direction, margin: toPx(gap), align: align || "center" }),
    );
  }
  return items;
}

/** `value` moved to the nearest multiple of `grid`. */
export function snap(value: number, grid: number): number {
  return grid > 0.0 ? pyRound(Number(value) / grid) * grid : Number(value);
}
