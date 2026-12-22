/** Titration setup (chemistry domain): a 50 mL burette delivering titrant into a stirred flask, with the main dimensions. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyFormatFixed as ff, pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const MM = 0.62; // px per mm
const [INK, STEEL, GLASS] = ["#1F2F57", "#555555", "#FFFFFF"];
const [TITRANT, ANALYTE] = ["#E6EEF8", "#F6D3DC"];
const BX = 330.0; // burette axis
const Y0 = 110.0; // the 0 mL mark
const PER_ML = 10.0 * MM; // 10 mm of scale per mL
const READING = 25.0; // mL

const yMl = (v: number): number => Y0 + v * PER_ML;
const r = pyRepr;

export function diagram(): Diagram {
  return Diagram.run("Titration setup", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { ink: INK, size: 12 });
    const solid = (w: number, c = INK, fill = "none"): Style => new Style({ fill, stroke: c, strokeWidth: w });
    const bench = yMl(50) + 182;

    // Bench, stand, clamp.
    diag.polyline([[10, bench], [500, bench]], { style: solid(2.4) });
    diag.polyline([[40, 70], [40, bench]], { style: solid(7, STEEL) });
    diag.polyline([[40, 70], [40, bench]], { style: solid(4.4, "#D0D0D0") });
    diag.polygon([[14, bench], [110, bench], [110, bench - 9], [14, bench - 9]], { style: solid(1.4, INK, "#D0D0D0") });
    diag.polyline([[40, 140], [BX - 10, 140]], { style: solid(5, STEEL) });
    diag.polygon([[BX - 12, 128], [BX + 12, 128], [BX + 12, 152], [BX - 12, 152]], { style: solid(1.6, STEEL, "#D9D9D9"), z: 3 });

    // Burette: liquid below the meniscus, then the tube, scale and numbers.
    const stopY = yMl(50) + 12;
    diag.polygon([[BX - 8, yMl(READING)], [BX + 8, yMl(READING)], [BX + 8, stopY], [BX - 8, stopY]], { style: solid(0, TITRANT, TITRANT), z: 0 });
    diag.polyline([[BX - 8, 96], [BX - 8, stopY]], { style: solid(1.8), z: 2 });
    diag.polyline([[BX + 8, 96], [BX + 8, stopY]], { style: solid(1.8), z: 2 });
    const ticks: string[] = [];
    for (let i = 0; i < 51; i++) {
      const y = yMl(i);
      const length = i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 3;
      ticks.push(`M ${ff(BX + 8 - length, 2)} ${ff(y, 2)} h ${length}`);
    }
    diag.path(ticks.join(" "), { style: solid(0.8), z: 2 });
    for (let v = 0; v < 51; v += 10) {
      diag.text(String(v), { size: 11 }).at(BX - 13, yMl(v), "right_center");
    }
    diag.polyline([[BX - 8, yMl(READING)], [BX + 8, yMl(READING)]], { style: solid(1.6, "#9C2F2F"), z: 3 });

    // Stopcock, tip and a hanging drop.
    diag.polygon([[BX - 22, stopY + 2], [BX + 22, stopY + 2], [BX + 22, stopY + 8], [BX - 22, stopY + 8]], { style: solid(1.4, STEEL, "#BDBDBD"), z: 3 });
    diag.polygon([[BX - 4, stopY + 8], [BX + 4, stopY + 8], [BX + 1.5, stopY + 62], [BX - 1.5, stopY + 62]], { style: solid(1.4), z: 2 });
    const tipY = stopY + 62;

    // Erlenmeyer flask: neck top, shoulder, base; liquid and stir bar.
    const neckTop = tipY - 12;
    const shoulder = neckTop + 22;
    const base = neckTop + 145 * MM;
    const lx = BX - 11 - (22 * (535 - shoulder)) / (base - shoulder);
    const rx = 2 * BX - lx;
    diag.polygon([[lx, 535], [rx, 535], [BX + 33, base], [BX - 33, base]], { style: solid(0, ANALYTE, ANALYTE), z: 0 });
    diag.path(
      `M ${r(BX - 11)} ${r(neckTop)} L ${r(BX - 11)} ${r(shoulder)} L ${r(BX - 33)} ${r(base)} L ${r(BX + 33)} ${r(base)} ` +
        `L ${r(BX + 11)} ${r(shoulder)} L ${r(BX + 11)} ${r(neckTop)}`,
      { style: solid(2.0), z: 2 },
    );
    diag.polygon([[BX - 9, base - 7], [BX + 9, base - 7], [BX + 9, base - 1], [BX - 9, base - 1]], { style: solid(1.2, INK, GLASS), z: 3 });

    // Magnetic stirrer.
    diag.polygon([[BX - 60, base], [BX + 60, base], [BX + 60, bench], [BX - 60, bench]], { style: solid(1.8, INK, "#BDBDBD"), z: 1 });
    diag.polygon([[BX + 38, base + 11], [BX + 48, base + 11], [BX + 48, base + 21], [BX + 38, base + 21]], { style: solid(1.2, INK, "#E6E6E6"), z: 2 });

    // Dimension leaders (to scale).
    k.dimension([BX + 8, yMl(0)], [BX + 8, yMl(50)], "$500$ mm  (0 to 50 mL)", { offset: 52, side: -1 });
    k.dimension([BX + 33, neckTop], [BX + 33, base], "$145$ mm", { offset: 36, side: -1 });

    // Labels.
    k.leader([BX - 8, yMl(READING)], [230, yMl(READING)], `reading ${ff(READING, 2)} mL\n(bottom of meniscus,\nat eye level)`, { anchor: "right_center" });
    k.leader([BX + 18, stopY + 5], [BX + 85, stopY + 12], "stopcock", { anchor: "left_center" });
    k.leader([BX - 1, tipY - 8], [232, tipY - 30], "tip 19 mm inside\nthe neck", { anchor: "right_center" });
    k.leader([BX - 24, 545], [215, 520], "250 mL flask:\n25.00 mL HCl\n+ indicator", { anchor: "right_center" });
    k.leader([BX - 5, base - 4], [225, base + 22], "stir bar", { anchor: "right_center" });
    k.leader([BX + 40, base + 16], [BX + 85, base + 24], "magnetic stirrer", { anchor: "left_center" });

    const x0 = 570;
    diag
      .text(
        "**Procedure**\n" +
          "1  Rinse the burette with titrant, fill it, and run\n" +
          "    some through the tip to clear air bubbles.\n" +
          "2  Record the initial reading to 0.01 mL.\n" +
          "3  Pipette 25.00 mL of acid into the flask, add\n" +
          "    two drops of phenolphthalein, start the stirrer.\n" +
          "4  Add titrant quickly at first, then dropwise as the\n" +
          "    colour begins to linger; stop at the first\n" +
          "    faint pink that lasts 30 seconds.\n" +
          "5  Record the final reading; the titre is the\n" +
          "    difference between the two readings.",
        { size: 13 },
      )
      .at(x0, 110, "top_left");
    diag
      .text(
        "**Result for this run**\n" +
          "initial 0.00 mL, final 25.00 mL, titre 25.00 mL\n" +
          "$n(\\ce{NaOH}) = 0.100 \\times 0.02500 = 2.50 \\times 10^{-3}$ mol\n" +
          "$\\ce{HCl + NaOH -> NaCl + H2O}$ is 1 : 1, so\n" +
          "$c(\\ce{HCl}) = 2.50 \\times 10^{-3} / 0.02500 = 0.100$ M",
        { size: 13 },
      )
      .at(x0, 365, "top_left");
    diag.text("Lengths are drawn to scale (1 mm = 0.62 px); tube widths are enlarged.", { size: 12, color: "#555555" }).at(x0, 500, "top_left");
    diag.caption("**Figure 8:** Titration apparatus: a 50 mL burette delivering titrant into a stirred flask, with the main dimensions", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
