/**
 * Example architecture: Sprint 42 Planning Meeting Notes (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [560.0, 180.0];
const PITCH = 46.0;
const GAP = 34.0;

const TOPICS: [string, [string, string, string[]][]][] = [
  ["left", [
    ["Attendees", "#A7F3D0", ["Ana (PM)", "Raj (Tech Lead)", "Mei (Design)"]],
    ["Open Questions", "#FDE68A", ["Mobile scope in Q1?", "Who owns analytics?"]],
  ]],
  ["right", [
    ["Decisions", "#93C5FD", ["Ship SSO before billing", "Freeze API on Thursday"]],
    ["Action Items", "#FCA5A5", ["**Raj**: fix SSO redirect (Fri)", "**Mei**: billing mock-ups (Wed)", "**Ana**: update roadmap (Mon)"]],
  ]],
];

export function diagram(): Diagram {
  return Diagram.run("Sprint 42 Planning Meeting Notes", { theme: "emerald" }, (diag) => {
    const root = diag
      .shape("**Sprint 42 Planning**\n14 Nov · 30 min", {
        width: 210, height: 74,
        style: new Style({ radius: 37, fill: "#ECFDF5", stroke: "#34D399", strokeWidth: 3, textColor: "#064E3B", fontSize: 17 }),
      })
      .at(CX, CY, "center");

    for (const [side, topics] of TOPICS) {
      const sign = side === "left" ? -1 : 1;
      const inner = side === "left" ? "right" : "left";
      const total = pySum(topics.map((t) => t[2].length * PITCH)) + GAP * (topics.length - 1);
      let top = CY - total / 2;
      for (const [label, colour, items] of topics) {
        const block = items.length * PITCH;
        const topic = diag
          .shape(`**${label}**`, {
            width: 150, height: 46,
            style: new Style({ radius: 23, fill: colour, stroke: colour, textColor: "#022C22", fontSize: 15 }),
          })
          .at(CX + sign * 250, top + block / 2, "center");
        diag.connect(root.anchor(side, 0.5), topic.anchor(inner, 0.5), {
          routing: "curve", color: colour, width: 3.5, head: "none",
        });
        const isAction = label === "Action Items";
        items.forEach((item, i) => {
          const leaf = diag
            .shape(item, {
              width: 230, height: 34,
              style: new Style({
                radius: 17, fill: "#064E3B", stroke: colour,
                strokeWidth: isAction ? 2.5 : 1.4, textColor: "#ECFDF5", fontSize: 13,
              }),
            })
            .at(CX + sign * 500, top + PITCH * (i + 0.5), "center");
          diag.connect(topic.anchor(side, 0.5), leaf.anchor(inner, 0.5), {
            routing: "curve", color: colour, width: 1.8, head: "none",
          });
        });
        top += block + GAP;
      }
    }
  });
}

runIfMain(import.meta.url, diagram);
