/**
 * Bill of Materials (BOM) and living documentation generator.
 *
 * Dicts of the Python version are plain objects with fixed keys; metadata is a `Map`
 * (key order, numeric-looking keys). `toJson` is byte-identical to Python's
 * `json.dumps(indent=2, default=str)`. Files are written by `output.ts`.
 */
import { pyReprValue } from "./spec/pyvalue.js";
import { pyRepr } from "./py/format.js";
import type { Diagram } from "./diagram.js";

/** What the generator reads of a diagram. */
export interface BOMDiagram {
  shapes?: readonly unknown[];
  edges?: readonly unknown[];
  groups?: readonly unknown[];
  title?: string;
}

export type BomMetadata = Map<string, unknown>;

export interface BomItem {
  id: string;
  label: string;
  kind: string;
  group: string | null;
  metadata: BomMetadata;
}

export interface BomConnection {
  source: string;
  source_label: string;
  target: string;
  target_label: string;
  protocol: string;
  label: string;
  style: string;
  color: string | null;
  routing: string;
  source_port: string | null;
  target_port: string | null;
  arrow_head: boolean;
  arrow_tail: boolean;
  metadata: BomMetadata;
}

export interface BomGroup {
  id: string;
  label: string;
  children: string[];
  metadata: BomMetadata;
}

export interface BomDict {
  title: string;
  total_components: number;
  total_connections: number;
  items: BomItem[];
  connections: BomConnection[];
  groups: BomGroup[];
}

const PY_SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const STRIP_RE = new RegExp(`^[${PY_SPACE}]+|[${PY_SPACE}]+$`, "gu");

/** Python `str(x)` of a metadata value. */
export function pyStrAny(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return v;
  if (typeof v === "number") return Number.isInteger(v) && !Object.is(v, -0) ? String(v) : pyRepr(v);
  if (Array.isArray(v) || v instanceof Map) return pyReprValue(v);
  return String(v);
}

/** Python truthiness for the values metadata and options can hold. */
function truthy(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Map) return v.size > 0;
  return true;
}

/** Format and escape text for Markdown table cells. */
export function escapeCell(val: unknown): string {
  if (val === null || val === undefined) return "-";
  const s = pyStrAny(val).replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\r/g, " ");
  return s.replace(/\|/g, "\\|").replace(STRIP_RE, "");
}

function metaCopy(md: unknown): BomMetadata {
  const out: BomMetadata = new Map();
  if (!truthy(md)) return out;
  const m = md as Map<string, unknown> | Record<string, unknown>;
  for (const [k, v] of m instanceof Map ? m.entries() : Object.entries(m)) out.set(k, v);
  return out;
}

function imgSource(imageFile: string): string {
  return imageFile.startsWith(".") || imageFile.startsWith("/") || imageFile.includes("://")
    ? imageFile
    : `./${imageFile}`;
}

type Obj = Record<string, unknown>;

/** Extracts component inventory, connections, and generates living documentation. */
export class BOMGenerator {
  diagram: Diagram | BOMDiagram;

  constructor(diagram: Diagram | BOMDiagram) {
    this.diagram = diagram;
  }

  private get d(): BOMDiagram {
    return this.diagram as BOMDiagram;
  }

  /** Extract inventory of all shapes, kinds, parent groups, and metadata. */
  items(): BomItem[] {
    const result: BomItem[] = [];
    for (const s of (this.d.shapes ?? []) as Obj[]) {
      if (truthy(s["annotation"])) continue; // text, brackets, outlines: drawing aids, not components
      let groupLabel: string | null = null;
      const parent = s["parent"] as Obj | null | undefined;
      if (parent !== null && parent !== undefined) {
        groupLabel = (parent["label"] ?? parent["id"] ?? null) as string | null;
      }
      result.push({
        id: s["id"] as string,
        label: s["label"] as string,
        kind: (s["kind"] as string | undefined) ?? "box",
        group: groupLabel,
        metadata: metaCopy(s["metadata"]),
      });
    }
    return result;
  }

