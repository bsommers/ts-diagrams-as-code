/** Subtractive aluminium versus copper damascene patterning (schematic cross-sections). */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const [ILD, AL, CU, RESIST, BARRIER] = ["#DCE8F4", "#A9B4C4", "#D98B4A", "#E9A15B", "#2B2B2B"];
const W = 190.0;

export function diagram(): Diagram {
  return Diagram.run("Subtractive Al vs copper damascene patterning (schematic cross-sections)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });

    const poly = (ox: number, oy: number, pts: Pt[], fill: string, z = -3): void => {
      diag.polygon(pts.map(([x, y]): Pt => [ox + x, oy + y]), { style: new Style({ fill, stroke: INK, strokeWidth: 1.0 }), z });
    };

    const rect = (ox: number, oy: number, x0: number, y0: number, x1: number, y1: number, fill: string, z = -3): void => {
      poly(ox, oy, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill, z);
    };

    const line = (ox: number, oy: number, pts: Pt[], width = 2.6, color = BARRIER, z = -1): void => {
      diag.polyline(pts.map(([x, y]): Pt => [ox + x, oy + y]), { style: new Style({ fill: "none", stroke: color, strokeWidth: width }), z });
    };

    const linesX: [number, number][] = [[15, 65], [125, 175]];
    // ----------------------------------------------------------------- subtractive
    let oy = 90.0;
    const stepsS = ["1  Deposit Al film", "2  Pattern resist, etch Al", "3  Strip resist, fill gaps", "4  Planarize dielectric"];
    stepsS.forEach((title, i) => {
      const ox = 200 + i * 220;
      rect(ox, oy, 0, 110, W, 150, ILD, -4);
      if (i === 0) {
        rect(ox, oy, 0, 80, W, 110, AL);
      } else {
        if (i === 2 || i === 3) {
          rect(ox, oy, 0, i === 2 ? 60 : 80, W, 110, ILD, -3);
        }
        for (const [a, b] of linesX) {
          rect(ox, oy, a, 80, b, 110, AL, -2);
          if (i === 1) {
            rect(ox, oy, a, 64, b, 80, RESIST, -2);
          }
        }
      }
      diag.text(title, { size: 12.5 }).at(ox + W / 2, oy + 165, "top_center");
    });
    diag.text("**Subtractive**\n(aluminium)\nmetal first, then etch", { size: 13 }).at(30, oy + 90, "left_center");
    // ------------------------------------------------------------------- damascene
    oy = 310.0;
    const stepsD = ["1  Deposit dielectric", "2  Etch trenches", "3  Barrier + Cu plating", "4  CMP: polish flat"];
    const notched: Pt[] = [[0, 80], [15, 80], [15, 110], [65, 110], [65, 80], [125, 80], [125, 110], [175, 110], [175, 80], [W, 80]];
    stepsD.forEach((title, i) => {
      const ox = 200 + i * 220;
      if (i === 0) {
        rect(ox, oy, 0, 80, W, 150, ILD, -4);
      } else if (i === 1 || i === 2) {
        poly(ox, oy, [...notched, [W, 150], [0, 150]], ILD, -4);
      } else {
        rect(ox, oy, 0, 80, W, 150, ILD, -4);
      }
      if (i === 2) {
        poly(ox, oy, [[0, 62], [W, 62], ...[...notched].reverse()], CU, -3);
        line(ox, oy, notched);
      }
      if (i === 3) {
        for (const [a, b] of linesX) {
          rect(ox, oy, a, 80, b, 110, CU, -3);
          line(ox, oy, [[a, 80], [a, 110], [b, 110], [b, 80]]);
        }
      }
      diag.text(title, { size: 12.5 }).at(ox + W / 2, oy + 165, "top_center");
    });
    diag.text("**Damascene**\n(copper)\netch trenches, then fill", { size: 13 }).at(30, oy + 90, "left_center");
    k.leader([200 + 2 * 220 + 30, 310 + 72], [200 + 2 * 220 + 95, 310 + 22], "Cu overburden", { anchor: "center" });

    // legend
    const ly = 310 + 215;
    const items: [string, string][] = [["dielectric (oxide / low-k)", ILD], ["aluminium", AL], ["copper", CU], ["resist", RESIST], ["barrier liner", BARRIER]];
    let x = 200;
    for (const [name, col] of items) {
      rect(0, 0, x, ly, x + 22, ly + 14, col);
      diag.text(name, { size: 11.5 }).at(x + 30, ly + 7, "left_center");
      x += 30 + 7.2 * name.length + 30;
    }
    diag.caption(
      "**Figure 6:** Subtractive aluminium versus copper damascene. Schematic, not to scale; " +
        "real flows add etch-stop layers, a via level and (for Cu) a capping layer.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
