/** One lithography and etch pass in six schematic cross-section panels. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const [SI, FILM, RESIST, EXPOSED] = ["#C9CED6", "#8FB8DE", "#E9A15B", "#F6D4A8"];
const [CHROME, GLASS, UV] = ["#333333", "#E7F0F7", "#7A3FBF"];
const [W, PITCH_X, PITCH_Y] = [250.0, 300.0, 250.0];
const [OPEN0, OPEN1] = [105.0, 145.0]; // printed opening, panel-local x

export function diagram(): Diagram {
  return Diagram.run("Photolithography and pattern transfer (schematic cross-sections, not to scale)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);

    const rect = (ox: number, oy: number, x0: number, y0: number, x1: number, y1: number, fill: string, hatch = false): void => {
      const pts: Pt[] = [[ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1]];
      diag.polygon(pts, { style: new Style({ fill, stroke: INK, strokeWidth: 1.0 }), z: -3 });
      if (hatch) k.hatch(pts, { angle: 45, gap: 5, width: 0.6 });
    };

    const label = (text: string, ox: number, oy: number, size = 13): void => {
      diag.text(text, { size }).at(ox + W / 2, oy, "top_center");
    };

    const panels: [string, string][] = [
      ["1  Film on silicon", "film deposited (oxide, poly or metal)"],
      ["2  Spin-coat resist", "photoresist, then soft bake"],
      ["3  Expose", "UV through the mask; exposed resist (hatched)"],
      ["4  Develop", "exposed resist dissolves (positive tone)"],
      ["5  Etch", "film removed where resist is open"],
      ["6  Strip resist", "patterned film remains"],
    ];
    panels.forEach(([title, note], i) => {
      const ox = 50 + (i % 3) * PITCH_X;
      const oy = 60 + Math.floor(i / 3) * PITCH_Y;
      label(title, ox, oy + 158);
      diag.text(note, { size: 10.5, color: "#444444" }).at(ox + W / 2, oy + 180, "top_center");
      rect(ox, oy, 0, 120, W, 150, SI); // silicon substrate
      if (i === 0 || i === 1 || i === 2 || i === 3) {
        rect(ox, oy, 0, 100, W, 120, FILM); // unetched film
      }
      if (i === 4 || i === 5) {
        rect(ox, oy, 0, 100, OPEN0, 120, FILM);
        rect(ox, oy, OPEN1, 100, W, 120, FILM);
      }
      if (i === 1) {
        rect(ox, oy, 0, 70, W, 100, RESIST);
      }
      if (i === 2) {
        rect(ox, oy, 0, 70, OPEN0, 100, RESIST);
        rect(ox, oy, OPEN0, 70, OPEN1, 100, EXPOSED, true);
        rect(ox, oy, OPEN1, 70, W, 100, RESIST);
        // mask: glass plate with chrome absorber either side of the opening
        rect(ox, oy, 0, 22, W, 32, GLASS);
        rect(ox, oy, 0, 32, OPEN0, 37, CHROME);
        rect(ox, oy, OPEN1, 32, W, 37, CHROME);
        for (const x of [OPEN0 + 8, (OPEN0 + OPEN1) / 2, OPEN1 - 8]) {
          diag.connect([ox + x, oy - 4], [ox + x, oy + 66], { routing: "direct", width: 1.8, head: "stealth", color: UV });
        }
        diag.text("UV", { size: 11, color: UV }).at(ox + OPEN1 + 14, oy + 2, "left_center");
        diag.text("mask", { size: 11 }).at(ox + 6, oy + 14, "bottom_left");
      }
      if (i === 3 || i === 4) {
        rect(ox, oy, 0, 70, OPEN0, 100, RESIST);
        rect(ox, oy, OPEN1, 70, W, 100, RESIST);
      }
    });
    // legend
    const ly = 60 + 2 * PITCH_Y - 20;
    const items: [string, string, boolean][] = [
      ["silicon", SI, false], ["film", FILM, false], ["photoresist", RESIST, false],
      ["exposed resist", EXPOSED, true], ["mask glass", GLASS, false], ["chrome", CHROME, false],
    ];
    items.forEach(([name, col, hat], j) => {
      const x = 70 + j * 140;
      rect(0, 0, x, ly, x + 22, ly + 14, col, hat);
      diag.text(name, { size: 11.5 }).at(x + 30, ly + 7, "left_center");
    });
    diag.caption(
      "**Figure 2:** One lithography and etch pass in cross-section. Layer thicknesses are exaggerated; " +
        "the opening is shown at wafer scale (a real mask is 4x).",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
