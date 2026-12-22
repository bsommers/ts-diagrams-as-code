/**
 * A now / next / later roadmap with confidence-weighted cards.
 *
 * Instead of dates, the roadmap commits to a horizon. *Now* is in flight and
 * high-confidence, *next* is shaped but not started, *later* is a direction that
 * may change. Each card carries its strategic objective (colour) and a confidence
 * level (the pips); the header counts and the legend totals are computed from the
 * card list, so adding a card updates the figure.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { textWidth } from "../../src/text/metrics.js";
import { runIfMain } from "../_run.js";

const OBJECTIVES = new Map<string, [string, string, string]>([
  ["growth", ["Grow activation", "#4F81BD", "#DCE8F5"]],
  ["reliability", ["Platform reliability", "#2E8B57", "#DDF0E4"]],
  ["revenue", ["Expand revenue", "#B8860B", "#F7EBCB"]],
  ["trust", ["Security and trust", "#8E44AD", "#EBDDF3"]],
]);
const CONFIDENCE: Record<string, number> = { high: 3, medium: 2, low: 1 };

// (horizon, title, objective, confidence)
const CARDS: [string, string, string, string][] = [
  ["Now", "Guided onboarding checklist", "growth", "high"],
  ["Now", "Zero-downtime schema migrations", "reliability", "high"],
  ["Now", "SSO with SAML and OIDC", "trust", "high"],
  ["Now", "Usage-based billing meter", "revenue", "medium"],
  ["Next", "In-app templates gallery", "growth", "medium"],
  ["Next", "Multi-region failover", "reliability", "medium"],
  ["Next", "Audit log export API", "trust", "medium"],
  ["Next", "Team plan with seat management", "revenue", "medium"],
  ["Later", "Workspace analytics", "growth", "low"],
  ["Later", "Self-serve data residency", "trust", "low"],
  ["Later", "Partner marketplace", "revenue", "low"],
];
const HORIZONS: [string, string, string][] = [
  ["Now", "In flight, committed", "#2E8B57"],
  ["Next", "Shaped, not started", "#9A7209"],
  ["Later", "Direction, may change", "#6B7280"],
];
const [COL_W, GAP, CARD_H, CARD_GAP] = [280, 24, 62, 12];
const [X0, Y0] = [40, 40];
const HEAD_H = 54;

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

export function diagram(): Diagram {
  return Diagram.run("Now / next / later roadmap", { theme: "pastel_light" }, (diag) => {
    const rows = Math.max(...HORIZONS.map((h) => CARDS.filter((c) => c[0] === h[0]).length));
    const bodyH = rows * (CARD_H + CARD_GAP) + CARD_GAP;
    HORIZONS.forEach(([name, sub, colour], i) => {
      const x = X0 + i * (COL_W + GAP);
      const cards = CARDS.filter((c) => c[0] === name);
      diag.polygon(rect(x, Y0, x + COL_W, Y0 + HEAD_H + bodyH), {
        style: new Style({ fill: "#F7F8FA", stroke: "#C9CED6", strokeWidth: 1.0 }),
        z: -3,
      });
      diag.polygon(rect(x, Y0, x + COL_W, Y0 + HEAD_H), { style: new Style({ fill: colour, stroke: "none" }), z: -2 });
      diag.text(`**${name.toUpperCase()}**  (${cards.length})`, { size: 16, color: "#FFFFFF" }).at(x + 14, Y0 + 18, "left_center");
      diag.text(sub, { size: 12, color: "#FFFFFF" }).at(x + 14, Y0 + 39, "left_center");
      cards.forEach(([, title, obj, conf], j) => {
        const [, stroke, fill] = OBJECTIVES.get(obj)!;
        const cy = Y0 + HEAD_H + CARD_GAP + j * (CARD_H + CARD_GAP);
        diag.polygon(rect(x + 12, cy, x + COL_W - 12, cy + CARD_H), {
          style: new Style({ fill, stroke, strokeWidth: 1.2 }),
          z: 0,
        });
        diag.polygon(rect(x + 12, cy, x + 18, cy + CARD_H), { style: new Style({ fill: stroke, stroke: "none" }), z: 1 });
        diag.text(`**${title}**`, { size: 13 }).at(x + 28, cy + 22, "left_center");
        diag.text(OBJECTIVES.get(obj)![0], { size: 11, color: stroke }).at(x + 28, cy + 46, "left_center");
        for (let k = 0; k < 3; k++) {
          // confidence pips
          const px = x + COL_W - 30 - (2 - k) * 12;
          const on = k < CONFIDENCE[conf]!;
          diag.polygon(rect(px - 4, cy + 42, px + 4, cy + 50), {
            style: new Style({ fill: on ? stroke : "#FFFFFF", stroke, strokeWidth: 1.0 }),
            z: 1,
          });
        }
        diag.text(conf, { size: 10, color: "#4B5563" }).at(x + COL_W - 66, cy + 46, "right_center");
      });
    });
    const ly = Y0 + HEAD_H + bodyH + 22;
    let lx = X0;
    for (const [key, [name, stroke, fill]] of OBJECTIVES) {
      const n = CARDS.filter((c) => c[2] === key).length;
      const label = `${name} (${n})`;
      diag.polygon(rect(lx, ly - 6, lx + 16, ly + 6), { style: new Style({ fill, stroke, strokeWidth: 1.2 }), z: 1 });
      diag.text(label, { size: 12 }).at(lx + 24, ly, "left_center");
      lx += 24 + textWidth(label, 12) + 28;
    }
    diag.text("Confidence pips: 3 = high, 2 = medium, 1 = low", { size: 11, color: "#4B5563" }).at(X0, ly + 24, "left_center");
    const high = CARDS.filter((c) => c[3] === "high");
    const inNow = high.filter((c) => c[0] === "Now").length;
    diag.caption(
      `**Figure 4:** Now / next / later roadmap: ${CARDS.length} initiatives across ` +
        `${OBJECTIVES.size} objectives; ${inNow} of ${high.length} high-confidence items are in Now`,
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
