/** Molecular orbitals of H2 and O2 (chemistry domain): energy-level diagrams with electron occupancy and bond order. */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [INK, RED, BLUE, GREY] = ["#111111", "#9C2F2F", "#1F2F57", "#999999"];

type P = [number, number];
type Orbital = [string, number, number, boolean];

/** Python `f"{x:g}"`. */
const g = (x: number): string => String(Number(x.toPrecision(6)));

// (label, y, number of degenerate orbitals, bonding?) from low energy up; y is pixels (down is low energy).
const H2_MO: Orbital[] = [["$\\sigma_{1s}$", 370, 1, true], ["$\\sigma^*_{1s}$", 230, 1, false]];
const O2_MO: Orbital[] = [
  ["$\\sigma_{2s}$", 520, 1, true], ["$\\sigma^*_{2s}$", 440, 1, false],
  ["$\\sigma_{2p}$", 380, 1, true], ["$\\pi_{2p}$", 320, 2, true],
  ["$\\pi^*_{2p}$", 215, 2, false], ["$\\sigma^*_{2p}$", 150, 1, false],
];

/**
 * Occupancy per level: a list (per level) of lists (per orbital) of spins.
 *
 * Degenerate orbitals take one electron each (spin up) before any is paired.
 */
function fill(orbitals: readonly Orbital[], electrons: number): string[][][] {
  const out: string[][][] = [];
  for (const [, , n] of orbitals) {
    const slots: string[][] = Array.from({ length: n }, () => []);
    for (const s of slots) {
      if (electrons > 0) {
        s.push("u");
        electrons -= 1;
      }
    }
    for (const s of slots) {
      if (electrons > 0) {
        s.push("d");
        electrons -= 1;
      }
    }
    out.push(slots);
  }
  return out;
}

function arrow(diag: Diagram, x: number, y: number, up: boolean, color = INK): void {
  const [y0, y1] = up ? [y - 2, y - 24] : [y - 24, y - 2];
  diag.connect([x, y0], [x, y1], { routing: "direct", width: 1.6, head: "stealth", arrowSize: 0.8, color });
}

function level(diag: Diagram, cx: number, y: number, w = 36, color = INK, width = 2.2): void {
  diag.polyline([[cx - w / 2, y], [cx + w / 2, y]], { style: new Style({ stroke: color, strokeWidth: width }) });
}

function placeElectrons(diag: Diagram, cx: number, y: number, spins: string[], color = INK): void {
  if (spins.length === 2) {
    arrow(diag, cx - 5, y, true, color);
    arrow(diag, cx + 5, y, false, color);
  } else if (spins.length) {
    arrow(diag, cx, y, spins[0] === "u", color);
  }
}

/** Draw one diagram: atomic orbitals at cx -/+ ao_dx, molecular orbitals at cx. */
function molecule(
  diag: Diagram, cx: number, aoDx: number, aoLevels: [string, number, number, number][], mo: Orbital[], occupancy: string[][][],
): [number, number[]][] {
  const spacing = 52;
  const moEnds: [number, number[]][] = [];
  mo.forEach(([name, y, n, bonding], i) => {
    const occ = occupancy[i]!;
    const xs = n === 1 ? [cx] : [cx - spacing / 2, cx + spacing / 2];
    xs.forEach((x, j) => {
      if (j >= occ.length) return;
      level(diag, x, y, 36, bonding ? BLUE : RED);
      placeElectrons(diag, x, y, occ[j]!);
    });
    moEnds.push([y, xs]);
    diag.text(name, { size: 14, color: bonding ? BLUE : RED }).at(cx, y + 8, "top_center");
  });
  // Atomic orbitals on both sides.
  for (const side of [-1, 1]) {
    const ax = cx + side * aoDx;
    for (const [name, y, nOrb, electrons] of aoLevels) {
      const xs = nOrb === 1 ? [ax] : [ax - 22, ax, ax + 22];
      const width = nOrb === 1 ? 36 : 16;
      for (const x of xs) level(diag, x, y, width);
      fill([["", y, nOrb, true]], electrons)[0]!.forEach((spins, j) => {
        placeElectrons(diag, xs[j]!, y, spins);
      });
      diag.text(name, { size: 12 }).at(ax, y + 14, "top_center");
    }
  }
  return moEnds;
}

