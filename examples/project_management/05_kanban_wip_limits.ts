/**
 * A kanban board whose columns enforce work-in-progress (WIP) limits.
 *
 * Every column header shows `count / limit`. A column under its limit is green,
 * one exactly at the limit is amber and one over it is red with a flag, so the
 * bottleneck is visible without reading a card. Counts, states and the board's
 * total WIP are computed from the card list. Card age is shown in days; the
 * stripe colour is the work-item class.
 */
import { Diagram } from "../../src/diagram.js";
import { pyCos, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const CLASSES = new Map<string, string>([["feature", "#4F81BD"], ["bug", "#C0392B"], ["chore", "#7F8C8D"]]);

// (column, WIP limit or None)
const COLUMNS: [string, number | null][] = [["Backlog", null], ["Ready", 4], ["In progress", 3], ["Review", 2], ["Done", null]];

// (id, title, class, assignee, age in days, column)
const CARDS: [string, string, string, string, number, string][] = [
  ["PM-41", "Export to CSV", "feature", "AL", 0, "Backlog"],
  ["PM-42", "Dark mode tokens", "feature", "", 0, "Backlog"],
  ["PM-43", "Rotate API keys", "chore", "", 0, "Backlog"],
  ["PM-44", "Search relevance", "feature", "", 0, "Backlog"],
  ["PM-36", "Fix timezone drift", "bug", "RK", 1, "Ready"],
  ["PM-37", "Invite flow copy", "feature", "", 1, "Ready"],
  ["PM-38", "Upgrade Postgres 16", "chore", "", 2, "Ready"],
  ["PM-31", "Bulk edit tasks", "feature", "JT", 3, "In progress"],
  ["PM-32", "Fix 500 on import", "bug", "MS", 2, "In progress"],
  ["PM-33", "Webhook retries", "feature", "AL", 4, "In progress"],
  ["PM-27", "Billing page", "feature", "RK", 6, "Review"],
  ["PM-28", "Cache invalidation", "bug", "JT", 5, "Review"],
  ["PM-29", "Audit log paging", "feature", "MS", 4, "Review"],
  ["PM-22", "Onboarding emails", "feature", "AL", 8, "Done"],
  ["PM-23", "Fix login redirect", "bug", "RK", 3, "Done"],
  ["PM-24", "Terraform modules", "chore", "JT", 5, "Done"],
];
const [COL_W, GAP] = [196, 14];
const [CARD_W, CARD_H, CARD_GAP] = [172, 58, 10];
const [X0, Y0, HEAD_H] = [40, 40, 58];
const [GREEN, AMBER, RED] = ["#2E8B57", "#C98A00", "#C0392B"];

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

function state(count: number, limit: number | null): [string, string] {
  if (limit === null) return ["#6B7280", "no limit"];
  if (count > limit) return [RED, "over limit"];
  if (count === limit) return [AMBER, "at limit"];
  return [GREEN, "within limit"];
}

export function diagram(): Diagram {
  return Diagram.run("Kanban board with WIP limits", { theme: "pastel_light" }, (diag) => {
    const rows = Math.max(...COLUMNS.map(([name]) => CARDS.filter((c) => c[5] === name).length));
    const bodyH = rows * (CARD_H + CARD_GAP) + CARD_GAP;
    const breaches: string[] = [];
    let wip = 0;
    COLUMNS.forEach(([name, limit], i) => {
      const x = X0 + i * (COL_W + GAP);
      const cards = CARDS.filter((c) => c[5] === name);
      const [colour, word] = state(cards.length, limit);
      if (limit !== null) wip += cards.length;
      if (limit !== null && cards.length > limit) breaches.push(name);
      diag.polygon(rect(x, Y0, x + COL_W, Y0 + HEAD_H + bodyH), {
        style: new Style({
          fill: "#F4F5F7",
          stroke: word === "over limit" ? colour : "#C9CED6",
          strokeWidth: word === "over limit" ? 2.2 : 1.0,
        }),
        z: -3,
      });
      diag.polygon(rect(x, Y0, x + COL_W, Y0 + HEAD_H), { style: new Style({ fill: colour, stroke: "none" }), z: -2 });
      diag.text(`**${name}**`, { size: 15, color: "#FFFFFF" }).at(x + 12, Y0 + 19, "left_center");
      const count = limit !== null ? `${cards.length} / ${limit}` : `${cards.length}`;
      diag.text(`${count}  ${word}`, { size: 12, color: "#FFFFFF" }).at(x + 12, Y0 + 41, "left_center");
      cards.forEach(([cid, title, kind, who, age], j) => {
        const cx = x + (COL_W - CARD_W) / 2;
        const cy = Y0 + HEAD_H + CARD_GAP + j * (CARD_H + CARD_GAP);
        diag.polygon(rect(cx, cy, cx + CARD_W, cy + CARD_H), {
          style: new Style({ fill: "#FFFFFF", stroke: "#B8BEC8", strokeWidth: 1.0 }),
          z: 0,
        });
        diag.polygon(rect(cx, cy, cx + 5, cy + CARD_H), { style: new Style({ fill: CLASSES.get(kind)!, stroke: "none" }), z: 1 });
        diag.text(`**${title}**`, { size: 12 }).at(cx + 14, cy + 18, "left_center");
        diag.text(cid, { size: 11, color: "#6B7280" }).at(cx + 14, cy + 41, "left_center");
        if (who) {
          const ring: [number, number][] = [];
          for (let a = 0; a < 16; a++) ring.push([cx + CARD_W - 20 + 11 * pyCos(a * 0.3927), cy + 41 + 11 * pySin(a * 0.3927)]);
          diag.polygon(ring, { style: new Style({ fill: "#E4E8EF", stroke: "#9AA3B2", strokeWidth: 1.0 }), z: 1 });
          diag.text(who, { size: 10, z: 3 }).at(cx + CARD_W - 20, cy + 41, "center");
        }
        if (age && name !== "Done" && name !== "Backlog") {
          diag.text(`${age} d`, { size: 10, color: age >= 5 ? RED : "#6B7280" }).at(cx + CARD_W - 12, cy + 16, "right_center");
        }
      });
    });
    const ly = Y0 + HEAD_H + bodyH + 22;
    let lx = X0;
    for (const [kind, colour] of CLASSES) {
      diag.polygon(rect(lx, ly - 6, lx + 16, ly + 6), { style: new Style({ fill: colour, stroke: "none" }), z: 1 });
      diag.text(kind, { size: 12 }).at(lx + 24, ly, "left_center");
      lx += 90;
    }
    const combined = COLUMNS.reduce((s, [, l]) => s + (l ? l : 0), 0);
    diag
      .text(
        `Board WIP (Ready to Review): ${wip} items against a combined limit of ` +
          `${combined}.  Over limit: ${breaches.join(", ") || "none"}.`,
        { size: 12, color: breaches.length ? RED : "#4B5563" },
      )
      .at(lx + 20, ly, "left_center");
    diag.caption(
      `**Figure 5:** Kanban board, ${CARDS.length} cards. ${breaches.join(", ")} is over its WIP limit: ` + "stop starting, start finishing",
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
