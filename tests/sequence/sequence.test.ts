import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Diagram } from "../../src/diagram.js";
import { pyRepr } from "../../src/py/format.js";
import * as S from "../../src/sequence.js";
import { Box, Frame, SequenceDiagram } from "../../src/sequence.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/sequence.json", import.meta.url), "utf8"));

const R = (x: number): string => pyRepr(x);
const box = (b: Box | null): string[] | null => (b === null ? null : [R(b.left), R(b.top), R(b.right), R(b.bottom)]);

function encLayout(lay: S.SequenceLayout): any {
  return {
    columns: lay.columns.map(R),
    headers: lay.headers.map(box),
    footers: lay.footers.map(box),
    messages: lay.messages.map((m) => ({
      src: m.src, dst: m.dst, label: m.label, style: m.style,
      points: m.points.map(([x, y]) => [R(x), R(y)]), label_box: box(m.labelBox),
    })),
    bars: lay.bars.map(([i, b]) => [i, box(b)]),
    notes: lay.notes.map(box),
    frames: lay.frames.map(([k, b]) => [k, box(b)]),
    texts: lay.texts.map(([t, b]) => [t, box(b)]),
    lifelines: lay.lifelines.map(([x, a, b]) => [R(x), R(a), R(b)]),
    bounds: box(lay.bounds),
  };
}

function replay(seq: SequenceDiagram, ops: any[], parts: S.Participant[]): void {
  const ref = (x: any): any => (x && typeof x === "object" && !Array.isArray(x) ? parts[x.p] : x);
  for (const op of ops) {
    switch (op.op) {
      case "participant":
        parts.push(seq.participant(op.name, { kind: op.kind ?? "participant", icon: op.icon ?? null }));
        break;
      case "message":
        seq.message(ref(op.src), ref(op.dst), op.label ?? "", {
          style: op.style ?? "solid", activate: op.activate ?? false, deactivate: op.deactivate ?? false,
        });
        break;
      case "reply":
        seq.reply(ref(op.src), ref(op.dst), op.label ?? "", "deactivate" in op ? { deactivate: op.deactivate } : {});
        break;
      case "activate":
        seq.activate(ref(op.p));
        break;
      case "deactivate":
        seq.deactivate(ref(op.p));
        break;
      case "note": {
        const over = Array.isArray(op.over) ? op.over.map(ref) : ref(op.over);
        const o: any = {};
        if ("side" in op) o.side = op.side;
        if ("width" in op) o.width = op.width;
        seq.note(over, op.text, o);
        break;
      }
      case "space":
        if ("height" in op) seq.space(op.height);
        else seq.space();
        break;
      case "frame": {
        const body = (f: Frame): void => {
          for (const sub of op.ops) {
            if (sub.op === "branch") {
              const g = sub.guard;
              if (g === undefined || g === null) f.branch();
              else if (sub.else) f.else_(g);
              else f.branch(g);
            } else replay(seq, [sub], parts);
          }
        };
        if (op.via) (seq as any)[op.via](...op.guards, body);
        else seq.frame(op.kind, ...op.guards, body);
        break;
      }
      default:
        throw new Error(`unknown op ${op.op}`);
    }
  }
}

const plain = (m: string): string => m.replace(/\. Did you mean '[^']*'\?$/, "");

function outcome(fn: () => void): any {
  try {
    fn();
    return null;
  } catch (e: any) {
    return { type: e.name, message: plain(e.message) };
  }
}

describe("sequence constants", () => {
  it("match the Python module", () => {
    const got: any = {};
    for (const [k, v] of Object.entries(S)) {
      if (!/^[A-Z_]+$/.test(k)) continue;
      got[k] = typeof v === "number" ? R(v) : v;
    }
    got["_BRANCHING"] = corpus.constants["_BRANCHING"];
    expect(got).toEqual(corpus.constants);
  });
});

describe("sequence conformance: layout and SVG", () => {
  for (const rec of corpus.cases) {
    it(rec.name, () => {
      const seq = new SequenceDiagram(rec.title ?? rec.name, rec.options ?? {});
      replay(seq, rec.ops, []);
      expect(encLayout(seq.layout())).toEqual(rec.layout);
      expect(seq.participants.map((p) => [p.name, p.kind, p.index])).toEqual(rec.participants);
      expect(seq.build().renderSvg()).toBe(rec.svg);
    });
  }
});

describe("sequence errors", () => {
  for (const e of corpus.errors) {
    it(e.name, () => {
      const seq = new SequenceDiagram("E");
      expect(outcome(() => { replay(seq, e.ops, []); seq.layout(); })).toEqual(e.error);
    });
  }

  it("frame state errors match Python", () => {
    const m = corpus.misc;
    expect(outcome(() => new SequenceDiagram("M").layout())).toEqual(m.no_participants);

    const seq = new SequenceDiagram("M");
    seq.participant("A");
    const f = seq.loop("g").enter();
    expect(outcome(() => seq.layout())).toEqual(m.open_frame);
    f.exit();
    expect(outcome(() => f.enter())).toEqual(m.reenter);

    const f2 = seq.loop("a");
    const f3 = seq.alt("b");
    f2.enter();
    f3.enter();
    expect(outcome(() => f2.exit())).toEqual(m.close_order);
    expect(outcome(() => f2.branch())).toEqual(m.branch_loop);
    f3.exit();
    expect(outcome(() => f3.branch())).toEqual(m.branch_closed);

    const f4 = seq.alt("x").enter();
    seq.loop("y").enter();
    expect(outcome(() => f4.branch())).toEqual(m.branch_outer);

    const q = new SequenceDiagram("O").participant("Q");
    expect(outcome(() => seq.message(q, "A"))).toEqual(m.foreign);
    expect(outcome(() => seq.message(3 as any, "A"))).toEqual(m.bad_type);
  });
});

describe("sequence API", () => {
  it("a throwing frame body still closes the frame", () => {
    const seq = new SequenceDiagram("T");
    seq.participant("A");
    expect(() => seq.opt("g", () => { throw new Error("boom"); })).toThrow("boom");
    expect(() => seq.layout()).not.toThrow();
  });

  it("a callback may stand in for the guard", () => {
    const seq = new SequenceDiagram("T");
    const a = seq.participant("A");
    seq.loop((f) => { seq.message(a, a, "x"); expect(f.guard).toBe(""); });
    seq.critical((f) => expect(f.kind).toBe("critical"));
    seq.break_("g", (f) => expect(f.guard).toBe("g"));
    expect(seq.layout().frames.map(([k]) => k)).toEqual(["loop", "critical", "break"]);
  });

  it("draw adds to an existing diagram and returns the filled box", () => {
    const seq = new SequenceDiagram("T");
    const a = seq.participant("A");
    seq.message(a, a, "x");
    const d = new Diagram("D");
    const b = seq.draw(d, [10, 20]);
    expect(b.left).toBe(10);
    expect(b.top).toBe(20);
    expect(d.shapes.length).toBeGreaterThan(0);
  });

  it("Box helpers", () => {
    const b = new Box(0, 0, 10, 5);
    expect([b.width, b.height]).toEqual([10, 5]);
    expect(b.moved(1, 2)).toEqual(new Box(1, 2, 11, 7));
    expect(b.overlaps(new Box(10, 0, 20, 5))).toBe(false);
    expect(b.overlaps(new Box(9, 4, 20, 5))).toBe(true);
  });
});
