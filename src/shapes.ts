/** Vector shape primitives and built-in IIoT / Domain vector icon library. */
import { ICON_ALIASES as ALIAS_TABLE, ICON_CATALOG as CATALOG_TABLE } from "./data/icon_catalog.js";
import { KeyError, ValueError } from "./errors.js";
import { GLYPHS } from "./icon_glyphs.js";
import { badgeBlock } from "./labels.js";
import { pyInt, pyRepr } from "./py/format.js";
import { codePoints, isSpace } from "./text/pystr.js";

/** Python `FileNotFoundError`. */
export class FileNotFoundError extends Error {
  override name = "FileNotFoundError";
}
/** Python `NotADirectoryError`. */
export class NotADirectoryError extends Error {
  override name = "NotADirectoryError";
}

/**
 * File access for `loadIconFile` and `loadIconsFromDirectory`. The core takes no
 * `node:*` imports, so callers inject this (Node's `fs` wrapped, or a fake).
 */
export interface IconFileSystem {
  isFile(path: string): boolean;
  isDir(path: string): boolean;
  readText(path: string): string;
  /** Every `*.svg` file under `dir`, recursively (Python `Path.glob("**\/*.svg")`). */
  globSvg(dir: string): string[];
}

/**
 * A length or width. A `number` is a Python float (`2.0` prints `2.0`); a `string`
 * is interpolated as given (the SVG renderer passes pre-formatted text).
 */
export type Dim = number | string;

const f = (v: Dim): string => (typeof v === "string" ? v : pyRepr(v));

/** Python `str.strip()`. */
function pyStrip(s: string): string {
  const cps = codePoints(s);
  let lo = 0;
  let hi = cps.length;
  while (lo < hi && isSpace(cps[lo]!)) lo++;
  while (hi > lo && isSpace(cps[hi - 1]!)) hi--;
  return cps.slice(lo, hi).join("");
}

/** Python `repr(str)` for the plain strings icon names are made of. */
function reprStr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") out += "\\\\";
    else if (ch === q) out += "\\" + q;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += "\\x" + c.toString(16).padStart(2, "0");
    else out += ch;
  }
  return out + q;
}

/** Python `Path(p).stem`. */
function stemOf(path: string): string {
  const name = path.split("/").filter((s) => s !== "").pop() ?? "";
  const i = name.lastIndexOf(".");
  return i <= 0 ? name : name.slice(0, i);
}

