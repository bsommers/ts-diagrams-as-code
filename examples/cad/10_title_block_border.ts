/** Drawing sheet with title block (CAD domain): border, zone grid, title block, revision table and a 1:2 part view. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const K = 3.2; // px per sheet mm
const [OX, OY] = [30.0, 30.0];
const [SHEET_W, SHEET_H] = [297.0, 210.0];
const [LEFT, RIGHT, TOP, BOT] = [20.0, 287.0, 10.0, 200.0]; // inner frame (binding margin on the left)
const INK = "#1F2F57";
const M = 0.5; // drawing scale 1:2
const [W, D, H, T_, DH] = [80.0, 50.0, 45.0, 10.0, 10.0];

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

const P = (x: number, y: number): Pt => [OX + x * K, OY + y * K];
const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
const seg = (a: Pt, b: Pt): string => `M ${ff(a[0], 1)} ${ff(a[1], 1)} L ${ff(b[0], 1)} ${ff(b[1], 1)}`;

export function diagram(): Diagram {
  const thin = new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 });
  return Diagram.run("Drawing sheet with title block", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    diag.polygon(rect(0, 0, SHEET_W, SHEET_H), { style: new Style({ fill: "#FFFFFF", stroke: "#8A93A6", strokeWidth: 1.0 }), z: -6 });
    diag.polygon(rect(LEFT, TOP, RIGHT, BOT), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.4 }), z: -5 });
    // Zone grid: columns 1-6 along the top and bottom, rows A-D down both sides.
    const [cw, rh] = [(RIGHT - LEFT) / 6, (BOT - TOP) / 4];
    for (let i = 0; i < 6; i++) {
      const x = LEFT + i * cw;
      if (i) {
        for (const [y0, y1] of [[TOP - 5, TOP], [BOT, BOT + 5]] as const) {
          k.d.path(seg(P(x, y0), P(x, y1)), { style: thin });
        }
      }
      for (const y of [TOP - 2.5, BOT + 2.5]) {
        const [px, py] = P(x + cw / 2, y);
        diag.text(String(i + 1), { size: 9 }).at(px, py, "center");
      }
    }
    [..."ABCD"].forEach((letter, j) => {
      const y = TOP + j * rh;
      if (j) {
        for (const [x0, x1] of [[LEFT - 5, LEFT], [RIGHT, RIGHT + 5]] as const) {
          k.d.path(seg(P(x0, y), P(x1, y)), { style: thin });
        }
      }
      for (const x of [LEFT - 2.5, RIGHT + 2.5]) {
        const [px, py] = P(x, y + rh / 2);
        diag.text(letter, { size: 9 }).at(px, py, "center");
      }
    });
    // Title block (bottom right, 180 x 45 mm).
    const [tx, ty] = [RIGHT - 180.0, BOT - 45.0];
    const rows: [string, string | null, number][][] = [
      [["TITLE", "L-BRACKET", 130], ["DRAWING NO.", "CAD-0010", 50]],
      [["MATERIAL", "S235JR", 45], ["GENERAL TOL.", "ISO 2768-m", 45], ["SCALE", "1:2", 30], ["SHEET", "1 / 1", 30], ["UNITS", "mm", 30]],
      [["DRAWN", "BS  2026-03-02", 60], ["CHECKED", "AB  2026-03-04", 60], ["PROJECTION", null, 60]],
    ];
    rows.forEach((row, r) => {
      let x = tx;
      const y0 = ty + r * 15.0;
      for (const [label, value, w] of row) {
        diag.polygon(rect(x, y0, x + w, y0 + 15.0), { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.4 }), z: -4 });
        const [lx, ly] = P(x + 1.5, y0 + 3.2);
        diag.text(label, { size: 8 }).at(lx, ly, "left_center");
        if (value) {
          const [vx, vy] = P(x + w / 2, y0 + 9.5);
          diag.text(value, { size: r === 0 ? 13 : 11 }).at(vx, vy, "center");
        } else {
          // third-angle projection symbol
          const [sx, sy] = [x + 12.0, y0 + 8.0];
          for (const rr of [2.6, 4.4]) {
            const c = P(sx, sy);
            diag.path(
              `M ${ff(c[0] - rr * K, 1)} ${ff(c[1], 1)} a ${ff(rr * K, 1)} ${ff(rr * K, 1)} 0 1 0 ${ff(2 * rr * K, 1)} 0 ` +
                `a ${ff(rr * K, 1)} ${ff(rr * K, 1)} 0 1 0 ${ff(-2 * rr * K, 1)} 0`,
              { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.1 }) },
            );
          }
          diag.polygon([P(sx + 9, sy - 4.4), P(sx + 16, sy - 3.0), P(sx + 16, sy + 3.0), P(sx + 9, sy + 4.4)], {
            style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.1 }),
          });
          k.centerline(P(sx - 6, sy), P(sx + 19, sy));
          const [tx2, ty2] = P(x + 44, y0 + 8);
          diag.text("THIRD ANGLE", { size: 8 }).at(tx2, ty2, "center");
        }
        x += w;
      }
    });
    // Revision table above the title block.
    const [rx, ry] = [RIGHT - 100.0, ty - 30.0];
    const cols: [string, number][] = [["REV", 12], ["DESCRIPTION", 50], ["DATE", 24], ["BY", 14]];
    const revs: string[][] = [["A", "First issue", "2026-03-02", "BS"], ["B", "Holes 10 to 10.5", "2026-05-11", "BS"]];
    [cols.map((c) => c[0]), ...revs].forEach((row, r) => {
      let x = rx;
      cols.forEach(([name, w], ci) => {
        diag.polygon(rect(x, ry + r * 10.0, x + w, ry + (r + 1) * 10.0), {
          style: new Style({ fill: r === 0 ? "#E6ECF5" : "#FFFFFF", stroke: INK, strokeWidth: 1.0 }), z: -4,
        });
        const [px, py] = P(x + (name === "DESCRIPTION" ? 2 : w / 2), ry + r * 10.0 + 5.0);
        diag.text(row[ci]!, { size: 9 }).at(px, py, name === "DESCRIPTION" ? "left_center" : "center");
        x += w;
      });
    });
    // Notes block.
    {
      const [px, py] = P(LEFT + 4, ty + 3);
      diag
        .text("NOTES\n1. Break sharp edges 0.5 max.\n2. Unspecified tolerances ISO 2768-m.\n3. Dimensions in mm.", { size: 9 })
        .at(px, py, "top_left");
    }
    // The part at 1:2, third angle: top above front, right to the right of front.
    const [fx, fy] = [55.0, 122.0]; // front view bottom-left (sheet mm)
    const gap = 18.0;
    const hz = (T_ + D) / 2;

    const front = (x: number, y: number): Pt => P(fx + x * M, fy - y * M);
    const top = (x: number, z: number): Pt => P(fx + x * M, fy - H * M - gap - (D - z) * M);
    const rx0 = fx + W * M + gap + 6;
    const right = (z: number, y: number): Pt => P(rx0 + (D - z) * M, fy - y * M);

    const fill = new Style({ fill: "#DCE6F2", stroke: "none" });
    const fv = [front(0, 0), front(W, 0), front(W, H), front(0, H)];
    diag.polygon(fv, { style: fill, z: -2 });
    k.outline(fv);
    k.d.path(seg(front(0, T_), front(W, T_)), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 }) });
    const tv = [top(0, 0), top(W, 0), top(W, D), top(0, D)];
    diag.polygon(tv, { style: fill, z: -2 });
    k.outline(tv);
    k.d.path(seg(top(0, T_), top(W, T_)), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.4 }) });
    for (const hx of [W * 0.25, W * 0.75]) {
      const c = top(hx, hz);
      const rad = (DH / 2) * M * K;
      diag.path(`M ${ff(c[0] - rad, 1)} ${ff(c[1], 1)} a ${ff(rad, 1)} ${ff(rad, 1)} 0 1 0 ${ff(2 * rad, 1)} 0 a ${ff(rad, 1)} ${ff(rad, 1)} 0 1 0 ${ff(-2 * rad, 1)} 0`, {
        style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 2.0 }),
      });
      k.centerline([c[0] - rad - 5, c[1]], [c[0] + rad + 5, c[1]]);
      k.centerline([c[0], c[1] - rad - 5], [c[0], c[1] + rad + 5]);
      for (const off of [-DH / 2, DH / 2]) {
        k.hiddenLine([front(hx + off, 0), front(hx + off, T_)]);
      }
    }
    const rv = [right(D, 0), right(0, 0), right(0, H), right(T_, H), right(T_, T_), right(D, T_)];
    diag.polygon(rv, { style: fill, z: -2 });
    k.outline(rv);
    // Dimensions with the true part sizes.
    k.dimension(front(0, 0), front(W, 0), `$${g(W)}$`, { offset: 26, side: 1 });
    k.dimension(front(0, 0), front(0, H), "", { offset: 30, side: -1 });
    diag.text(`$${g(H)}$`, { size: 11 }).at(front(0, H / 2)[0] - 30 - 12, front(0, H / 2)[1], "right_center");
    k.dimension(right(D, 0), right(0, 0), `$${g(D)}$`, { offset: 26, side: 1 });
    diag.text("FRONT", { size: 10 }).at(front(W / 2, 0)[0], front(0, 0)[1] + 62, "center");
    diag.text("TOP", { size: 10 }).at(front(W / 2, 0)[0], top(0, 0)[1] + 20, "center");
    diag.text("RIGHT", { size: 10 }).at(right(D / 2, 0)[0], front(0, 0)[1] + 62, "center");
    diag.caption(
      "**Figure 10:** A drawing sheet with border, zone grid, title block, revision table, projection symbol and a part view at 1:2",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
