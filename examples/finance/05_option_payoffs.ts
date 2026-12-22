/** Profit at expiry of a long call, long put, long straddle and bull call spread. */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyMax, pyMin, pyRepr } from "../../src/py/format.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [K, CALL, PUT] = [100.0, 6.0, 5.0]; // strike and premiums of the single-option positions
const [K1, K2, C1, C2] = [95.0, 110.0, 9.0, 2.5]; // bull spread: buy the K1 call, sell the K2 call
const [LO, HI] = [70.0, 130.0];

/** Python `f"{x:g}"` for the small floats used here. */
function g(x: number): string {
  const s = pyRepr(x);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
}

const call = (s: number, k: number): number => pyMax(s - k, 0.0);
const put = (s: number, k: number): number => pyMax(k - s, 0.0);

// name, profit function, break-evens computed from the premiums
const STRATEGIES: Array<[string, (s: number) => number, number[]]> = [
  ["Long call", (s) => call(s, K) - CALL, [K + CALL]],
  ["Long put", (s) => put(s, K) - PUT, [K - PUT]],
  ["Long straddle", (s) => call(s, K) + put(s, K) - CALL - PUT, [K - CALL - PUT, K + CALL + PUT]],
  ["Bull call spread", (s) => call(s, K1) - call(s, K2) - (C1 - C2), [K1 + C1 - C2]],
];
const ORIGINS: Array<[number, number]> = [[90, 240], [450, 240], [90, 500], [450, 500]];

export function diagram(): Diagram {
  return Diagram.run("Option payoff diagrams", { theme: "paper" }, (diag) => {
    STRATEGIES.forEach(([name, f, breakevens], idx) => {
      const origin = ORIGINS[idx]!;
      const p = new Plot(diag, { x: [LO - 5, HI], y: [-15, 30], origin, size: [260, 160] });
      p.grid({ xstep: 10, ystep: 10 });
      p.axes({ xstep: 10, ystep: 10, arrows: false, size: 10, labels: true });
      p.function(f, LO - 5, HI, { stroke: INK, width: 2.2, n: 600 });
      p.area((s) => pyMax(f(s), 0), LO - 5, HI, { fill: "#DDEBDD", opacity: 0.9 });
      p.area((s) => pyMin(f(s), 0), LO - 5, HI, { fill: "#F3D9D5", opacity: 0.9 });
      for (const be of breakevens) {
        p.dot(be, 0, { radius: 3.5 });
        p.label(be, 0, g(be), { size: 10, anchor: "bottom_center", dy: -8, color: "#8A5A00" });
      }
      diag.text(`**${name}**`, { size: 13 }).at(origin[0] + 130, origin[1] - 160 - 30, "bottom_center");
      diag.text("$S_T$", { size: 12 }).at(origin[0] + 285, origin[1] - 160 * 15 / 45, "left_center");
      diag.text("profit", { size: 11 }).at(origin[0], origin[1] - 160 - 14, "bottom_center");
    });
    diag.caption(
      "**Figure 5:** Profit at expiry against the underlying price $S_T$, premiums included. " +
        "Break-evens (amber) are computed from the premiums:\n" +
        `call $${g(K)} + ${g(CALL)}$, put $${g(K)} - ${g(PUT)}$, straddle $${g(K)} \\pm ${g(CALL + PUT)}$, ` +
        `bull spread $${g(K1)} + (${g(C1)} - ${g(C2)})$. Strike ${g(K)}, spread strikes ${g(K1)} and ${g(K2)}.`,
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
