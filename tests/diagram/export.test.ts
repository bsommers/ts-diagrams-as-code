import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dumps, compact, lintDiagramSpec, loadDiagram, loadSpec, toSpec } from "../../src/spec/index.js";
import { modelDump } from "../conformance/model.js";
import { build } from "./recipe.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/export.json", import.meta.url), "utf8"));
const recipes = new Map<string, any>(corpus.recipes.map((r: any) => [r.name, r]));

function outcome(fn: () => unknown): any {
  try {
    return { out: fn() };
  } catch (e: any) {
    return { error: e.name, message: e.message };
  }
}

/** Python-side exceptions of the spec layer: SpecError is a ValueError subclass in both languages. */
const sameOutcome = (got: any, want: any): void => {
  if ("error" in want) {
    expect(got.error).toBeDefined();
    expect(got.message).toBe(want.message);
    expect(["ValueError", want.error]).toContain(got.error);
  } else {
    expect(got).toEqual({ out: want.out });
  }
};

describe("toSpec", () => {
  for (const c of corpus.to_spec) {
    it(c.name, () => sameOutcome(outcome(() => dumps(toSpec(build(recipes.get(c.name))))), c));
  }
});

describe("toSpec errors", () => {
  for (const c of corpus.errors) {
    it(c.name, () => sameOutcome(outcome(() => dumps(toSpec(build(recipes.get(c.name))))), c));
  }
});

describe("compact", () => {
  for (const c of corpus.compact) {
    it(c.name, () => sameOutcome(outcome(() => dumps(compact(loadSpec(corpus.raws[c.name])))), c));
  }
});

describe("loadDiagram then toSpec", () => {
  for (const c of corpus.roundtrip) {
    it(c.name, () => sameOutcome(outcome(() => dumps(toSpec(loadDiagram(corpus.raws[c.name])))), c));
  }
});

describe("lintDiagramSpec", () => {
  corpus.lint.forEach((c: any, i: number) => {
    it(`${c.name} ignore ${JSON.stringify(c.ignore)} (${i})`, () => {
      sameOutcome(outcome(() => lintDiagramSpec(loadSpec(corpus.raws[c.name]), c.ignore)), c);
    });
  });
});

describe("buildDiagram models", () => {
  for (const c of corpus.models) {
    it(c.name, () => {
      expect(JSON.parse(JSON.stringify(modelDump(loadDiagram(corpus.raws[c.name]))))).toEqual(c.model);
    });
  }
});
