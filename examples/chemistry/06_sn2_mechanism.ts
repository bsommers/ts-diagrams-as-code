/** SN2 mechanism (chemistry domain): curved arrows, a planar transition state and inversion. */
import { Diagram } from "../../src/diagram.js";
import { pyCos, pyHypot, pySin } from "../../src/py/math.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [INK, RED, BLUE] = ["#111111", "#9C2F2F", "#1F2F57"];
const Y = 215.0;
const L = 80.0; // bond length along the axis, px
const H_OFFSETS: [number, number][] = [[0, -58], [-33, 42], [33, 42]]; // three hydrogens seen along the C-X axis

type P = [number, number];

function shorten(a: P, b: P, ra: number, rb: number): [P, P] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const n = pyHypot(dx, dy);
  return [[a[0] + (dx / n) * ra, a[1] + (dy / n) * ra], [b[0] - (dx / n) * rb, b[1] - (dy / n) * rb]];
}

function bond(diag: Diagram, a: P, b: P, ra = 11, rb = 11, dash = "", width = 2.0): void {
  const [p, q] = shorten(a, b, ra, rb);
  diag.polyline([p, q], { style: new Style({ stroke: INK, strokeWidth: width, dash }) });
}

function dots(diag: Diagram, x: number, y: number, radius = 2.2): void {
  const pts: P[] = [];
  for (let k = 0; k < 12; k++) pts.push([x + radius * pyCos((k * Math.PI) / 6), y + radius * pySin((k * Math.PI) / 6)]);
  diag.polygon(pts, { style: new Style({ fill: INK, stroke: INK, strokeWidth: 0.5 }), z: 2 });
}

function curved(diag: Diagram, a: P, via: P, b: P, color: string): void {
  diag.connect(a, b, { routing: "spline", via: [via], width: 1.8, color, head: "stealth", arrowSize: 0.9 });
}

/** One snapshot: carbon at (cx, Y), nucleophile and leaving group on the axis. */
function stage(
  diag: Diagram, cx: number, nu: number, lg: number, shift: number, nuLabel: string, lgLabel: string,
  nuR: number, lgR: number, partial = false, lgBond = true,
): [P, P, P] {
  const c: P = [cx, Y];
  const [nPos, lPos]: [P, P] = [[cx + nu, Y], [cx + lg, Y]];
  diag.text("C", { size: 22 }).at(c[0], c[1], "center");
  diag.text(nuLabel, { size: 20 }).at(nPos[0], nPos[1], "center");
  diag.text(lgLabel, { size: 20 }).at(lPos[0], lPos[1], "center");
  bond(diag, c, nPos, 11, nuR, partial ? "5,4" : "");
  if (lgBond) bond(diag, c, lPos, 11, lgR, partial ? "5,4" : "");
  for (const [dx, dy] of H_OFFSETS) {
    const h: P = [cx + dx + shift, Y + dy];
    diag.text("H", { size: 18 }).at(h[0], h[1], "center");
    bond(diag, c, h, 11, 10, "", 1.8);
  }
  return [c, nPos, lPos];
}

function smooth(t: number): number {
  t = Math.min(Math.max(t, 0.0), 1.0);
  return t * t * (3 - 2 * t);
}

