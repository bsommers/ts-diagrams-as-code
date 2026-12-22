/** Michaelis-Menten and Lineweaver-Burk plots (medical domain). */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [BLUE, RED, GREEN, AMBER] = ["#2F5FA8", "#B03A3A", "#2E6B3F", "#8A5A00"];
const [VMAX, KM] = [100.0, 2.0];
const ALPHA = 2.0;

function mm(s: number, vmax = VMAX, km = KM): number {
  return (vmax * s) / (km + s);
}

export function diagram(): Diagram {
  return Diagram.run("Michaelis-Menten and Lineweaver-Burk plots", { theme: "paper" }, (diag) => {
    const a = new Plot(diag, { x: [0, 20], y: [0, 110], origin: [100, 420], size: [430, 300] });
    a.grid({ xstep: 5, ystep: 25 });
    a.axes({ xlabel: "[S] (mM)", ylabel: "Rate $v$ ($\\mu$mol/min)", xstep: 5, ystep: 25, throughZero: false, arrows: false });
    a.hline(VMAX, { stroke: AMBER });
    a.hline(VMAX / 2, { stroke: "#8890A8" });
    a.vline(KM, { stroke: "#8890A8" });
    a.function((s) => mm(s), { stroke: BLUE, width: 2.6 });
    a.function((s) => mm(s, VMAX, ALPHA * KM), { stroke: RED, width: 2.0, dash: "6,3" });
    a.function((s) => mm(s, VMAX / 2, KM), { stroke: GREEN, width: 2.0, dash: "6,3" });
    a.dot(KM, VMAX / 2, { radius: 4.0 });
    a.label(20, VMAX, "$V_{\\max}$", { size: 13, anchor: "bottom_right", dy: -4, color: AMBER });
    a.label(KM, 0, "$K_m$", { size: 13, anchor: "bottom_left", dx: 5, dy: -4 });
    a.label(20, VMAX / 2, "$V_{\\max}/2$", { size: 12, anchor: "bottom_right", dy: -4 });
    a.legend(
      [
        ["No inhibitor", BLUE, ""],
        ["Competitive ($K_m^{\\mathrm{app}} = 4$ mM)", RED, "6,3"],
        ["Non-competitive ($V_{\\max}/2$)", GREEN, "6,3"],
      ],
      [250, 330],
      { size: 12 },
    );

    // Double-reciprocal plot: x = 1/[S] (per mM), y = 1/v (min/umol).
    const b = new Plot(diag, { x: [-0.6, 2.0], y: [0, 0.06], origin: [640, 420], size: [430, 300] });
    b.grid({ xstep: 0.5, ystep: 0.02 });
    b.axes({
      xlabel: "$1/[S]$ (mM$^{-1}$)", ylabel: "$1/v$ (min/$\\mu$mol)", xstep: 0.5, ystep: 0.02, throughZero: true, arrows: false,
      xtickLabels: new Map([[0.5, "0.5"], [1.0, "1.0"], [1.5, "1.5"], [2.0, "2.0"]]),
    });
    const lines: [string, string, number, number][] = [[BLUE, "", VMAX, KM], [RED, "6,3", VMAX, ALPHA * KM], [GREEN, "6,3", VMAX / 2, KM]];
    for (const [colour, dash, vmax, km] of lines) {
      const [slope, icpt] = [km / vmax, 1.0 / vmax];
      b.function((x) => slope * x + icpt, { lo: -0.6, hi: 2.0, stroke: colour, width: !dash ? 2.4 : 2.0, dash });
    }
    b.dot(-1 / KM, 0, { radius: 4.0 });
    b.label(-1 / KM, 0, "$-1/K_m = -0.5$", { size: 12, anchor: "top_left", dx: -16, dy: 24 });
    b.dot(0, 1 / VMAX, { radius: 4.0 });
    b.label(0, 1 / VMAX, "$1/V_{\\max} = 0.01$", { size: 12, anchor: "left_center", dx: 10, dy: 10 });
    b.label(0.95, 0.0125 * 0.95 + 0.01, "slope $K_m/V_{\\max}$", { size: 12, anchor: "top_left", dx: 8, dy: 20, color: BLUE });
    diag
      .text(
        "$v = V_{\\max}[S] / (K_m + [S])$\n" +
          "$1/v = (K_m/V_{\\max})(1/[S]) + 1/V_{\\max}$\n" +
          "Competitive inhibitor: same $y$-intercept,\n" +
          "steeper line. Non-competitive: higher\n" +
          "$y$-intercept, same $x$-intercept.",
        { size: 12 },
      )
      .at(100, 470, "top_left");
    diag.caption(
      "**Figure 10:** Michaelis-Menten saturation curve (left) and its Lineweaver-Burk transform (right). The double-reciprocal\n" +
        "plot linearises the data: the $y$-intercept gives $1/V_{\\max}$ and the $x$-intercept gives $-1/K_m$",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
