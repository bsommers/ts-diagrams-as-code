/**
 * The vocabulary and size limits of the declarative diagram spec, version 1.
 *
 * Every other stage (parse, validate, build, export, the JSON Schema) reads its
 * enums and caps from here, so they cannot disagree. A spec is untrusted input:
 * the caps bound both memory and the auto-layout's running time.
 */
import { ValueError } from "../errors.js";

/** The one spec version this release reads and writes. */
export const SPEC_VERSION = 1;

/** Error code of every spec problem. */
export const ERROR_CODE = "invalid_spec";

export const MAX_SPEC_CHARS = 1_000_000; // characters of spec text
export const MAX_DEPTH = 12; // nesting of JSON arrays and objects
export const MAX_NODES = 250;
export const MAX_EDGES = 500;
export const MAX_GROUPS = 100;
export const MAX_GROUP_DEPTH = 8; // groups inside groups
export const MAX_TITLE_CHARS = 200;
export const MAX_LABEL_CHARS = 500;
export const MAX_CAPTION_CHARS = 1000;
export const MAX_METADATA_ITEMS = 20;
export const MAX_METADATA_KEY_CHARS = 64;
export const MAX_METADATA_VALUE_CHARS = 500;
export const MAX_ISSUES = 50; // problems reported for one spec
/** Node width and height limits, px (Python floats). */
export const MIN_SIZE = 20.0;
export const MAX_SIZE = 1000.0;
/** Largest `at` coordinate, px (a Python float). */
export const MAX_COORD = 10_000.0;

/** The defaults of `Diagram.shape` (Python floats). */
export const DEFAULT_NODE_WIDTH = 130.0;
export const DEFAULT_NODE_HEIGHT = 60.0;

export const KINDS = ["box", "icon", "cylinder", "database", "server_rack", "cloud", "diamond"] as const;
export const LAYOUTS = ["auto", "manual"] as const;
export const DIRECTIONS = ["LR", "TB"] as const;
export const EDGE_STYLES = ["solid", "dashed", "dotted"] as const;
export const ROUTINGS = ["orthogonal", "direct", "curve"] as const;
export const ARROWS = ["forward", "back", "both", "none"] as const;

export const ID_PATTERN = "^[A-Za-z_][A-Za-z0-9_-]{0,63}$";
export const COLOR_PATTERN = "^(#[0-9A-Fa-f]{3}|#[0-9A-Fa-f]{6}|[A-Za-z]{1,30})$";
/** Python `re.match` with `$`, which also matches before one trailing newline. */
export const ID_RE = /^[A-Za-z_][A-Za-z0-9_-]{0,63}\n?$/;
export const COLOR_RE = /^(?:#[0-9A-Fa-f]{3}|#[0-9A-Fa-f]{6}|[A-Za-z]{1,30})\n?$/;

export const ROOT_KEYS = ["$schema", "version", "title", "theme", "layout", "direction", "caption", "groups", "nodes", "edges"] as const;
export const NODE_KEYS = ["id", "label", "kind", "icon", "group", "width", "height", "at", "metadata"] as const;
export const GROUP_KEYS = ["id", "label", "parent"] as const;
export const EDGE_KEYS = ["from", "to", "label", "style", "color", "routing", "arrow"] as const;

/** Spec defaults; a normalized spec omits a key whose value equals its default. */
export const ROOT_DEFAULTS = { title: "Diagram", theme: "iiot_dark_gold", layout: "auto", direction: "LR" } as const;
export const NODE_DEFAULTS = { kind: "box", width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT } as const;
export const EDGE_DEFAULTS = { label: "", style: "solid", arrow: "forward" } as const;

/** `arrow` to `[arrowHead, arrowTail]` of `Diagram.edge`. */
export const ARROW_FLAGS: Record<string, [boolean, boolean]> = {
  forward: [true, false],
  back: [false, true],
  both: [true, true],
  none: [false, false],
};

export interface Issue {
  path: string;
  message: string;
}

/**
 * A spec that cannot be parsed, validated or built.
 *
 * `issues` lists every problem found (up to `MAX_ISSUES`) as `{path: JSON pointer, message}`;
 * `line` is set for a JSON syntax error. `toDict` gives the structured error the CLI and MCP return.
 */
export class SpecError extends ValueError {
  override name = "SpecError";
  readonly code = ERROR_CODE;
  readonly issues: Issue[];
  readonly line: number | null;

  constructor(issues: Issue[], line: number | null = null) {
    const kept = issues.slice(0, MAX_ISSUES);
    const first = kept.length ? kept[0]! : { path: "", message: "invalid spec" };
    const more = issues.length - 1;
    const where = first.path || "/";
    super(`${where}: ${first.message}` + (more ? ` (and ${more} more problem${more !== 1 ? "s" : ""})` : ""));
    this.issues = kept;
    this.line = line;
  }

  /** `{code, message, line?, issues}`: the shape of `agent_api.error_dict` plus issues. */
  toDict(): { code: string; message: string; line?: number; issues: Issue[] } {
    const out: { code: string; message: string; line?: number; issues: Issue[] } = { code: this.code, message: this.message, issues: [] };
    if (this.line !== null) out.line = this.line;
    out.issues = this.issues.map((i) => ({ ...i }));
    // Python key order: code, message, line, issues.
    const ordered: { code: string; message: string; line?: number; issues: Issue[] } = { code: out.code, message: out.message } as never;
    if (out.line !== undefined) ordered.line = out.line;
    ordered.issues = out.issues;
    return ordered;
  }
}

/** One problem: a JSON pointer into the spec and what is wrong there. */
export function issue(path: string, message: string): Issue {
  return { path, message };
}
