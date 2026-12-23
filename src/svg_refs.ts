/**
 * Find what an SVG would make a renderer load from outside itself.
 *
 * System converters (Inkscape, ImageMagick) follow `href`s, CSS `url()`s, `@import`s and XML entities to
 * local files and the network. The sandbox refuses to rasterize a script's SVG that has any.
 */

/** Raster images and fonts embedded as data. SVG data is refused: it can hold references of its own. */
const SAFE_DATA = /^data:(image\/(png|jpeg|gif|webp)|(application\/|font\/|application\/x-)[a-z0-9.+-]*(font|woff2?|ttf|otf|opentype|truetype|sfnt|octet-stream)[a-z0-9.+-]*)\s*[;,]/i;
const TAG = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(?:[^"'<>]|"[^"]*"|'[^']*')*>/g;
const ATTRIBUTE = /([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#([0-9]+)|(\w+));/gi, (all, hex, dec, name) => {
    if (name !== undefined) return NAMED[name] ?? all;
    const cp = hex !== undefined ? parseInt(hex, 16) : parseInt(dec, 10);
    return cp <= 0x10ffff ? String.fromCodePoint(cp) : all;
  });
}

function local(target: string): boolean {
  const t = target.trim();
  return t === "" || t.startsWith("#") || SAFE_DATA.test(t);
}

/** The first external load in CSS text, or null. CSS escapes could spell `url`, so they count as one. */
function inCss(css: string): string | null {
  if (/@import/i.test(css)) return "@import";
  for (const m of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))/gi)) if (!local(m[1] ?? m[2] ?? m[3] ?? "")) return "url()";
  return /\\/.test(css) ? "a CSS escape" : null;
}

/** What `svg` refers to outside itself (a short description), or null if it is self-contained. */
export function externalReference(svg: string): string | null {
  if (/<!(DOCTYPE|ENTITY)/i.test(svg)) return "a DOCTYPE";
  if (/<\?xml-stylesheet/i.test(svg)) return "an xml-stylesheet";
  for (const [tag] of svg.matchAll(TAG)) {
    if (tag.startsWith("<!") || tag.startsWith("<?")) continue;
    if (/^<(?:[\w.-]+:)?include\b/i.test(tag)) return "an XInclude";
    for (const m of tag.matchAll(ATTRIBUTE)) {
      const name = m[1]!.toLowerCase();
      const value = decode(m[2] ?? m[3] ?? "");
      const bare = name.slice(name.lastIndexOf(":") + 1);
      if (name === "xml:base") return "xml:base";
      if ((bare === "href" || bare === "src") && !local(value)) return name;
      // Plain-text attributes never load anything, and may hold any text.
      if (/^(id|class|role|xmlns.*|data-.*|aria-.*)$/.test(name)) continue;
      const css = inCss(value);
      if (css !== null) return `${css} in ${name}`;
    }
  }
  for (const m of svg.matchAll(/<(?:[\w.-]+:)?style\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?style\s*>/gi)) {
    const css = inCss(decode(m[1]!));
    if (css !== null) return `${css} in <style>`;
  }
  return null;
}
