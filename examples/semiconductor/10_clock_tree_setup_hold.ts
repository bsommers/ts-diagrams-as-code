/** Clock tree skew and the setup / hold check on one flop-to-flop path (schematic, illustrative numbers). */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Shape } from "../../src/elements.js";
import { pyFormatFixed, pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const PX_PER_NS = 200.0;
const [T, T_CQ_MIN, T_MAX, T_SU, T_H, SKEW] = [1.0, 0.15, 0.725, 0.15, 0.06, 0.06]; // ns
// T_CQ_MIN is t_cq + minimum logic delay; T_MAX is t_cq + maximum logic delay.
const SETUP_SLACK = T + SKEW - T_MAX - T_SU;
const HOLD_MARGIN = T_CQ_MIN - T_H - SKEW;
const X0 = 130.0; // launch clock edge, x pixels

const fx = (v: number, n: number): string => pyFormatFixed(v, n);

export function diagram(): Diagram {
  return Diagram.run("Clock tree skew and setup / hold timing (schematic, illustrative numbers)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });

    // ------------------------------------------------------------------ clock tree
    const node = (label: string, x: number, y: number, w = 120, h = 44, fill = "#FFFFFF"): Shape =>
      diag.shape(label, { width: w, height: h, style: new Style({ fill, stroke: INK, strokeWidth: 1.3 }) }).at(x, y);

    const root = node("Clock root\n(PLL output)", 390, 40, 140, 50, "#DDE6F5");
    const b1 = node("Buffer L1a", 200, 140);
    const b2 = node("Buffer L1b", 600, 140);
    const ffs = [
      node("FF1  (launch)\nt = 0.40 ns", 90, 250, 140, 50, "#F4E3C1"),
      node("FF2  (capture)\nt = 0.46 ns", 280, 250, 140, 50, "#F4E3C1"),
      node("FF3\nt = 0.43 ns", 500, 250, 140, 50),
      node("FF4\nt = 0.45 ns", 690, 250, 140, 50),
    ];
    for (const [src, dst] of [[root, b1], [root, b2], [b1, ffs[0]!], [b1, ffs[1]!], [b2, ffs[2]!], [b2, ffs[3]!]] as const) {
      diag.edge({ width: 1.4, color: "#555555" }).connect(src, dst);
    }
    // data path from FF1 through logic into FF2
    const logic = node("combinational\nlogic", 160, 345, 150, 44, "#EEEEEE");
    diag.edge("Q", { color: "#B03060", width: 1.8 }).connect(ffs[0]!.anchor("bottom", 0.4), logic.anchor("left", 0.5));
    diag.edge("D", { color: "#B03060", width: 1.8 }).connect(logic.anchor("right", 0.5), ffs[1]!.anchor("bottom", 0.4));
    diag
      .text(`clock skew = 0.46 - 0.40 = ${fx(SKEW, 2)} ns (balanced by CTS, never exactly zero)`, { size: 12, color: "#444444" })
      .at(520, 345, "left_center");

    // ------------------------------------------------------------------ timing diagram
    const X = (tNs: number): number => X0 + tNs * PX_PER_NS;

    const baseY: Record<string, number> = { launch: 490.0, data: 580.0, capture: 670.0 };
    const H = 34.0;

    const clock = (y: number, delay: number): Pt[] => {
      const pts: Pt[] = [[X(-0.3 + delay), y]];
      let t = -0.0 + delay;
      while (t < 2.05) {
        pts.push([X(t), y], [X(t + 0.015), y - H], [X(t + 0.5), y - H], [X(t + 0.515), y], [X(t + 1.0), y]);
        t += 1.0;
      }
      return pts;
    };

    for (const [name, label] of [["launch", "CLK at FF1"], ["capture", "CLK at FF2"]] as const) {
      diag.text(label, { size: 13 }).at(X0 - 150, baseY[name]! - H / 2, "left_center");
    }
    diag.text("data  Q$\\to$D", { size: 13 }).at(X0 - 150, baseY["data"]! - H / 2, "left_center");
    diag.polyline(clock(baseY["launch"]!, 0.0), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 }) });
    diag.polyline(clock(baseY["capture"]!, SKEW), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 }) });

    // data: two rails that cross inside the unstable windows (hatched)
    const [yHi, yLo] = [baseY["data"]! - H, baseY["data"]!];
    const railsStyle = new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 });
    const windows: Pt[] = [[T_CQ_MIN, T_MAX], [T_CQ_MIN + T, T_MAX + T]];
    const last = X(2.05);
    diag.polyline([[X(-0.3), yHi], [X(windows[0]![0]), yHi]], { style: railsStyle });
    diag.polyline([[X(-0.3), yLo], [X(windows[0]![0]), yLo]], { style: railsStyle });
    windows.forEach(([a, b], i) => {
      const poly: Pt[] = [[X(a), yHi], [X(b), yHi], [X(b), yLo], [X(a), yLo]];
      diag.polygon(poly, { style: new Style({ fill: "#FBFBFB", stroke: INK, strokeWidth: 1.0 }), z: -3 });
      k.hatch(poly, { angle: 45, gap: 5, width: 0.6 });
      const nxt = i + 1 < windows.length ? X(windows[i + 1]![0]) : last;
      for (const yy of [yHi, yLo]) {
        diag.polyline([[X(b), yy], [nxt, yy]], { style: railsStyle });
      }
    });
    diag.text("may change", { size: 11, color: "#444444" }).at(X(pySum(windows[0]!) / 2), yHi - 10, "bottom_center");

    // guides at launch and capture edges
    const [top, bot] = [baseY["launch"]! - H - 24, baseY["capture"]! + 14];
    k.hiddenLine([[X(0), top], [X(0), bot]]);
    k.hiddenLine([[X(T + SKEW), top], [X(T + SKEW), bot]]);
    diag.text("launch edge", { size: 12 }).at(X(0), top - 4, "bottom_center");
    diag.text("capture edge", { size: 12 }).at(X(T + SKEW), top - 4, "bottom_center");

    // dimensions
    k.dimension([X(0), yLo + 14], [X(T_MAX), yLo + 14], `$t_{cq} + t_{logic,max} = ${fx(T_MAX, 3)}$ ns`, { offset: 20, side: 1 });
    const xe = X(T + SKEW);
    for (const [x0, x1, col] of [[xe - T_SU * PX_PER_NS, xe, "#4C8BD0"], [xe, xe + T_H * PX_PER_NS, "#E08A2E"]] as const) {
      diag.polygon([[x0, top + 20], [x1, top + 20], [x1, bot], [x0, bot]], {
        style: new Style({ fill: col, stroke: "none", strokeWidth: 0, fillOpacity: 0.35 }),
        z: -4,
      });
    }
    diag.text("$t_{su}$", { size: 12 }).at(xe - 4, bot + 4, "top_right");
    diag.text("$t_h$", { size: 12 }).at(xe + T_H * PX_PER_NS + 3, bot + 4, "top_left");

    // equations
    diag
      .text(
        "Setup:  $T + t_{skew} \\ge t_{cq} + t_{logic,max} + t_{su}$" +
          `   (${fx(T + SKEW, 2)} $\\ge$ ${fx(T_MAX + T_SU, 3)},  slack ${fx(SETUP_SLACK, 3)} ns)\n` +
          "Hold:  $t_{cq} + t_{logic,min} \\ge t_h + t_{skew}$" +
          `   (${fx(T_CQ_MIN, 2)} $\\ge$ ${fx(T_H + SKEW, 2)},  margin ${fx(HOLD_MARGIN, 2)} ns)\n` +
          "$t_{skew}$ = capture clock arrival minus launch clock arrival; later capture helps setup and hurts hold.",
        { size: 12.5 },
      )
      .at(X0 - 150, baseY["capture"]! + 60, "top_left");
    diag.caption("**Figure 10:** Clock tree skew and the setup / hold check on one flop-to-flop path. " + "Schematic with illustrative numbers.", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
