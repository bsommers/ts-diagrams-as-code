/** Animal and plant cells side by side, drawn with the Draft kit's smooth outlines and leaders. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { pyCos, pyRadians, pySin } from "../../src/py/math.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const f = pyRepr;
type Pt = [number, number];
const INK = "#1F2F57";
const [RED, GREEN] = ["#B03A3A", "#2E6B3F"];
const CYTO = "#F8F3E3";
const S = 0.88; // drawing scale for local coordinates

/** Points on a slightly wobbly ellipse (smooth when passed to a Catmull-Rom outline). */
function ell(cx: number, cy: number, rx: number, ry: number, rot = 0.0, n = 12, wob = 0.0, phase = 0.0): Pt[] {
  const pts: Pt[] = [];
  const [c, s] = [pyCos(pyRadians(rot)), pySin(pyRadians(rot))];
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n;
    const fw = 1 + wob * pySin(3 * t + phase) + wob * 0.6 * pySin(5 * t + 2 * phase);
    const [x, y] = [rx * fw * pyCos(t), ry * fw * pySin(t)];
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
}

function roundedRect(x0: number, y0: number, x1: number, y1: number, r: number): string {
  return (
    `M ${f(x0 + r)} ${f(y0)} L ${f(x1 - r)} ${f(y0)} Q ${f(x1)} ${f(y0)} ${f(x1)} ${f(y0 + r)} L ${f(x1)} ${f(y1 - r)} Q ${f(x1)} ${f(y1)} ${f(x1 - r)} ${f(y1)} ` +
    `L ${f(x0 + r)} ${f(y1)} Q ${f(x0)} ${f(y1)} ${f(x0)} ${f(y1 - r)} L ${f(x0)} ${f(y0 + r)} Q ${f(x0)} ${f(y0)} ${f(x0 + r)} ${f(y0)} Z`
  );
}

/** Drawing helpers in a local frame centred on the cell. */
class Cell {
  diag: Diagram;
  cx: number;
  cy: number;
  k: Draft;
  halfW = 0;

  constructor(diag: Diagram, cx: number, cy: number) {
    this.diag = diag;
    this.cx = cx;
    this.cy = cy;
    this.k = new Draft(diag);
  }

  p(x: number, y: number): Pt {
    return [this.cx + x * S, this.cy + y * S];
  }

  pts(seq: readonly Pt[]): Pt[] {
    return seq.map(([x, y]) => this.p(x, y));
  }

  nucleus(x: number, y: number, r: number): void {
    this.k.smoothClosed(this.pts(ell(x, y, r, r * 0.94, 0.0, 12, 0.02)), { fill: "#D9D2EA", stroke: INK, width: 1.8, z: 1 });
    const [nx, ny] = this.p(x - r * 0.25, y - r * 0.15);
    this.diag.polygon(ell(nx, ny, 11 * S, 11 * S, 0.0, 14), { style: new Style({ fill: "#8E80B8", stroke: INK, strokeWidth: 1.0 }), z: 2 });
  }

  mito(x: number, y: number, rx: number, ry: number, rot: number): void {
    this.k.smoothClosed(this.pts(ell(x, y, rx, ry, rot, 12)), { fill: "#F4C9A8", stroke: "#9C4A12", width: 1.5, z: 1 });
    const inner: Pt[] = [];
    const [c, s] = [pyCos(pyRadians(rot)), pySin(pyRadians(rot))];
    for (let i = 0; i < 7; i++) {
      // cristae: a folded inner membrane
      const u = -0.65 + i * 0.2167;
      const v = ry * 0.45 * (i % 2 === 0 ? 1 : -1);
      inner.push([x + rx * u * c - v * s, y + rx * u * s + v * c]);
    }
    this.k.smoothOpen(this.pts(inner), { stroke: "#9C4A12", width: 1.1, tension: 0.6, z: 2 });
  }

  golgi(x: number, y: number, width = 64): void {
    for (let j = 0; j < 4; j++) {
      const w = width - j * 6;
      const yy = y + j * 9;
      this.k.smoothOpen(this.pts([[x - w / 2, yy + 3], [x, yy - 3], [x + w / 2, yy + 3]]), { stroke: "#8A5A00", width: 3.0, z: 2 });
    }
  }

