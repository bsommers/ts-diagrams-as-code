/**
 * Example architecture: Distributed Consistency Concept Map (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { pyCos, pySin, pyRadians } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [640.0, 290.0];
const LINE = { width: 1.0, routing: "curve", head: "stealth" };

// concept: bearing in degrees (0 = east, clockwise)
const RING_1: [string, number][] = [
  ["Linearizability", -90],
  ["Sequential\nConsistency", -25],
  ["Causal\nConsistency", 35],
  ["Eventual\nConsistency", 95],
  ["CAP Theorem", 160],
  ["Consensus", 215],
];
// concept: (parent, bearing)
const RING_2: [string, [string, number]][] = [
  ["Raft", ["Consensus", 201]],
  ["Paxos", ["Consensus", 187]],
  ["Vector Clocks", ["Causal\nConsistency", 38]],
  ["CRDTs", ["Eventual\nConsistency", 100]],
  ["PACELC", ["CAP Theorem", 162]],
];

function polar(rx: number, ry: number, deg: number): [number, number] {
  const rad = pyRadians(deg);
  return [CX + rx * pyCos(rad), CY + ry * pySin(rad)];
}

export function diagram(): Diagram {
  return Diagram.run("Distributed Consistency Concept Map", { theme: "paper" }, (diag) => {
    const root = diag
      .shape("**Consistency**\n**Model**", {
        width: 170, height: 64,
        style: new Style({ radius: 32, strokeWidth: 2, double: 4, fontSize: 17 }),
      })
      .at(CX, CY, "center");

    const ring1 = new Map<string, Shape>();
    for (const [name, bearing] of RING_1) {
      const [x, y] = polar(330, 230, bearing);
      const tall = name.includes("\n");
      ring1.set(
        name,
        diag
          .shape(name, { width: 150, height: tall ? 50 : 38, style: new Style({ radius: 19, strokeWidth: 1.4, fontSize: 14 }) })
          .at(x, y, "center"),
      );
    }

    const ring2 = new Map<string, Shape>();
    for (const [name, [, bearing]] of RING_2) {
      const [x, y] = polar(560, 330, bearing);
      ring2.set(
        name,
        diag
          .shape(`*${name}*`, { width: 120, height: 30, style: new Style({ radius: 15, strokeWidth: 0.8, fontSize: 13 }) })
          .at(x, y, "center"),
      );
    }

    const lin = ring1.get("Linearizability")!;
    const seq = ring1.get("Sequential\nConsistency")!;
    const causal = ring1.get("Causal\nConsistency")!;
    const eventual = ring1.get("Eventual\nConsistency")!;
    const cap = ring1.get("CAP Theorem")!;
    const consensus = ring1.get("Consensus")!;

    diag.connect(root.anchor("top", 0.5), lin.anchor("bottom", 0.5), { label: "strongest form", ...LINE });
    diag.connect(root.anchor("bottom", 0.5), eventual.anchor("top", 0.5), { label: "weakest useful form", ...LINE });
    diag.connect(lin.anchor("right", 0.5), seq.anchor("top", 0.5), { label: "implies", ...LINE });
    diag.connect(seq.anchor("bottom", 0.5), causal.anchor("top", 0.5), { label: "implies", ...LINE });
    diag.connect(causal.anchor("bottom", 0.5), eventual.anchor("right", 0.5), { label: "implies", ...LINE });
    diag.connect(cap.anchor("right", 0.5), root.anchor("left", 0.5), { label: "constrains", ...LINE });
    diag.connect(consensus.anchor("top", 0.5), lin.anchor("left", 0.5), { label: "provides", ...LINE });

    diag.connect(consensus.anchor("bottom", 0.3), ring2.get("Paxos")!.anchor("right", 0.5), { label: "e.g.", ...LINE });
    diag.connect(consensus.anchor("left", 0.5), ring2.get("Raft")!.anchor("right", 0.5), { label: "e.g.", ...LINE });
    diag.connect(causal.anchor("right", 0.5), ring2.get("Vector Clocks")!.anchor("left", 0.5), { label: "tracked by", ...LINE });
    diag.connect(eventual.anchor("bottom", 0.5), ring2.get("CRDTs")!.anchor("top", 0.5), { label: "converges via", ...LINE });
    diag.connect(cap.anchor("left", 0.5), ring2.get("PACELC")!.anchor("right", 0.5), { label: "extended by", ...LINE });

    diag.caption(
      "**Figure 10:** Consistency models as a concept map; every line reads *concept – phrase → concept*",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
