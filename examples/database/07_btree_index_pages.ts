/**
 * Example architecture: B+-Tree Index Page Structure (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [KEY_W, PTR_W, CELL_H] = [40.0, 16.0, 30.0];
const KEY = new Style({ fill: "#FFFFFF", fontSize: 13 });
const PTR = new Style({ fill: "#D9D9DE", fontSize: 11 });
const HEADER = new Style({ fill: "#E4E4E8", fontSize: 11 });
const TUPLE = new Style({ fill: "#C9CDD6", fontSize: 11 });
const SPECIAL = new Style({ fill: "#B9BECB", fontSize: 11 });
const FRAME = new Style({ fill: "#FFFFFF" });
const SMALL = 11.0;
const LEAVES = [[5, 12, 21], [30, 41, 52], [60, 74, 88]];
const LEAF_X = [60.0, 280.0, 500.0];
const [ROOT_Y, LEAF_Y] = [90.0, 210.0];
const [PAGE_X, PAGE_Y, PAGE_W] = [60.0, 330.0, 562.0];
const GAP = 104.0; // free space between the line pointers and the tuples

export function diagram(): Diagram {
  return Diagram.run("B+-Tree Index Page Structure", { theme: "paper" }, (diag) => {
    const cell = (label: string, width: number, x: number, y: number, style: Style): Shape =>
      diag.shape(label, { width, height: CELL_H, style, fitLabel: false }).at(x, y);

    // Root: P0 30 P1 60 P2, centred over the leaves.
    const leafW = 3 * KEY_W + PTR_W;
    const rootW = 2 * KEY_W + 3 * PTR_W;
    let x = (LEAF_X[0]! + LEAF_X[2]! + leafW) / 2 - rootW / 2;
    const rootPtrs: number[] = [];
    for (const key of [30, 60, null]) {
      cell("", PTR_W, x, ROOT_Y, PTR);
      rootPtrs.push(x);
      x += PTR_W;
      if (key !== null) {
        cell(String(key), KEY_W, x, ROOT_Y, KEY);
        x += KEY_W;
      }
    }

    // Leaves: three keys then the right-sibling pointer.
    const nextPtrs: number[] = [];
    LEAVES.forEach((keys, li) => {
      const lx = LEAF_X[li]!;
      cell(String(keys[0]), KEY_W, lx, LEAF_Y, KEY);
      keys.slice(1).forEach((key, j0) => {
        const j = j0 + 1;
        cell(String(key), KEY_W, lx + j * KEY_W, LEAF_Y, KEY);
      });
      cell("", PTR_W, lx + 3 * KEY_W, LEAF_Y, PTR);
      nextPtrs.push(lx + 3 * KEY_W);
    });

    const line = { routing: "direct", width: 1.0, head: "triangle", arrowSize: 0.8 };
    rootPtrs.forEach((ptr, i) => {
      const lx = LEAF_X[i]!;
      diag.point(ptr + PTR_W / 2, ROOT_Y + CELL_H / 2, { dot: true });
      diag.connect([ptr + PTR_W / 2, ROOT_Y + CELL_H / 2], [lx + leafW / 2, LEAF_Y], line);
    });
    nextPtrs.slice(0, 2).forEach((ptr, i) => {
      const lx = LEAF_X.slice(1)[i]!;
      diag.point(ptr + PTR_W / 2, LEAF_Y + CELL_H / 2, { dot: true });
      diag.connect([ptr + PTR_W / 2, LEAF_Y + CELL_H / 2], [lx, LEAF_Y + CELL_H / 2], line);
    });
    diag.text("$\\emptyset$", { size: 12 }).at(LEAF_X[2]! + leafW + 8, LEAF_Y + CELL_H / 2, "left_center");

    diag.text("**root**  level 1", { size: SMALL }).at(LEAF_X[0]!, ROOT_Y + CELL_H / 2, "left_center");
    diag.text("**leaves**  level 0", { size: SMALL }).at(LEAF_X[0]!, LEAF_Y - 10, "bottom_left");
    diag.text("$k < 30$", { size: SMALL }).at(LEAF_X[0]! + leafW / 2 + 34, 160, "right_center");
    diag.text("$30 \\leq k < 60$", { size: SMALL }).at(LEAF_X[1]! + leafW / 2 + 8, 160, "left_center");
    diag.text("$k \\geq 60$", { size: SMALL }).at(LEAF_X[2]! + leafW / 2 - 34, 160, "left_center");
    diag
      .text(
        "Height $h = \\lceil \\log\\nolimits_{f} N \\rceil$ for fan-out $f$:\n" +
          "with $f = 400$, three levels index $6.4 \\times 10^{7}$ keys.",
        { size: 12, font: "serif", italic: true },
      )
      .at(LEAF_X[2]! + leafW + 40, ROOT_Y - 4);

    // The middle leaf enlarged as a slotted page.
    const frame = diag.shape("", { width: PAGE_W, height: 4 * CELL_H + GAP, style: FRAME, fitLabel: false }).at(PAGE_X, PAGE_Y);
    let row = 0.0;
    x = 0.0;
    for (const [label, width] of [["pd_lsn", 120], ["pd_lower", 100], ["pd_upper", 100], ["pd_special", 112], ["flags", 130]] as const) {
      diag.shape(label, { width, height: CELL_H, style: HEADER, fitLabel: false }).inside(frame, "top_left", x, row);
      x += width;
    }
    row += CELL_H;
    const lps: Shape[] = [];
    for (let i = 0; i < 3; i++) {
      lps.push(diag.shape(`lp${i + 1}`, { width: 48, height: CELL_H, style: PTR, fitLabel: false }).inside(frame, "top_left", i * 48, row));
    }
    diag.text("free space", { size: SMALL, italic: true, color: "#666666" }).inside(frame, "top_left", 400, row + 8);
    row += CELL_H + GAP;
    const tupleRow = row;
    const tuples: Shape[] = [];
    x = PAGE_W - 3 * 110;
    for (const key of [52, 41, 30]) {
      tuples.push(diag.shape(`(${key}, TID)`, { width: 110, height: CELL_H, style: TUPLE, fitLabel: false }).inside(frame, "top_left", x, row));
      x += 110;
    }
    row += CELL_H;
    diag
      .shape("special: btpo_prev | btpo_next | level 0", { width: PAGE_W, height: CELL_H, style: SPECIAL, fitLabel: false })
      .inside(frame, "top_left", 0, row);

    const curve = { routing: "direct", width: 0.9, head: "triangle", arrowSize: 0.7 };
    const rev = [...tuples].reverse();
    lps.forEach((lp, i) => {
      diag.connect(lp.anchor("bottom", 0.5), rev[i]!.anchor("top", 0.5), curve);
    });

    const grow = { routing: "direct", width: 1.5 };
    diag.connect([PAGE_X + 154, PAGE_Y + 1.5 * CELL_H], [PAGE_X + 204, PAGE_Y + 1.5 * CELL_H], grow);
    diag.connect(
      [PAGE_X + PAGE_W - 340, PAGE_Y + tupleRow + CELL_H / 2],
      [PAGE_X + PAGE_W - 390, PAGE_Y + tupleRow + CELL_H / 2],
      grow,
    );

    const zoom = { routing: "direct", width: 0.75, style: "dashed", arrowHead: false };
    diag.connect([LEAF_X[1]!, LEAF_Y + CELL_H], [PAGE_X, PAGE_Y], zoom);
    diag.connect([LEAF_X[1]! + leafW, LEAF_Y + CELL_H], [PAGE_X + PAGE_W, PAGE_Y], zoom);

    diag.bracket("8 KiB page", { side: "right" }).spanning(frame, null, 12);
    diag
      .text(
        "Line pointers grow forward from *pd_lower*;\n" +
          "tuples grow back from *pd_upper*. A page\n" +
          "splits when the two would meet.",
        { size: 12, font: "serif", italic: true },
      )
      .at(PAGE_X + PAGE_W + 110, PAGE_Y + 80);
    diag.caption("**Figure 7:** A B+-tree of order 4 and the slotted layout of its middle leaf page", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
