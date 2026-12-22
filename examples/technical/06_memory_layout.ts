/**
 * Virtual address space of a 32-bit Linux process, with one stack frame enlarged.
 *
 * The segments are drawn as one adjoining column, high addresses at the top.
 * Braces separate kernel space from user space, short arrows show which way the
 * stack and the heap grow, and the current stack frame is drawn again at a
 * larger scale beside the column.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [X, W] = [250.0, 190.0]; // left edge and width of the column
const SMALL = 11.0;
const MAPPED = new Style({ fill: "#E4E4E8", fontSize: 13 });
const KERNEL = new Style({ fill: "#C4C7D0", fontSize: 13 });
const FRAME = new Style({ fill: "#9FA6B8", fontSize: SMALL });
const HOLE = new Style({ fill: "#FFFFFF", dash: "4,3", textColor: "#666666", fontSize: SMALL });
const THIN = { routing: "direct", width: 0.75 };

// (label, height, style), from the highest address down.
const SEGMENTS: [string, number, Style][] = [
  ["**Kernel space**", 64, KERNEL],
  ["**Stack**", 46, MAPPED],
  ["frame of the running function", 22, FRAME],
  ["", 74, HOLE],
  ["**Memory-mapped region**\nshared libraries, mmap()", 54, MAPPED],
  ["", 74, HOLE],
  ["**Heap**", 46, MAPPED],
  ["**BSS** uninitialised data", 34, MAPPED],
  ["**Data** initialised data", 34, MAPPED],
  ["**Text** program code", 40, MAPPED],
  ["reserved", 26, HOLE],
];
// Addresses at the lower edge of a segment, by index into SEGMENTS.
const ADDRESSES: Record<number, string> = { 0: "0xC0000000", 2: "*%esp*", 4: "0x40000000", 5: "*brk*", 9: "0x08048000", 10: "0x00000000" };

export function diagram(): Diagram {
  return Diagram.run("Process memory layout", { theme: "paper" }, (diag) => {
    let y = 60.0;
    const column: Shape[] = [];
    const top: Record<number, number> = {};
    diag.text("0xFFFFFFFF", { size: SMALL }).at(X - 10, y, "right_center");
    SEGMENTS.forEach(([label, height, style], index) => {
      top[index] = y;
      column.push(diag.shape(label, { width: W, height, style, fitLabel: false }).at(X, y));
      y += height;
      if (index in ADDRESSES) diag.text(ADDRESSES[index]!, { size: SMALL }).at(X - 10, y, "right_center");
    });
    const [kernel, stack, frame, gapHi, , gapLo, heap] = column;

    // Growth arrows run into the unmapped holes, each with its remark beyond the tip.
    const grow = { routing: "direct", width: 1.5 };
    diag.connect(frame!.anchor("bottom", 0.5), [X + W / 2, top[3]! + 30], { ...grow });
    diag.text("grows down\n*unmapped*", { size: SMALL, align: "center", color: "#555555" }).inside(
      gapHi!, "bottom_center", 0, -6);
    diag.connect(heap!.anchor("top", 0.5), [X + W / 2, top[6]! - 30], { ...grow });
    diag.text("*unmapped*\ngrows up", { size: SMALL, align: "center", color: "#555555" }).inside(
      gapLo!, "top_center", 0, 6);

    diag.bracket("kernel space\n1 GiB", { side: "left" }).spanning(kernel!, null, 92);
    diag.bracket("user space\n3 GiB", { side: "left" }).spanning(stack!, column[column.length - 1]!, 92);

    // The stack frame again, enlarged.
    const [fx, fw, fh] = [X + W + 130, 180.0, 34.0];
    diag.text("**One stack frame**", { size: 13 }).at(fx + fw / 2, 96, "bottom_center");
    const cells = (
      [
        ["arguments of the call", HOLE], ["return address", FRAME],
        ["saved frame pointer", FRAME], ["local variables", FRAME],
        ["free", HOLE],
      ] as [string, Style][]
    ).map(([label, style], row) =>
      diag.shape(label, { width: fw, height: fh, style, fitLabel: false }).at(fx, 104 + row * fh));
    const dashed = { ...THIN, style: "dashed", arrowHead: false };
    diag.connect(frame!.anchor("right", 0.0), cells[1]!.anchor("left", 0.0), { ...dashed });
    diag.connect(frame!.anchor("right", 1.0), cells[3]!.anchor("left", 1.0), { ...dashed });

    const note = { size: SMALL, head: "triangle", anchor: "left_center" };
    const right = fx + fw + 34;
    diag.leader("*%ebp*", cells[2]!.anchor("right", 0.5), [right, 104 + 2.5 * fh], { ...note });
    diag.leader("*%esp*", [fx + fw, 104 + 4 * fh], [right, 104 + 4 * fh], { ...note });
    diag.text("$\\uparrow$ higher addresses", { size: SMALL, color: "#555555" }).at(
      right, 104 + 0.5 * fh, "left_center");
    diag.text(
      "The shaded cells are pushed by one call. *%ebp* stays fixed for the " +
        "whole call; *%esp* moves as locals are pushed and popped.",
      { size: SMALL, maxWidth: fw, font: "serif", italic: true },
    ).at(fx, 104 + 5 * fh + 14);
    diag.caption("**Figure 6:** Virtual address space of a process and the layout of one stack frame",
      { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
