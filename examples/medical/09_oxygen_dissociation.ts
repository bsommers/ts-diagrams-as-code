/** Oxygen-haemoglobin dissociation curve (medical domain). */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed as ff, pyRepr } from "../../src/py/format.js";
import { pyPow } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [BLUE, RED, GREEN, AMBER] = ["#2F5FA8", "#B03A3A", "#2E6B3F", "#8A5A00"];
const N_HILL = 2.7;
const P50 = 26.8;
const [P_ART, P_VEN] = [100.0, 40.0];

/** Haemoglobin saturation in percent at oxygen partial pressure p (mmHg). */
function sat(p: number, p50 = P50, n = N_HILL): number {
  return (100.0 * pyPow(p, n)) / (pyPow(p50, n) + pyPow(p, n));
}

export function diagram(): Diagram {
  const [sArt, sVen] = [sat(P_ART), sat(P_VEN)];
  return Diagram.run("Oxygen-haemoglobin dissociation curve", { theme: "paper" }, (diag) => {
    const pl = new Plot(diag, { x: [0, 110], y: [0, 100], origin: [110, 430], size: [560, 340] });
    pl.grid({ xstep: 20, ystep: 25 });
    pl.axes({ xlabel: "$P_{\\mathrm{O}_2}$ (mmHg)", ylabel: "Hb saturation (%)", xstep: 20, ystep: 25, throughZero: false, arrows: false });
    pl.function((p) => sat(p), { lo: 0, hi: 110, stroke: BLUE, width: 2.6 });
    pl.function((p) => sat(p, 35.0), { lo: 0, hi: 110, stroke: RED, width: 2.0, dash: "6,3" });
    pl.function((p) => sat(p, 20.0), { lo: 0, hi: 110, stroke: GREEN, width: 2.0, dash: "6,3" });
    pl.hline(50, { stroke: "#8890A8" });
    pl.dot(P50, 50, { radius: 4.0 });
    pl.vline(P50, { stroke: "#8890A8" });
    pl.label(0, 50, "$P_{50}$", { size: 12, anchor: "bottom_left", dx: 8, dy: -4 });
    // Arterial and mixed-venous points.
    for (const [p, s] of [[P_ART, sArt], [P_VEN, sVen]] as const) {
      pl.vline(p, { stroke: AMBER });
      pl.dot(p, s, { radius: 4.2 });
    }
    pl.label(P_ART, sArt, `arterial, ${String(P_ART)} mmHg: ${ff(sArt, 0)} %`, { size: 12, anchor: "top_right", dx: -8, dy: -30 });
    pl.label(P_VEN, sVen, `venous, ${String(P_VEN)} mmHg: ${ff(sVen, 0)} %`, { size: 12, anchor: "left_center", dx: 14, dy: 34 });
    // Unloaded oxygen between the two points.
    pl.line([P_VEN, 12], [P_ART, 12], { stroke: AMBER, width: 1.4 });
    pl.label((P_VEN + P_ART) / 2, 12, `unloaded to tissue: ${ff(sArt - sVen, 0)} % of Hb`, { size: 12, anchor: "bottom_center", dy: -6, color: AMBER });
    pl.legend(
      [
        ["Normal ($P_{50} = 26.8$ mmHg)", BLUE, ""],
        ["Right shift ($P_{50} = 35$): $\\uparrow$ CO$_2$, $\\uparrow$ H$^+$, $\\uparrow$ temp, $\\uparrow$ 2,3-BPG", RED, "6,3"],
        ["Left shift ($P_{50} = 20$): fetal Hb, $\\downarrow$ temp, alkalosis", GREEN, "6,3"],
      ],
      [690, 120],
      { size: 12 },
    );
    diag
      .text(
        `$S = P^{n} / (P_{50}^{\\,n} + P^{n})$, $n = ${pyRepr(N_HILL)}$\n` +
          "A right shift lowers Hb affinity,\n" +
          "so more $\\mathrm{O}_2$ is released at the same $P_{\\mathrm{O}_2}$.",
        { size: 12 },
      )
      .at(690, 230, "top_left");
    diag.caption(
      "**Figure 9:** Oxygen-haemoglobin dissociation curve. The sigmoid shape reflects cooperative binding of four $\\mathrm{O}_2$ molecules;\n" +
        "the steep part lies between venous and tissue $P_{\\mathrm{O}_2}$, so small pressure falls release much oxygen",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
