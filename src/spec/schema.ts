/**
 * The JSON Schema (draft 2020-12) of spec version 1, built from {@link ./model.ts}.
 *
 * `docs/diagram-spec.schema.json` is this object, written with `dumps`. The schema states shapes,
 * enums and size caps; the checks a schema cannot state (ids unique across nodes and groups,
 * references that resolve, no group cycles, known icons, math markup that typesets) are made by
 * `validateSpec`, which is the authority.
 *
 * Limits that are Python floats (`MIN_SIZE`, `MAX_COORD`, ...) are {@link PyFloat}s so `dumps`
 * prints `20.0` as Python does.
 */
import * as m from "./model.js";
import { getSpecHooks } from "./validate.js";
import { PyFloat } from "./pyvalue.js";

export const SCHEMA_ID = "https://bsommers.github.io/diagrams-as-code/diagram-spec.schema.json";

export type Obj = Record<string, unknown>;

function text(limit: number, description: string): Obj {
  return { type: "string", maxLength: limit, description };
}

function id(description: string): Obj {
  return { type: "string", pattern: m.ID_PATTERN, description };
}

function obj(props: Obj, required: readonly string[] = []): Obj {
  const out: Obj = { type: "object", properties: props, additionalProperties: false };
  if (required.length) out.required = [...required];
  return out;
}

/**
 * The JSON Schema document for a version-1 diagram spec. `themes` is `list_themes()`; it
 * defaults to the theme list of the installed spec hooks.
 */
export function specSchema(themes: readonly string[] = getSpecHooks().themes()): Obj {
  const label = "Shown text. Label markup works: **bold**, $math$.";
  const f = (x: number): PyFloat => new PyFloat(x);
  const coord = { type: "number", minimum: 0, maximum: f(m.MAX_COORD) };
  const node = obj(
    {
      id: id("Unique among nodes and groups; edges refer to it."),
      label: text(m.MAX_LABEL_CHARS, label + " Default: the id."),
      kind: { enum: [...m.KINDS], default: "box", description: "Outline drawn." },
      icon: { type: "string", maxLength: 64, description: "A built-in icon name (diagrams-as-code icons)." },
      group: id("Id of the group this node sits in."),
      width: { type: "number", minimum: f(m.MIN_SIZE), maximum: f(m.MAX_SIZE), default: f(m.DEFAULT_NODE_WIDTH), description: "Minimum width, px." },
      height: { type: "number", minimum: f(m.MIN_SIZE), maximum: f(m.MAX_SIZE), default: f(m.DEFAULT_NODE_HEIGHT), description: "Minimum height, px." },
      at: {
        type: "array",
        prefixItems: [coord, coord],
        minItems: 2,
        maxItems: 2,
        description: "Top-left corner [x, y] in px: pins the node. Required on every node when layout is 'manual'.",
      },
      metadata: {
        type: "object",
        maxProperties: m.MAX_METADATA_ITEMS,
        propertyNames: { minLength: 1, maxLength: m.MAX_METADATA_KEY_CHARS },
        additionalProperties: { type: "string", maxLength: m.MAX_METADATA_VALUE_CHARS },
        description: "Facts listed in the bill of materials.",
      },
    },
    ["id"],
  );
  const group = obj(
    {
      id: id("Unique among nodes and groups."),
      label: text(m.MAX_LABEL_CHARS, "Group title. Default: the id."),
      parent: id("Id of the enclosing group."),
    },
    ["id"],
  );
  const edge = obj(
    {
      from: id("Id of the source node or group."),
      to: id("Id of the target node or group."),
      label: text(m.MAX_LABEL_CHARS, label),
      style: { enum: [...m.EDGE_STYLES], default: "solid" },
      color: { type: "string", pattern: m.COLOR_PATTERN, description: "#rgb, #rrggbb or a CSS colour name; default the theme's." },
      routing: { enum: [...m.ROUTINGS], description: "Default: orthogonal." },
      arrow: { enum: [...m.ARROWS], default: "forward", description: "Which ends carry an arrowhead." },
    },
    ["from", "to"],
  );
  const root = obj(
    {
      $schema: { type: "string" },
      version: { const: m.SPEC_VERSION },
      title: text(m.MAX_TITLE_CHARS, "Diagram title."),
      theme: { enum: [...themes], default: m.ROOT_DEFAULTS.theme },
      layout: {
        enum: [...m.LAYOUTS],
        default: m.ROOT_DEFAULTS.layout,
        description: "auto places unpinned nodes from the edges; manual needs 'at' on every node.",
      },
      direction: { enum: [...m.DIRECTIONS], default: m.ROOT_DEFAULTS.direction },
      caption: text(m.MAX_CAPTION_CHARS, "Figure caption under the drawing."),
      groups: { type: "array", maxItems: m.MAX_GROUPS, items: group },
      nodes: { type: "array", minItems: 1, maxItems: m.MAX_NODES, items: node },
      edges: { type: "array", maxItems: m.MAX_EDGES, items: edge },
    },
    ["version", "nodes"],
  );
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: SCHEMA_ID,
    title: "diagrams-as-code diagram spec",
    ...root,
    description:
      `Declarative diagram spec, version ${m.SPEC_VERSION}. Checks a schema cannot state (unique ids, resolvable references, no group cycles, known icons, valid math markup) are made by diagrams_as_code.spec.validate_spec.`,
  };
}
