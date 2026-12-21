import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOMGenerator, escapeCell } from "../../src/bom.js";
import { build, plain } from "./recipe.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/bom.json", import.meta.url), "utf8"));

describe("escapeCell", () => {
  corpus.escape_inputs.forEach((v: unknown, i: number) => {
    it(`case ${i}: ${JSON.stringify(v)}`, () => {
      expect(escapeCell(v)).toBe(corpus.escape[i]);
    });
  });
});

describe("BOMGenerator", () => {
  const recipes = new Map<string, any>(corpus.recipes.map((r: any) => [r.name, r]));
  for (const rec of corpus.records) {
    describe(rec.name, () => {
      const bom = new BOMGenerator(build(recipes.get(rec.name)));
      it("items", () => expect(plain(bom.items())).toEqual(rec.items));
      it("connections", () => expect(plain(bom.connections())).toEqual(rec.connections));
      it("toDict", () => expect(plain(bom.toDict())).toEqual(rec.dict));
      it("toJson", () => {
        expect(bom.toJson()).toBe(rec.json);
        expect(bom.toJson(4)).toBe(rec.json4);
      });
      it("toMarkdown", () => {
        expect(bom.toMarkdown()).toBe(rec.markdown);
        let i = 0;
        for (const title of ["", "Parts"]) {
          for (const img of [null, ...corpus.images]) expect(bom.toMarkdown(title, img)).toBe(rec.markdown_titles[i++]);
        }
        corpus.column_sets.forEach((cols: string[] | null, j: number) => expect(bom.toMarkdown("Bill of Materials", null, cols)).toBe(rec.markdown_columns[j]));
      });
      it("connectionsToMarkdown", () => {
        expect(bom.connectionsToMarkdown()).toBe(rec.connections_md);
        expect(bom.connectionsToMarkdown("")).toBe(rec.connections_md_untitled);
      });
      it("generateReadme", () => {
        for (const img of corpus.images.slice(0, 3)) expect(bom.generateReadme(img)).toBe(rec.readme[img]);
        expect(bom.generateReadme("x.svg", null, false)).toBe(rec.readme_no_connections);
        expect(bom.generateReadme("x.svg", "a_b_c")).toBe(rec.readme_named);
      });
    });
  }
});
