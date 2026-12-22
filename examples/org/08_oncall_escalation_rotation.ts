/**
 * Example: On-call escalation ladder with weekly rotation (ORGANISATION domain).
 *
 * The standing policy rather than one incident: who is paged, in what order and after
 * how long without acknowledgement (left), and who holds each tier in each week of a
 * four-week rotation (right). The secondary this week becomes the primary next week,
 * so every engineer shadows before they lead.
 */
import { Port } from "../../src/connections.js";
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const ENGINEERS = ["Ana", "Ben", "Chi", "Dev"];
const MANAGERS = ["Mia", "Noor"];
const TIERS: [string, string, Style][] = [
  ["L1 Primary on-call", "acknowledge within 5 min", new Style({ fill: "#D9E3F5", stroke: "#2F4B86" })],
  ["L2 Secondary on-call", "joins if no ack in 5 min", new Style({ fill: "#E4F1E8", stroke: "#3C8D53" })],
  ["L3 Engineering manager", "paged if no ack in 10 min", new Style({ fill: "#FBF0C8", stroke: "#B8860B" })],
  ["L4 Director of engineering", "paged if no ack in 15 min", new Style({ fill: "#F6D9CC", stroke: "#B0502E" })],
];
/** who holds tier t in week w. */
function holder(tier: number, week: number): string {
  if (tier === 0) return ENGINEERS[week % 4]!;
  if (tier === 1) return ENGINEERS[(week + 1) % 4]!;
  if (tier === 2) return MANAGERS[week % 2]!;
  return "Oscar";
}

const [TIER_W, TIER_H, ROW_GAP] = [250.0, 64.0, 66.0];
const [LABEL_W, CELL_W, CELL_GAP] = [120.0, 92.0, 10.0];
const [X0, Y0] = [60.0, 110.0];
const LINK = 90.0; // gap between ladder and table, carries the "staffed by" label
const TX = X0 + TIER_W + LINK;

export function diagram(): Diagram {
  return Diagram.run("On-call escalation ladder with rotation", { theme: "paper" }, (diag) => {
    const tiers: Shape[] = [];
    TIERS.forEach(([name, rule, style], t) => {
      const y = Y0 + t * (TIER_H + ROW_GAP);
      tiers.push(diag.shape(`${name}\n${rule}`, { width: TIER_W, height: TIER_H, style }).at(X0, y));
      // name.split(" ", 1)[1] is everything after the first space.
      const rest = name.slice(name.indexOf(" ") + 1);
      diag
        .shape(rest.split(" on-call")[0]!.replaceAll("Engineering manager", "Manager"), {
          width: LABEL_W, height: TIER_H, style: new Style({ fill: "#F4F6F9", stroke: "#6B7280" }),
        })
        .at(TX, y);
      for (let w = 0; w < 4; w++) {
        diag.shape(holder(t, w), { width: CELL_W, height: TIER_H, style }).at(TX + LABEL_W + CELL_GAP + w * (CELL_W + CELL_GAP), y);
      }
    });
    const waits = ["no ack, 5 min", "no ack, 10 min", "no ack, 15 min"];
    waits.forEach((wait, i) => {
      diag.edge(wait, { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(tiers[i], tiers[i + 1]);
    });
    for (let w = 0; w < 4; w++) {
      diag
        .shape(`Week ${w + 1}`, { width: CELL_W, height: 36, style: new Style({ fill: "#2F4B86", stroke: "#2F4B86", textColor: "#FFFFFF" }) })
        .at(TX + LABEL_W + CELL_GAP + w * (CELL_W + CELL_GAP), Y0 - 52);
    }
    diag.text("**Ladder**", { size: 15 }).at(X0, Y0 - 84);
    diag.text("**Four-week rotation**", { size: 15 }).at(TX, Y0 - 84);
    diag.text("Handover Monday 10:00. The secondary this week is the primary next week.", { size: 12 }).at(X0, Y0 + 4 * TIER_H + 3 * ROW_GAP + 28);
  });
}

runIfMain(import.meta.url, diagram);