  /** Extract edge connections, endpoints, protocol labels, ports, and styles. */
  connections(): BomConnection[] {
    const result: BomConnection[] = [];
    for (const e of (this.d.edges ?? []) as Obj[]) {
      const src = e["source"] as Obj;
      const tgt = e["target"] as Obj;
      const sourceId = (src["id"] ?? String(src)) as string;
      const sourceLabel = (truthy(src["label"]) ? src["label"] : sourceId) as string;
      const targetId = (tgt["id"] ?? String(tgt)) as string;
      const targetLabel = (truthy(tgt["label"]) ? tgt["label"] : targetId) as string;
      const sp = e["sourcePort"];
      const tp = e["targetPort"];
      result.push({
        source: sourceId,
        source_label: sourceLabel,
        target: targetId,
        target_label: targetLabel,
        protocol: e["label"] as string,
        label: e["label"] as string,
        style: (e["style"] as string | undefined) ?? "solid",
        color: (e["color"] as string | null | undefined) ?? null,
        routing: String(e["routing"]),
        source_port: truthy(sp) ? String(sp) : null,
        target_port: truthy(tp) ? String(tp) : null,
        arrow_head: (e["arrowHead"] as boolean | undefined) ?? true,
        arrow_tail: (e["arrowTail"] as boolean | undefined) ?? false,
        metadata: metaCopy(e["metadata"]),
      });
    }
    return result;
  }

  /** Produce structured dictionary representation of the BOM. */
  toDict(): BomDict {
    const itemsData = this.items();
    const connsData = this.connections();
    const groupsData: BomGroup[] = [];
    for (const g of (this.d.groups ?? []) as Obj[]) {
      groupsData.push({
        id: g["id"] as string,
        label: g["label"] as string,
        children: ((g["children"] ?? []) as Obj[]).map((c) => (c["id"] ?? String(c)) as string),
        metadata: metaCopy(g["metadata"]),
      });
    }
    return {
      title: this.d.title ?? "IIoT Architecture",
      total_components: itemsData.length,
      total_connections: connsData.length,
      items: itemsData,
      connections: connsData,
      groups: groupsData,
    };
  }

  /** Serialize diagram inventory to formatted JSON string (Python `json.dumps(indent, default=str)`). */
  toJson(indent = 2): string {
    return pyJson(this.toDict(), indent, 0);
  }

  /** Produce Markdown table of diagram components and optional image link. */
  toMarkdown(title = "Bill of Materials", imageFile: string | null = null, columns: readonly string[] | null = null): string {
    const colList = columns !== null ? [...columns] : ["Symbol / ID", "Label", "Kind", "Group", "Technical Notes / Metadata"];
    const lines: string[] = [];
    if (imageFile) {
      lines.push(`![Architecture Diagram](${imgSource(imageFile)})`);
      lines.push("");
    }
    if (title) {
      lines.push(`## ${title}`);
      lines.push("");
    }
    lines.push("| " + colList.join(" | ") + " |");
    lines.push("| " + colList.map(() => ":---").join(" | ") + " |");

    for (const it of this.items()) {
      const rowCells: string[] = [];
      for (const col of colList) {
        const colLower = pyStripLower(col);
        if (colLower.includes("symbol") || colLower === "id") {
          rowCells.push(`\`${escapeCell(it.id)}\``);
        } else if (colLower === "label") {
          rowCells.push(`**${escapeCell(it.label)}**`);
        } else if (colLower === "kind") {
          rowCells.push(escapeCell(it.kind));
        } else if (colLower === "group") {
          rowCells.push(truthy(it.group) ? escapeCell(it.group) : "-");
        } else if (colLower.includes("metadata") || colLower.includes("note")) {
          if (it.metadata.size > 0) {
            const parts = [...it.metadata].map(([k, v]) => `${escapeCell(k)}: ${escapeCell(v)}`);
            rowCells.push(parts.join(", "));
          } else {
            rowCells.push("-");
          }
        } else {
          const rec = it as unknown as Obj;
          const val = col in rec ? rec[col] : colLower in rec ? rec[colLower] : "-";
          rowCells.push(truthy(val) ? escapeCell(val) : "-");
        }
      }
      lines.push("| " + rowCells.join(" | ") + " |");
    }
    return lines.join("\n");
  }

