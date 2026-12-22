/**
 * I2C start, address, acknowledge, data, acknowledge and stop on SCL and SDA.
 *
 * A write of 0xA5 to the 7-bit address 0x48 (sent as 0x90 with R/W = 0) is drawn as two logic
 * waveforms. SDA changes while SCL is low, except for the START (SDA falls while SCL is high) and
 * STOP (SDA rises while SCL is high) conditions; the peripheral pulls SDA low for each ACK.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyFormatG } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { seg } from "./_symbols.js";
import type { Pt } from "./_symbols.js";

const F_SCL = 100e3; // hertz (standard mode)
const [ADDR7, DATA] = [0x48, 0xa5];
const [VDD, RP, CB] = [3.3, 4.7e3, 100e-12]; // volt, pull-up ohm, bus capacitance farad
const [XS, W, EDGE, HALF] = [200.0, 32.0, 4.0, 14.0];
const [BLUE, RED, GREEN] = ["#1F2F57", "#9C2F2F", "#2F6B3A"];
const SIG = new Style({ fill: "none", stroke: BLUE, strokeWidth: 2.2 });
const hex2 = (n: number): string => n.toString(16).toUpperCase().padStart(2, "0");

export function diagram(): Diagram {
  const tBit = 1e6 / F_SCL; // microseconds per clock
  const addrBits = [0, 1, 2, 3, 4, 5, 6].map((k) => (ADDR7 >> (6 - k)) & 1);
  const dataBits = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (DATA >> (7 - k)) & 1);
  // one entry per SCL slot: (label, SDA level, driven by the peripheral?)
  const slots: [string, number, boolean][] = [
    ...addrBits.map((b, k): [string, number, boolean] => [`A${6 - k}`, b, false]),
    ["W", 0, false], ["ACK", 0, true],
    ...dataBits.map((b, k): [string, number, boolean] => [`D${7 - k}`, b, false]),
    ["ACK", 0, true],
  ];
  const s0 = XS + W / 2; // SCL falls: first slot starts
  const slotX = Array.from({ length: slots.length + 1 }, (_, k) => s0 + W * k);
  const xStop = slotX[slotX.length - 1]! + W * 0.75; // SDA rises while SCL is high
  const xEnd = xStop + 50;
  const [yScl, ySda] = [170.0, 280.0];
  const hi = (y: number): number => y - HALF;
  const lo = (y: number): number => y + HALF;
  return Diagram.run("I2C start, acknowledge and stop", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 13, color?: string): void => {
      diag.text(s, color === undefined ? { size } : { size, color }).at(x, yy, anchor);
    };

    // SCL: high idle, one low-then-high pulse per slot, high again after the last slot
    const pts: Pt[] = [[XS - 70, hi(yScl)], [XS + W / 2, hi(yScl)]];
    for (let k = 0; k < slots.length + 1; k++) {
      const s = slotX[k]!;
      pts.push([s + EDGE, lo(yScl)], [s + W / 2, lo(yScl)], [s + W / 2 + EDGE, hi(yScl)]);
      if (k === slots.length) break;
      pts.push([slotX[k + 1]!, hi(yScl)]);
    }
    pts.push([xEnd, hi(yScl)]);
    diag.path(seg(...pts), { style: SIG });
    // SDA: high idle, START, one level per slot (changing a quarter slot after SCL falls), STOP
    const sda: Pt[] = [[XS - 70, hi(ySda)], [XS, hi(ySda)], [XS + EDGE, lo(ySda)]];
    let level = 0;
    slots.forEach(([, b], k) => {
      const x = slotX[k]! + W / 4;
      if (b !== level) {
        sda.push([x, level === 0 ? lo(ySda) : hi(ySda)], [x + EDGE, b ? hi(ySda) : lo(ySda)]);
        level = b;
      }
    });
    sda.push([xStop, lo(ySda)], [xStop + EDGE, hi(ySda)], [xEnd, hi(ySda)]);
    diag.path(seg(...sda), { style: SIG });
    // shaded ACK slots, the peripheral driving SDA low
    slots.forEach(([, , periph], k) => {
      if (periph) {
        const [xa, xb] = [slotX[k]! + W / 4, slotX[k + 1]! + W / 4];
        diag.polygon([[xa, ySda - 34], [xb, ySda - 34], [xb, ySda + 34], [xa, ySda + 34]], {
          style: new Style({ fill: "#E4F1E7", stroke: "none", strokeWidth: 0.0 }), z: -2,
        });
        diag.path(seg([xa + EDGE, lo(ySda)], [xb, lo(ySda)]), { style: new Style({ fill: "none", stroke: GREEN, strokeWidth: 2.6 }) });
      }
    });
    // labels: bit names above SCL, bit values under SDA
    slots.forEach(([name, b, periph], k) => {
      const xc = slotX[k]! + 0.75 * W;
      text(name, xc, yScl - 40, "center", 11, periph ? GREEN : "#555555");
      text(String(b), xc, ySda + 40, "center", 12, periph ? GREEN : BLUE);
    });
    // START and STOP markers
    for (const [x, name, ytxt] of [[XS, "START", 86.0], [xStop, "STOP", 86.0]] as [number, string, number][]) {
      diag.path(seg([x, ytxt + 8], [x, ySda + HALF + 4]), {
        style: new Style({ fill: "none", stroke: RED, strokeWidth: 1.0, dash: "3,4" }), obstacle: false,
      });
      text(`**${name}**`, x, ytxt, "bottom_center", 13, RED);
    }
    text("SDA falls while SCL is high", XS - 8, 62, "bottom_left", 11, RED);
    text("SDA rises while SCL is high", xStop + 8, 62, "bottom_right", 11, RED);
    // byte brackets
    for (const [ka, kb, name] of [[0, 8, "address byte"], [9, 17, "data byte"]] as [number, number, string][]) {
      const [xa, xb] = [slotX[ka]! + 4, slotX[kb]! - 4 + W];
      const yb = ySda + 62;
      diag.path(seg([xa, yb - 6], [xa, yb], [xb, yb], [xb, yb - 6]), { style: new Style({ fill: "none", stroke: "#555555", strokeWidth: 1.0 }) });
      text(name, (xa + xb) / 2, yb + 6, "top_center", 12);
    }
    // names on the left
    for (const [y, name, sub] of [[yScl, "SCL", "controller drives"], [ySda, "SDA", "open drain, shared"]] as [number, string, string][]) {
      text(`**${name}**`, XS - 84, y - 8, "right_center", 14);
      text(sub, XS - 84, y + 10, "right_center", 11, "#555555");
    }
    const tRise = 0.8473 * RP * CB;
    text(
      `Standard mode, $f_{SCL}$ = ${pyFormatG(F_SCL / 1e3)} kHz: one bit = ${pyFormatG(tBit)} $\\mu$s, so the 9-clock address phase takes ${pyFormatG(9 * tBit)} $\\mu$s\n` +
        `and the whole 18-clock frame ${pyFormatG(18 * tBit)} $\\mu$s. Address 0x${hex2(ADDR7)} = ${ADDR7.toString(2).padStart(7, "0")}b goes out as 0x${hex2(ADDR7 << 1)} with R/W = 0 (write).\n` +
        `The peripheral ACKs by holding SDA low for the 9th clock; the controller then sends 0x${hex2(DATA)} = ${DATA.toString(2).padStart(8, "0")}b.\n` +
        `Pull-ups ($R_p$ = ${pyFormatG(RP / 1e3)} k$\\Omega$ to ${pyFormatG(VDD)} V) with ${pyFormatG(CB * 1e12)} pF of bus capacitance give a 30%-70% rise time ` +
        `$0.847\\,R_p C_b$ = ${pyFormatFixed(tRise * 1e9, 0)} ns, inside the 1000 ns limit.`,
      XS - 130, ySda + 118, "top_left", 13,
    );
    diag.caption("**Figure 8:** An I2C write: START, address, ACK, data, ACK and STOP", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
