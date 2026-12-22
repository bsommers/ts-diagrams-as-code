/**
 * A four-variable Karnaugh map with its grouped prime implicants.
 *
 * The function is given as a list of minterms. The script finds every prime
 * implicant by Quine-McCluskey merging, chooses a cover (essential implicants
 * first, then the largest remaining), and draws each chosen group on the map.
 * Rows and columns are in Gray order, so neighbouring cells differ in one
 * variable and a group may wrap around an edge; a wrapped group is drawn as two
 * pieces with an open side. The minimal sum of products is assembled from the
 * same groups.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const MINTERMS = [0, 2, 3, 5, 7, 8, 10, 11, 13, 15]; // f(A, B, C, D) = sum of m(...)
const VARS = "ABCD";
const GRAY = [0b00, 0b01, 0b11, 0b10]; // row labels AB, column labels CD
const CELL = 72.0;
const [X0, Y0] = [150.0, 110.0];
const COLOURS = ["#C0392B", "#1F6FB5", "#2E8B57", "#B8860B", "#7B3FA0", "#555555"];

const setMinus = (a: Set<number>, b: Set<number>): Set<number> => new Set([...a].filter((x) => !b.has(x)));
const sortedNums = (s: Iterable<number>): number[] => [...s].sort((a, b) => a - b);

/** Minterms covered by a pattern such as `'-0-1'`. */
function implicantCells(term: string): Set<number> {
  const out = new Set<number>();
  for (let m = 0; m < 16; m++) {
    if ([...term].every((t, i) => t === "-" || Number(t) === ((m >> (3 - i)) & 1))) out.add(m);
  }
  return out;
}

function primeImplicants(minterms: number[]): string[] {
  let terms = new Set(minterms.map((m) => m.toString(2).padStart(4, "0")));
  const primes = new Set<string>();
  while (terms.size) {
    const merged = new Set<string>();
    const used = new Set<string>();
    const sortedTerms = [...terms].sort();
    for (let x = 0; x < sortedTerms.length; x++) {
      for (let y = x + 1; y < sortedTerms.length; y++) {
        const [a, b] = [sortedTerms[x]!, sortedTerms[y]!];
        const diff: number[] = [];
        for (let i = 0; i < 4; i++) if (a[i] !== b[i]) diff.push(i);
        if (diff.length === 1 && a[diff[0]!] !== "-" && b[diff[0]!] !== "-") {
          merged.add(a.slice(0, diff[0]) + "-" + a.slice(diff[0]! + 1));
          used.add(a);
          used.add(b);
        }
      }
    }
    for (const t of terms) if (!used.has(t)) primes.add(t);
    terms = merged;
  }
  return [...primes].sort();
}

function chooseCover(minterms: number[], primes: string[]): string[] {
  const need = new Set(minterms);
  const chosen: string[] = [];
  for (const m of sortedNums(need)) {
    // essential implicants
    const owners = primes.filter((p) => implicantCells(p).has(m));
    if (owners.length === 1 && !chosen.includes(owners[0]!)) chosen.push(owners[0]!);
  }
  let covered = new Set<number>();
  for (const p of chosen) for (const m of implicantCells(p)) covered.add(m);
  while (setMinus(need, covered).size) {
    let best: string | null = null;
    let bestKey = -1;
    for (const p of primes) {
      if (chosen.includes(p)) continue;
      const cells = implicantCells(p);
      const key = setMinus(new Set([...cells].filter((m) => need.has(m))), covered).size;
      if (key > bestKey) {
        best = p;
        bestKey = key;
      }
    }
    chosen.push(best!);
    covered = new Set([...covered, ...implicantCells(best!)]);
  }
  return chosen;
}

function productTerm(pattern: string): string {
  let out = "";
  [...VARS].forEach((name, i) => {
    const bit = pattern[i];
    if (bit === "1") out += name;
    else if (bit === "0") out += name + "'";
  });
  return out || "1";
}

/** (row, column) of a minterm on the map; the row is AB, the column CD. */
function cellOf(minterm: number): [number, number] {
  return [GRAY.indexOf(minterm >> 2), GRAY.indexOf(minterm & 3)];
}

type Piece = [number, number, number, number, boolean, boolean, boolean, boolean];

/** Rectangles (r0, r1, c0, c1, open_left, open_right, open_top, open_bottom) covering a group. */
function pieces(cells: Set<number>): Piece[] {
  const rows = sortedNums(new Set([...cells].map((m) => cellOf(m)[0])));
  const cols = sortedNums(new Set([...cells].map((m) => cellOf(m)[1])));

  const spans = (idx: number[]): [number, number, boolean, boolean][] => {
    if (idx.length === 4) return [[0, 3, false, false]];
    if (idx.length === 2 && idx[0] === 0 && idx[1] === 3) {
      // wraps: pieces at both edges, open towards the edge they continue through
      return [[0, 0, true, false], [3, 3, false, true]];
    }
    if (idx.includes(0) && idx.includes(3)) {
      // three-wide wrap cannot occur for a power-of-two group
      throw new Error(`[${idx.join(", ")}]`);
    }
    return [[idx[0]!, idx[idx.length - 1]!, false, false]];
  };

  const out: Piece[] = [];
  for (const [r0, r1, ot, ob] of spans(rows)) {
    for (const [c0, c1, ol, orr] of spans(cols)) out.push([r0, r1, c0, c1, ol, orr, ot, ob]);
  }
  return out;
}

