import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  OverflowError,
  PyFloat,
  SpecError,
  dumps,
  loadSpec,
  parseSpec,
  pyReprValue,
  setSpecHooks,
  specSchema,
  specSummary,
  validateSpec,
} from "../../src/spec/index.js";

interface ErrRec {
  str: string;
  line: number | null;
  issues: { path: string; message: string }[];
  dict: Record<string, unknown>;
}
interface Case {
  group: string;
  name: string;
  input: { text?: string; bytes?: string; repeat?: [string, string, number, string]; as_bytes?: boolean };
  parse: { ok?: boolean; repr?: string | null; sha?: string; error?: ErrRec };
  validate?: {
    ok?: boolean;
    dumps?: string;
    summary?: Record<string, unknown>;
    error?: ErrRec;
    exception?: { type: string; message: string };
  };
}
const corpus = JSON.parse(readFileSync(new URL("../../conformance/units/spec.json", import.meta.url), "utf8")) as {
  themes: string[];
  icons: Record<string, boolean>;
  markup: Record<string, string | null>;
  schema: string;
  schema_matches_python_docs: boolean;
  extra: { name: string; ok?: boolean; error?: ErrRec }[];
  cases: Case[];
};

const PREFIX = "bad label markup: ";

beforeAll(() => {
  setSpecHooks({
    themes: () => corpus.themes,
    iconOk: (name) => {
      if (!(name in corpus.icons)) throw new Error(`icon ${JSON.stringify(name)} not recorded in the corpus`);
      return corpus.icons[name]!;
    },
    markupError: (text) => {
      if (!(text in corpus.markup)) throw new Error(`markup ${JSON.stringify(text)} not recorded in the corpus`);
      const got = corpus.markup[text]!;
      if (got === null) return null;
      expect(got.startsWith(PREFIX)).toBe(true);
      return got.slice(PREFIX.length);
    },
  });
});

function source(input: Case["input"]): string | Uint8Array {
  if (input.text !== undefined) return input.text;
  if (input.bytes !== undefined) return new Uint8Array(Buffer.from(input.bytes, "base64"));
  const [pre, unit, n, suf] = input.repeat!;
  const text = pre + unit.repeat(n) + suf;
  return input.as_bytes ? new TextEncoder().encode(text) : text;
}

function errRec(e: SpecError): ErrRec {
  return { str: e.message, line: e.line, issues: e.issues, dict: e.toDict() };
}

describe("spec front end against CPython", () => {
  for (const c of corpus.cases) {
    it(`${c.group}: ${c.name}`, () => {
      const src = source(c.input);
      let data;
      try {
        data = parseSpec(src);
      } catch (e) {
        expect(e).toBeInstanceOf(SpecError);
        expect(c.parse.error, "Python parsed this text").toBeDefined();
        expect(errRec(e as SpecError)).toEqual(c.parse.error);
        expect(c.validate).toBeUndefined();
        return;
      }
      expect(c.parse.error, "Python rejected this text").toBeUndefined();
      const repr = pyReprValue(data);
      if (c.parse.repr !== null && c.parse.repr !== undefined) expect(repr).toBe(c.parse.repr);
      else expect(createHash("sha256").update(repr, "utf8").digest("hex")).toBe(c.parse.sha);
      const want = c.validate!;
      let spec;
      try {
        spec = validateSpec(data);
      } catch (e) {
        if (e instanceof SpecError) {
          expect(want.error, "Python validated this spec").toBeDefined();
          expect(errRec(e)).toEqual(want.error);
        } else {
          expect(want.exception, String(e)).toBeDefined();
          expect(e).toBeInstanceOf(OverflowError);
          expect({ type: (e as Error).name, message: (e as Error).message }).toEqual(want.exception);
        }
        return;
      }
      expect(want.ok, "Python rejected this spec").toBe(true);
      expect(dumps(spec)).toBe(want.dumps);
      expect(specSummary(spec)).toEqual(want.summary);
      // loadSpec is parse then validate.
      expect(dumps(loadSpec(src))).toBe(want.dumps);
    });
  }

  it("corpus is big enough", () => {
    const generated = corpus.cases.filter((c) => c.group === "generated");
    const invalid = generated.filter((c) => c.parse.error || (c.validate && (c.validate.error || c.validate.exception)));
    expect(invalid.length).toBeGreaterThanOrEqual(150);
    expect(corpus.cases.filter((c) => c.group === "file").length).toBeGreaterThanOrEqual(9);
    expect(corpus.cases.filter((c) => c.group === "py_tests").length).toBeGreaterThan(20);
  });

  it("non-text sources and non-object data", () => {
    for (const e of corpus.extra) {
      const values: Record<string, unknown> = {
        int: 42, float: new PyFloat(1.5), none: null, list: [1], bool: true,
        validate_list: [1, 2], validate_str: "x", validate_int: 3, validate_none: null,
        validate_float: new PyFloat(2.5), validate_bool: false,
      };
      const v = values[e.name]!;
      try {
        if (e.name.startsWith("validate_")) validateSpec(v);
        else parseSpec(v as never);
        expect(e.ok, e.name).toBe(true);
      } catch (err) {
        expect(errRec(err as SpecError), e.name).toEqual(e.error);
      }
    }
  });
});

describe("spec JSON Schema", () => {
  it("serializes identically to the Python schema", () => {
    expect(corpus.schema_matches_python_docs).toBe(true);
    expect(dumps(specSchema(corpus.themes))).toBe(corpus.schema);
  });
  it("defaults to the installed theme list", () => {
    expect(dumps(specSchema())).toBe(corpus.schema);
  });
});

describe("dict sources", () => {
  it("accept plain objects and Maps without touching them", () => {
    const raw = { version: 1, nodes: [{ id: "a" }, { id: "b", width: new PyFloat(90) }], edges: [{ from: "a", to: "b" }] };
    const before = JSON.stringify(raw);
    const spec = loadSpec(raw as never);
    expect(JSON.stringify(raw)).toBe(before);
    (spec.nodes[0] as { label: string }).label = "changed";
    expect(JSON.stringify(raw)).toBe(before);
    expect(dumps(loadSpec(JSON.stringify({ version: 1, nodes: [{ id: "a" }, { id: "b", width: 90.0 }], edges: [{ from: "a", to: "b" }] })))).toContain('"width": 130.0');
    const viaMap = loadSpec(new Map<string, never>([["version", 1 as never], ["nodes", [new Map([["id", "a"]])] as never]]));
    expect(viaMap.nodes[0]!.id).toBe("a");
  });
  it("plain integer-valued numbers are ints, PyFloat is a float", () => {
    const spec = loadSpec({ version: 1, nodes: [{ id: "a", width: 40 }] });
    expect(spec.nodes[0]!.width).toBeInstanceOf(PyFloat);
    expect(dumps(spec)).toContain('"width": 40.0');
  });
});
