/**
 * Example architecture: Product Launch Plan Mind Map (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const BRANCHES: [string, string, string, number, string[]][] = [
  // (label, colour, side, y, children)
  ["Marketing", "#E4572E", "left", 120, ["Teaser Campaign", "Press Kit", "Launch Webinar"]],
  ["Product", "#2E86AB", "right", 120, ["Feature Freeze", "Beta Feedback", "Release Notes"]],
  ["Sales", "#3BA55C", "left", 380, ["Pricing Tiers", "Partner Briefing"]],
  ["Support", "#8E5CC4", "right", 380, ["Help Center", "On-call Rota"]],
];

export function diagram(): Diagram {
  return Diagram.run("Product Launch Plan Mind Map", { theme: "pastel_light" }, (diag) => {
    const [cx, cy] = [520.0, 250.0];
    const root = diag
      .shape("**Product Launch**\nQ3 Release", {
        width: 190, height: 70,
        style: new Style({ radius: 35, fill: "#FFE8A3", stroke: "#C99A00", strokeWidth: 2.5, fontSize: 17 }),
      })
      .at(cx, cy, "center");
    for (const [label, colour, side, y, children] of BRANCHES) {
      const sign = side === "left" ? -1 : 1;
      const bx = cx + sign * 260;
      const branch = diag
        .shape(`**${label}**`, {
          width: 130, height: 46,
          style: new Style({ radius: 23, fill: colour, stroke: colour, textColor: "#FFFFFF", fontSize: 15 }),
        })
        .at(bx, y, "center");
      diag.connect(root.anchor(side, 0.5), branch.anchor(sign < 0 ? "right" : "left", 0.5), {
        routing: "curve", color: colour, width: 3.5, head: "none",
      });
      const n = children.length;
      children.forEach((child, i) => {
        const ty = y + (i - (n - 1) / 2) * 50;
        const tx = bx + sign * 210;
        const leaf = diag
          .shape(child, {
            width: 150, height: 34,
            style: new Style({ radius: 17, fill: "#FFFFFF", stroke: colour, strokeWidth: 1.5, fontSize: 13 }),
          })
          .at(tx, ty, "center");
        diag.connect(branch.anchor(side, 0.5), leaf.anchor(sign < 0 ? "right" : "left", 0.5), {
          routing: "curve", color: colour, width: 1.8, head: "none",
        });
      });
    }
  });
}

runIfMain(import.meta.url, diagram);