export function diagram(): Diagram {
  const ones = new Set(MINTERMS);
  const primes = primeImplicants(MINTERMS);
  const cover = chooseCover(MINTERMS, primes);
  const covered = new Set<number>();
  for (const p of cover) for (const m of implicantCells(p)) covered.add(m);
  if (covered.size !== ones.size || [...covered].some((m) => !ones.has(m))) {
    throw new Error("the chosen groups must cover exactly the ones");
  }
  return Diagram.run("Karnaugh map", { theme: "paper" }, (diag) => {
    // Cells.
    for (let m = 0; m < 16; m++) {
      const [r, c] = cellOf(m);
      const [x, y] = [X0 + c * CELL, Y0 + r * CELL];
      diag.polygon([[x, y], [x + CELL, y], [x + CELL, y + CELL], [x, y + CELL]], ones.has(m) ? "1" : "0", {
        style: new Style({
          fill: "#FFFFFF", stroke: "#111111", strokeWidth: 1.2, fontSize: 18,
          textColor: ones.has(m) ? "#000000" : "#999999",
        }),
        obstacle: false,
      });
      diag.text(`m${m}`, { size: 9, color: "#777777" }).at(x + CELL / 2, y + CELL - 17, "bottom_center");
    }
    // Axis labels.
    GRAY.forEach((g, k) => {
      diag.text(`${g >> 1}${g & 1}`, { size: 13 }).at(X0 + k * CELL + CELL / 2, Y0 - 8, "bottom_center");
      diag.text(`${g >> 1}${g & 1}`, { size: 13 }).at(X0 - 10, Y0 + k * CELL + CELL / 2, "right_center");
    });
    diag.text("$CD$", { size: 14 }).at(X0 + 2 * CELL, Y0 - 34, "bottom_center");
    diag.text("$AB$", { size: 14 }).at(X0 - 48, Y0 + 2 * CELL, "right_center");

    // Groups, each inset a little more than the one before so that overlapping groups stay visible.
    cover.forEach((pat, gi) => {
      const colour = COLOURS[gi % COLOURS.length]!;
      const inset = 5.0 + 3.0 * gi;
      for (const [r0, r1, c0, c1, ol, orr, ot, ob] of pieces(implicantCells(pat))) {
        let l = X0 + c0 * CELL + inset;
        let rgt = X0 + (c1 + 1) * CELL - inset;
        let t = Y0 + r0 * CELL + inset;
        let b = Y0 + (r1 + 1) * CELL - inset;
        if (ol) l = X0 + c0 * CELL;
        if (orr) rgt = X0 + (c1 + 1) * CELL;
        if (ot) t = Y0 + r0 * CELL;
        if (ob) b = Y0 + (r1 + 1) * CELL;
        // Open sides: leave out the edge where the group continues over the border of the map.
        const sides: [[number, number], [number, number], boolean][] = [
          [[l, t], [rgt, t], ot], [[rgt, t], [rgt, b], orr], [[rgt, b], [l, b], ob], [[l, b], [l, t], ol],
        ];
        let path = "";
        for (const [a, bpt, isOpen] of sides) {
          if (!isOpen) path += `M ${pyFormatFixed(a[0], 1)} ${pyFormatFixed(a[1], 1)} L ${pyFormatFixed(bpt[0], 1)} ${pyFormatFixed(bpt[1], 1)} `;
        }
        diag.path(path, { style: new Style({ fill: "none", stroke: colour, strokeWidth: 2.4 }), obstacle: false });
      }
    });

    // Legend and result.
    const lx = X0 + 4 * CELL + 50;
    diag.text("**Groups**", { size: 14 }).at(lx, Y0 - 6, "bottom_left");
    cover.forEach((pat, gi) => {
      const y = Y0 + 16 + gi * 38;
      const colour = COLOURS[gi % COLOURS.length]!;
      diag.polyline([[lx, y], [lx + 34, y]], { style: new Style({ stroke: colour, strokeWidth: 3.0 }), obstacle: false });
      const size = implicantCells(pat).size;
      diag.text("$" + productTerm(pat) + "$", { size: 15 }).at(lx + 46, y, "left_center");
      const mins = sortedNums(implicantCells(pat)).map(String).join(",");
      diag.text(`${size} cells: m(${mins})`, { size: 11, color: "#555555" }).at(lx + 120, y, "left_center");
    });
    const expr = cover.map(productTerm).join(" + ");
    const bottom = Y0 + 4 * CELL + 30;
    diag.text("$f(A,B,C,D) = \\sum m(" + MINTERMS.map(String).join(", ") + ")$", { size: 14 }).at(X0 - 80, bottom, "top_left");
    diag.text("$f = " + expr + "$", { size: 16 }).at(X0 - 80, bottom + 30, "top_left");
    diag
      .text(
        `${primes.length} prime implicants found; ${cover.length} cover all ${ones.size} ones. ` +
          "Groups may wrap around the edges of the map.",
        { size: 12, font: "serif", italic: true },
      )
      .at(X0 - 80, bottom + 62, "top_left");
    diag.caption(
      "**Figure 5:** Karnaugh map of a four-variable function with its grouped implicants and minimal sum of products",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
