/**
 * Example architecture: System Design Interview: URL Shortener Breakdown (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [890.0, 370.0];
const PITCH = 42.0;
const GAP = 26.0;

// (branch, colour, [(point, optional third-level note), ...])
type Branch = [string, string, [string, string | null][]];
const PLAN: [string, Branch[]][] = [
  ["left", [
    ["1 Requirements", "#50FA7B", [
      ["Shorten and redirect", null], ["Custom aliases", null], ["Link expiry", null],
      ["100M new URLs / day", "≈1.2k writes/s"], ["Redirect p99 < 50 ms", null],
    ]],
    ["2 Estimates", "#F1FA8C", [
      ["Read:write = 100:1", "≈115k reads/s"], ["500 B per record", null], ["Five-year retention", "≈90 TB stored"],
    ]],
    ["3 API", "#FFB86C", [
      ["POST /urls", null], ["GET /{code} → 302", null], ["DELETE /urls/{code}", null],
    ]],
    ["4 Data Model", "#FF79C6", [
      ["urls(code, long_url, ttl)", null], ["users(id, plan)", null], ["Key-value store", "Scales horizontally"],
    ]],
  ]],
  ["right", [
    ["5 ID Generation", "#BD93F9", [
      ["Base62 codes", "7 chars ≈ 3.5T codes"], ["Counter ranges per node", "No collisions"], ["Hash + collision check", null],
    ]],
    ["6 Caching", "#8BE9FD", [
      ["Redis LRU for hot codes", "20% of codes, 80% of reads"], ["CDN edge redirects", null], ["Write-through on create", null],
    ]],
    ["7 Scaling", "#FF6E6E", [
      ["Consistent-hash shards", null], ["Read replicas", null], ["Per-key rate limiting", null],
    ]],
    ["8 Trade-offs", "#E2E2DC", [
      ["301 vs 302 redirects", "302 keeps analytics"], ["Async click analytics", null], ["Availability over\nconsistency", null],
    ]],
  ]],
];

export function diagram(): Diagram {
  return Diagram.run("System Design Interview: URL Shortener Breakdown", { theme: "dracula" }, (diag) => {
    const root = diag
      .shape("**Design a**\n**URL Shortener**\n45-minute interview", {
        width: 210, height: 92,
        style: new Style({ radius: 40, fill: "#F8F8F2", stroke: "#BD93F9", strokeWidth: 3.5, textColor: "#282A36", fontSize: 17 }),
      })
      .at(CX, CY, "center");

    for (const [side, branches] of PLAN) {
      const sign = side === "left" ? -1 : 1;
      const inner = side === "left" ? "right" : "left";
      const total = pySum(branches.map((b) => b[2].length * PITCH)) + GAP * (branches.length - 1);
      let top = CY - total / 2;
      for (const [label, colour, points] of branches) {
        const block = points.length * PITCH;
        const sp = label.indexOf(" ");
        const [number, name] = [label.slice(0, sp), label.slice(sp + 1)];
        const branch = diag
          .shape(`**${number} · ${name}**`, {
            width: 160, height: 46,
            style: new Style({ radius: 23, fill: colour, stroke: colour, textColor: "#282A36", fontSize: 15 }),
          })
          .at(CX + sign * 255, top + block / 2, "center");
        diag.connect(root.anchor(side, 0.5), branch.anchor(inner, 0.5), {
          routing: "curve", color: colour, width: 3.5, head: "none",
        });
        points.forEach(([point, note], i) => {
          const y = top + PITCH * (i + 0.5);
          const multi = point.includes("\n");
          const leaf = diag
            .shape(point, {
              width: 200, height: !multi ? 32 : 38,
              style: new Style({
                radius: 16, fill: "#383A59", stroke: colour, strokeWidth: 1.5,
                textColor: "#F8F8F2", fontSize: !multi ? 13 : 12,
              }),
            })
            .at(CX + sign * 545, y, "center");
          diag.connect(branch.anchor(side, 0.5), leaf.anchor(inner, 0.5), {
            routing: "curve", color: colour, width: 1.8, head: "none",
          });
          if (note) {
            const detail = diag
              .shape(`*${note}*`, {
                width: 190, height: 28,
                style: new Style({
                  radius: 14, fill: "#282A36", stroke: colour, strokeWidth: 1, dash: "4,3",
                  shadow: false, textColor: colour, fontSize: 12,
                }),
              })
              .at(CX + sign * 765, y, "center");
            diag.connect(leaf.anchor(side, 0.5), detail.anchor(inner, 0.5), {
              routing: "curve", color: colour, width: 1, head: "none", style: "dashed",
            });
          }
        });
        top += block + GAP;
      }
    }
  });
}

runIfMain(import.meta.url, diagram);