  /** Rough ER: folded sheets hugging the nucleus, studded with ribosomes. */
  er(x: number, y: number, r: number, a0 = -65, a1 = 65): void {
    [r + 12, r + 24, r + 36].forEach((rr, j) => {
      const seg: Pt[] = [];
      for (let i = 0; i < 11; i++) {
        const a = pyRadians(a0 + ((a1 - a0) * i) / 10);
        const w = rr + 3.0 * pySin(i * 1.9 + j);
        seg.push([x + w * pyCos(a), y + w * pySin(a)]);
      }
      this.k.smoothOpen(this.pts(seg), { stroke: "#2F5FA8", width: 2.2, z: 2 });
      if (j === 2) {
        for (let i = 1; i < 10; i += 2) {
          const a = pyRadians(a0 + ((a1 - a0) * i) / 10);
          const w = rr + 6.0;
          this.dot(x + w * pyCos(a), y + w * pySin(a), 1.8, "#2F5FA8");
        }
      }
    });
  }

  dot(x: number, y: number, r = 1.8, color = INK): void {
    const [px, py] = this.p(x, y);
    this.diag.polygon(ell(px, py, r, r, 0.0, 8), { style: new Style({ fill: color, stroke: color, strokeWidth: 0.5 }), z: 3 });
  }

  ribosomes(spots: readonly Pt[]): void {
    for (const [x, y] of spots) this.dot(x, y, 1.9, "#444444");
  }

  blob(x: number, y: number, r: number, fill: string, stroke: string, z = 1): void {
    this.k.smoothClosed(this.pts(ell(x, y, r, r, 0.0, 10)), { fill, stroke, width: 1.4, z });
  }

  /** A leader from a local feature point to a label in the column beside the cell (ly is local y). */
  label(tip: Pt, side: number, text: string, ly: number): void {
    const t = this.p(tip[0], tip[1]);
    const ex = this.cx + side * (this.halfW + 40);
    this.k.leader(t, [ex, this.cy + ly * S], text, { anchor: side > 0 ? "left_center" : "right_center" });
  }

  /** A vertical leader to a label above the cell. */
  labelTop(tip: Pt, text: string): void {
    const [tx, ty] = this.p(tip[0], tip[1]);
    this.k.leader([tx, ty], [tx, this.cy - 160 * S - 26], text, { anchor: "bottom_center" });
  }
}

