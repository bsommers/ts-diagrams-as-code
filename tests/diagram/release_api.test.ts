/** Contracts of the public API that callers rely on, beyond what the Python reference defines. */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/index.js";
import { diagramIO } from "../../src/diagram.js";
import { GanttChart } from "../../src/gantt.js";
import { SequenceDiagram } from "../../src/sequence.js";

const { Diagram, TypeError_ } = api;
// What a caller gets when an async function is passed where `() => void` is declared.
const late = async (): Promise<void> => {
  await Promise.resolve();
  throw new Error("late");
};

describe("async callbacks", () => {
  it("are refused by every block, and leave no diagram current", () => {
    expect(() => Diagram.run("x", late)).toThrow(/diagram callback must be synchronous/);
    expect(() => Diagram.run("x", (d) => void d.group("g", late))).toThrow(/group callback must be synchronous/);
    expect(() => new SequenceDiagram("s").loop("g", late)).toThrow(/frame callback must be synchronous/);
    expect(() => new GanttChart(new Diagram("g")).run(late)).toThrow(/chart callback must be synchronous/);
    expect(() => new GanttChart(new Diagram("g")).phase("p", late)).toThrow(/phase callback must be synchronous/);
    expect(api.context.current()).toBeNull();
  });
});

describe("I/O hooks", () => {
  const saved = { ...diagramIO };
  afterEach(() => void Object.assign(diagramIO, saved));

  it("the output module keeps a hook the caller installed and fills in the rest", async () => {
    vi.resetModules();
    const fresh = await import("../../src/diagram.js");
    const mine = (): string => "mine";
    fresh.setDiagramIO({ readText: mine });
    await import("../../src/output.js");
    expect(fresh.diagramIO.readText).toBe(mine);
    expect(fresh.diagramIO.writeBytes).not.toBeNull();
  });
});

describe("root exports", () => {
  it("leave out internal wiring", () => {
    for (const name of ["setEdgeFactory", "objectId", "linkKey", "mayShareALine", "diagramIO", "setDefaultDiagramIO", "PDF_ELEMENTS", "PDF_ATTRIBUTES"]) {
      expect(api, name).not.toHaveProperty(name);
    }
    expect(api).toHaveProperty("setDiagramIO");
  });

  it("TypeError_ is a TypeError", () => {
    expect(new TypeError_("x")).toBeInstanceOf(TypeError);
  });

  it("add() returns the element it was given, with its type", () => {
    const s: api.Shape = new Diagram("d").add(new api.Shape("a", "A"));
    expect(s.id).toBe("a");
  });
});
