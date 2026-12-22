/**
 * SPI mode 0 timing: one byte exchanged in each direction while chip select is low.
 *
 * Chip select, SCLK, MOSI and MISO are drawn as logic waveforms for the bytes 0xA5 (controller to
 * peripheral) and 0x3C (peripheral to controller). In mode 0 (CPOL = 0, CPHA = 0) data changes on
 * the falling clock edge and is sampled on the rising edge, most significant bit first.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { INK, seg } from "./_symbols.js";
import type { Pt } from "./_symbols.js";
import { pyFormatG } from "../../src/py/format.js";

const F_SCLK = 1e6; // hertz
const [MOSI_BYTE, MISO_BYTE] = [0xa5, 0x3c];
const [X0, SLOT, EDGE, HALF] = [190.0, 62.0, 5.0, 14.0]; // first bit, bit width, edge slope, half swing in px
const [BLUE, RED, GREEN] = ["#1F2F57", "#9C2F2F", "#2F6B3A"];
const SIG = new Style({ fill: "none", stroke: BLUE, strokeWidth: 2.2 });
const hex2 = (n: number): string => n.toString(16).toUpperCase().padStart(2, "0");
const bin8 = (n: number): string => n.toString(2).padStart(8, "0");

function bits(byte: number): number[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (byte >> (7 - k)) & 1);
}

/** Path for a logic signal: `edges` is [(x, level)], level 1 high, 0 low; first entry sets the start. */
function digital(y: number, edges: [number, number][]): string {
  const pts: Pt[] = [[edges[0]![0], edges[0]![1] ? y - HALF : y + HALF]];
  for (const [x, lvl] of edges.slice(1)) {
    const prevY = pts[pts.length - 1]![1];
    const newY = lvl ? y - HALF : y + HALF;
    pts.push([x, prevY], [x + EDGE, newY]);
  }
  return seg(...pts);
}

function busCell(y: number, xa: number, xb: number): Pt[] {
  return [[xa, y], [xa + EDGE, y - HALF], [xb - EDGE, y - HALF], [xb, y], [xb - EDGE, y + HALF], [xa + EDGE, y + HALF]];
}

