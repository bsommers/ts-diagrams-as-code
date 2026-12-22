/**
 * Ray diagram for a converging thin lens, with the image found by construction.
 *
 * The three principal rays from the top of the object meet at the image: the thin-lens equation
 * 1/f = 1/d_o + 1/d_i gives d_i, and the magnification is m = -d_i / d_o.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyFormatG } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];

const [F, DO, H] = [60.0, 150.0, 50.0]; // focal length, object distance, object height (cm)
const PX = 2.5; // px per cm
const [LENS_X, AXIS_Y] = [470.0, 260.0];
const INK = "#111111";
const RAY_COLORS = ["#9C2F2F", "#1F2F57", "#2E6B3F"];

/** Pixel x of a position u (cm) measured from the lens, positive downstream. */
function X(u: number): number {
  return LENS_X + u * PX;
}

/** Pixel y of a height v (cm) above the axis. */
function Y(v: number): number {
  return AXIS_Y - v * PX;
}

export function diagram(): Diagram {
  const di = (F * DO) / (DO - F); // image distance from 1/f = 1/do + 1/di
  const hi = (-H * di) / DO; // signed image height
  const mag = hi / H;
  const tip: Pt = [-DO, H];
  const image: Pt = [di, hi];
  const overshoot = 28.0; // how far the rays run past the image, cm

  /** Point on the line p->q at x = untilX. */
  const extend = (p: Pt, q: Pt, untilX: number): Pt => {
    const t = (untilX - p[0]) / (q[0] - p[0]);
    return [untilX, p[1] + t * (q[1] - p[1])];
  };

  // Each ray: tip, point on the lens plane, the outgoing line's second point.
  const ray1Lens: Pt = [0.0, H]; // parallel ray, bent through the far focus
  const ray1Out: Pt = [F, 0.0];
  const ray2Lens: Pt = [0.0, 0.0]; // through the optical centre
  const ray2Out = image;
  const ray3Lens: Pt = [0.0, H * (1 - DO / (DO - F))]; // through the near focus, leaves parallel
  const ray3Out: Pt = [di, ray3Lens[1]];
  const xEnd = di + overshoot;

  const pt = (p: Pt): Pt => [X(p[0]), Y(p[1])];

  return Diagram.run("Thin lens ray diagram", { theme: "paper" }, (diag) => {
    diag.connect([X(-DO - 45 / PX), AXIS_Y], [X(xEnd + (22 / PX) * 0 + 8), AXIS_Y], {
      routing: "direct", arrowHead: false, width: 0.9, color: "#555555",
    });
    diag.connect([LENS_X, Y(62)], [LENS_X, Y(-62)], { routing: "direct", twoWay: true, width: 2.2, head: "stealth", color: INK });
    diag.text("lens", { size: 12 }).at(LENS_X + 8, Y(62), "left_center");

    // Object and image.
    diag.connect(pt([-DO, 0]), pt(tip), { routing: "direct", width: 3.0, head: "stealth", color: INK });
    diag.connect(pt([di, 0]), pt(image), { routing: "direct", width: 3.0, head: "stealth", color: INK });
    diag.text("object", { size: 13 }).at(X(-DO), Y(-4), "top_center");
    diag.text("image (real, inverted)", { size: 13 }).at(X(di), AXIS_Y - 12, "bottom_center");

    const rays: [Pt, Pt][] = [[ray1Lens, ray1Out], [ray2Lens, ray2Out], [ray3Lens, ray3Out]];
    RAY_COLORS.forEach((color, i) => {
      const [lensPt, outPt] = rays[i]!;
      diag.connect(pt(tip), pt(lensPt), { routing: "direct", arrowHead: false, width: 1.5, color });
      const end = extend(lensPt, outPt, xEnd);
      diag.connect(pt(lensPt), pt(end), { routing: "direct", width: 1.5, head: "stealth", color });
    });
    [ray1Lens, ray2Lens, ray3Lens].forEach((lensPt, i) => {
      const [k, color] = [i + 1, RAY_COLORS[i]!];
      // a small numeral on each incoming ray, a third of the way from the object
      const a: Pt = [tip[0] + (lensPt[0] - tip[0]) * 0.3, tip[1] + (lensPt[1] - tip[1]) * 0.3];
      diag.text(`**${k}**`, { size: 12, color }).at(X(a[0]), Y(a[1]) - 9, "bottom_center");
    });

    // Focal points and twice the focal length.
    const marks: [number, string][] = [[-2 * F, "$2F$"], [-F, "$F$"], [F, "$F'$"], [2 * F, "$2F'$"]];
    for (const [u, name] of marks) {
      diag.point(X(u), AXIS_Y, { dot: true, radius: 3 });
      diag.text(name, { size: 13 }).at(X(u), AXIS_Y + 9, "top_center");
    }

    // Distances.
    const dimY = Y(hi) + 40;
    const light = new Style({ fill: "none", stroke: "#888888", strokeWidth: 0.7, dash: "3,3" });
    const drops: [number, number][] = [[-DO, AXIS_Y + 2], [0.0, AXIS_Y + 2], [di, Y(hi) + 6]];
    for (const [u, top] of drops) {
      diag.polyline([[X(u), top], [X(u), dimY + 6]], { style: light, obstacle: false });
    }
    const arrow = { routing: "direct", twoWay: true, width: 0.8, arrowSize: 0.6 };
    diag.connect([X(-DO), dimY], [LENS_X, dimY], arrow);
    diag.connect([LENS_X, dimY], [X(di), dimY], arrow);
    diag.text(`$d_o = ${pyFormatG(DO)}$ cm`, { size: 13 }).at((X(-DO) + LENS_X) / 2, dimY + 6, "top_center");
    diag.text(`$d_i = ${pyFormatG(di)}$ cm`, { size: 13 }).at((X(di) + LENS_X) / 2, dimY + 6, "top_center");

    diag
      .text(
        "Principal rays\n" +
          "**1** parallel to the axis, then through $F'$\n" +
          "**2** through the centre, undeflected\n" +
          "**3** through $F$, then parallel to the axis",
        { size: 12 },
      )
      .at(X(-DO) - 20, Y(112), "top_left");
    diag
      .text(
        `$f = ${pyFormatG(F)}$ cm,  $h = ${pyFormatG(H)}$ cm\n` +
          `$1/d_i = 1/f - 1/d_o$,  so $d_i = ${pyFormatG(di)}$ cm\n` +
          `$m = -d_i / d_o = ${pyFormatFixed(mag, 3)}$,  $h_i = ${pyFormatFixed(hi, 1)}$ cm`,
        { size: 12 },
      )
      .at(X(40), Y(112), "top_left");
    diag.caption("**Figure 4:** Image formation by a converging lens with the object beyond $F$, from the three principal rays", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
