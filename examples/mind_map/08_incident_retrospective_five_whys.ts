/**
 * Example architecture: Checkout Outage Incident Retrospective (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [640.0, 300.0];
const PITCH = 46.0;
const GAP = 30.0;
const WHY_COLOUR = "#FCA5A5";

const LEFT: [string, string, string[]][] = [
  ["Timeline", "#FDBA74", ["14:02 config deploy", "14:05 error-rate alert", "14:44 rollback complete"]],
  ["Contributing\nFactors", "#FDE68A", ["No canary for config", "Alert routed to email", "Runbook out of date"]],
  ["Action Items", "#A5B4FC", ["**SRE**: canary all configs", "**Platform**: pool-size lint", "**On-call**: page on 5xx > 2%"]],
];
const WHYS = [
  "Checkout API returned 503s",
  "DB connection pool exhausted",
  "Pool size set to 5, not 50",
  "Config value typed in seconds",
  "Schema has no units or bounds",
];

export function diagram(): Diagram {
  return Diagram.run("Checkout Outage Incident Retrospective", { theme: "crimson" }, (diag) => {
    const root = diag
      .shape("**INC-2047**\nCheckout Outage\n42 min · SEV-1", {
        width: 190, height: 92,
        style: new Style({ radius: 34, fill: "#FFF1F2", stroke: "#F43F5E", strokeWidth: 3, textColor: "#4C0519", fontSize: 16 }),
      })
      .at(CX, CY, "center");

    // Left half: balanced blocks of sub-topics.
    const total = pySum(LEFT.map((b) => b[2].length * PITCH)) + GAP * (LEFT.length - 1);
    let top = CY - total / 2;
    for (const [label, colour, items] of LEFT) {
      const block = items.length * PITCH;
      const heading = "**" + label.replaceAll("\n", "**\n**") + "**";
      const branch = diag
        .shape(heading, {
          width: 140, height: 52,
          style: new Style({ radius: 26, fill: colour, stroke: colour, textColor: "#450A0A", fontSize: 15 }),
        })
        .at(CX - 250, top + block / 2, "center");
      diag.connect(root.anchor("left", 0.5), branch.anchor("right", 0.5), {
        routing: "curve", color: colour, width: 3.5, head: "none",
      });
      items.forEach((item, i) => {
        const leaf = diag
          .shape(item, {
            width: 220, height: 34,
            style: new Style({ radius: 17, fill: "#450A0A", stroke: colour, strokeWidth: 1.5, textColor: "#FFF1F2", fontSize: 13 }),
          })
          .at(CX - 500, top + PITCH * (i + 0.5), "center");
        diag.connect(branch.anchor("left", 0.5), leaf.anchor("right", 0.5), {
          routing: "curve", color: colour, width: 1.8, head: "none",
        });
      });
      top += block + GAP;
    }

    // Right half: the five-whys chain, read top to bottom.
    const whysBranch = diag
      .shape("**5 Whys**", {
        width: 120, height: 46,
        style: new Style({ radius: 23, fill: WHY_COLOUR, stroke: WHY_COLOUR, textColor: "#450A0A", fontSize: 15 }),
      })
      .at(CX + 240, CY, "center");
    diag.connect(root.anchor("right", 0.5), whysBranch.anchor("left", 0.5), {
      routing: "curve", color: WHY_COLOUR, width: 3.5, head: "none",
    });
    const step = 92.0;
    const nodes: Shape[] = [];
    const labels = WHYS.map((why, i) => `**Why ${i + 1}** · ${why}`);
    labels.push("**Root cause:** config schema\naccepts unvalidated values");
    labels.forEach((label, i) => {
      const last = i === WHYS.length;
      nodes.push(
        diag
          .shape(label, {
            width: 290, height: last ? 54 : 38,
            style: new Style({
              radius: 19, fill: last ? "#7F1D1D" : "#450A0A", stroke: WHY_COLOUR,
              strokeWidth: last ? 2.2 : 1.5, double: last ? 4 : null,
              textColor: "#FFF1F2", fontSize: 13,
            }),
          })
          .at(CX + 530, CY + (i - 2.5) * step, "center"),
      );
    });
    diag.connect(whysBranch.anchor("right", 0.5), nodes[0]!.anchor("left", 0.5), {
      routing: "curve", color: WHY_COLOUR, width: 1.8, head: "none",
    });
    for (let i = 0; i + 1 < nodes.length; i++) {
      diag.connect(nodes[i]!.anchor("bottom", 0.5), nodes[i + 1]!.anchor("top", 0.5), {
        color: WHY_COLOUR, routing: "direct", width: 1.6,
      });
    }
  });
}

runIfMain(import.meta.url, diagram);
