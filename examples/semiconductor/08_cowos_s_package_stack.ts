/** CoWoS-S style 2.5D package stack, schematic cross-section (not to scale). */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const [DIE, DRAM, BASE] = ["#9DB7D9", "#B9CBE3", "#8FA6C7"];
const [SI_INT, TSV_CU, BUMP, UNDERFILL] = ["#D5DAE2", "#D98B4A", "#9A9A9A", "#F5E8B8"];
const [SUB, SUB_LINE, BALL] = ["#CFE2C7", "#7FA37A", "#B0B0B0"];
const OY = 60.0;

const f2 = (v: number): string => pyFormatFixed(v, 2);

/** Python `range(start, stop, step)` for a positive step. */
function range(start: number, stop: number, step: number): number[] {
  const out: number[] = [];
  for (let x = start; x < stop; x += step) out.push(x);
  return out;
}

export function diagram(): Diagram {
  return Diagram.run("CoWoS-S 2.5D package stack (schematic cross-section, not to scale)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });

    const box = (x0: number, y0: number, x1: number, y1: number, fill: string, z = -3, width = 1.0): void => {
      diag.polygon([[x0, OY + y0], [x1, OY + y0], [x1, OY + y1], [x0, OY + y1]], { style: new Style({ fill, stroke: INK, strokeWidth: width }), z });
    };

    const ball = (cx: number, cy: number, r: number, fill: string, z = -2): void => {
      diag.path(`M ${f2(cx - r)} ${f2(OY + cy)} a ${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0 a ${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0 Z`, {
        style: new Style({ fill, stroke: INK, strokeWidth: 0.9 }),
        z,
      });
    };

    // ---- layer positions (y top, y bottom) ---------------------------------------------
    const Y_DIE_BOT = 150.0; // underside of the dies
    const Y_UB: Pt = [150.0, 158.0]; // microbump layer
    const Y_RDL: Pt = [158.0, 176.0];
    const Y_INT: Pt = [176.0, 226.0]; // interposer silicon
    const Y_C4: Pt = [226.0, 240.0];
    const Y_SUB: Pt = [240.0, 300.0];
    const Y_BGA: Pt = [300.0, 320.0];
    const [XL, XR] = [60.0, 740.0]; // interposer extent
    const [SL, SR] = [20.0, 780.0]; // substrate extent

    // substrate with build-up layers and vias
    box(SL, Y_SUB[0], SR, Y_SUB[1], SUB, -5);
    for (const yy of [252, 264, 276, 288]) {
      box(SL + 6, yy, SR - 6, yy + 2, SUB_LINE, -4, 0.5);
    }
    // underfill between interposer and substrate and around the microbumps
    box(XL - 6, Y_INT[1], XR + 6, Y_SUB[0], UNDERFILL, -5, 0.6);
    // interposer: RDL on top of the silicon body
    box(XL, Y_INT[0], XR, Y_INT[1], SI_INT, -4);
    box(XL, Y_RDL[0], XR, Y_RDL[1], "#E8E1F0", -4);
    // dies ---------------------------------------------------------------------------
    const hbms: Pt[] = [[90.0, 200.0], [570.0, 680.0]];
    const soc: Pt = [260.0, 540.0];
    box(soc[0], 80, soc[1], Y_DIE_BOT, DIE, -3);
    diag.text("SoC / GPU die\n(logic)", { size: 13 }).at((soc[0] + soc[1]) / 2 + 0.0, OY + 115, "center");
    for (const [hx0, hx1] of hbms) {
      // base logic die plus four DRAM dies, 12 px each with 4 px gaps for the microbumps
      let y = Y_DIE_BOT;
      const tiers: [string, string][] = [["base", BASE], ["dram", DRAM], ["dram", DRAM], ["dram", DRAM], ["dram", DRAM]];
      tiers.forEach(([, col], n) => {
        box(hx0, y - 14, hx1, y, col, -3);
        if (n < 4) {
          // microbumps between this die and the next one up
          for (const bx of [hx0 + 16, hx0 + 42, hx0 + 68, hx0 + 94]) {
            box(bx - 5, y - 18, bx + 5, y - 14, BUMP, -2, 0.6);
          }
        }
        y -= 18;
      });
      const top = y + 18 - 14;
      for (const bx of [hx0 + 16, hx0 + 42, hx0 + 68, hx0 + 94]) {
        box(bx - 2.5, top, bx + 2.5, Y_DIE_BOT, TSV_CU, -1, 0.5);
      }
      diag.text("HBM stack", { size: 12.5 }).at((hx0 + hx1) / 2, OY + top - 8, "bottom_center");
    }
    // microbumps under every die
    for (const x of [...range(112, 200, 26), ...range(574, 680, 26), ...range(270, 540, 24)]) {
      box(x - 5, Y_UB[0], x + 5, Y_UB[1], BUMP, -2, 0.6);
    }
    // RDL wiring between SoC and each HBM (two layers of lines)
    for (const [yy, [a, b]] of [[163, [150, 275]], [170, [150, 275]], [163, [525, 650]], [170, [525, 650]]] as const) {
      diag.polyline([[a, OY + yy], [b, OY + yy]], { style: new Style({ fill: "none", stroke: "#6B4FA0", strokeWidth: 1.6 }), z: -1 });
    }
    // TSVs through the interposer
    const tsvX = range(100, 700, 40);
    for (const x of tsvX) {
      box(x - 4, Y_RDL[1], x + 4, Y_INT[1], TSV_CU, -2, 0.5);
    }
    // C4 bumps (solder balls) on the underside of the interposer
    for (const x of tsvX) {
      ball(x, (Y_C4[0] + Y_C4[1]) / 2, 8.0, BUMP);
    }
    // BGA balls under the substrate
    for (const x of range(50, 760, 50)) {
      ball(x, Y_BGA[0] + 10, 10.0, BALL);
    }

    // ---- labels ---------------------------------------------------------------------
    const tag = (tip: Pt, at: Pt, text: string, anchor: string): void => {
      k.leader([tip[0], OY + tip[1]], [at[0], OY + at[1]], text, { anchor });
    };

    tag([100, 143], [10, 80], "HBM base logic die\n(PHY, controller)", "right_center");
    tag([95, 100], [10, 20], "HBM DRAM dies", "right_center");
    tag([110, 154], [10, 190], "microbumps", "right_center");
    tag([XL + 6, 200], [10, 265], "silicon interposer", "right_center");
    tag([132, 110], [10, 135], "TSV through DRAM dies", "right_center");
    tag([735, 167], [810, 150], "RDL wiring (die-to-die)", "left_center");
    tag([660, 200], [810, 192], "interposer TSV", "left_center");
    tag([660, 233], [810, 232], "C4 bumps in underfill", "left_center");
    tag([770, 275], [810, 275], "organic substrate\n(build-up layers)", "left_center");
    tag([750, 310], [810, 325], "BGA balls to board", "left_center");
    diag.caption("**Figure 8:** CoWoS-S style 2.5D package. Schematic cross-section, not to scale.", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
