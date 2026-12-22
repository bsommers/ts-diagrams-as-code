/** Data model shared by layout engines, the graph builder and the pipeline. */
import type { Edge } from "../connections.js";
import type { ConstraintSolver } from "../constraints.js";
import type { Element } from "../elements.js";
import type { Routing } from "../connections.js";
import type { Point, Rect, RoutedPath } from "../geometry.js";
import type { Group } from "../groups.js";
import type { Theme } from "../theme.js";

/**
 * Key marking constraints the layout pipeline generated ("auto" or "file").
 * They are removed at the start of every pipeline run.
 */
export const SOURCE_KEY = "_layout_source";

/** A layout result that is probably not what the author intended. */
export class LayoutWarning extends Error {
  override name = "LayoutWarning";
}

export type WarningHandler = (warning: LayoutWarning) => void;
let handler: WarningHandler = (w) => console.warn(`${w.name}: ${w.message}`);

/**
 * Replace the sink for layout warnings (Python `warnings.warn`). Returns a
 * function that restores the previous sink. The default prints to the console.
 */
export function setLayoutWarningHandler(next: WarningHandler): () => void {
  const prev = handler;
  handler = next;
  return () => {
    handler = prev;
  };
}

/** Emit a layout warning to the current sink. */
export function warnLayout(message: string): void {
  handler(new LayoutWarning(message));
}

/** One element to place: its size and declaration order. */
export class LayoutNode {
  constructor(
    readonly id: string,
    readonly width: number,
    readonly height: number,
    readonly index: number,
  ) {
    Object.freeze(this);
  }
}

/** A directed connection between two nodes of the same scope. */
export class LayoutEdge {
  constructor(
    readonly source: string,
    readonly target: string,
    readonly weight: number = 1,
  ) {
    Object.freeze(this);
  }
}

/** The nodes and edges of one scope (the canvas or one group). */
export class LayoutGraph {
  constructor(
    readonly nodes: readonly LayoutNode[],
    readonly edges: readonly LayoutEdge[],
  ) {
    Object.freeze(this);
  }
}

/** Places every node of a graph; returns top-left corners from (0, 0). */
export interface LayoutEngine {
  /** Return the top-left `Point` of every node id in `graph`. */
  arrange(graph: LayoutGraph): Map<string, Point>;
}

/** What the first run saw, so later runs start from the same place (Python `_LayoutState`). */
export interface LayoutState {
  /** Element to `[element, bounds, width, height]` before the first run. */
  bounds: Map<Element, [Element, Rect, number, number]>;
  /** (width, height) each element had when the previous run finished. */
  solved: Map<Element, [number, number]>;
  baseSize: [number, number];
  /**
   * (width, height) the pipeline itself left the canvas at after the previous run.
   * Tells "the pipeline grew the canvas" apart from "the user changed width/height".
   */
  grownSize: [number, number];
}

/**
 * Everything `runLayout` and the sidecar read and write on a diagram.
 * `Diagram` implements this structurally (Python attribute `_x_y` is `xY`).
 */
export interface LayoutDiagram {
  /** The constraint solver holding every shape and group in declaration order. */
  solver: ConstraintSolver;
  groups: Group[];
  edges: Edge[];
  /** Every shape and other self-drawn element (not groups), in declaration order. */
  shapes: Element[];
  /** Routed path of every edge, keyed by the edge; replaced by `runLayout`. */
  routes: Map<Edge, RoutedPath>;
  width: number;
  height: number;
  /** `"manual"` or `"auto"`. */
  layout: string;
  /** `"LR"` or `"TB"`. */
  direction: string;
  rankGap: number;
  nodeGap: number;
  /**
   * Parsed layout file entries (see `parseLayoutText`), or `null`/absent when none.
   * Takes precedence over {@link layoutFile}. A missing file is an empty map.
   */
  layoutEntries?: ReadonlyMap<string, readonly [number, number]> | null;
  /** Path of the layout file (Python `layout_file`); read through {@link readLayoutFile}, never by the core. */
  layoutFile?: string | null;
  /**
   * Returns the text of the file at a path, or `null` when it does not exist.
   * Node callers inject one built on `node:fs`; without it `layoutFile` is ignored.
   */
  readLayoutFile?: ((path: string) => string | null) | null;
  theme?: Theme | null;
  /** Diagram-wide default routing, or `null`/absent. */
  routing?: Routing | string | null;
  /** Diagram-wide default corner radius in px, or `null`/absent. */
  cornerRadius?: number | null;
  /** Diagram-wide default obstacle clearance in px, or `null`/absent. */
  clearance?: number | null;
  /** Grow shapes whose inside label does not fit (default `true`). */
  fitLabels?: boolean;
  /** Snap top-left corners to multiples of this many px; 0 is off. */
  grid?: number;
  pixelSnap?: boolean;
  /** An axis left unset (`width=None` in Python) is fitted to the content. */
  fitWidth?: boolean;
  fitHeight?: boolean;
  /** `null` until the first run. */
  layoutState: LayoutState | null;
}