function sortedStrings(xs: Iterable<string>): string[] {
  return [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

const DEFAULT_BADGE_FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

/** Library for rendering crisp vector shape primitives and domain vector icons. */
export class ShapeLibrary {
  /** Icon name to [domain, description], in catalog order (Python `_ICON_CATALOG`). */
  static readonly ICON_CATALOG: ReadonlyMap<string, readonly [string, string]> = new Map(
    CATALOG_TABLE.map(([n, d, desc]): [string, readonly [string, string]] => [n, [d, desc]]),
  );

  /**
   * Canonical icon names, derived from the catalog so the engine, the
   * generated `icons/` tree and its manifests can never disagree.
   */
  static readonly CANONICAL_ICONS: ReadonlySet<string> = new Set(ShapeLibrary.ICON_CATALOG.keys());

  /** Alias to canonical name (Python `_ICON_ALIASES`). */
  static readonly ICON_ALIASES: ReadonlyMap<string, string> = new Map(ALIAS_TABLE);

  private readonly customIcons = new Map<string, string>();

  private validateDimensions(w: number, h: number): void {
    if (w <= 0 || h <= 0) {
      throw new ValueError(`Width and height must be positive, got w=${pyRepr(w)}, h=${pyRepr(h)}`);
    }
  }

  /** Register custom SVG icon markup under a symbolic name. */
  registerSvgIcon(name: string, svgMarkup: string): void {
    if (!name || typeof name !== "string") throw new ValueError("Icon name must be a non-empty string");
    const key = pyStrip(name).toLowerCase();
    const match = /<svg[^>]*>([\s\S]*?)<\/svg>/i.exec(svgMarkup);
    const content = match ? pyStrip(match[1]!) : pyStrip(svgMarkup);
    this.customIcons.set(key, content);
  }

  /** Load an external SVG icon file and register it. */
  loadIconFile(filepath: string, fs: IconFileSystem, name: string | null = null): string {
    if (!fs.isFile(filepath)) throw new FileNotFoundError(`SVG icon file not found: ${filepath}`);
    const svgText = fs.readText(filepath);
    const iconName = name || stemOf(filepath);
    this.registerSvgIcon(iconName, svgText);
    return iconName;
  }

  /** Load all .svg files from a directory recursively. */
  loadIconsFromDirectory(dirpath: string, fs: IconFileSystem): string[] {
    if (!fs.isDir(dirpath)) throw new NotADirectoryError(`Directory not found: ${dirpath}`);
    const loaded: string[] = [];
    for (const svgFile of fs.globSvg(dirpath)) {
      const iconName = stemOf(svgFile).toLowerCase();
      this.loadIconFile(svgFile, fs, iconName);
      loaded.push(iconName);
    }
    return sortedStrings(loaded);
  }

  /** Render a rectangular box; `radius` 0 gives square corners. */
  renderBox(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke: string,
    strokeWidth: Dim = 2.0,
    radius: Dim = 6.0,
    dash = "",
    fillOpacity: number | null = null,
  ): string {
    this.validateDimensions(w, h);
    let dashAttr = dash ? ` stroke-dasharray="${dash}"` : "";
    if (fillOpacity !== null && fillOpacity < 1.0) dashAttr += ` fill-opacity="${pyRepr(fillOpacity)}"`;
    return (
      `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(radius)}" ` +
      `fill="${fill}" stroke="${stroke}" stroke-width="${f(strokeWidth)}"${dashAttr} />`
    );
  }

  /** Render a 3D isometric cylinder (data storage, tank, silo). */
  renderCylinder(x: number, y: number, w: number, h: number, fill: string, stroke: string, strokeWidth: Dim = 2.0): string {
    this.validateDimensions(w, h);
    const ry = Math.min(12.0, h / 4.0);
    const rx = w / 2.0;
    const sw = f(strokeWidth);
    return (
      `<path d="M ${f(x)} ${f(y + ry)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(x + w)} ${f(y + ry)} ` +
      `L ${f(x + w)} ${f(y + h - ry)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(x)} ${f(y + h - ry)} Z" ` +
      `fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>\n` +
      `<ellipse cx="${f(x + rx)}" cy="${f(y + ry)}" rx="${f(rx)}" ry="${f(ry)}" ` +
      `fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`
    );
  }

  /** Render a diamond / rhombus decision shape. */
  renderDiamond(x: number, y: number, w: number, h: number, fill: string, stroke: string, strokeWidth: Dim = 2.0): string {
    this.validateDimensions(w, h);
    const cx = x + w / 2.0;
    const cy = y + h / 2.0;
    const d = `M ${f(cx)} ${f(y)} L ${f(x + w)} ${f(cy)} L ${f(cx)} ${f(y + h)} L ${f(x)} ${f(cy)} Z`;
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${f(strokeWidth)}"/>`;
  }

  /** Render a scalable cloud container shape. */
  renderCloud(x: number, y: number, w: number, h: number, fill: string, stroke: string, strokeWidth: Dim = 2.0): string {
    this.validateDimensions(w, h);
    const d =
      `M ${f(x + 0.25 * w)} ${f(y + 0.85 * h)} ` +
      `L ${f(x + 0.75 * w)} ${f(y + 0.85 * h)} ` +
      `C ${f(x + 0.9 * w)} ${f(y + 0.85 * h)} ${f(x + w)} ${f(y + 0.72 * h)} ${f(x + w)} ${f(y + 0.58 * h)} ` +
      `C ${f(x + w)} ${f(y + 0.44 * h)} ${f(x + 0.88 * w)} ${f(y + 0.32 * h)} ${f(x + 0.75 * w)} ${f(y + 0.32 * h)} ` +
      `C ${f(x + 0.7 * w)} ${f(y + 0.15 * h)} ${f(x + 0.5 * w)} ${f(y + 0.15 * h)} ${f(x + 0.4 * w)} ${f(y + 0.28 * h)} ` +
      `C ${f(x + 0.28 * w)} ${f(y + 0.22 * h)} ${f(x + 0.12 * w)} ${f(y + 0.32 * h)} ${f(x + 0.12 * w)} ${f(y + 0.48 * h)} ` +
      `C ${f(x)} ${f(y + 0.55 * h)} ${f(x)} ${f(y + 0.75 * h)} ${f(x + 0.25 * w)} ${f(y + 0.85 * h)} Z`;
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${f(strokeWidth)}"/>`;
  }

  /** Render an industrial server rack chassis with blade units and LED indicators. */
  renderServerRack(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke: string,
    strokeWidth: Dim = 2.0,
    numUnits = 4,
  ): string {
    this.validateDimensions(w, h);
    const units = Math.max(1, pyInt(numUnits));
    const margin = 4.0;
    const bladeW = Math.max(4.0, w - 2 * margin);
    const availH = Math.max(4.0, h - 2 * margin);
    const gap = 3.0;
    const bladeH = Math.max(2.0, (availH - (units - 1) * gap) / units);

    const parts = [
      `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="3" ` +
        `fill="${fill}" stroke="${stroke}" stroke-width="${f(strokeWidth)}" />`,
    ];

    // Mounting flanges
    const flangeW = Math.min(4.0, w / 8.0);
    parts.push(
      `<line x1="${f(x + flangeW)}" y1="${f(y + 2)}" x2="${f(x + flangeW)}" y2="${f(y + h - 2)}" ` +
        `stroke="${stroke}" stroke-width="1" stroke-dasharray="2,3" />`,
    );
    parts.push(
      `<line x1="${f(x + w - flangeW)}" y1="${f(y + 2)}" x2="${f(x + w - flangeW)}" y2="${f(y + h - 2)}" ` +
        `stroke="${stroke}" stroke-width="1" stroke-dasharray="2,3" />`,
    );

    for (let i = 0; i < units; i++) {
      const uy = y + margin + i * (bladeH + gap);
      const ux = x + margin;
      parts.push(
        `<rect x="${f(ux)}" y="${f(uy)}" width="${f(bladeW)}" height="${f(bladeH)}" rx="1.5" ` +
          `fill="${fill}" stroke="${stroke}" stroke-width="1" />`,
      );
      // Drive bays / vents line
      const ventX1 = ux + 6.0;
      const ventX2 = Math.max(ventX1 + 4.0, ux + bladeW - 20.0);
      const ventY = uy + bladeH / 2.0;
      if (bladeW > 30.0) {
        parts.push(
          `<line x1="${f(ventX1)}" y1="${f(ventY)}" x2="${f(ventX2)}" y2="${f(ventY)}" ` +
            `stroke="${stroke}" stroke-width="1" />`,
        );
      }
      // Activity LEDs
      const ledX1 = ux + bladeW - 12.0;
      const ledX2 = ux + bladeW - 6.0;
      if (bladeW > 20.0 && bladeH >= 6.0) {
        parts.push(`<circle cx="${f(ledX1)}" cy="${f(ventY)}" r="1.2" fill="${stroke}" />`);
        parts.push(`<circle cx="${f(ledX2)}" cy="${f(ventY)}" r="1.2" fill="${stroke}" />`);
      }
    }

    return parts.join("\n");
  }

  /** Render a multi-tier database cylinder stack container shape. */
  renderDatabase(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke: string,
    strokeWidth: Dim = 2.0,
    numTiers = 3,
  ): string {
    this.validateDimensions(w, h);
    const tiers = Math.max(1, pyInt(numTiers));
    const ry = Math.min(12.0, h / (tiers * 2.0));
    const rx = w / 2.0;
    const sw = f(strokeWidth);

    // Body outline with curved bottom cap
    const bodyD =
      `M ${f(x)} ${f(y + ry)} ` +
      `L ${f(x)} ${f(y + h - ry)} ` +
      `A ${f(rx)} ${f(ry)} 0 0 0 ${f(x + w)} ${f(y + h - ry)} ` +
      `L ${f(x + w)} ${f(y + ry)} ` +
      `A ${f(rx)} ${f(ry)} 0 0 1 ${f(x)} ${f(y + ry)} Z`;
    const parts = [`<path d="${bodyD}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`];

    // Intermediate tier shelf curves
    const tierSpan = (h - 2 * ry) / tiers;
    for (let k = 1; k < tiers; k++) {
      const tierY = y + ry + k * tierSpan;
      parts.push(
        `<path d="M ${f(x)} ${f(tierY)} A ${f(rx)} ${f(ry)} 0 0 0 ${f(x + w)} ${f(tierY)}" ` +
          `fill="none" stroke="${stroke}" stroke-width="${sw}"/>`,
      );
    }

    // Top rim ellipse
    parts.push(
      `<ellipse cx="${f(x + rx)}" cy="${f(y + ry)}" rx="${f(rx)}" ry="${f(ry)}" ` +
        `fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    );
    return parts.join("\n");
  }

  /** Render a status or protocol badge pill with centered text. */
  renderBadge(
    x: number,
    y: number,
    text: string,
    fill = "#FFC000",
    textColor = "#000000",
    fontSize = 10.0,
    height = 18.0,
    paddingX = 8.0,
    fontFamily: string = DEFAULT_BADGE_FONT,
    maxWidth: number | null = null,
  ): string {
    if (fontSize <= 0) throw new ValueError(`font_size must be positive, got ${pyRepr(fontSize)}`);
    if (height <= 0) throw new ValueError(`height must be positive, got ${pyRepr(height)}`);

    const block = badgeBlock(text, fontSize, maxWidth);
    const badgeW = Math.max(block.width + 2 * paddingX, 24.0);
    height = Math.max(height, block.height + 4.0);
    const rx = Math.min(height, 18.0) / 2.0;
    const body = block.toSvg(x + badgeW / 2.0, y + height / 2.0, { fill: textColor, fontFamily, indent: "  " });
    return (
      `<g class="badge">\n` +
      `  <rect x="${f(x)}" y="${f(y)}" width="${f(badgeW)}" height="${f(height)}" rx="${f(rx)}" fill="${fill}" />\n` +
      `${body}\n` +
      `</g>`
    );
  }

  private canonicalIconName(name: string): string {
    const key = pyStrip(name).toLowerCase();
    if (this.customIcons.has(key)) return key;
    if (ShapeLibrary.CANONICAL_ICONS.has(key)) return key;
    const alias = ShapeLibrary.ICON_ALIASES.get(key);
    if (alias !== undefined) return alias;
    const supported = sortedStrings(new Set([...ShapeLibrary.CANONICAL_ICONS, ...this.customIcons.keys()]));
    throw new KeyError(`Unknown icon '${name}'. Supported icons: [${supported.map(reprStr).join(", ")}]`);
  }

  /** Check if icon or alias is available in library. */
  hasIcon(name: string): boolean {
    const key = pyStrip(name).toLowerCase();
    return this.customIcons.has(key) || ShapeLibrary.CANONICAL_ICONS.has(key) || ShapeLibrary.ICON_ALIASES.has(key);
  }

  /** Return list of supported canonical icon names. */
  listIcons(): string[] {
    return sortedStrings(new Set([...ShapeLibrary.CANONICAL_ICONS, ...this.customIcons.keys()]));
  }

  /**
   * The markup of icon `canonical` (no wrapper). `strokeWidthIsFloat` false
   * reproduces a Python call that passed an int stroke width (`2`, not `2.0`).
   */
  renderIconContent(canonical: string, color: string, strokeWidth: number, strokeWidthIsFloat = true): string {
    // Custom loaded icons
    const custom = this.customIcons.get(canonical);
    if (custom !== undefined) return custom.split("currentColor").join(color);
    const glyph = GLYPHS.get(canonical);
    if (glyph === undefined) throw new KeyError(`Unhandled icon '${canonical}'`);
    return glyph(color, strokeWidth, strokeWidthIsFloat);
  }

  /** Render an icon inside a positioned and scaled SVG group. */
  renderIcon(name: string, x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    if (size <= 0) throw new ValueError(`size must be positive, got ${pyRepr(size)}`);
    const canonical = this.canonicalIconName(name);
    const scale = size / 24.0;
    const content = this.renderIconContent(canonical, color, strokeWidth);
    return (
      `<g class="icon icon-${canonical}" transform="translate(${f(x)}, ${f(y)}) scale(${f(scale)})">\n` +
      `${content}\n` +
      `</g>`
    );
  }

  // Convenience helper methods

  /** Render the 'sensor' icon at (x, y) as an SVG string. */
  renderSensor(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("sensor", x, y, size, color, strokeWidth);
  }
  /** Render the 'gateway' icon at (x, y) as an SVG string. */
  renderGateway(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("gateway", x, y, size, color, strokeWidth);
  }
  /** Render the 'edge' icon at (x, y) as an SVG string. */
  renderEdge(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("edge", x, y, size, color, strokeWidth);
  }
  /** Render the 'broker' icon at (x, y) as an SVG string. */
  renderBroker(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("broker", x, y, size, color, strokeWidth);
  }
  /** Render the 'database' icon at (x, y) as an SVG string. */
  renderDatabaseIcon(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("database", x, y, size, color, strokeWidth);
  }
  /** Render the 'influx' icon at (x, y) as an SVG string. */
  renderInfluxIcon(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("influx", x, y, size, color, strokeWidth);
  }
  /** Alias of `renderDatabaseIcon`. */
  renderInflux(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderDatabaseIcon(x, y, size, color, strokeWidth);
  }
  /** Render the 'queue' icon at (x, y) as an SVG string. */
  renderQueue(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("queue", x, y, size, color, strokeWidth);
  }
  /** Render the 'kafka' icon at (x, y) as an SVG string. */
  renderKafka(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("kafka", x, y, size, color, strokeWidth);
  }
  /** Render the 'cloud' icon at (x, y) as an SVG string. */
  renderCloudIcon(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("cloud", x, y, size, color, strokeWidth);
  }
  /** Render the 'dashboard' icon at (x, y) as an SVG string. */
  renderDashboard(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("dashboard", x, y, size, color, strokeWidth);
  }
  /** Render the 'grafana' icon at (x, y) as an SVG string. */
  renderGrafana(x: number, y: number, size = 24.0, color = "#FFC000", strokeWidth = 2.0): string {
    return this.renderIcon("grafana", x, y, size, color, strokeWidth);
  }
}

/** Alias per plan interface specification. */
export const ShapeRenderer = ShapeLibrary;
export type ShapeRenderer = ShapeLibrary;