export function diagram(): Diagram {
  return Diagram.run("Animal and plant cells", { theme: "paper" }, (diag) => {
    const [ay, py] = [330.0, 330.0];
    // ------------------------------------------------------------ animal cell
    const A = new Cell(diag, 330.0, ay);
    A.halfW = 200 * S;
    const outline = ell(0, 0, 200, 160, 0.0, 16, 0.045, 0.8);
    A.k.smoothClosed(A.pts(outline), { fill: CYTO, stroke: INK, width: 2.4, z: -1 });
    A.nucleus(-30, -10, 58);
    A.er(-30, -10, 58);
    A.golgi(110, -105);
    A.mito(-125, 95, 40, 20, 22);
    A.mito(95, 98, 40, 20, -15);
    A.blob(-135, -70, 11, "#E3B6B6", RED);
    A.blob(-92, -122, 9, "#E3B6B6", RED);
    A.blob(150, 15, 10, "#E3B6B6", RED);
    // Centriole pair at right angles.
    for (const [x, y, w, h] of [[-150, 12, 8, 26], [-136, 34, 26, 8]] as const) {
      const [px, py_] = A.p(x - w / 2, y - h / 2);
      diag.polygon([[px, py_], [px + w * S, py_], [px + w * S, py_ + h * S], [px, py_ + h * S]], {
        style: new Style({ fill: "#F2D77A", stroke: "#8A5A00", strokeWidth: 1.3 }),
        z: 2,
      });
    }
    A.ribosomes([[-80, 110], [-30, 120], [20, 105], [60, 60], [130, -40], [-5, -118], [-170, -20], [40, 125], [-95, 50]]);
    diag.text("**Animal cell**", { size: 17 }).at(330, ay - 160 * S - 70, "bottom_center");
    A.labelTop([-30, -68], "Nucleus + nucleolus");
    A.label([-143, -73], -1, "**Lysosome**", -95);
    A.label([-150, 8], -1, "**Centrioles**", 12);
    A.label([-150, 100], -1, "Mitochondrion", 100);
    A.label([110, -100], 1, "Golgi apparatus", -100);
    A.label([64, -10], 1, "Rough ER (ribosomes)", -30);
    A.label([158, 15], 1, "Lysosome", 20);
    A.label([125, 106], 1, "Mitochondrion", 80);
    A.label(outline[2]!, 1, "Plasma membrane", 130);

    // ------------------------------------------------------------ plant cell
    const P = new Cell(diag, 1030.0, py);
    const [hw, hh] = [190 * S, 160 * S];
    P.halfW = hw + 12;
    diag.path(roundedRect(P.cx - hw - 12, P.cy - hh - 12, P.cx + hw + 12, P.cy + hh + 12, 26), {
      style: new Style({ fill: "#CFC08A", stroke: "#6B5A1E", strokeWidth: 2.2 }),
      z: -2,
    });
    diag.path(roundedRect(P.cx - hw, P.cy - hh, P.cx + hw, P.cy + hh, 20), {
      style: new Style({ fill: CYTO, stroke: INK, strokeWidth: 1.8 }),
      z: -1,
    });
    P.k.smoothClosed(P.pts(ell(45, 20, 70, 92, 0.0, 14, 0.05, 1.5)), { fill: "#DCEBFA", stroke: "#2F5FA8", width: 1.6, z: 1 });
    diag.text("central\nvacuole", { size: 12, color: "#2F5FA8" }).at(...P.p(45, 20), "center");
    P.nucleus(-125, -75, 40);
    P.er(-125, -75, 40, -55, 55);
    P.golgi(95, -118, 56);
    P.mito(-135, 60, 34, 17, -25);
    P.mito(15, -122, 34, 17, 8);
    // Chloroplasts with grana stacks.
    for (const [x, y, rot] of [[148, -40, -70], [148, 62, 70], [-55, 124, 5]] as const) {
      P.k.smoothClosed(P.pts(ell(x, y, 36, 19, rot, 12)), { fill: "#BFE0B5", stroke: GREEN, width: 1.6, z: 1 });
      const [c, s] = [pyCos(pyRadians(rot)), pySin(pyRadians(rot))];
      for (const u of [-14, 0, 14]) {
        const [gx, gy] = [x + u * c, y + u * s];
        P.k.smoothClosed(P.pts(ell(gx, gy, 5, 8, rot + 90, 8)), { fill: "#4E8F3C", stroke: GREEN, width: 0.8, z: 2 });
      }
    }
    P.ribosomes([[-170, 20], [-90, 110], [-105, 0], [60, 130], [170, 5], [-170, -130], [170, -125], [-20, 70]]);
    diag.text("**Plant cell**", { size: 17 }).at(1030, ay - 160 * S - 70, "bottom_center");
    P.labelTop([-125 + 76 * pyCos(pyRadians(-50)), -75 + 76 * pySin(pyRadians(-50))], "Rough ER");
    P.label([-163, -82], -1, "Nucleus + nucleolus", -95);
    P.label([-190, -30], -1, "Plasma membrane", -45);
    P.label([-190 - 6 / S, 8], -1, "**Cell wall**", 0);
    P.label([-150, 62], -1, "Mitochondrion", 62);
    P.label([95, -118], 1, "Golgi apparatus", -110);
    P.label([148, -50], 1, "**Chloroplast** (grana)", -45);
    P.label([114, 20], 1, "**Large central vacuole**", 20);

    // Comparison key.
    diag.text("**Both:** nucleus, mitochondria, rough ER, Golgi, ribosomes, plasma membrane", { size: 13 }).at(80, 550, "top_left");
    diag.text("**Animal only:** centrioles, prominent lysosomes, no cell wall, no chloroplasts", { size: 13, color: RED }).at(80, 576, "top_left");
    diag.text("**Plant only:** cellulose cell wall, chloroplasts (photosynthesis), large central vacuole", { size: 13, color: GREEN }).at(80, 602, "top_left");
    diag.caption(
      "**Figure 5:** Animal and plant cells. Both are eukaryotic and share the nucleus, mitochondria and secretory machinery;\n" +
        "the plant cell adds a rigid cell wall, chloroplasts and a large vacuole. Schematic, not to scale",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
