/** A clock tree from PLL to clock domains, the crossings between them, and one CDC through a two-flop synchronizer. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Shape } from "../../src/elements.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];
const INK = "#1F2F57";
const SYNC_COL = "#2E7D4F";
const ASYNC_COL = "#B03060";
const [F_XTAL, F_REF, MULT_A, MULT_B] = [25.0, 100.0, 80, 4]; // MHz, MHz, x, x
const F_VCO = F_XTAL * MULT_A; // 2000 MHz
const DIV: Record<string, number> = { core: 2, periph: 8, bus: 4 };
const F_DOM: Record<string, number> = {};
for (const [k, v] of Object.entries(DIV)) F_DOM[k] = F_VCO / v;
const F_IO = F_REF * MULT_B; // 400 MHz

// --- timing of the crossing (ns) -------------------------------------------------
const T_BUS = 1000.0 / F_DOM["bus"]!; // 2.0
const T_IO = 1000.0 / F_IO; // 2.5
const PHASE_IO = 0.6; // io_clk rising edges at PHASE_IO + n * T_IO: no fixed relation to the bus clock
const T_CQ = 0.15;
const T_REQ = T_BUS; // bus edge that launches the request
const REQ_Q = T_REQ + T_CQ;
const IO_EDGES = [0, 1, 2, 3, 4].map((n) => PHASE_IO + n * T_IO);
const CAP1 = IO_EDGES.find((t) => t > REQ_Q + 0.1)!; // first io edge after the request settles
const CAP2 = CAP1 + T_IO;
const T_RESOLVE = 0.45; // window in which ff1 may be metastable
const LATENCY = CAP2 + T_CQ - REQ_Q;
const WINDOW = 9.0;
const PX_PER_NS = 80.0;
const X0 = 190.0;

const fx = (v: number, n: number): string => pyFormatFixed(v, n);

export function diagram(): Diagram {
  return Diagram.run("Clock tree, clock domains and a clock domain crossing (schematic, illustrative numbers)", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { size: 11.5 });

    const node = (label: string, x: number, y: number, w = 140, h = 50, fill = "#FFFFFF"): Shape =>
      diag.shape(label, { width: w, height: h, style: new Style({ fill, stroke: INK, strokeWidth: 1.3 }) }).at(x, y);

    // ------------------------------------------------------------------ clock tree
    const xtal = node("Crystal\n25 MHz", 40, 40, 110, 50, "#EEEEEE");
    const pllA = node(`PLL A  (x${String(MULT_A)})\nVCO ${fx(F_VCO / 1000, 1)} GHz`, 220, 40, 160, 56, "#DDE6F5");
    const ref = node("Ref clock\n100 MHz", 790, 40, 110, 50, "#EEEEEE");
    const pllB = node(`PLL B  (x${String(MULT_B)})\n${fx(F_IO, 0)} MHz`, 940, 40, 130, 56, "#DDE6F5");
    diag.edge({ width: 1.4, color: "#555555" }).connect(xtal, pllA);
    diag.edge({ width: 1.4, color: "#555555" }).connect(ref, pllB);

    const domX: Record<string, number> = { core: 40, periph: 300, bus: 560, io: 940 };
    const [domY, domW, domH] = [290, 150, 64];
    const divNodes = new Map<string, Shape>();
    for (const name of ["core", "periph", "bus"]) {
      divNodes.set(name, node(`/${String(DIV[name])}`, domX[name]! + 35, 170, 80, 40, "#F4E3C1"));
    }
    const doms: Record<string, Shape> = {
      core: node(`core_clk\n${fx(F_DOM["core"]!, 0)} MHz, T = ${fx(1000 / F_DOM["core"]!, 1)} ns`, domX["core"]!, domY, domW, domH, "#DCEBFA"),
      bus: node(`bus_clk\n${fx(F_DOM["bus"]!, 0)} MHz, T = ${fx(1000 / F_DOM["bus"]!, 1)} ns`, domX["bus"]!, domY, domW, domH, "#DCEBFA"),
      periph: node(`periph_clk\n${fx(F_DOM["periph"]!, 0)} MHz, T = ${fx(1000 / F_DOM["periph"]!, 1)} ns`, domX["periph"]!, domY, domW, domH, "#DCEBFA"),
      io: node(`io_clk\n${fx(F_IO, 0)} MHz, T = ${fx(T_IO, 1)} ns`, domX["io"]!, domY, domW, domH, "#F5D5DE"),
    };
    const pllAnchor: Record<string, number> = { core: 0.2, periph: 0.5, bus: 0.8 };
    for (const [name, dNode] of divNodes) {
      diag.edge({ width: 1.4, color: "#555555", routing: "orthogonal" }).connect(pllA.anchor("bottom", pllAnchor[name]!), dNode.anchor("top", 0.5));
      diag.edge({ width: 1.4, color: "#555555" }).connect(dNode, doms[name]!);
    }
    diag.edge({ width: 1.4, color: "#555555", routing: "orthogonal" }).connect(pllB.anchor("bottom", 0.5), doms["io"]!.anchor("top", 0.5));

    // clock domain crossings
    diag.edge("sync 4:1", { width: 2.0, color: SYNC_COL }).connect(doms["core"], doms["periph"]);
    diag.edge("sync 1:2", { width: 2.0, color: SYNC_COL }).connect(doms["periph"], doms["bus"]);
    diag.edge("async: 2-FF sync (control)\nasync FIFO (data)", { width: 2.0, color: ASYNC_COL, style: "dashed" }).connect(doms["bus"], doms["io"]);
    diag.text("Same VCO, fixed ratio: timed by STA, no synchronizer.", { size: 11, color: SYNC_COL }).at(40, 375, "left_center");
    diag.text("Separate PLL, no phase relation: the crossing is a CDC.", { size: 11, color: ASYNC_COL }).at(560, 375, "left_center");

    // ------------------------------------------------------------------ timing diagram
    const X = (tNs: number): number => X0 + tNs * PX_PER_NS;

    const H = 30.0;
    const lanes: Record<string, number> = { bus: 470.0, io: 535.0, req: 600.0, ff1: 665.0, ff2: 730.0 };
    const labels: Record<string, string> = {
      bus: "bus_clk (500 MHz)", io: "io_clk (400 MHz)", req: "req  (bus domain)",
      ff1: "sync_ff1  (io domain)", ff2: "sync_ff2  (io domain)",
    };
    for (const [key, y] of Object.entries(lanes)) {
      diag.text(labels[key]!, { size: 12.5 }).at(X0 - 175, y - H / 2, "left_center");
    }
    const wave = new Style({ fill: "none", stroke: INK, strokeWidth: 1.8 });

    const clock = (y: number, period: number, phase: number): Pt[] => {
      const pts: Pt[] = [[X(0), y]];
      let t = phase;
      while (t < WINDOW) {
        pts.push([X(t), y], [X(t + 0.01), y - H], [X(t + period / 2), y - H], [X(t + period / 2 + 0.01), y], [X(t + period), y]);
        t += period;
      }
      return pts.map(([px, py]): Pt => [Math.min(px, X(WINDOW)), py]);
    };

    diag.polyline(clock(lanes["bus"]!, T_BUS, 0.0), { style: wave });
    diag.polyline(clock(lanes["io"]!, T_IO, PHASE_IO), { style: wave });

    const step = (y: number, tRise: number): void => {
      diag.polyline([[X(0), y], [X(tRise), y], [X(tRise + 0.02), y - H], [X(WINDOW), y - H]], { style: wave });
    };

    step(lanes["req"]!, REQ_Q);
    // ff1: high after capture edge; unstable (metastable) for T_RESOLVE after the edge
    const y1 = lanes["ff1"]!;
    const meta: Pt[] = [[X(CAP1 + T_CQ), y1], [X(CAP1 + T_CQ + T_RESOLVE), y1], [X(CAP1 + T_CQ + T_RESOLVE), y1 - H], [X(CAP1 + T_CQ), y1 - H]];
    diag.polyline([[X(0), y1], [X(CAP1 + T_CQ), y1]], { style: wave });
    diag.polyline([[X(CAP1 + T_CQ + T_RESOLVE), y1 - H], [X(WINDOW), y1 - H]], { style: wave });
    diag.polygon(meta, { style: new Style({ fill: "#FBFBFB", stroke: INK, strokeWidth: 1.0 }), z: -3 });
    k.hatch(meta, { angle: 45, gap: 5, width: 0.6 });
    diag.polyline([[X(CAP1 + T_CQ), y1], [X(CAP1 + T_CQ + T_RESOLVE), y1]], { style: wave });
    diag.polyline([[X(CAP1 + T_CQ), y1 - H], [X(CAP1 + T_CQ + T_RESOLVE), y1 - H]], { style: wave });
    diag.text("may be metastable", { size: 11, color: "#444444" }).at(X(CAP1 + T_CQ + T_RESOLVE / 2), y1 - H - 10, "bottom_center");
    step(lanes["ff2"]!, CAP2 + T_CQ);

    // guides at the edges that matter
    const [top, bot] = [lanes["bus"]! - H - 24, lanes["ff2"]! + 16];
    for (const [t, name] of [[T_REQ, "launch\n(bus edge)"], [CAP1, "capture 1\n(io edge)"], [CAP2, "capture 2\n(io edge)"]] as const) {
      k.hiddenLine([[X(t), top], [X(t), bot]]);
      diag.text(name, { size: 11 }).at(X(t), top - 2, "bottom_center");
    }
    k.dimension([X(REQ_Q), lanes["ff2"]! + 24], [X(CAP2 + T_CQ), lanes["ff2"]! + 24], `CDC latency = ${fx(LATENCY, 2)} ns`, { offset: 18, side: 1 });

    diag
      .text(
        "The request reaches the io domain 2 io_clk edges after it was launched; the synchronizer trades\n" +
          "that latency for a metastability resolution time of one full period: " +
          `$t_r \\approx T_{io} - t_{cq} - t_{su} \\le ${fx(T_IO, 1)}$ ns.\n` +
          "$MTBF = e^{t_r / \\tau} / (T_0 \\, f_{clk} \\, f_{data})$, so each added synchronizer stage multiplies it by $e^{T/\\tau}$.",
        { size: 12.5 },
      )
      .at(X0 - 175, lanes["ff2"]! + 70, "top_left");
    diag.caption(
      "**Figure 11:** A clock tree from PLL to clock domains, the synchronous and asynchronous " +
        "crossings between them, and the timing of one crossing through a two-flop synchronizer. " +
        "Schematic with illustrative numbers.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
