/**
 * Front-end wafer fab process loop, with a cross-section under each patterning step.
 *
 * One mask layer of a CMOS front end is drawn as six steps along the top: film
 * deposition, resist coat, exposure, develop, etch and resist strip. Under each
 * step a cross-section shows the wafer at that point. The return path along the
 * bottom passes through the modules a wafer visits between patterning steps and
 * re-enters deposition for the next mask layer: the re-entrant flow that makes
 * a wafer fab unlike a straight assembly line.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [X0, Y0] = [60.0, 90.0]; // top-left of the first step box
const [W, H, GAP] = [140.0, 52.0, 30.0]; // step box size and the gap between steps
const XS_TOP = Y0 + H + 26; // top of the cross-sections
const [SUB, FILM, RESIST] = [18.0, 12.0, 14.0]; // layer thicknesses in the cross-sections
const BLOCK = new Style({ fill: "#ECECEF", fontSize: 12 });
const SUBSTRATE = new Style({ fill: "#B8B8C0", strokeWidth: 0.8 });
const OXIDE = new Style({ fill: "#9DB8DA", strokeWidth: 0.8 });
const PHOTORESIST = new Style({ fill: "#E7B36A", strokeWidth: 0.8 });
const EXPOSED = new Style({ fill: "#F6E2BF", strokeWidth: 0.8, dash: "2,2" });
const MASK = new Style({ fill: "#333333", stroke: "#333333" });
const LIGHT = new Style({ fill: "none", stroke: "#7A4FA0", strokeWidth: 1.0 });

const STEPS: [string, string][] = [
  ["**1 Deposit film**", "CVD, ALD or oxidation"],
  ["**2 Coat resist**", "track: spin, soft bake"],
  ["**3 Expose**", "scanner: DUV / EUV"],
  ["**4 Develop**", "track: PEB, develop"],
  ["**5 Etch**", "plasma RIE"],
  ["**6 Strip resist**", "O$_2$ plasma ash"],
];
const RETURN: [string, string][] = [
  ["**Wet clean**", "particle / metal removal"],
  ["**Metrology & inspection**", "CD, overlay, defects"],
  ["**Ion implant + anneal**", "doping layers only"],
  ["**CMP**", "planarise before next film"],
];

function stepX(i: number): number {
  return X0 + i * (W + GAP);
}

export function diagram(): Diagram {
  return Diagram.run("Front-End Wafer Fab Re-entrant Process Loop", { theme: "paper" }, (diag) => {
    const steps = STEPS.map(([title, sub], i) => diag.shape(`${title}\n${sub}`, { width: W, height: H, style: BLOCK }).at(stepX(i), Y0));
    for (let i = 0; i < steps.length - 1; i++) diag.edge({ width: 1.2 }).connect(steps[i], steps[i + 1]);

    // Cross-sections: which layers each step leaves on the wafer.
    const base = XS_TOP + 26 + RESIST + FILM + SUB; // bottom of every cross-section
    const [ySub, yFilm, yRes] = [base - SUB, base - SUB - FILM, base - SUB - FILM - RESIST];
    const [openL, openR] = [0.38, 0.62]; // the patterned opening, as fractions of the width

    const rect = (x: number, y: number, w: number, h: number, style: Style): void => {
      diag.polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { style });
    };

    const split = (x: number, y: number, h: number, style: Style): void => {
      rect(x, y, W * openL, h, style);
      rect(x + W * openR, y, W * (1 - openR), h, style);
    };

    for (let i = 0; i < STEPS.length; i++) {
      const x = stepX(i);
      rect(x, ySub, W, SUB, SUBSTRATE);
      if (i <= 3) rect(x, yFilm, W, FILM, OXIDE);
      else split(x, yFilm, FILM, OXIDE);
      if (i === 1 || i === 2) rect(x, yRes, W, RESIST, PHOTORESIST);
      if (i === 2) {
        rect(x + W * openL, yRes, W * (openR - openL), RESIST, EXPOSED);
        // Reticle above the wafer and light through its clear window.
        split(x, XS_TOP, 5, MASK);
        for (const f of [0.44, 0.5, 0.56]) {
          const lx = x + W * f;
          diag.polyline([[lx, XS_TOP - 10], [lx, yRes - 3]], { style: LIGHT });
        }
      }
      if (i === 3 || i === 4) split(x, yRes, RESIST, PHOTORESIST);
    }

    // Return path: right to left under the cross-sections, back into step 1.
    const yRet = base + 58;
    const ret = RETURN.map(([title, sub], k) => {
      const x = stepX(5) - ((k * (W + GAP) * 5) / 3) + 0;
      return diag.shape(`${title}\n${sub}`, { width: W + 20, height: H, style: BLOCK }).at(x - 10, yRet);
    });
    const right = stepX(5) + W + 36;
    const left = X0 - 30;
    diag.connect(steps[steps.length - 1]!.anchor("right", 0.5), ret[0]!.anchor("right", 0.5), {
      via: [[right, Y0 + H / 2], [right, yRet + H / 2]],
      width: 1.2,
    });
    for (let i = 0; i < ret.length - 1; i++) {
      diag.edge({ width: 1.2 }).connect(ret[i]!.anchor("left", 0.5), ret[i + 1]!.anchor("right", 0.5));
    }
    diag.connect(ret[ret.length - 1]!.anchor("left", 0.5), steps[0]!.anchor("left", 0.5), {
      via: [[left, yRet + H / 2], [left, Y0 + H / 2]],
      width: 1.2,
      style: "dashed",
    });
    diag.text("next mask layer", { size: 11, italic: true }).at(left - 6, (Y0 + yRet + H) / 2, "right_center");

    // Legend for the cross-section fills.
    const ly = yRet + H + 34;
    const legend: [string, Style][] = [
      ["silicon substrate", SUBSTRATE],
      ["film (SiO$_2$ / Si$_3$N$_4$)", OXIDE],
      ["photoresist", PHOTORESIST],
      ["exposed resist", EXPOSED],
      ["reticle chrome", MASK],
    ];
    legend.forEach(([name, style], k) => {
      const lx = X0 + k * 200;
      rect(lx, ly, 22, 12, style);
      diag.text(name, { size: 11 }).at(lx + 30, ly + 6, "left_center");
    });

    diag.caption(
      "**Figure 1:** One patterning layer of a wafer fab. The loop repeats for every mask level, " +
        "several dozen times for an advanced logic device",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
