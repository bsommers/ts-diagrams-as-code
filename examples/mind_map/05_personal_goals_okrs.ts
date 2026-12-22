/**
 * Example architecture: Personal Goals and OKRs Mind Map (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pyRound, pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [560.0, 180.0];
const PITCH = 46.0;
const GAP = 34.0;

const OBJECTIVES: [string, [string, string, [string, number][]][]][] = [
  ["left", [
    ["Health", "#0EA5E9", [["Run a half marathon", 0.6], ["Sleep 7h, 5 nights/week", 0.8], ["Cook at home 4x/week", 0.4]]],
    ["Finances", "#10B981", [["Six-month emergency fund", 0.9], ["Max out pension", 0.3]]],
  ]],
  ["right", [
    ["Career", "#F59E0B", [["Lead one launch", 0.5], ["Give a conference talk", 0.1], ["Mentor two juniors", 1.0]]],
    ["Learning", "#8B5CF6", [["Pass cloud certification", 0.7], ["Read 20 books", 0.45]]],
  ]],
];

/** `colour` blended into white: 0 gives white, 1 the colour itself. */
function mix(colour: string, amount: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return "#" + [r!, g!, b!].map((c) => pyRound(255 + (c - 255) * amount).toString(16).toUpperCase().padStart(2, "0")).join("");
}

export function diagram(): Diagram {
  return Diagram.run("Personal Goals and OKRs Mind Map", { theme: "iiot_light" }, (diag) => {
    const root = diag
      .shape("**2027 Personal OKRs**", {
        width: 210, height: 64,
        style: new Style({ radius: 32, fill: "#1E293B", stroke: "#1E293B", textColor: "#FFFFFF", fontSize: 17 }),
      })
      .at(CX, CY, "center");

    for (const [side, objectives] of OBJECTIVES) {
      const sign = side === "left" ? -1 : 1;
      const inner = side === "left" ? "right" : "left";
      const total = pySum(objectives.map((o) => o[2].length * PITCH)) + GAP * (objectives.length - 1);
      let top = CY - total / 2;
      for (const [label, colour, results] of objectives) {
        const block = results.length * PITCH;
        const objective = diag
          .shape(`**${label}**`, {
            width: 130, height: 46,
            style: new Style({ radius: 23, fill: colour, stroke: colour, textColor: "#FFFFFF", fontSize: 15 }),
          })
          .at(CX + sign * 240, top + block / 2, "center");
        diag.connect(root.anchor(side, 0.5), objective.anchor(inner, 0.5), {
          routing: "curve", color: colour, width: 3.5, head: "none",
        });
        results.forEach(([kr, progress], i) => {
          const done = progress >= 1.0;
          const leaf = diag
            .shape(`${kr} · **${pyRound(progress * 100)}%**`, {
              width: 250, height: 34,
              style: new Style({
                radius: 17, fill: mix(colour, 0.08 + 0.55 * progress), stroke: colour,
                strokeWidth: done ? 2.2 : 1.5, textColor: "#0F172A",
                fontSize: 13, double: done ? 3 : null,
              }),
            })
            .at(CX + sign * 495, top + PITCH * (i + 0.5), "center");
          diag.connect(objective.anchor(side, 0.5), leaf.anchor(inner, 0.5), {
            routing: "curve", color: colour, width: 1.8, head: "none",
          });
        });
        top += block + GAP;
      }
    }
  });
}

runIfMain(import.meta.url, diagram);
