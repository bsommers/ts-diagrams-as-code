/**
 * Address translation and the cache hierarchy behind one load.
 *
 * A 32-bit virtual address with 4 KiB pages splits into a 10-bit directory
 * index, a 10-bit table index and a 12-bit page offset. The TLB maps the virtual
 * page number to a physical one; on a miss the hardware walks the two-level
 * page table from CR3 and refills the TLB. The page offset passes through
 * untranslated. The physical address then goes down the cache hierarchy; an L1
 * set index and block offset that fit inside the page offset let the L1 be
 * indexed while the TLB is still translating (virtually indexed, physically
 * tagged).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const HOT = "#FFC857";
const FIELD = new Style({ fill: "#1E4A7A", fontSize: 12 });
const TABLE = new Style({ fill: "#16385E", fontSize: 11, radius: 0 });
const PICK = new Style({ fill: HOT, textColor: "#10243D", fontSize: 11, radius: 0 });
const UNIT = new Style({ fill: "#1E4A7A", fontSize: 12 });
const LINE = { routing: "direct", width: 1.3 };
const WALK = { width: 1.3, color: HOT };
const [VA_Y, VA_H] = [90.0, 44.0];
const VA: [number, number][] = [[240.0, 400.0], [400.0, 560.0], [560.0, 720.0]];
const [ROW_H, ROWS, TAB_Y] = [24.0, 7, 240.0];
const [TLB_X, TLB_Y, TLB_W, TLB_H] = [800.0, 220.0, 240.0, 170.0];
const PA_Y = 460.0;
const CACHES: [string, number, string][] = [
  ["**L1-D** 32 KiB, 8-way", 200, "4 cycles"], ["**L2** 1 MiB, 16-way", 260, "~14 cycles"],
  ["**L3** 32 MiB, shared", 320, "~45 cycles"], ["**DRAM**", 380, "~200 cycles"],
];

export function diagram(): Diagram {
  return Diagram.run("Virtual memory translation and cache hierarchy", { theme: "blueprint" }, (diag) => {
    // Virtual address.
    diag.text("**Virtual address** (32 bits)", { size: 13 }).at(VA[0]![0], VA_Y - 34, "bottom_left");
    const labels = ["**directory**\nbits 31-22", "**table**\nbits 21-12", "**page offset**\nbits 11-0"];
    const va = VA.map(([a, b], i) => diag.shape(labels[i]!, { width: b - a, height: VA_H, style: FIELD, fitLabel: false }).at(a, VA_Y) as Shape);

    // The page walk, under the two index fields it uses.
    let cr3!: Shape;
    const tables: [Shape[], number, number][] = [];
    diag.band("On a TLB miss: two-level page walk", { minWidth: 560 }, () => {
      cr3 = diag.shape("**CR3**\ndirectory base", { width: 116, height: 46, style: UNIT }).at(70, TAB_Y) as Shape;
      const picks = [3, 5];
      const names = ["page directory", "page table"];
      VA.slice(0, 2).forEach(([a, b], k) => {
        const [pick, name] = [picks[k]!, names[k]!];
        const x = (a + b) / 2 - 60;
        const cells: Shape[] = [];
        for (let i = 0; i < ROWS; i++) {
          cells.push(
            diag
              .shape(i === pick ? "PTE" : i === ROWS - 1 ? "..." : "", {
                width: 120, height: ROW_H, style: i === pick ? PICK : TABLE, fitLabel: false,
              })
              .at(x, TAB_Y + i * ROW_H) as Shape,
          );
        }
        diag.text(name, { size: 11, italic: true }).at(x + 60, TAB_Y + ROWS * ROW_H + 6, "top_center");
        tables.push([cells, pick, x]);
        diag.text("index", { size: 11, color: HOT }).at((a + b) / 2 + 6, TAB_Y - 26, "left_center");
      });
    });
    const [[dirCells, dirPick, dirX], [ptCells, ptPick, ptX]] = tables as [[Shape[], number, number], [Shape[], number, number]];
    diag.edge(WALK).connect(cr3.anchor("right", 0.5), dirCells[0]!.anchor("left", 0.5));
    diag.edge(WALK).connect(va[0]!.anchor("bottom", 0.5), dirCells[0]!.anchor("top", 0.5));
    diag.edge(WALK).connect(va[1]!.anchor("bottom", 0.5), ptCells[0]!.anchor("top", 0.5));
    diag.connect(dirCells[dirPick]!.anchor("right", 0.5), ptCells[0]!.anchor("left", 0.5), {
      via: [[dirX + 140, TAB_Y + (dirPick + 0.5) * ROW_H], [dirX + 140, TAB_Y + ROW_H / 2]], ...WALK,
    });

    // The TLB, with three of its entries.
    const tlb = diag
      .shape("**TLB**\nfully associative, 64 entries", { width: TLB_W, height: TLB_H, labelPosition: "top", style: UNIT })
      .at(TLB_X, TLB_Y) as Shape;
    ["VPN 0x00C3A  \u2192  PPN 0x1F2B0", "VPN 0x00401  \u2192  PPN 0x07730", "..."].forEach((entry, i) => {
      diag.shape(entry, { width: TLB_W - 30, height: 26, style: TABLE, fitLabel: false }).inside(tlb, "top_left", 15, 64 + i * 32);
    });
    diag.connect([VA[1]![0], VA_Y], tlb.anchor("top", 0.5), {
      via: [[VA[1]![0], VA_Y - 22], [TLB_X + TLB_W / 2, VA_Y - 22]], ...LINE,
    });
    diag.text("VPN (20 bits)", { size: 11 }).at(VA[2]![1] + 12, VA_Y - 26, "bottom_left");
    const refillY = TAB_Y + (ptPick + 0.5) * ROW_H;
    diag.connect(ptCells[ptPick]!.anchor("right", 0.5), [TLB_X, refillY], { routing: "direct", width: 1.3, color: HOT, style: "dashed" });
    diag.text("refill", { size: 11, color: HOT }).at((ptX + 120 + TLB_X) / 2, refillY - 4, "bottom_center");

    // Physical address, and how the L1 reads it.
    const pa = [
      diag.shape("**PPN**\n20 bits", { width: 160, height: VA_H, style: FIELD, fitLabel: false }).at(TLB_X, PA_Y) as Shape,
      diag.shape("**page offset**\n12 bits", { width: 160, height: VA_H, style: FIELD, fitLabel: false }).at(TLB_X + 160, PA_Y) as Shape,
    ];
    diag.text("**Physical address**", { size: 13 }).at(TLB_X + 320, PA_Y - 6, "bottom_right");
    diag.edge(LINE).connect(tlb.anchor("bottom", 1 / 3), pa[0]!.anchor("top", 0.5));
    diag.text("hit", { size: 11 }).at(TLB_X + 86, (TLB_Y + TLB_H + PA_Y) / 2, "left_center");
    // The offset is not translated: it runs under the PA and into its right end.
    const [bypassY, hookX] = [PA_Y + VA_H + 16, TLB_X + 350];
    diag.connect(va[2]!.anchor("bottom", 0.5), pa[1]!.anchor("right", 0.5), {
      via: [[(VA[2]![0] + VA[2]![1]) / 2, bypassY], [hookX, bypassY], [hookX, PA_Y + VA_H / 2]], ...LINE,
    });
    diag.text("page offset, untranslated", { size: 11, italic: true }).at((VA[2]![0] + VA[2]![1]) / 2 + 8, bypassY - 4, "bottom_left");
    const splitY = PA_Y + VA_H + 40;
    const splitSpec: [string, number, number][] = [["tag", TLB_X, 160], ["set (6)", TLB_X + 160, 80], ["byte (6)", TLB_X + 240, 80]];
    const split = splitSpec.map(([text, x, w]) => diag.shape(text, { width: w, height: 26, style: TABLE, fitLabel: false }).at(x, splitY) as Shape);
    diag.text("as the L1 sees it", { size: 11, italic: true }).at(TLB_X + 332, splitY + 13, "left_center");

    // Cache hierarchy, widening as it gets slower.
    const centre = TLB_X + 160;
    let y = splitY + 70;
    const levels: Shape[] = [];
    for (const [label, width, latency] of CACHES) {
      const level = diag.shape(label, { width, height: 44, style: UNIT }).at(centre, y, "top_center") as Shape;
      diag.text(latency, { size: 11, italic: true }).at(centre + width / 2 + 12, y + 22, "left_center");
      levels.push(level);
      y += 74;
    }
    diag.connect(split[0]!.anchor("bottom", 0.5), levels[0]!.anchor("top", 0.25), LINE);
    for (let i = 0; i + 1 < levels.length; i++) {
      const [upper, lower] = [levels[i]!, levels[i + 1]!];
      diag.edge(LINE).connect(upper.anchor("bottom", 0.35), lower.anchor("top", 0.5 - (0.15 * upper.width) / lower.width));
      diag.edge(LINE).connect(lower.anchor("top", 0.5 + (0.15 * upper.width) / lower.width), upper.anchor("bottom", 0.65));
    }
    diag.text("miss \u2193  \u2191 fill", { size: 11, italic: true }).at(centre - 130, splitY + 70 + 44 + 15, "right_center");

    diag
      .text(
        "**Average memory access time**\n" +
          "$\\mathrm{AMAT} = t_1 + m_1 (t_2 + m_2 (t_3 + m_3\\, t_{\\mathrm{mem}}))$\n" +
          "$= 4 + 0.05 (14 + 0.3 (45 + 0.4 \\cdot 200)) \\approx 6.6$ cycles\n\n" +
          "**Effective translation cost**\n" +
          "$t_{\\mathrm{TLB}} + (1 - h_{\\mathrm{TLB}}) \\cdot 2\\, t_{\\mathrm{access}}$\n\n" +
          "*Set index + byte offset = 12 bits = page offset,*\n*so the L1 lookup overlaps the TLB lookup.*",
        { size: 12 },
      )
      .at(70, 560);
    diag.caption("**Figure 7:** Two-level address translation with a TLB, and the cache levels a physical " + "address passes through", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
