/** Third-angle projection of an L-bracket (CAD domain): front, top and right views with hidden lines, centrelines and dimensions. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyRepr as r } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [W, D, H, T_, DH] = [80.0, 50.0, 45.0, 10.0, 10.0]; // mm
const HOLE_X = [W * 0.25, W * 0.75];
const S = 3.0; // px per mm
const INK = "#1F2F57";
const FILL = "#DCE6F2";
const PROJ = new Style({ fill: "none", stroke: "#8A93A6", strokeWidth: 0.6, dash: "2,3" });

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

export function diagram(): Diagram {
  const hz = (T_ + D) / 2.0; // hole centre depth from the back face
  const [fx, fy] = [60.0, 330.0]; // front view: bottom-left
  const gap = 70.0;
  const [tx, ty] = [fx, fy - H * S - gap]; // top view: above, bottom-left at (tx, ty)
  const rx = fx + W * S + gap; // right view: to the right

  const front = (x: number, y: number): Pt => [fx + x * S, fy - y * S]; // mm -> px
  const top = (x: number, z: number): Pt => [tx + x * S, ty - (D - z) * S]; // z = distance from back face; front of part at bottom
  const right = (z: number, y: number): Pt => [rx + (D - z) * S, fy - y * S]; // front face (z=D) at the left

  return Diagram.run("Third-angle projection of an L-bracket", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    // Front view.
    const fv = [front(0, 0), front(W, 0), front(W, H), front(0, H)];
    diag.polygon(fv, { style: new Style({ fill: FILL, stroke: "none" }), z: -2 });
    k.outline(fv);
    k.d.path(`M ${r(front(0, T_)[0])} ${r(front(0, T_)[1])} L ${r(front(W, T_)[0])} ${r(front(W, T_)[1])}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 }),
    });
    for (const hx of HOLE_X) {
      for (const off of [-DH / 2, DH / 2]) {
        k.hiddenLine([front(hx! + off, 0), front(hx! + off, T_)]);
      }
      k.centerline(front(hx!, -3), front(hx!, T_ + 3));
    }
    // Top view.
    const tv = [top(0, 0), top(W, 0), top(W, D), top(0, D)];
    diag.polygon(tv, { style: new Style({ fill: FILL, stroke: "none" }), z: -2 });
    k.outline(tv);
    k.d.path(`M ${r(top(0, T_)[0])} ${r(top(0, T_)[1])} L ${r(top(W, T_)[0])} ${r(top(W, T_)[1])}`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 }),
    });
    for (const hx of HOLE_X) {
      const c = top(hx!, hz);
      const rad = (DH / 2) * S;
      diag.path(`M ${r(c[0] - rad)} ${r(c[1])} a ${r(rad)} ${r(rad)} 0 1 0 ${r(2 * rad)} 0 a ${r(rad)} ${r(rad)} 0 1 0 ${r(-2 * rad)} 0`, {
        style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 2.0 }),
      });
      k.centerline([c[0] - rad - 6, c[1]], [c[0] + rad + 6, c[1]]);
      k.centerline([c[0], c[1] - rad - 6], [c[0], c[1] + rad + 6]);
    }
    // Right view.
    const rv = [right(D, 0), right(0, 0), right(0, H), right(D - D + T_, H), right(T_, T_), right(D, T_)];
    diag.polygon(rv, { style: new Style({ fill: FILL, stroke: "none" }), z: -2 });
    k.outline(rv);
    for (const _hx of [HOLE_X[0]]) {
      for (const off of [-DH / 2, DH / 2]) {
        const p = hz + off;
        k.hiddenLine([right(p, 0), right(p, T_)]);
      }
    }
    k.centerline(right(hz, -3), right(hz, T_ + 3));
    // Projection lines.
    for (const x of [0, W]) {
      diag.path(`M ${r(front(x, H)[0])} ${r(front(x, H)[1] - 4)} L ${r(top(x, 0)[0])} ${r(top(x, 0)[1] + 4)}`, { style: PROJ });
    }
    for (const y of [0, T_, H]) {
      diag.path(`M ${r(front(W, y)[0] + 4)} ${r(front(W, y)[1])} L ${r(right(D, y)[0] - 4)} ${r(right(D, y)[1])}`, { style: PROJ });
    }
    // Dimensions (generously offset).
    k.dimension(front(0, 0), front(W, 0), `$${g(W)}$`, { offset: 30, side: 1 });
    k.dimension(front(0, 0), front(0, H), `$${g(H)}$`, { offset: 34, side: -1 });
    k.dimension(top(W, D), top(W, 0), `$${g(D)}$`, { offset: 30, side: 1 });
    k.dimension(right(D, 0), right(0, 0), `$${g(D)}$`, { offset: 30, side: 1 });
    k.dimension(right(0, H), right(0, 0), `$${g(H)}$`, { offset: 34, side: -1 });
    k.dimension(right(T_, H), right(0, H), `$${g(T_)}$`, { offset: 22, side: -1 });
    // View titles.
    diag.text("FRONT", { size: 12 }).at(front(W / 2, 0)[0], fy + 62, "center");
    diag.text("TOP", { size: 12 }).at(top(W / 2, 0)[0], ty + 20 + 2 * 0, "center");
    diag.text("RIGHT", { size: 12 }).at(right(D / 2, 0)[0], fy + 62, "center");
    // Third-angle symbol: end view (circles) on the left, frustum on the right.
    const [sx, sy] = [rx + 10, ty - 50];
    for (const rr of [13, 22]) {
      diag.path(`M ${r(sx + 22 - rr)} ${r(sy + 22)} a ${rr} ${rr} 0 1 0 ${2 * rr} 0 a ${rr} ${rr} 0 1 0 ${-2 * rr} 0`, {
        style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.3 }),
      });
    }
    k.centerline([sx - 8, sy + 22], [sx + 90, sy + 22]);
    diag.polygon([[sx + 50, sy], [sx + 85, sy + 7], [sx + 85, sy + 37], [sx + 50, sy + 44]], {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.3 }),
    });
    diag.text("THIRD-ANGLE", { size: 10 }).at(sx + 45, sy + 60, "center");
    diag
      .text(`All dimensions in mm. Wall $t = ${g(T_)}$, two $\\emptyset${g(DH)}$ through holes at $x = ${g(HOLE_X[0]!)}$ and $${g(HOLE_X[1]!)}$.`, { size: 12 })
      .at(fx, fy + 100, "left_center");
    diag.caption(
      "**Figure 1:** Third-angle orthographic projection of an L-bracket; the top view sits above the front view and the right view to its right",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
