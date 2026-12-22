/**
 * Example architecture: Book Summary: Designing Data-Intensive Applications (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [700.0, 210.0];
const PITCH = 44.0;
const GAP = 30.0;

const PARTS: [string, [string, string, [string, string][]][]][] = [
  ["left", [
    ["Part I**\n**Foundations", "#1F1F1F", [
      ["Reliability", "Faults are not failures"],
      ["Scalability", "Describe load, then percentiles"],
      ["Data Models", "Relational vs document vs graph"],
      ["Storage Engines", "LSM-trees vs B-trees"],
    ]],
    ["Part III**\n**Derived Data", "#6B6B6B", [
      ["Batch Processing", "Immutable inputs, rerunnable"],
      ["Stream Processing", "Logs as the source of truth"],
    ]],
  ]],
  ["right", [
    ["Part II**\n**Distributed Data", "#444444", [
      ["Replication", "Leader, multi-leader, leaderless"],
      ["Partitioning", "Key range vs hash"],
      ["Transactions", "Isolation levels differ"],
      ["Consistency", "Linearizability costs latency"],
      ["Consensus", "Total order broadcast"],
    ]],
    ["Takeaways", "#8A8A8A", [
      ["Trade-offs", "No one-size database"],
    ]],
  ]],
];

export function diagram(): Diagram {
  return Diagram.run("Book Summary: Designing Data-Intensive Applications", { theme: "monochrome" }, (diag) => {
    const root = diag
      .shape("**Designing Data-Intensive**\n**Applications**\n*M. Kleppmann*", {
        width: 230, height: 92,
        style: new Style({ radius: 30, fill: "#FFFFFF", stroke: "#000000", strokeWidth: 3, double: 4, fontSize: 16 }),
      })
      .at(CX, CY, "center");

    for (const [side, parts] of PARTS) {
      const sign = side === "left" ? -1 : 1;
      const inner = side === "left" ? "right" : "left";
      const total = pySum(parts.map((p) => p[2].length * PITCH)) + GAP * (parts.length - 1);
      let top = CY - total / 2;
      for (const [label, shade, chapters] of parts) {
        const block = chapters.length * PITCH;
        const part = diag
          .shape(`**${label}**`, {
            width: 150, height: 54,
            style: new Style({ radius: 27, fill: shade, stroke: shade, textColor: "#FFFFFF", fontSize: 14 }),
          })
          .at(CX + sign * 230, top + block / 2, "center");
        diag.connect(root.anchor(side, 0.5), part.anchor(inner, 0.5), {
          routing: "curve", color: shade, width: 4, head: "none",
        });
        chapters.forEach(([chapter, takeaway], i) => {
          const y = top + PITCH * (i + 0.5);
          const node = diag
            .shape(chapter, {
              width: 150, height: 32,
              style: new Style({ radius: 16, fill: "#F2F2F2", stroke: shade, strokeWidth: 1.6, fontSize: 13 }),
            })
            .at(CX + sign * 470, y, "center");
          diag.connect(part.anchor(side, 0.5), node.anchor(inner, 0.5), {
            routing: "curve", color: shade, width: 2, head: "none",
          });
          const note = diag
            .shape(`*${takeaway}*`, {
              width: 220, height: 28,
              style: new Style({ radius: 14, fill: "#FFFFFF", stroke: shade, strokeWidth: 1, dash: "4,3", shadow: false, fontSize: 12 }),
            })
            .at(CX + sign * 690, y, "center");
          diag.connect(node.anchor(side, 0.5), note.anchor(inner, 0.5), {
            routing: "curve", color: shade, width: 1, head: "none", style: "dashed",
          });
        });
        top += block + GAP;
      }
    }
  });
}

runIfMain(import.meta.url, diagram);
