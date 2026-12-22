/** align(), distribute(), grid snap and lengths in mm and pt (PRIM-09). */
import { Diagram } from "../../src/diagram.js";
import { align, distribute } from "../../src/arrange.js";
import { mm } from "../../src/geometry.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Alignment, grid and units", { theme: "paper", grid: 10 }, (diag) => {
    // Lengths may carry units; the grid then pulls every corner to 10 px.
    const first = diag.shape("90 pt x 12 mm", { width: "90pt", height: "12mm" }).at("15mm", "15mm");
    const row = [first, ...["B", "C", "D"].map((name) => diag.shape(name, { width: "90pt", height: "12mm" }))];
    distribute(row, "right", 30);

    const heights: [string, number][] = [["short", 40], ["medium", 70], ["tall", 100]];
    const tall = heights.map(([name, height]) => diag.shape(name, { width: 90, height }));
    tall[0]!.below(first, { margin: mm(26), align: "left" });
    distribute(tall, "right", 30, "bottom");

    const widths: [string, number][] = [["wide", 160], ["mid", 110], ["narrow", 70]];
    const stack = widths.map(([name, width]) => diag.shape(name, { width, height: 34 }));
    stack[0]!.rightOf(tall[tall.length - 1]!, { margin: 60, align: "bottom" });
    distribute(stack, "above", 12, "right");
    const note = diag.text("bottoms aligned  |  right edges aligned", { size: "9pt" });
    note.below(tall[0]!, { margin: 20, align: "left" });
    align([tall[0]!, note], "left");
    diag.caption("**Figure 9:** Rows and columns set out with align() and distribute()", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