export function diagram(): Diagram {
  return Diagram.run("SN2 mechanism", { theme: "paper" }, (diag) => {
    diag.text("$\\ce{HO- + CH3Br -> HOCH3 + Br-}$", { size: 20 }).at(520, 52, "center");

    // 1. Reactants: the hydrogens lean towards the nucleophile's side.
    const cx1 = 205;
    let [, n, l] = stage(diag, cx1, -L - 20, L, -16, "$\\ce{HO-}$", "Br", 26, 17);
    dots(diag, n[0] - 7, n[1] - 21);
    dots(diag, n[0] + 1, n[1] - 21);
    curved(diag, [n[0] - 3, n[1] - 29], [cx1 - 55, Y - 104], [cx1 - 14, Y - 14], RED);
    curved(diag, [cx1 + L * 0.5, Y - 6], [cx1 + L * 0.95, Y - 78], [l[0] + 4, Y - 24], BLUE);
    diag.text("**1**", { size: 15, color: RED }).at(cx1 - 72, Y - 100, "right_center");
    diag.text("**2**", { size: 15, color: BLUE }).at(cx1 + L * 0.95 + 16, Y - 78, "left_center");

    // 2. Transition state: planar CH3, both partial bonds dashed, charge shared.
    const cx2 = 560;
    [, n, l] = stage(diag, cx2, -L - 12, L + 12, 0, "HO", "Br", 18, 17, true);
    diag.text("$\\delta^-$", { size: 15 }).at(n[0], n[1] - 30, "center");
    diag.text("$\\delta^-$", { size: 15 }).at(l[0], l[1] - 30, "center");
    const [top, bot] = [Y - 100, Y + 78];
    const [x0, x1] = [cx2 - L - 62, cx2 + L + 62];
    diag.polyline([[x0 + 14, top], [x0, top], [x0, bot], [x0 + 14, bot]], { style: new Style({ stroke: INK, strokeWidth: 1.8 }) });
    diag.polyline([[x1 - 14, top], [x1, top], [x1, bot], [x1 - 14, bot]], { style: new Style({ stroke: INK, strokeWidth: 1.8 }) });
    diag.text("transition state", { size: 13 }).at(cx2, top - 12, "bottom_center");

    // 3. Products: inverted, hydrogens lean the other way.
    const cx3 = 880;
    [, n, l] = stage(diag, cx3, -L + 10, L + 30, 16, "HO", "$\\ce{Br-}$", 18, 26, false, false);
    diag.text("+", { size: 22 }).at(cx3 + 62, Y, "center");

    // Arrows between the snapshots.
    for (const [xa, xb] of [[365, 415], [715, 765]] as const) {
      diag.connect([xa, Y], [xb, Y], { routing: "direct", width: 2.0, head: "stealth", color: INK });
    }
    for (const [x, text] of [
      [cx1 + 10, "Reactants:\nbackside attack"],
      [cx2, "Concerted:\nbonds form and break together"],
      [cx3, "Products:\nconfiguration inverted"],
    ] as const) {
      diag.text(text, { size: 13 }).at(x, Y + 105, "top_center");
    }

    // Energy profile with a single barrier.
    const p = new Plot(diag, { x: [0, 1], y: [0, 1.25], origin: [60, 600], size: [330, 170] });
    p.axes({ xlabel: "", ylabel: "energy", labels: false, throughZero: false, xstep: 10, ystep: 1000 });

    const energy = (x: number): number => (x <= 0.5 ? 0.55 + 0.7 * smooth(x / 0.5) : 1.25 - 1.0 * smooth((x - 0.5) / 0.5));
    p.function(energy, 0, 1, { stroke: BLUE, width: 2.4 });
    p.dot(0.5, 1.25, { radius: 3.5 });
    p.label(0.5, 1.25, "single barrier, no intermediate", { size: 12, anchor: "bottom_center", dy: -8 });
    p.label(0.02, 0.55, "$\\ce{HO- + CH3Br}$", { size: 12, anchor: "top_left", dy: 6 });
    p.label(0.98, 0.25, "$\\ce{HOCH3 + Br-}$", { size: 12, anchor: "top_right", dy: 6 });
    diag.text("reaction coordinate", { size: 12 }).at(225, 612, "top_center");

    const x = 470;
    diag
      .text(
        "**What the arrows show**\n" +
          "1  lone pair on O becomes the new O-C bond\n" +
          "2  the C-Br bond pair leaves with bromine as $\\ce{Br-}$",
        { size: 13 },
      )
      .at(x, 405, "top_left");
    diag
      .text(
        "**Kinetics and stereochemistry**\n" +
          "$\\mathrm{rate} = k\\,[\\ce{CH3Br}]\\,[\\ce{OH-}]$: second order overall\n" +
          "attack is from the side opposite Br (about 180 degrees),\n" +
          "so a chiral carbon would invert (Walden inversion)",
        { size: 13 },
      )
      .at(x, 475, "top_left");
    diag
      .text("Primary and methyl halides react fastest;\nbulky substrates hinder the backside approach.", { size: 13 })
      .at(x, 575, "top_left");
    diag.caption("**Figure 6:** The SN2 mechanism for hydroxide and bromomethane: curved arrows, a planar transition state and inversion", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
