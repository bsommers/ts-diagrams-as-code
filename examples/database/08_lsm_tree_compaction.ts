/**
 * Example architecture: LSM-Tree Levelled Compaction (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [KX, KW] = [220.0, 560.0]; // key axis: left edge and width
const FILE = new Style({ fill: "#FFFFFF", fontSize: 11 });
const PICKED = new Style({ fill: "#9FA6B8", fontSize: 11 });
const HIT = new Style({ fill: "#C9CDD6", fontSize: 11 });
const MEM = new Style({ fill: "#E9E9EC", fontSize: 13 });
const FH = 26.0;
const BAND_W = 760.0;
const SMALL = 11.0;
const ARROW = { routing: "direct", width: 1.2, head: "triangle", arrowSize: 0.8 };
// Level -> (y, size label, number of files)
const LEVELS: [number, [number, string, number]][] = [
  [1, [400.0, "10 MB", 4]],
  [2, [492.0, "100 MB", 8]],
  [3, [570.0, "1 GB", 16]],
];
const PICK = [1, 1]; // the L1 file being compacted: level, index

export function diagram(): Diagram {
  return Diagram.run("LSM-Tree Levelled Compaction", { theme: "paper" }, (diag) => {
    const cMem = diag.band("In memory", { notes: ["Sorted skip lists;", "reads check these first."], minWidth: BAND_W });
    cMem.enter();
    const memtable = diag.shape("**Memtable**\nmutable, 64 MB", { width: 190, height: 50, style: MEM }).at(KX, 100);
    const frozen = diag.shape("**Immutable memtable**\nawaiting flush", { width: 190, height: 50, style: MEM }).at(KX + 300, 100);
    diag.text("*freeze*", { size: SMALL }).at(KX + 245, 120, "bottom_center");
    cMem.exit();

    const cDisk = diag.band("On disk", {
      notes: ["L0 files overlap;", "each lower level is one", "sorted run of disjoint", "files, $T = 10\\times$ larger."],
      minWidth: BAND_W,
    });
    cDisk.enter();
    const wal = diag
      .shape("**Write-ahead log**  append-only", { width: 260, height: 34, style: new Style({ fill: "#FFFFFF", fontSize: 12 }) })
      .at(KX, 250);
    // L0: three flushed files with overlapping key ranges, on two sub-rows.
    const l0 = [
      diag.shape("k: a–h", { width: 210, height: FH, style: FILE }).at(KX, 310),
      diag.shape("k: e–p", { width: 230, height: FH, style: FILE }).at(KX + 150, 340),
      diag.shape("k: m–z", { width: 250, height: FH, style: FILE }).at(KX + 310, 310),
    ];
    const files = new Map<string, Shape>();
    for (const [level, [y, , count]] of LEVELS) {
      const pitch = KW / count;
      for (let i = 0; i < count; i++) {
        let style = FILE;
        if (level === PICK[0] && i === PICK[1]) style = PICKED;
        else if (level === PICK[0]! + 1 && (i === 2 || i === 3)) style = HIT;
        const label = count <= 8 ? `SST ${i + 1}` : "";
        files.set(`${level},${i}`, diag.shape(label, { width: pitch - 4, height: FH, style, fitLabel: false }).at(KX + i * pitch, y));
      }
    }
    diag.text("**L0**  flushed", { size: SMALL }).at(KX - 14, 338, "right_center");
    for (const [level, [y, size]] of LEVELS) {
      diag.text(`**L${level}**  ${size}`, { size: SMALL }).at(KX - 14, y + FH / 2, "right_center");
    }
    diag.text("*flush*", { size: SMALL }).at(KX + 460, 276, "left_center");
    diag.text("*compact all of L0*", { size: SMALL }).at(KX + 232, 383, "left_center");
    diag.leader(
      "picked file and the L2 files it\noverlaps: merge-sort them and\ndrop shadowed versions",
      files.get("2,3")!.anchor("top", 0.75),
      [KX + 300, 434],
      { anchor: "top_left", head: "circle" },
    );
    cDisk.exit();

    // The write path.
    diag.text("**put**$(k, v)$", { size: 13 }).at(20, 125, "left_center");
    const fork = diag.point(105, 125, { dot: true });
    diag.connect([88, 125], fork, { routing: "direct", width: 1.2, arrowHead: false });
    diag.connect(fork, memtable.anchor("left", 0.5), ARROW);
    diag.connect(fork, wal.anchor("left", 0.5), { via: [[105, 267]], ...ARROW });
    diag.connect(memtable.anchor("right", 0.5), frozen.anchor("left", 0.5), ARROW);
    diag.connect(frozen.anchor("bottom", 0.8), l0[2]!.anchor("top", 142 / 250), ARROW);

    // Compaction L0 -> L1 and the picked L1 file -> its overlap in L2.
    diag.connect(l0[1]!.anchor("bottom", 0.3), files.get("1,1")!.anchor("top", 79 / 136), ARROW);
    diag.connect(files.get("1,1")!.anchor("bottom", 0.5), files.get("2,2")!.anchor("top", 1.0), ARROW);
    diag
      .text(
        "*get*$(k)$ checks the memtables, every L0 file, then at most one file per level; " +
          "a Bloom filter per SSTable skips most of them. Leveling gives write amplification " +
          "$W \\approx T \\cdot L$ for $L$ levels.",
        { size: 12, font: "serif", italic: true, maxWidth: BAND_W },
      )
      .at(60, 624);
    diag.caption("**Figure 8:** Write path and levelled compaction in an LSM tree", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