export function diagram(): Diagram {
  const tBit = 1e6 / F_SCLK; // microseconds per bit
  const ys: Record<string, number> = { cs: 120.0, sclk: 200.0, mosi: 290.0, miso: 370.0 };
  const xe = X0 + 8 * SLOT;
  return Diagram.run("SPI mode 0 timing", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 13, color?: string, extra: object = {}): void => {
      diag.text(s, { size, ...(color === undefined ? {} : { color }), ...extra }).at(x, yy, anchor);
    };

    // chip select: high, falls just before the first bit, rises after the last falling clock edge
    diag.path(digital(ys["cs"]!, [[X0 - 70, 1], [X0 - 18, 0], [xe + 24, 1], [xe + 90, 1]]), { style: SIG });
    // clock: low, rising mid-slot, falling at the slot boundary
    const clk: [number, number][] = [[X0 - 70, 0]];
    for (let k = 0; k < 8; k++) clk.push([X0 + SLOT * k + SLOT / 2, 1], [X0 + SLOT * (k + 1), 0]);
    clk.push([xe + 90, 0]);
    diag.path(digital(ys["sclk"]!, clk), { style: SIG });
    // data lines: idle (flat) lines at the ends and one hexagon per bit
    for (const [key, byte, colour] of [["mosi", MOSI_BYTE, BLUE], ["miso", MISO_BYTE, GREEN]] as [string, number, string][]) {
      const y = ys[key]!;
      diag.path(seg([X0 - 70, y], [X0 - 18, y]) + " " + seg([xe + 24, y], [xe + 90, y]), {
        style: new Style({ fill: "none", stroke: "#8A8F9C", strokeWidth: 1.6, dash: "4,3" }),
      });
      bits(byte).forEach((b, k) => {
        const [xa, xb] = [X0 + SLOT * k, X0 + SLOT * (k + 1)];
        diag.polygon(busCell(y, xa, xb), {
          style: new Style({ fill: key === "mosi" ? "#EEF2FA" : "#EAF3EC", stroke: colour, strokeWidth: 1.8 }),
        });
        text(String(b), (xa + xb) / 2, y, "center", 14);
      });
    }
    // left-hand names
    const names: [string, string, string][] = [
      ["cs", "CS", "active low"], ["sclk", "SCLK", "CPOL = 0: idle low"],
      ["mosi", "MOSI", `controller out: 0x${hex2(MOSI_BYTE)}`], ["miso", "MISO", `peripheral out: 0x${hex2(MISO_BYTE)}`],
    ];
    for (const [key, name, sub] of names) {
      text(`**${name}**`, X0 - 84, ys[key]! - 8, "right_center", 14);
      text(sub, X0 - 84, ys[key]! + 10, "right_center", 11, "#555555");
    }
    // bit numbers above the chip-select row
    for (let k = 0; k < 8; k++) text(`D${7 - k}`, X0 + SLOT * k + SLOT / 2, ys["cs"]! - 40, "center", 12, "#555555");
    text("MSB first", X0 + 4 * SLOT, ys["cs"]! - 58, "center", 12, "#555555");
    // sample points on the rising edges
    for (let k = 0; k < 8; k++) {
      const x = X0 + SLOT * k + SLOT / 2;
      const gaps = [
        seg([x, ys["sclk"]! - HALF - 6], [x, ys["mosi"]! - HALF - 3]),
        seg([x, ys["mosi"]! + HALF + 3], [x, ys["miso"]! - HALF - 3]),
        seg([x, ys["miso"]! + HALF + 3], [x, ys["miso"]! + HALF + 14]),
      ].join(" ");
      diag.path(gaps, { style: new Style({ fill: "none", stroke: RED, strokeWidth: 0.9, dash: "3,4" }), obstacle: false });
    }
    text("sample on rising edge", X0 + SLOT * 0.5, ys["miso"]! + 44, "center", 12, RED);
    text("data changes on falling edge", X0 + SLOT * 2.0, ys["miso"]! + 62, "center", 12, "#555555");
    // clock period and bit time
    const yb = ys["sclk"]! + 42;
    diag.connect([X0 + SLOT * 2.5, yb], [X0 + SLOT * 3.5, yb], { routing: "direct", twoWay: true, width: 0.9, arrowSize: 0.6 });
    text(`$T_{SCLK} = ${pyFormatG(tBit)}\\,\\mu\\mathrm{s}$`, X0 + SLOT * 3.0, yb + 4, "top_center", 12);
    diag.connect([X0 - 18, ys["cs"]! + 34], [xe + 24, ys["cs"]! + 34], { routing: "direct", twoWay: true, width: 0.9, arrowSize: 0.6 });
    text(
      `CS low for 8 bits = ${pyFormatG(8 * tBit)} $\\mu$s at $f_{SCLK}$ = ${pyFormatG(F_SCLK / 1e6)} MHz`,
      (X0 - 18 + xe + 24) / 2, ys["cs"]! + 38, "top_center", 12,
    );

    const ty = ys["miso"]! + 100;
    text("**The four SPI modes**", X0 - 120, ty, "left_center", 13);
    const rows = [
      ["mode", "CPOL", "CPHA", "clock idle", "sample edge"], ["0", "0", "0", "low", "rising (shown)"],
      ["1", "0", "1", "low", "falling"], ["2", "1", "0", "high", "falling"], ["3", "1", "1", "high", "rising"],
    ];
    const cols = [0, 56, 112, 170, 270];
    diag.path(seg([X0 - 120, ty + 31], [X0 + 160, ty + 31]), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.0 }) });
    rows.forEach((row, r) => {
      row.forEach((cell, c) => {
        text(r === 0 ? `**${cell}**` : cell, X0 - 120 + cols[c]!, ty + 18 + 22 * r + (r ? 8 : 0), "left_center", 12);
      });
    });
    text(
      `Result: the controller sent 0x${hex2(MOSI_BYTE)} = ${bin8(MOSI_BYTE)} and read back 0x${hex2(MISO_BYTE)} = ${bin8(MISO_BYTE)}.`,
      X0 - 120, ty + 140, "top_left", 13, undefined, { font: "serif", italic: true },
    );
    diag.caption("**Figure 7:** SPI mode 0 exchanges one byte in each direction while chip select is held low", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
