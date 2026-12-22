/**
 * Electric field lines of a dipole, traced by integrating the field of two point charges.
 *
 * The field E = sum of q r / |r|^3 is followed with fourth-order Runge-Kutta steps of fixed
 * length along the unit field direction, starting from 24 points equally spaced in angle on a
 * small circle around the positive charge. A line stops when it nears the negative charge or
 * leaves the window.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyMin } from "../../src/py/format.js";
import { pyCos, pyHypot, pyPow, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyRepr } from "../../src/py/format.js";

type Pt = [number, number];

const HALF_D = 1.0;
const CHARGES: [Pt, number][] = [[[-HALF_D, 0.0], +1.0], [[HALF_D, 0.0], -1.0]];
const [XR, YR] = [4.4, 3.0];
const LINES = 24;
const [STEP, START_R, CAPTURE_R] = [0.02, 0.16, 0.14];
const [RED, BLUE, INK] = ["#9C2F2F", "#1F2F57", "#111111"];

function field(x: number, y: number): Pt {
  let ex = 0.0;
  let ey = 0.0;
  for (const [[cx, cy], q] of CHARGES) {
    const [dx, dy] = [x - cx, y - cy];
    const r3 = pyPow(dx * dx + dy * dy, 1.5);
    ex += (q * dx) / r3;
    ey += (q * dy) / r3;
  }
  return [ex, ey];
}

function direction(x: number, y: number): Pt {
  const [ex, ey] = field(x, y);
  const n = pyHypot(ex, ey);
  return [ex / n, ey / n];
}

/** Follow the field from `start` until a charge captures the line or it leaves the window. */
function trace(start: Pt, maxSteps = 4000): Pt[] {
  let [x, y] = start;
  const pts: Pt[] = [[x, y]];
  const [[nx, ny]] = CHARGES[1]!;
  for (let i = 0; i < maxSteps; i++) {
    const k1 = direction(x, y);
    const k2 = direction(x + (STEP / 2) * k1[0], y + (STEP / 2) * k1[1]);
    const k3 = direction(x + (STEP / 2) * k2[0], y + (STEP / 2) * k2[1]);
    const k4 = direction(x + STEP * k3[0], y + STEP * k3[1]);
    x += (STEP / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (STEP / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    pts.push([x, y]);
    if (pyHypot(x - nx, y - ny) < CAPTURE_R || Math.abs(x) > XR || Math.abs(y) > YR) break;
  }
  return pts;
}

/** Cut a traced line at the window edge (linear interpolation on the last step). */
function clip(pts: Pt[]): Pt[] {
  const out: Pt[] = [pts[0]!];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i]!, pts[i + 1]!];
    if (Math.abs(b[0]) <= XR && Math.abs(b[1]) <= YR) {
      out.push(b);
      continue;
    }
    let t = 1.0;
    const lims: [number, number, number][] = [[XR, a[0], b[0]], [YR, a[1], b[1]]];
    for (const [lim, p, q] of lims) {
      if (Math.abs(q) > lim) t = pyMin(t, ((q < 0 || Object.is(q, -0) ? -lim : lim) - p) / (q - p));
    }
    out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    break;
  }
  return out;
}

export function diagram(): Diagram {
  const [[pxx]] = CHARGES[0]!;
  return Diagram.run("Electric field lines of a dipole", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [-XR, XR], y: [-YR, YR], origin: [60, 70 + 2 * YR * 80], size: [2 * XR * 80, 2 * YR * 80] });
    p.frame();
    let endsOnNeg = 0;
    for (let k = 0; k < LINES; k++) {
      const a = (2 * Math.PI * (k + 0.5)) / LINES;
      const line = clip(trace([pxx + START_R * pyCos(a), START_R * pySin(a)]));
      const last = line[line.length - 1]!;
      if (pyHypot(last[0] - HALF_D, last[1]) < 2 * CAPTURE_R) endsOnNeg += 1;
      const pix = line.map((q) => p.px(q[0], q[1]));
      diag.polyline(pix, { style: new Style({ stroke: INK, strokeWidth: 1.3 }) });
      // An arrowhead about a third of the way along, pointing downstream.
      const i = Math.max(2, Math.floor(pix.length / 3));
      diag.connect(pix[i - 1]!, pix[i]!, { routing: "direct", width: 1.3, head: "stealth", arrowSize: 0.9, color: INK });
    }

    // Charges and the dipole moment.
    for (const [[cx, cy], q] of CHARGES) {
      const c = p.px(cx, cy);
      const r = 13.0;
      const color = q > 0 ? RED : BLUE;
      const R = pyRepr(r);
      diag.path(
        `M ${pyRepr(c[0] - r)} ${pyRepr(c[1])} A ${R} ${R} 0 1 0 ${pyRepr(c[0] + r)} ${pyRepr(c[1])} A ${R} ${R} 0 1 0 ${pyRepr(c[0] - r)} ${pyRepr(c[1])} Z`,
        { style: new Style({ fill: "#FFFFFF", stroke: color, strokeWidth: 2.0 }), z: 2 },
      );
      const sign = `M ${pyRepr(c[0] - 6)} ${pyRepr(c[1])} h 12` + (q > 0 ? ` M ${pyRepr(c[0])} ${pyRepr(c[1] - 6)} v 12` : "");
      diag.path(sign, { style: new Style({ fill: "none", stroke: color, strokeWidth: 2.0 }), z: 3 });
    }

    const [a, b] = [p.px(2.2, -1.9), p.px(0.8, -1.9)];
    diag.connect(a, b, { routing: "direct", width: 2.0, color: "#2E6B3F", head: "stealth" });
    diag.text("$\\mathbf{p}$ points from $-q$ to $+q$", { size: 12, color: "#2E6B3F" }).at((a[0] + b[0]) / 2, a[1] + 8, "top_center");
    const tr = p.px(XR - 0.15, YR - 0.15);
    diag.text("$+q$ at $x = -d/2$ (red),  $-q$ at $x = +d/2$ (blue)", { size: 12 }).at(tr[0], tr[1], "top_right");
    const bm = p.px(0, -YR);
    diag
      .text(
        `${LINES} lines, equally spaced in angle at the positive charge; ${endsOnNeg} end on the negative charge ` +
          `inside the window and ${LINES - endsOnNeg} leave it (they too return to $-q$, far away).`,
        { size: 12, font: "serif", italic: true },
      )
      .at(bm[0], bm[1] + 14, "top_center");
    diag.caption("**Figure 9:** Field lines of an electric dipole, traced by integrating the field of two point charges", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
