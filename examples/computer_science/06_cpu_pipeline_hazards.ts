/**
 * A five-stage RISC pipeline: the datapath with its hazard units, and a run with forwarding.
 *
 * The upper panel is the classic IF-ID-EX-MEM-WB datapath with its four pipeline
 * registers. The hazard detection unit stalls a load-use pair for one cycle; the
 * forwarding unit feeds results from the EX/MEM and MEM/WB registers straight
 * back into the ALU. The lower panel runs four dependent instructions through it:
 * the load forces one bubble, and every other dependence is covered by a
 * forwarding path (arrows), so four instructions finish in nine cycles.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];

const STAGE_FILL: Record<string, string> = { IF: "#F2F2F2", ID: "#E4E4E8", EX: "#C9D3E6", MEM: "#E4E4E8", WB: "#F2F2F2" };
const PROGRAM: [string, [number, string][]][] = [
  ["lw   x1, 0(x2)", [[1, "IF"], [2, "ID"], [3, "EX"], [4, "MEM"], [5, "WB"]]],
  ["add  x3, x1, x4", [[2, "IF"], [3, "ID"], [4, "ID*"], [5, "EX"], [6, "MEM"], [7, "WB"]]],
  ["sub  x5, x3, x6", [[3, "IF"], [4, "IF*"], [5, "ID"], [6, "EX"], [7, "MEM"], [8, "WB"]]],
  ["and  x7, x5, x3", [[5, "IF"], [6, "ID"], [7, "EX"], [8, "MEM"], [9, "WB"]]],
];
// (producer row, producer cycle, consumer row, x offset in the gap, y offset where it enters)
const FORWARDS: [number, number, number, number, number][] = [[0, 4, 1, 9, 0], [1, 5, 2, 9, 0], [2, 6, 3, 5, 6], [1, 6, 3, 13, -6]];
const FWD = "#1F5FAD";
const LINE = { width: 1.2 };
const DATA = { width: 1.4, color: FWD };
const CTRL = { width: 0.9, style: "dashed" };

// Datapath geometry.
const [SX, SW, SH, SY] = [[60.0, 250.0, 440.0, 630.0, 820.0], 130.0, 64.0, 140.0] as const;
const [REG_W, REG_Y, REG_H] = [16.0, 116.0, 112.0];
// Pipeline grid geometry.
const [GX, GY, CW, CH, GAP, PITCH] = [250.0, 440.0, 58.0, 30.0, 18.0, 42.0];

export function diagram(): Diagram {
  return Diagram.run("Five-stage pipeline with hazards and forwarding", { theme: "paper" }, (diag) => {
    // ---- (a) datapath
    diag.text("**(a)** Datapath with pipeline registers, hazard detection and forwarding", { size: 14 }).at(60, 22);
    const labels = ["**IF**\ninstruction fetch", "**ID**\ndecode, read regs", "**EX**\nALU", "**MEM**\ndata memory", "**WB**\nwrite back"];
    const fills = Object.values(STAGE_FILL);
    const stages = labels.map((label, i) =>
      diag.shape(label, { width: SW, height: SH, style: new Style({ fill: fills[i]!, fontSize: 12 }) }).at(SX[i]!, SY) as Shape);
    const regs: Shape[] = [];
    ["IF/ID", "ID/EX", "EX/MEM", "MEM/WB"].forEach((name, i) => {
      const x = SX[i]! + SW + (SX[i + 1]! - SX[i]! - SW) / 2 - REG_W / 2;
      regs.push(diag.shape("", { width: REG_W, height: REG_H, style: new Style({ fill: "#9FA6B8" }) }).at(x, REG_Y) as Shape);
      diag.text(name, { size: 11 }).at(x + REG_W / 2 + 5, REG_Y - 3, "bottom_left");
    });
    for (let i = 0; i < 4; i++) {
      diag.edge(LINE).connect(stages[i]!.anchor("right", 0.5), regs[i]!.anchor("left", 0.5));
      diag.edge(LINE).connect(regs[i]!.anchor("right", 0.5), stages[i + 1]!.anchor("left", 0.5));
    }

    // Forwarding data paths over the top, into the ALU.
    const [ex, top] = [stages[2]!, REG_Y - 26];
    diag.connect(regs[2]!.anchor("top", 0.5), ex.anchor("top", 0.75), {
      via: [[SX[3]! - 30, top], [SX[2]! + 0.75 * SW, top]], ...DATA,
    });
    diag.connect(regs[3]!.anchor("top", 0.5), ex.anchor("top", 0.35), {
      via: [[SX[4]! - 30, top - 30], [SX[2]! + 0.35 * SW, top - 30]], ...DATA,
    });
    diag.text("EX/MEM forward", { size: 11, color: FWD }).at(SX[2]! + 0.75 * SW + 8, top - 4, "bottom_left");
    diag.text("MEM/WB forward", { size: 11, color: FWD }).at(SX[3]! + 30, top - 34, "bottom_left");

    // Control units below.
    const unitY = SY + SH + 70;
    const fwd = diag
      .shape("**Forwarding unit**\n$rs_1, rs_2$ vs. $rd$", { width: 150, height: 50, style: new Style({ fontSize: 12, double: 3 }) })
      .at(SX[2]! - 10, unitY) as Shape;
    const hazard = diag
      .shape("**Hazard detection**\nload-use check", { width: 150, height: 50, style: new Style({ fontSize: 12, double: 3 }) })
      .at(SX[1]! - 10, unitY) as Shape;
    diag.edge(CTRL).connect(fwd.anchor("top", 0.5), ex.anchor("bottom", 0.5));
    diag.connect(regs[2]!.anchor("bottom", 0.5), fwd.anchor("right", 0.3), { via: [[SX[3]! - 30, unitY + 15]], ...CTRL });
    diag.connect(regs[3]!.anchor("bottom", 0.5), fwd.anchor("right", 0.75), { via: [[SX[4]! - 30, unitY + 37.5]], ...CTRL });
    diag.connect(regs[1]!.anchor("bottom", 0.5), hazard.anchor("right", 0.5), { via: [[SX[2]! - 30, unitY + 25]], ...CTRL });
    diag.connect(hazard.anchor("left", 0.3), regs[0]!.anchor("bottom", 0.5), { via: [[SX[1]! - 30, unitY + 15]], ...CTRL });
    diag.connect(hazard.anchor("left", 0.75), stages[0]!.anchor("bottom", 0.5), { via: [[SX[0]! + SW / 2, unitY + 37.5]], ...CTRL });
    diag.text("ForwardA/B\nselect", { size: 11, align: "right" }).at(SX[2]! + SW / 2 - 6, SY + SH + 34, "right_center");
    diag.text("hold IF/ID", { size: 11 }).at(SX[1]! - 30 + 5, SY + SH + 52, "left_center");
    diag.text("hold PC", { size: 11 }).at(SX[0]! + SW / 2 + 4, SY + SH + 34, "left_center");
    diag.text("MemRead, $rd$", { size: 11 }).at(SX[2]! - 30 - 5, SY + SH + 34, "right_center");

    // ---- (b) pipeline diagram
    diag.text("**(b)** A load-use stall and four forwarding paths", { size: 14 }).at(60, GY - 70);

    const cx = (cycle: number): number => GX + (cycle - 1) * (CW + GAP);
    const ry = (row: number): number => GY + row * PITCH;

    for (let cycle = 1; cycle < 10; cycle++) {
      diag.text(`${cycle}`, { size: 11, color: "#555555" }).at(cx(cycle) + CW / 2, GY - 8, "bottom_center");
    }
    diag.text("clock cycle", { size: 11, italic: true, color: "#555555" }).at(GX - 14, GY - 8, "bottom_right");
    PROGRAM.forEach(([instruction, timeline], row) => {
      diag.text(instruction, { size: 12 }).at(60, ry(row) + CH / 2, "left_center");
      for (const [cycle, stage] of timeline) {
        let style: Style;
        let text: string;
        if (stage.endsWith("*")) {
          // held for a cycle by the stall
          style = new Style({ fill: "#FFFFFF", dash: "4,3", textColor: "#666666", fontSize: 12 });
          text = stage.slice(0, -1);
        } else {
          style = new Style({ fill: STAGE_FILL[stage]!, fontSize: 12 });
          text = stage;
        }
        diag.shape(text, { width: CW, height: CH, style, fitLabel: false }).at(cx(cycle), ry(row));
      }
    });

    for (const [prow, pcycle, crow, dx, dy] of FORWARDS) {
      const start: Pt = [cx(pcycle) + CW, ry(prow) + CH / 2];
      const gx = cx(pcycle) + CW + dx;
      const endY = ry(crow) + CH / 2 + dy;
      diag.connect(start, [cx(pcycle + 1), endY], {
        routing: "direct", via: [[gx, start[1]], [gx, endY]], width: 1.3, color: FWD, arrowSize: 0.7,
      });
    }

    diag
      .text(
        "Without forwarding, each dependent instruction waits in ID for its producer's WB and the\n" +
          "last one retires in cycle 14. With forwarding only the load-use pair stalls, for one cycle:\n" +
          "the run ends in cycle 9 instead of 8. Dashed cells are stages held by the stall.",
        { size: 12, font: "serif", italic: true },
      )
      .at(60, ry(4) + 6);
    diag.caption("**Figure 6:** Five-stage pipeline; dashed lines are control, blue lines carry forwarded " + "operands", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
