/** Section views of a flanged bushing (CAD domain): full, half and broken-out sections. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyRepr as r } from "../../src/py/format.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [FD, FT, BD, BORE, HT] = [60.0, 8.0, 30.0, 16.0, 40.0];
const [HOLE, PCD] = [6.0, 46.0];
const S = 3.2;
const BASE = 380.0;
const INK = "#1F2F57";
const FILL = new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 2.0 });
const TAU = 2 * Math.PI;

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

const X = (cx: number, x: number): number => cx + x * S;
const Y = (y: number): number => BASE - y * S;

/** Cut pieces (x, y in mm) on one side of the axis; the flange hole splits the flange. */
function side(sign: number): Pt[][] {
  const [f, b, rr, h] = [FD / 2, BD / 2, BORE / 2, PCD / 2];
  const hr = HOLE / 2;
  const outer: Pt[] = [[f, 0], [h + hr, 0], [h + hr, FT], [f, FT]];
  const inner: Pt[] = [[h - hr, 0], [rr, 0], [rr, HT], [b, HT], [b, FT], [h - hr, FT]];
  return [outer, inner].map((piece) => piece.map(([x, y]): Pt => [sign * x, y]));
}

function cut(diag: Diagram, k: Draft, cx: number, pieces: Pt[][]): void {
  for (const piece of pieces) {
    const pts = piece.map(([x, y]): Pt => [X(cx, x), Y(y)]);
    diag.polygon(pts, { style: FILL, z: -3 });
    k.hatch(pts, { angle: 45, gap: 7 });
  }
}

function topView(diag: Diagram, k: Draft, cx: number, cy: number, label: string): void {
  const s = 1.5;
  for (const [rad, w] of [[FD / 2, 1.8], [BD / 2, 1.4], [BORE / 2, 1.4]] as const) {
    const rr = rad * s;
    diag.path(`M ${ff(cx - rr, 1)} ${r(cy)} a ${ff(rr, 1)} ${ff(rr, 1)} 0 1 0 ${ff(2 * rr, 1)} 0 a ${ff(rr, 1)} ${ff(rr, 1)} 0 1 0 ${ff(-2 * rr, 1)} 0`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: w }),
    });
  }
  for (const a of [0, 90, 180, 270]) {
    const [hx, hy] = [cx + (PCD / 2) * s * pyCos(pyRadians(a)), cy - (PCD / 2) * s * pySin(pyRadians(a))];
    const rr = (HOLE / 2) * s;
    diag.path(`M ${ff(hx - rr, 1)} ${ff(hy, 1)} a ${ff(rr, 1)} ${ff(rr, 1)} 0 1 0 ${ff(2 * rr, 1)} 0 a ${ff(rr, 1)} ${ff(rr, 1)} 0 1 0 ${ff(-2 * rr, 1)} 0`, {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.2 }),
    });
  }
  k.centerline([cx - 44, cy], [cx + 44, cy], { overshoot: 0 });
  k.centerline([cx, cy - 44], [cx, cy + 44]);
  k.sectionArrows([cx - (FD / 2) * s - 14, cy], [cx + (FD / 2) * s + 14, cy], label, { direction: 1, length: 20 });
}

