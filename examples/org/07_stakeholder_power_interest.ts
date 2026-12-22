/**
 * Example: Stakeholder power/interest grid (ORGANISATION domain).
 *
 * The Mendelow grid: stakeholders plotted by their power over the project (vertical)
 * and their interest in it (horizontal). The quadrant sets the engagement strategy.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
/** quadrant -> (title, fill, stroke), keyed by (high interest, high power). */
const QUADRANTS: [[boolean, boolean], [string, string, string]][] = [
  [[false, true], ["Keep satisfied", "#F8ECD3", "#B8860B"]],
  [[true, true], ["Manage closely", "#F6D9CC", "#B0502E"]],
  [[false, false], ["Monitor", "#EEF0F3", "#6B7280"]],
  [[true, false], ["Keep informed", "#DCEBDD", "#3C8D53"]],
];
const quadrant = (hiInterest: boolean, hiPower: boolean): [string, string, string] =>
  QUADRANTS.find(([[i, p]]) => i === hiInterest && p === hiPower)![1];
/** (name, interest 0-10, power 0-10) */
const STAKEHOLDERS: [string, number, number][] = [
  ["Regulator", 1.8, 8.6], ["Board", 3.6, 7.0],
  ["Executive sponsor", 8.0, 8.8], ["Largest customer", 6.4, 7.2], ["Product owner", 8.4, 5.8],
  ["Vendors", 1.8, 1.8], ["Press", 3.4, 3.4],
  ["Engineering teams", 7.6, 3.8], ["End users", 6.6, 1.6], ["Support", 8.8, 2.6],
];
const [W, H] = [130.0, 34.0];

export function diagram(): Diagram {
  return Diagram.run("Stakeholder power/interest grid", { theme: "paper" }, (diag) => {
    const p = new Plot(diag, { x: [0, 10], y: [0, 10], origin: [110, 540], size: [660, 440] });
    for (const [[hiInterest, hiPower], [title, fill]] of QUADRANTS) {
      const [x0, x1] = hiInterest ? [5, 10] : [0, 5];
      const [y0, y1] = hiPower ? [5, 10] : [0, 5];
      const pts = [p.px(x0, y0), p.px(x0, y1), p.px(x1, y1), p.px(x1, y0)];
      diag.polygon(pts, { style: new Style({ fill, stroke: INK, strokeWidth: 0.8 }), z: -2 });
      const [tx, ty] = p.px(x0 + 0.15, y1 - 0.1);
      diag.text(`**${title}**`, { size: 13 }).at(tx, ty, "top_left");
    }
    p.axes({ xlabel: "", ylabel: "", throughZero: false, arrows: false, labels: false });
    const [lx, ly] = p.px(10, 0);
    diag.text("Interest", { size: 14 }).at(p.px(5, 0)[0], ly + 14, "top_center");
    diag.text("low", { size: 12 }).at(p.px(0, 0)[0], ly + 14, "top_left");
    diag.text("high", { size: 12 }).at(lx, ly + 14, "top_right");
    diag.text("Power", { size: 14 }).at(p.px(0, 5)[0] - 34, p.px(0, 5)[1], "right_center");
    diag.text("high", { size: 12 }).at(p.px(0, 10)[0] - 34, p.px(0, 10)[1] + 6, "right_center");
    diag.text("low", { size: 12 }).at(p.px(0, 0)[0] - 34, p.px(0, 0)[1] - 6, "right_center");

    for (const [name, interest, power] of STAKEHOLDERS) {
      const [, , stroke] = quadrant(interest >= 5, power >= 5);
      const [cx, cy] = p.px(interest, power);
      diag.shape(name, { width: W, height: H, style: new Style({ fill: "#FFFFFF", stroke, strokeWidth: 1.6 }) }).at(cx - W / 2, cy - H / 2);
    }
  });
}

runIfMain(import.meta.url, diagram);
