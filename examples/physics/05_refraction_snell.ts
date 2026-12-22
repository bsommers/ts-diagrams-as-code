/**
 * Refraction at a plane interface, air to glass and glass to air.
 *
 * Snell's law n1 sin(theta1) = n2 sin(theta2) fixes the refracted ray; the partial reflection
 * (dashed) leaves at the incident angle. Entering glass the ray bends towards the normal and
 * leaving it bends away, so the second case can be totally reflected past the critical angle.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyCos, pyDegrees, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyG } from "./_fmt.js";

type Pt = [number, number];

const INK = "#111111";
const [INCIDENT, REFLECTED, REFRACTED] = ["#1F2F57", "#8A8F9C", "#9C2F2F"];
const [N_AIR, N_GLASS] = [1.0, 1.5];
const [HALF, DEPTH, RAY] = [220.0, 190.0, 170.0];
const FINE = new Style({ fill: "none", stroke: "#222222", strokeWidth: 0.9 });
const f2 = (x: number): string => pyFormatFixed(x, 2);

/** The refraction angle in radians, or null past the critical angle. */
function snell(n1: number, n2: number, theta1: number): number | null {
  const s = (n1 * pySin(theta1)) / n2;
  return Math.abs(s) <= 1 ? Math.asin(s) : null;
}

function panel(diag: Diagram, cx: number, cy: number, n1: number, n2: number, theta1Deg: number, names: [string, string], tag: string): void {
  const th1 = pyRadians(theta1Deg);
  const th2 = snell(n1, n2, th1);
  if (th2 === null) throw new Error("AssertionError");
  // Shade the denser medium.
  const lowerDense = n2 > n1;
  const [y0, y1] = lowerDense ? [cy, cy + DEPTH] : [cy - DEPTH, cy];
  diag.polygon([[cx - HALF, y0], [cx + HALF, y0], [cx + HALF, y1], [cx - HALF, y1]], {
    style: new Style({ fill: "#E4EBF5", stroke: "none" }), z: -2,
  });
  diag.polygon([[cx - HALF, cy - DEPTH], [cx + HALF, cy - DEPTH], [cx + HALF, cy + DEPTH], [cx - HALF, cy + DEPTH]], {
    style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }), z: -1,
  });
  diag.polyline([[cx - HALF, cy], [cx + HALF, cy]], { style: new Style({ stroke: INK, strokeWidth: 1.6 }) });
  diag.polyline([[cx, cy - DEPTH + 10], [cx, cy + DEPTH - 10]], {
    style: new Style({ stroke: "#555555", strokeWidth: 0.9, dash: "5,4" }), obstacle: false,
  });
  diag.text("normal", { size: 11, color: "#555555" }).at(cx + 5, cy - DEPTH + 12, "top_left");

  const inc: Pt = [cx - RAY * pySin(th1), cy - RAY * pyCos(th1)];
  const ref: Pt = [cx + RAY * 0.85 * pySin(th1), cy - RAY * 0.85 * pyCos(th1)];
  const rfr: Pt = [cx + RAY * pySin(th2), cy + RAY * pyCos(th2)];
  diag.connect(inc, [cx, cy], { routing: "direct", width: 2.0, color: INCIDENT, head: "stealth" });
  diag.connect([cx, cy], ref, { routing: "direct", width: 1.3, color: REFLECTED, head: "stealth", style: "dashed" });
  diag.connect([cx, cy], rfr, { routing: "direct", width: 2.0, color: REFRACTED, head: "stealth" });

  /** An arc from the normal through `ang` on one side, with a label just outside it. */
  const arc = (r: number, ang: number, up: boolean, side: number, label: string, color: string, size = 14): void => {
    const ny = up ? -1 : 1;
    const sx = side;
    const p0: Pt = [cx, cy + ny * r];
    const p1: Pt = [cx + sx * r * pySin(ang), cy + ny * r * pyCos(ang)];
    const sweep = sx * ny < 0 ? 1 : 0;
    diag.path(`M ${f2(p0[0])} ${f2(p0[1])} A ${r} ${r} 0 0 ${sweep} ${f2(p1[0])} ${f2(p1[1])}`, {
      style: new Style({ fill: "none", stroke: color, strokeWidth: 1.1 }),
    });
    const mid = ang / 2;
    diag.text(label, { size, color }).at(cx + sx * (r + 20) * pySin(mid), cy + ny * (r + 20) * pyCos(mid), "center");
  };

  arc(62, th1, true, -1, "$\\theta_1$", INCIDENT);
  arc(88, th1, true, 1, "$\\theta_1$", "#555555");
  arc(62, th2, false, 1, "$\\theta_2$", REFRACTED);

  const [topName, bottomName] = names;
  diag.text(`${topName}\n$n_1 = ${f2(n1)}$`, { size: 13 }).at(cx - HALF + 12, cy - DEPTH + 34, "top_left");
  diag.text(`${bottomName}\n$n_2 = ${f2(n2)}$`, { size: 13 }).at(cx - HALF + 12, cy + DEPTH - 12, "bottom_left");
  diag.text(tag, { size: 14 }).at(cx - HALF, cy - DEPTH - 8, "bottom_left");
  diag
    .text(
      `$n_1 \\sin\\theta_1 = n_2 \\sin\\theta_2$\n` +
        `$${f2(n1)} \\sin ${pyG(theta1Deg)}^\\circ = ${f2(n2)} \\sin ${pyFormatFixed(pyDegrees(th2), 1)}^\\circ$`,
      { size: 13, align: "center" },
    )
    .at(cx, cy + DEPTH + 16, "top_center");
}

export function diagram(): Diagram {
  const crit = pyDegrees(Math.asin(N_AIR / N_GLASS));
  return Diagram.run("Refraction at an interface", { theme: "paper" }, (diag) => {
    panel(diag, 250, 250, N_AIR, N_GLASS, 50.0, ["air", "glass"], "**(a)** air to glass: bends towards the normal");
    panel(diag, 250 + 2 * HALF + 70, 250, N_GLASS, N_AIR, 35.0, ["glass", "air"], "**(b)** glass to air: bends away from the normal");
    diag
      .text(
        `Critical angle for glass to air: $\\theta_c$ = arcsin($n_2 / n_1$) = $${pyFormatFixed(crit, 1)}^\\circ$; beyond it the ray is totally reflected.`,
        { size: 12, font: "serif", italic: true },
      )
      .at(250 + HALF + 35, 250 + DEPTH + 80, "top_center");
    diag.caption("**Figure 5:** Refraction and partial reflection at a plane interface, with angles from Snell's law", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