  /** Produce Markdown table of diagram edge connections. */
  connectionsToMarkdown(title = "Connections"): string {
    const conns = this.connections();
    const lines: string[] = [];
    if (title) {
      lines.push(`## ${title}`);
      lines.push("");
    }
    lines.push("| Source | Target | Protocol / Label | Style | Routing |");
    lines.push("| :--- | :--- | :--- | :--- | :--- |");
    for (const c of conns) {
      const src = `**${escapeCell(c.source_label)}** (\`${escapeCell(c.source)}\`)`;
      const tgt = `**${escapeCell(c.target_label)}** (\`${escapeCell(c.target)}\`)`;
      const proto = escapeCell(c.protocol) || "-";
      const style = escapeCell(c.style);
      const routing = escapeCell(c.routing);
      lines.push(`| ${src} | ${tgt} | ${proto} | ${style} | ${routing} |`);
    }
    return lines.join("\n");
  }

  /**
   * The living-documentation README text: graphic link, BOM table and, if the diagram
   * has edges and `includeConnections`, the connections table. `output.ts` writes it.
   */
  generateReadme(imageFile: string, diagramName: string | null = null, includeConnections = true): string {
    const nameVal = diagramName || this.d.title || "IIoT Architecture";
    const cleanName = String(nameVal).replace(/_/g, " ");
    const sections = [
      `# ${cleanName}`,
      "",
      `![Architecture Diagram](${imgSource(imageFile)})`,
      "",
      this.toMarkdown("Bill of Materials"),
    ];
    if (includeConnections && truthy(this.d.edges)) {
      sections.push("", this.connectionsToMarkdown("Connections"));
    }
    return sections.join("\n") + "\n";
  }
}

/** Python `col.lower().strip()`. */
function pyStripLower(s: string): string {
  return s.toLowerCase().replace(STRIP_RE, "");
}

// --- json.dumps(indent=n, default=str), ensure_ascii=True ----------------------------

function jsonString(s: string): string {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) out += '\\"';
    else if (c === 0x5c) out += "\\\\";
    else if (c === 0x0a) out += "\\n";
    else if (c === 0x0d) out += "\\r";
    else if (c === 0x09) out += "\\t";
    else if (c === 0x08) out += "\\b";
    else if (c === 0x0c) out += "\\f";
    else if (c < 0x20 || c > 0x7e) out += "\\u" + c.toString(16).padStart(4, "0");
    else out += s[i];
  }
  return out + '"';
}

function pyJson(v: unknown, indent: number, level: number): string {
  if (v === null || v === undefined) return "null";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "string") return jsonString(v);
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "NaN";
    if (v === Infinity) return "Infinity";
    if (v === -Infinity) return "-Infinity";
    return Number.isInteger(v) && !Object.is(v, -0) ? String(v) : pyRepr(v);
  }
  const pad = " ".repeat(indent * (level + 1));
  const end = " ".repeat(indent * level);
  if (Array.isArray(v)) {
    if (v.length === 0) return "[]";
    return "[\n" + pad + v.map((x) => pyJson(x, indent, level + 1)).join(",\n" + pad) + "\n" + end + "]";
  }
  if (v instanceof Map || (typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)) {
    // json.dumps keys must be str; other keys would be coerced, metadata keys are strings here.
    const entries = v instanceof Map ? [...v.entries()] : Object.entries(v as Obj);
    if (entries.length === 0) return "{}";
    return (
      "{\n" + pad + entries.map(([k, x]) => jsonString(String(k)) + ": " + pyJson(x, indent, level + 1)).join(",\n" + pad) + "\n" + end + "}"
    );
  }
  return jsonString(pyStrAny(v)); // default=str
}