function dashed(diag: Diagram, a: P, b: P): void {
  diag.polyline([a, b], { style: new Style({ stroke: GREY, strokeWidth: 1.0, dash: "4,3" }), obstacle: false });
}

export function diagram(): Diagram {
  return Diagram.run("Molecular orbitals of H2 and O2", { theme: "paper" }, (diag) => {
    // Energy axis.
    diag.connect([38, 580], [38, 95], { routing: "direct", width: 1.4, head: "stealth", color: INK });
    diag.text("energy", { size: 13 }).at(38, 85, "bottom_center");

    // H2 ------------------------------------------------------------------
    let cx = 190;
    let occ = fill(H2_MO, 2);
    molecule(diag, cx, 105, [["1s", 300, 1, 1]], H2_MO, occ);
    for (const y of [370, 230]) {
      dashed(diag, [cx - 105 + 18, 300], [cx - 18, y]);
      dashed(diag, [cx + 105 - 18, 300], [cx + 18, y]);
    }
    diag.text("$\\ce{H}$", { size: 15 }).at(cx - 105, 572, "center");
    diag.text("$\\ce{H2}$", { size: 15 }).at(cx, 572, "center");
    diag.text("$\\ce{H}$", { size: 15 }).at(cx + 105, 572, "center");

    // O2 ------------------------------------------------------------------
    cx = 640;
    occ = fill(O2_MO, 12);
    molecule(diag, cx, 195, [["2s", 470, 1, 2], ["2p", 265, 3, 4]], O2_MO, occ);
    for (const y of [520, 440]) {
      dashed(diag, [cx - 195 + 18, 470], [cx - 18, y]);
      dashed(diag, [cx + 195 - 18, 470], [cx + 18, y]);
    }
    for (const [, y, n] of O2_MO.slice(2)) {
      const left = n === 2 ? cx - 26 - 18 : cx - 18;
      const right = n === 2 ? cx + 26 + 18 : cx + 18;
      dashed(diag, [cx - 195 + 22 + 8, 265], [left, y]);
      dashed(diag, [cx + 195 - 22 - 8, 265], [right, y]);
    }
    diag.text("$\\ce{O}$", { size: 15 }).at(cx - 195, 572, "center");
    diag.text("$\\ce{O2}$", { size: 15 }).at(cx, 572, "center");
    diag.text("$\\ce{O}$", { size: 15 }).at(cx + 195, 572, "center");

    // Bond order from the occupancy.
    const bondOrder = (mo: Orbital[], o: string[][][]): [number, number, number] => {
      let bonding = 0;
      let anti = 0;
      mo.forEach((lv, i) => {
        for (const s of o[i]!) (lv[3] ? (bonding += s.length) : (anti += s.length));
      });
      return [(bonding - anti) / 2, bonding, anti];
    };
    const [boH, bH, aH] = bondOrder(H2_MO, fill(H2_MO, 2));
    const [boO, bO, aO] = bondOrder(O2_MO, fill(O2_MO, 12));
    let unpaired = 0;
    for (const slots of fill(O2_MO, 12)) for (const s of slots) if (s.length === 1) unpaired += 1;

    diag
      .text(
        `**Bond order ${g(boH)}**\n` +
          `(${bH} bonding $-$ ${aH} antibonding) / 2\n` +
          "no unpaired electrons: diamagnetic\n" +
          "bond length 74 pm, 436 kJ/mol",
        { size: 13 },
      )
      .at(190, 600, "top_center");
    diag
      .text(
        `**Bond order ${g(boO)}**:  (${bO} bonding $-$ ${aO} antibonding) / 2\n` +
          `${unpaired} unpaired electrons in $\\pi^*_{2p}$: paramagnetic\n` +
          "bond length 121 pm, 498 kJ/mol",
        { size: 13 },
      )
      .at(640, 600, "top_center");
    diag.caption("**Figure 9:** Molecular orbital diagrams of $\\ce{H2}$ (bond order 1) and $\\ce{O2}$ (bond order 2, two unpaired electrons)", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
