/**
 * A hash table with separate chaining, and one lookup traced through it.
 *
 * Eight keys are inserted into $m = 7$ buckets with $h(k) = k \bmod 7$. Each
 * bucket holds the head pointer of a singly linked list; a new key is pushed on
 * the front of its chain, so the newest key comes first. A slash in a pointer
 * cell is NULL. The highlighted path follows ``search(17)``: hash, index, then
 * walk the chain of bucket 3 until the key matches.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { pyMod } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];

const M = 7;
const KEYS = [14, 22, 8, 3, 17, 31, 12, 26]; // in insertion order
const [X_TABLE, TOP, ROW] = [300.0, 70.0, 46.0];
const [SLOT_W, SLOT_H] = [64.0, 34.0];
const [KEY_W, PTR_W, GAP] = [50.0, 24.0, 44.0];
const SLOT = new Style({ radius: 0, shadow: false, fill: "#EEE8D5", fontSize: 12 });
const CELL = new Style({ radius: 0, shadow: false, fill: "#FDF6E3", fontSize: 14 });
const PTR = new Style({ radius: 0, shadow: false, fill: "#FDF6E3" });
const HOT = new Style({ radius: 0, shadow: false, fill: "#F5D67B", stroke: "#B58900", strokeWidth: 1.8, fontSize: 14 });
const NULL = new Style({ fill: "none", stroke: "#657B83", strokeWidth: 1.0 });
const LINK = { routing: "direct", width: 1.2, arrowSize: 0.8 };
const TRACE = { width: 2.0, color: "#CB4B16" };

/** Bucket -> keys, newest first (insertion at the head). */
function chains(): Map<number, number[]> {
  const table = new Map<number, number[]>();
  for (let i = 0; i < M; i++) table.set(i, []);
  for (const key of KEYS) table.get(pyMod(key, M))!.unshift(key);
  return table;
}

export function diagram(): Diagram {
  const table = chains();
  return Diagram.run("Hash table with separate chaining", { theme: "solarized_light" }, (diag) => {
    const nullSlash = (x: number, y: number, w: number, h: number): void => {
      diag.polyline([[x + 4, y + h - 4], [x + w - 4, y + 4]], { style: NULL });
    };

    diag.text("**bucket array** $T[0..6]$", { size: 13 }).at(X_TABLE + SLOT_W / 2, TOP - 12, "bottom_center");
    diag.text("**chains** (singly linked lists)", { size: 13 }).at(X_TABLE + SLOT_W + GAP, TOP - 12, "bottom_left");

    const slots: Shape[] = [];
    for (let i = 0; i < M; i++) {
      const y = TOP + i * ROW;
      const slot = diag.shape("", { width: SLOT_W, height: SLOT_H, style: SLOT }).at(X_TABLE, y) as Shape;
      diag.text(`*${i}*`, { size: 12, color: "#657B83" }).inside(slot, "left_center", 7, 0);
      slots.push(slot);
      const chain = table.get(i)!;
      if (chain.length === 0) {
        nullSlash(X_TABLE + SLOT_W / 2, y, SLOT_W / 2, SLOT_H);
        continue;
      }
      let x = X_TABLE + SLOT_W + GAP;
      diag.point(X_TABLE + SLOT_W * 0.72, y + SLOT_H / 2, { dot: true, radius: 3.0 });
      let prevTail: Pt = [X_TABLE + SLOT_W * 0.72, y + SLOT_H / 2];
      chain.forEach((key, j) => {
        const hot = i === pyMod(17, M) && chain.indexOf(17) >= j;
        const cell = diag.shape(String(key), { width: KEY_W, height: SLOT_H, style: hot ? HOT : CELL }).at(x, y) as Shape;
        diag.shape("", { width: PTR_W, height: SLOT_H, style: PTR }).at(x + KEY_W, y);
        diag.connect(prevTail, cell.anchor("left", 0.5), { ...LINK, ...(hot ? TRACE : {}) });
        const tail: Pt = [x + KEY_W + PTR_W / 2, y + SLOT_H / 2];
        if (j === chain.length - 1) nullSlash(x + KEY_W, y, PTR_W, SLOT_H);
        else diag.point(tail[0], tail[1], { dot: true, radius: 3.0 });
        prevTail = tail;
        x += KEY_W + PTR_W + GAP;
      });
    }

    // The lookup: key -> hash function -> bucket index.
    const query = diag
      .shape("**search(17)**", { width: 120, height: 38, style: new Style({ fill: "#FDF6E3", fontSize: 13 }) })
      .at(40, TOP + 3 * ROW - 70);
    const hashf = diag
      .shape("$h(k) = k \\operatorname{mod} 7$\n$h(17) = 3$", { width: 130, height: 52, style: new Style({ fill: "#EEE8D5", fontSize: 13 }) })
      .at(35, TOP + 3 * ROW - 9);
    diag.edge(TRACE).connect(query, hashf);
    diag.edge(TRACE).connect(hashf.anchor("right", 0.5), slots[3]!.anchor("left", 0.5));
    diag
      .text("compare 31, then 17: found\nafter 2 probes", { size: 12, italic: true, color: "#CB4B16" })
      .at(X_TABLE + SLOT_W + GAP, TOP + 3 * ROW + SLOT_H + 3);

    diag
      .text(
        "Load factor $\\alpha = n / m = 8 / 7 \\approx 1.14$.\n" +
          "Expected search cost $\\Theta(1 + \\alpha)$\nunder simple uniform hashing;\n" +
          "insert at the head is $O(1)$,\nworst-case search $\\Theta(n)$.",
        { size: 12, font: "serif" },
      )
      .at(40, TOP + 4 * ROW + 30);
    diag.text("*inserted in order:* " + KEYS.map(String).join(", "), { size: 12, color: "#657B83" }).at(40, TOP + 12);
    diag.caption("**Figure 1:** Separate chaining with head insertion; the lookup of key 17 is traced in orange", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
