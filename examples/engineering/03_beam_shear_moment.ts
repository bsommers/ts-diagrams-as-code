/** A simply supported beam under a point load, with computed shear-force and bending-moment diagrams. */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const [L, A, P] = [6.0, 2.0, 24.0];
const [RED, BLUE, GREEN, INK] = ["#9C2F2F", "#1F2F57", "#2E6B3F", "#111111"];

function shear(x: number): number {
  const ra = (P * (L - A)) / L;
  return x < A ? ra : ra - P;
}

function moment(x: number): number {
  const ra = (P * (L - A)) / L;
  return x <= A ? ra * x : ra * x - P * (x - A);
}

export function diagram(): Diagram {
  const [ra, rb] = [(P * (L - A)) / L, (P * A) / L];
  const mmax = moment(A);
  const [ox, wd] = [130.0, 520.0];
  const f0 = (v: number): string => pyFormatFixed(v, 0);
  const f1 = (v: number): string => pyFormatFixed(v, 1);
  return Diagram.run("Beam shear and moment", { theme: "paper" }, (diag) => {
    // Free-body sketch of the beam.
    const by = 150.0;
    const sx = (x: number): number => ox + (x / L) * wd;
    diag.polygon([[sx(0), by], [sx(L), by], [sx(L), by + 14], [sx(0), by + 14]], {
      style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.8 }),
      z: 0,
    });
    for (const [xp, kind] of [[0, "pin"], [L, "roller"]] as const) {
      const x = sx(xp);
      diag.polygon([[x, by + 14], [x - 14, by + 36], [x + 14, by + 36]], { style: new Style({ fill: "#EEF0F4", stroke: INK, strokeWidth: 1.4 }), z: 0 });
      if (kind === "roller") {
        diag.polygon([[x - 12, by + 36], [x + 12, by + 36], [x + 12, by + 42], [x - 12, by + 42]], {
          style: new Style({ fill: "#EEF0F4", stroke: INK, strokeWidth: 1.0 }),
          z: 0,
        });
      } else {
        diag.path(`M ${f1(x - 20)} ${f1(by + 36)} h 40`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }) });
      }
    }
    diag.connect([sx(A), by - 70], [sx(A), by], { routing: "direct", width: 2.6, color: RED, head: "stealth" });
    diag.text(`$P = ${String(P)}$ kN`, { size: 14, color: RED }).at(sx(A) + 12, by - 56, "left_center");
    diag.connect([sx(0), by + 90], [sx(0), by + 44], { routing: "direct", width: 2.6, color: BLUE, head: "stealth" });
    diag.connect([sx(L), by + 90], [sx(L), by + 44], { routing: "direct", width: 2.6, color: BLUE, head: "stealth" });
    diag.text(`$R_A = ${f0(ra)}$ kN`, { size: 14, color: BLUE }).at(sx(0) + 12, by + 74, "left_center");
    diag.text(`$R_B = ${f0(rb)}$ kN`, { size: 14, color: BLUE }).at(sx(L) - 12, by + 74, "right_center");
    diag.text(`$a = ${String(A)}$ m`, { size: 12 }).at(sx(A / 2), by - 14, "bottom_center");
    diag.text(`$L = ${String(L)}$ m`, { size: 12 }).at(sx(L / 2), by + 30, "center");

    // Shear diagram.
    const v = new Plot(diag, { x: [0, L], y: [-16, 20], origin: [ox, 540.0], size: [wd, 160.0] });
    v.grid({ xstep: 1, ystep: 10 });
    v.axes({ xlabel: "$x$ (m)", ylabel: "$V$ (kN)", xstep: 1, ystep: 10, size: 11, xlabels: false });
    v.area((x) => (x < A ? shear(x) : 0.0), 0, A, { fill: "#DCE6F2" });
    v.area((x) => (x >= A ? shear(x) : 0.0), A, L, { fill: "#F2DADA" });
    v.polyline([[0, 0], [0, ra], [A, ra], [A, ra - P], [L, ra - P], [L, 0]] as Pt[], { stroke: BLUE, width: 2.2 });
    v.label(A / 2, ra, `$+${f0(ra)}$`, { dy: -10, anchor: "bottom_center", size: 12, color: BLUE });
    v.label((A + L) / 2, ra - P, `$-${f0(rb)}$`, { dy: 14, anchor: "top_center", size: 12, color: BLUE });

    // Moment diagram.
    const m = new Plot(diag, { x: [0, L], y: [0, 40], origin: [ox, 790.0], size: [wd, 150.0] });
    m.grid({ xstep: 1, ystep: 10 });
    m.axes({ xlabel: "$x$ (m)", ylabel: "$M$ (kN$\\cdot$m)", xstep: 1, ystep: 10, size: 11 });
    m.area(moment, 0, L, { fill: "#E3EDE3" });
    m.polyline([[0, 0], [A, mmax], [L, 0]] as Pt[], { stroke: GREEN, width: 2.2 });
    m.dot(A, mmax, { radius: 3.5, label: `$M_{max} = R_A a = ${f0(mmax)}$ kN$\\cdot$m`, dx: 10, dy: -4, anchor: "bottom_left", size: 13 });
    m.vline(A, { stroke: "#8A8A8A", dash: "3,3" });
    diag
      .text(
        "$V = R_A$ for $x < a$, $V = R_A - P$ for $x > a$;  $M = R_A x$ for $x \\leq a$, " +
          "$M = R_A x - P(x - a)$ for $x > a$.",
        { size: 12 },
      )
      .at(ox, 850, "left_center");
    diag.caption("**Figure 3:** Simply supported beam under a point load, with computed shear-force and bending-moment diagrams", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