export function diagram(): Diagram {
  return Diagram.run("Section views of a flanged bushing", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    const cxs = [190.0, 570.0, 950.0];
    const names = ["Full section A-A", "Half section B-B", "Broken-out section"];
    const notes = ["cutting plane removes the near half", "left half cut, right half outside", "a local break exposes one wall"];
    cxs.forEach((cx, i) => {
      diag.text(names[i]!, { size: 15 }).at(cx, 50, "center");
      diag.text(notes[i]!, { size: 11 }).at(cx, BASE + 48, "center");
      k.centerline([cx, Y(0) + 12], [cx, Y(HT) - 12]);
    });

    // 1: full section.
    let cx = cxs[0]!;
    cut(diag, k, cx, [...side(-1), ...side(1)]);
    for (const sg of [-1, 1]) {
      k.centerline([X(cx, (sg * PCD) / 2), Y(-4)], [X(cx, (sg * PCD) / 2), Y(FT + 4)]);
    }
    topView(diag, k, cx, 140.0, "A");
    k.dimension([X(cx, -FD / 2), Y(0)], [X(cx, FD / 2), Y(0)], `$\\emptyset${g(FD)}$`, { offset: 22, side: 1 });
    k.dimension([X(cx, BORE / 2), Y(HT)], [X(cx, -BORE / 2), Y(HT)], `$\\emptyset${g(BORE)}$`, { offset: 22, side: 1 });
    k.dimension([X(cx, FD / 2), Y(HT)], [X(cx, FD / 2), Y(0)], "", { offset: 18, side: -1 });
    diag.text(`$${g(HT)}$`, { size: 11 }).at(X(cx, FD / 2) + 18 + 12, (Y(0) + Y(HT)) / 2, "left_center");

    // 2: half section: left cut, right exterior.
    cx = cxs[1]!;
    cut(diag, k, cx, side(-1));
    k.centerline([X(cx, -PCD / 2), Y(-4)], [X(cx, -PCD / 2), Y(FT + 4)]);
    const ext: Pt[] = [[0, 0], [FD / 2, 0], [FD / 2, FT], [BD / 2, FT], [BD / 2, HT], [0, HT]];
    diag.path("M " + ext.map(([x, y]) => `${ff(X(cx, x), 1)} ${ff(Y(y), 1)}`).join(" L "), {
      style: new Style({ fill: "#EEF2F8", stroke: INK, strokeWidth: 2.0 }), z: -3,
    });
    topView(diag, k, cx, 140.0, "B");
    k.dimension([X(cx, -FD / 2), Y(0)], [X(cx, 0), Y(0)], `$R${g(FD / 2)}$`, { offset: 22, side: 1 });

    // 3: broken-out section: exterior view with a local cut window at the right wall.
    cx = cxs[2]!;
    const full: Pt[] = [[-FD / 2, 0], [FD / 2, 0], [FD / 2, FT], [BD / 2, FT], [BD / 2, HT], [-BD / 2, HT], [-BD / 2, FT], [-FD / 2, FT]];
    diag.polygon(full.map(([x, y]): Pt => [X(cx, x), Y(y)]), { style: new Style({ fill: "#EEF2F8", stroke: INK, strokeWidth: 2.0 }), z: -3 });
    // Hidden bore and bolt-hole edges outside the window.
    k.hiddenLine([[X(cx, -BORE / 2), Y(HT)], [X(cx, -BORE / 2), Y(0)]]);
    k.hiddenLine([[X(cx, BORE / 2), Y(12.0)], [X(cx, BORE / 2), Y(0)]]);
    // Break window: wavy boundary on the left and bottom, outer wall on the right.
    const [yLo, yHi, xL] = [12.0, HT, 0.0];
    const wave = (t: number): number => 1.6 * pySin(t * 3.0 * TAU);
    const left: Pt[] = [];
    for (let i = 0; i < 15; i++) left.push([X(cx, xL + wave(i / 14)), Y(yHi - ((yHi - yLo) * i) / 14)]);
    const bottom: Pt[] = [];
    for (let i = 1; i < 15; i++) bottom.push([X(cx, xL + ((BD / 2 - xL) * i) / 14), Y(yLo + 1.2 * pySin((i / 14) * TAU * 1.5))]);
    const win: Pt[] = [[X(cx, BD / 2), Y(yHi)], [X(cx, xL), Y(yHi)], ...left.slice(1), ...bottom];
    diag.polygon(win, { style: new Style({ fill: "#FFFFFF", stroke: "none" }), z: -2 });
    const wall: Pt[] = [[X(cx, BORE / 2), Y(yHi)], [X(cx, BD / 2), Y(yHi)], [X(cx, BD / 2), Y(yLo)], [X(cx, BORE / 2), Y(yLo)]];
    diag.polygon(wall, { style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 2.0 }), z: -1 });
    k.hatch(wall, { angle: 45, gap: 7 });
    k.d.path("M " + left.map(([x, y]) => `${ff(x, 1)} ${ff(y, 1)}`).join(" L "), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }), z: 0 });
    k.d.path("M " + [left[left.length - 1]!, ...bottom].map(([x, y]) => `${ff(x, 1)} ${ff(y, 1)}`).join(" L "), {
      style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }), z: 0,
    });
    k.leader([X(cx, 0) + 6, Y(30)], [X(cx, FD / 2) + 52, Y(HT) + 6], "break line", { anchor: "left_center" });
    k.d.path(`M ${ff(X(cx, 0), 1)} ${ff(Y(30), 1)} L ${ff(X(cx, 0), 1)} ${ff(Y(30), 1)}`, { style: new Style({ fill: "none", stroke: "none" }) });
    diag.caption(
      "**Figure 9:** Section views of a flanged bushing: a full section, a half section that shows inside and outside at once, and a broken-out section that opens one local window",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
