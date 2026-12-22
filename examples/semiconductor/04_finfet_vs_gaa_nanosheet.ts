/** FinFET versus gate-all-around nanosheet, as a gate-cut cross-section (schematic). */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
type Hole = [number, number, number, number];
const INK = "#1F2F57";
const [SI, STI, HIK, GATE] = ["#BFC6D2", "#BBD6EE", "#27408B", "#E2A95B"];

export function diagram(): Diagram {
  return Diagram.run("FinFET vs gate-all-around nanosheet (cross-section through the gate, schematic)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });

    const box = (ox: number, x0: number, y0: number, x1: number, y1: number, fill: string, z = -3, hatch = false, holes: Hole[] = []): void => {
      const p: Pt[] = [[ox + x0, 90 + y0], [ox + x1, 90 + y0], [ox + x1, 90 + y1], [ox + x0, 90 + y1]];
      diag.polygon(p, { style: new Style({ fill, stroke: INK, strokeWidth: 1.0 }), z });
      if (hatch) {
        k.hatch(p, {
          angle: 45,
          gap: 6,
          width: 0.5,
          holes: holes.map(([a, b, c, d]): Pt[] => [[ox + a, 90 + b], [ox + c, 90 + b], [ox + c, 90 + d], [ox + a, 90 + d]]),
        });
      }
    };

    const pt = (ox: number, x: number, y: number): Pt => [ox + x, 90 + y];

    const t = 3.0; // high-k thickness (exaggerated)
    // ------------------------------------------------------------ FinFET
    const A = 70.0;
    box(A, 0, 230, 340, 290, SI, -5); // substrate
    box(A, 0, 200, 340, 230, STI, -4, true, [70, 160, 250].map((x): Hole => [x - 12, 200, x + 12, 230])); // STI between fins
    box(A, 20, 50, 320, 200, GATE, -4); // metal gate over STI and fins
    const fins = [70, 160, 250];
    for (const x of fins) {
      box(A, x - 12 - t, 85 - t, x + 12 + t, 200, HIK, -3); // high-k wrapping the fin
      box(A, x - 12, 85, x + 12, 232, SI, -2); // the fin itself
    }
    // ------------------------------------------------------------ GAA
    const B = 560.0;
    box(B, 0, 230, 340, 290, SI, -5);
    box(B, 0, 200, 340, 230, STI, -4, true, [[110, 200, 230, 230]]);
    box(B, 40, 40, 300, 200, GATE, -4);
    box(B, 110, 190, 230, 232, SI, -3); // substrate mesa under the stack
    for (const y0 of [62, 108, 154]) {
      box(B, 80 - t, y0 - t, 260 + t, y0 + 16 + t, HIK, -3);
      box(B, 80, y0, 260, y0 + 16, SI, -2);
    }

    // panel titles
    diag.text("FinFET: gate on three sides", { size: 15 }).at(A + 170, 70, "bottom_center");
    diag.text("Gate-all-around nanosheet: gate on four sides", { size: 15 }).at(B + 170, 70, "bottom_center");

    // FinFET labels and dimensions
    k.leader(pt(A, 70, 170), pt(A, -30, 125), "silicon fin\n(channel)", { anchor: "right_center" });
    k.leader(pt(A, 28, 70), pt(A, -30, 70), "metal gate", { anchor: "right_center" });
    k.leader(pt(A, 250 + 13, 130), pt(A, 370, 125), "high-k\ndielectric", { anchor: "left_center" });
    k.leader(pt(A, 300, 215), pt(A, 370, 215), "STI oxide", { anchor: "left_center" });
    k.leader(pt(A, 300, 270), pt(A, 370, 270), "Si substrate", { anchor: "left_center" });
    k.dimension(pt(A, 58, 85), pt(A, 82, 85), "$W_{fin}$", { offset: -55, side: 1 });

    // GAA labels
    k.leader(pt(B, 170, 70), pt(B, -30, 70), "Si nanosheet\n(channel)", { anchor: "right_center" });
    k.leader(pt(B, 52, 160), pt(B, -30, 165), "metal gate", { anchor: "right_center" });
    k.leader(pt(B, 262, 125), pt(B, 370, 105), "high-k\ndielectric", { anchor: "left_center" });
    k.leader(pt(B, 300, 215), pt(B, 370, 215), "STI oxide", { anchor: "left_center" });
    k.leader(pt(B, 300, 270), pt(B, 370, 270), "Si substrate", { anchor: "left_center" });
    k.dimension(pt(B, 80, 108), pt(B, 260, 108), "$W_{sheet}$", { offset: -88, side: 1 });
    diag.text("current flows into the page (source to drain)", { size: 11.5, color: "#444444" }).at(A + 170, 90 + 320, "top_center");
    diag.text("current flows into the page (source to drain)", { size: 11.5, color: "#444444" }).at(B + 170, 90 + 320, "top_center");
    diag.caption(
      "**Figure 4:** Same gate-cut view of a FinFET and a gate-all-around nanosheet. Schematic, not to scale; " +
        "real devices use several fins or sheets in parallel and a layered work-function metal stack.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
