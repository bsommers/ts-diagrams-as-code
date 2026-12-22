/** BEOL interconnect stack, one signal path from transistor to bump (schematic, not to scale). */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const [CU, W_PLUG, SI, STI] = ["#D98B4A", "#555555", "#CDD2DA", "#BBD6EE"];
const [NPLUS, POLY] = ["#B5D8A5", "#D77C74"];
const TIERS: [string, number[], number, number, number, number, string][] = [
  // name, levels, wire width, spacing, metal thickness, via height, dielectric fill
  ["Local", [1, 2, 3], 14, 14, 16, 16, "#DCE8F4"],
  ["Intermediate", [4, 5, 6], 28, 28, 20, 18, "#E6EDF5"],
  ["Global", [7, 8], 64, 56, 36, 30, "#EEEEEE"],
];
const [CX, SURF] = [330.0, 590.0]; // path column x, silicon surface y

export function diagram(): Diagram {
  return Diagram.run("BEOL metal stack: transistor to bump (schematic, not to scale)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });
    const [X0, X1] = [80.0, 580.0];

    const box = (x0: number, y0: number, x1: number, y1: number, fill: string, z = -3, width = 1.0): void => {
      diag.polygon([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { style: new Style({ fill, stroke: INK, strokeWidth: width }), z });
    };

    // ---- silicon and one transistor ---------------------------------------------------
    box(X0, SURF, X1, SURF + 44, SI, -5);
    box(X0, SURF - 2, X0 + 40, SURF + 24, STI, -4);
    box(X1 - 40, SURF - 2, X1, SURF + 24, STI, -4);
    box(CX - 130, SURF, CX - 80, SURF + 12, NPLUS);
    box(CX - 30, SURF, CX + 30, SURF + 12, NPLUS);
    box(CX - 80, SURF - 26, CX - 30, SURF - 3, POLY);
    diag.polygon([[CX - 80, SURF - 3], [CX - 30, SURF - 3], [CX - 30, SURF], [CX - 80, SURF]], {
      style: new Style({ fill: "#27408B", stroke: INK, strokeWidth: 0.8 }),
      z: -3,
    });

    // ---- stack, built bottom-up --------------------------------------------------------
    let y = SURF;
    const contactH = 26.0;
    const levels: [string, number, number][] = []; // (label, y_top, y_bottom) of each metal line
    box(X0, y - contactH, X1, y, "#E9E9EE", -5); // pre-metal dielectric
    box(CX - 8, y - contactH, CX + 8, y, W_PLUG, -2); // tungsten contact
    k.leader([CX + 8, y - 13], [X1 + 40, y - 6], "W contact", { anchor: "left_center" });
    y -= contactH;
    const tierEdges: [string, number, number][] = [];
    for (const [name, lv, ww, sp, th, vh, fill] of TIERS) {
      const topOfTierStart = y;
      for (const n of lv) {
        // via layer then metal layer, one dielectric block each
        box(X0, y - vh, X1, y, fill, -5);
        box(CX - ww * 0.35, y - vh, CX + ww * 0.35, y, CU, -2);
        y -= vh;
        box(X0, y - th, X1, y, fill, -5);
        for (const dx of [-2, -1, 1, 2]) {
          const cxn = CX + dx * (ww + sp);
          if (X0 + ww < cxn && cxn < X1 - ww) {
            box(cxn - ww / 2, y - th, cxn + ww / 2, y, CU, -2);
          }
        }
        box(CX - ww / 2, y - th, CX + ww / 2, y, CU, -2);
        levels.push([`M${n}`, y - th, y]);
        y -= th;
      }
      tierEdges.push([name, topOfTierStart, y]);
    }
    // ---- passivation, pad, pillar and solder cap ------------------------------------
    const pasTop = y - 24;
    box(X0, pasTop, X1, y, "#D9D9D9", -5);
    box(CX - 50, y - 12, CX + 50, y, "#C8C8D0", -2); // bond pad (Al) in the top level
    box(CX - 36, pasTop - 40, CX + 36, y - 2, CU, -2); // Cu pillar through the opening
    const cap: Pt[] = [[CX - 36, pasTop - 40]];
    for (let i = 0; i < 13; i++) {
      const a = Math.PI - (Math.PI * i) / 12;
      cap.push([CX + 38 * pyCos(a), pasTop - 40 - 34 * pySin(a)]);
    }
    cap.push([CX + 36, pasTop - 40]);
    diag.polygon(cap, { style: new Style({ fill: "#BFBFBF", stroke: INK, strokeWidth: 1.0 }), z: -2 });
    k.leader([CX + 36, pasTop - 55], [X1 + 40, pasTop - 70], "solder cap", { anchor: "left_center" });
    k.leader([CX + 36, pasTop - 20], [X1 + 40, pasTop - 25], "Cu pillar", { anchor: "left_center" });
    k.leader([CX + 46, y - 6], [X1 + 40, y + 6], "Al bond pad", { anchor: "left_center" });

    // ---- per-level labels on the left, tiers on the right -----------------------------
    for (const [label, ya, yb] of levels) {
      diag.text(label, { size: 11.5 }).at(X0 - 10, (ya + yb) / 2, "right_center");
    }
    for (const [name, , yb] of tierEdges) {
      if (name !== "Global") k.hiddenLine([[X0 - 70, yb], [X1 + 12, yb]]);
    }
    const tierNotes: Record<string, string> = {
      Local: "thin Cu, low-k\nfine pitch",
      Intermediate: "~2x pitch\nblock routing",
      Global: "thick Cu\npower, clocks, buses",
    };
    for (const [name, ya, yb] of tierEdges) {
      diag.text(`**${name}**\n${tierNotes[name]}`, { size: 11.5 }).at(X1 + 40, (ya + yb) / 2, "left_center");
    }
    k.leader([CX - 50, SURF - 14], [X0 - 30, SURF - 4], "poly gate", { anchor: "right_center" });
    k.leader([CX - 100, SURF + 6], [X0 - 30, SURF + 24], "n+ source", { anchor: "right_center" });
    k.leader([CX + 20, SURF + 8], [X1 + 40, SURF + 24], "n+ drain", { anchor: "left_center" });
    k.leader([X0 + 100, SURF + 34], [X0 - 30, SURF + 50], "Si substrate", { anchor: "right_center" });
    diag.text("FEOL: transistors", { size: 12, color: "#444444" }).at(CX, SURF + 70, "top_center");
    diag.caption(
      "**Figure 5:** BEOL interconnect stack, one signal path. Schematic cross-section, not to scale; " +
        "barrier and etch-stop liners and the dual-damascene via/line merge are omitted.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
