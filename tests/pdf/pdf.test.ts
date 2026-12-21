import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ATTRIBUTES, ELEMENTS, PDFExportError, PX_TO_PT, setPdfDeflate, svgToPdf } from "../../src/pdf.js";
import { nodeDeflate } from "../../src/pdf_zlib.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/pdf.json", import.meta.url), "utf8"));
const latin1 = (b: Uint8Array): string => Buffer.from(b).toString("latin1");
const quiet = { onWarning: () => {} };

function svg(body: string, width = 200, height = 100, defs = ""): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ` +
    `width="${width}" height="${height}"><defs>${defs}</defs>${body}</svg>`
  );
}

/** Every indirect object, found through the cross-reference table. */
function objects(pdf: Uint8Array): Map<number, string> {
  const text = latin1(pdf);
  const m = /startxref\n(\d+)\n%%EOF\n$/.exec(text)!;
  const start = Number(m[1]);
  expect(text.slice(start, start + 5)).toBe("xref\n");
  const lines = text.slice(start).split("\n");
  const count = Number(lines[1]!.split(" ")[1]);
  const out = new Map<number, string>();
  for (let n = 1; n < count; n++) {
    const offset = Number(lines[2 + n]!.slice(0, 10));
    const head = `${n} 0 obj\n`;
    expect(text.slice(offset, offset + head.length), `object ${n} is at its xref offset`).toBe(head);
    out.set(n, text.slice(offset + head.length, text.indexOf("\nendobj\n", offset)));
  }
  return out;
}

function streamOf(obj: string): string {
  const i = obj.indexOf("\nstream\n");
  const head = obj.slice(0, i);
  const data = obj.slice(i + 8, obj.length - "\nendstream".length);
  expect(Number(/\/Length (\d+)/.exec(head)![1])).toBe(data.length);
  return head.includes("/FlateDecode") ? latin1(inflateSync(Buffer.from(data, "latin1"))) : data;
}

function content(pdf: Uint8Array): string {
  const objs = objects(pdf);
  const page = [...objs.values()].find((o) => o.includes("/Type /Page "))!;
  return streamOf(objs.get(Number(/\/Contents (\d+) 0 R/.exec(page)![1]))!);
}

describe("pdf corpus parity", () => {
  it("is built on the same SVG vocabulary as Python", () => {
    expect([...ELEMENTS].sort()).toEqual(corpus.elements);
    expect([...ATTRIBUTES].sort()).toEqual(corpus.attributes);
    expect(PX_TO_PT).toBe(corpus.px_to_pt);
  });

  for (const c of corpus.cases) {
    it(`case ${c.name} is byte for byte equal`, () => {
      const warnings: string[] = [];
      const pdf = svgToPdf(c.svg, { compress: false, onWarning: (m) => warnings.push(m) });
      expect(latin1(pdf)).toBe(c.pdf);
      expect(warnings).toEqual(c.warnings);
    });
  }

  for (const c of corpus.titled) {
    it(`title ${c.name}`, () => {
      expect(latin1(svgToPdf(c.svg, { title: c.title, compress: false }))).toBe(c.pdf);
    });
  }

  for (const c of corpus.errors) {
    it(`error ${c.name}`, () => {
      let err: any;
      try {
        svgToPdf(c.svg, { compress: false });
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(PDFExportError);
      expect(err.name).toBe(c.error);
      // the XML parser's own wording differs between the two implementations
      if (c.name === "malformed") expect(err.message).toMatch(/^the SVG is not well-formed: /);
      else expect(err.message).toBe(c.message);
    });
  }

  for (const g of corpus.gallery) {
    it(`gallery ${g.case}`, () => {
      const text = readFileSync(new URL(`../../conformance/${g.case}/out.svg`, import.meta.url), "utf8");
      const title = g.case.split("/").pop();
      const warnings: string[] = [];
      const pdf = svgToPdf(text, { title, compress: false, onWarning: (m) => warnings.push(m) });
      expect(createHash("sha256").update(pdf).digest("hex")).toBe(g.sha256);
      expect(pdf.length).toBe(g.length);
      expect(warnings).toEqual(g.warnings);
    });
  }
});

describe("deflate", () => {
  it("node zlib streams inflate to what Python's zlib wrote (the deflate bytes themselves may differ)", () => {
    setPdfDeflate(nodeDeflate);
    for (const c of corpus.compressed) {
      const pdf = svgToPdf(c.svg, { producer: "p", title: "t" });
      const python = Buffer.from(c.pdf_hex, "hex");
      // Python's and node's deflate (node bundles Chromium's zlib) pick different but equally valid encodings.
      expect(content(pdf), c.name).toBe(content(python));
      expect(objects(pdf).size).toBe(objects(python).size);
      expect(latin1(pdf)).toContain("/Filter /FlateDecode");
    }
  });

  it("an injected deflate function is used, and its output is what is written", () => {
    const calls: number[] = [];
    const pdf = svgToPdf(svg('<rect width="5" height="5" fill="#000000"/>'), {
      deflate: (d) => {
        calls.push(d.length);
        return new Uint8Array([1, 2, 3]);
      },
    });
    expect(calls.length).toBe(1);
    expect(latin1(pdf)).toContain("/Length 3 /Filter /FlateDecode >>\nstream\n\u0001\u0002\u0003\nendstream");
  });

  it("without a deflate function the streams are stored blocks that inflate to the same content", () => {
    setPdfDeflate(null);
    try {
      const plain = svgToPdf(svg('<rect width="5" height="5" fill="#00FF00"/>'), { compress: false });
      const stored = svgToPdf(svg('<rect width="5" height="5" fill="#00FF00"/>'));
      expect(content(stored)).toBe(content(plain));
      expect(latin1(stored)).toContain("/FlateDecode");
    } finally {
      setPdfDeflate(nodeDeflate);
    }
  });

  it("stored blocks split at 65535 bytes", () => {
    setPdfDeflate(null);
    try {
      const rects = Array.from({ length: 6000 }, (_, i) => `<rect x="${i}" width="5" height="5" fill="#000000"/>`).join("");
      const big = svg(rects, 9000, 10);
      expect(content(svgToPdf(big))).toBe(content(svgToPdf(big, { compress: false })));
    } finally {
      setPdfDeflate(nodeDeflate);
    }
  });
});

describe("pdf structure (ported from the Python tests)", () => {
  it("file structure is valid", () => {
    const pdf = svgToPdf(svg('<rect width="5" height="5" fill="#000000"/><text x="1" y="9" font-size="9">Hi</text>'), { title: "Demo", ...quiet });
    const text = latin1(pdf);
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.endsWith("%%EOF\n")).toBe(true);
    const objs = objects(pdf);
    const trailer = text.slice(text.lastIndexOf("trailer"));
    expect(Number(/\/Size (\d+)/.exec(trailer)![1])).toBe(objs.size + 1);
    expect(objs.get(Number(/\/Root (\d+) 0 R/.exec(trailer)![1]))).toContain("/Type /Catalog");
    for (const body of objs.values()) {
      const head = body.split("\nstream\n")[0]!;
      for (const m of head.matchAll(/(\d+) 0 R/g)) expect(objs.has(Number(m[1]))).toBe(true);
    }
    expect(objs.get(Number(/\/Info (\d+) 0 R/.exec(trailer)![1]))).toContain("/Title (Demo)");
  });

  it("is reproducible and has no timestamp", () => {
    const s = svg('<rect width="5" height="5" fill="#000000"/>');
    expect(latin1(svgToPdf(s))).toBe(latin1(svgToPdf(s)));
    expect(latin1(svgToPdf(s))).not.toContain("CreationDate");
  });

  it("page size is the SVG size in points", () => {
    expect(latin1(svgToPdf(svg("", 200, 100)))).toContain("/MediaBox [0 0 150 75]");
  });

  it("y axis is flipped onto the page", () => {
    expect(content(svgToPdf(svg("", 200, 100))).split("\n")[0]).toBe("0.75 0 0 -0.75 0 75 cm");
  });

  it("every element and attribute is checked, and unsupported ones are errors", () => {
    expect(() => svgToPdf(svg("<image/>"))).toThrow(/<image>/);
    expect(() => svgToPdf("<svg")).toThrow(/well-formed/);
    expect(() => svgToPdf("<html/>")).toThrow(/not an SVG/);
  });

  it("warns about a character no standard font has", () => {
    const warnings: string[] = [];
    const pdf = svgToPdf(svg('<text x="0" y="20" font-size="10">a漢</text>'), { onWarning: (m) => warnings.push(m) });
    expect(warnings[0]).toMatch(/漢/);
    expect(content(pdf)).toContain("(a?) Tj");
  });

  it("group opacity is a transparency group", () => {
    const pdf = svgToPdf(svg('<g opacity="0.5"><rect width="5" height="5" fill="#000000"/><rect x="2" width="5" height="5" fill="#000000"/></g>'));
    const objs = objects(pdf);
    const form = [...objs.values()].find((o) => o.includes("/Subtype /Form"))!;
    expect(form).toContain("/S /Transparency");
    expect(streamOf(form).split("\nf\n").length - 1).toBe(2);
    expect(content(pdf)).toContain("/X1 Do");
  });
});

describe("xml reader", () => {
  it("handles prolog, comments, CDATA, entities, single quotes and self-closing tags", () => {
    const src =
      `<?xml version="1.0"?>\r\n<!DOCTYPE svg [<!ENTITY x "y">]>\n<!-- c --><svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink="u" width="9" height="9">` +
      `<text x="0" y="9" font-size="9"><![CDATA[a<b]]> &amp; <tspan>c</tspan></text><g/></svg>\n`;
    const c = content(svgToPdf(src, { compress: false, ...quiet }));
    expect(c).toContain("(a<b &) Tj");
    expect(c).toContain("(c) Tj");
  });

  it("rejects mismatched, duplicate and undefined things", () => {
    for (const bad of ["<svg></g>", '<svg a="1" a="2"/>', "<svg>&nope;</svg>", "<svg/><svg/>", "text", "<svg><g></svg>", ""]) {
      expect(() => svgToPdf(bad), bad).toThrow(PDFExportError);
    }
  });
});
