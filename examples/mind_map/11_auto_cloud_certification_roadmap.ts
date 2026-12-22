/**
 * Mind map: Auto-Laid-Out Cloud Certification Roadmap (MIND_MAP domain, Moderate).
 *
 * A learning roadmap for a cloud certification path as a left-to-right topic
 * tree. Nothing is positioned by hand: the layered layout engine ranks each
 * topic from the branch structure, while styles colour every branch and make
 * nodes smaller with depth.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const TRACKS: [string, string, string[]][] = [
  // (track, colour, [topic, ...])
  ["Foundations", "#7DD3FC", ["Cloud Concepts", "Billing & Pricing", "Shared Responsibility"]],
  ["Associate", "#86EFAC", ["Solutions Architect", "Developer", "SysOps Admin"]],
  ["Professional", "#FDE047", ["Architect Pro", "DevOps Engineer Pro"]],
  ["Specialty", "#F9A8D4", ["Security", "Advanced Networking", "Machine Learning"]],
];

export function diagram(): Diagram {
  return Diagram.run(
    "Auto-Laid-Out Cloud Certification Roadmap",
    { theme: "blueprint", layout: "auto", direction: "LR" },
    (diag) => {
      const root = diag.shape("**Cloud Certification**\n**Roadmap**", {
        width: 210, height: 74,
        style: new Style({ radius: 37, fill: "#E0F2FE", stroke: "#E0F2FE", textColor: "#0C2340", fontSize: 17 }),
      });
      for (const [track, colour, topics] of TRACKS) {
        const branch = diag.shape(`**${track}**`, {
          width: 150, height: 46,
          style: new Style({ radius: 23, fill: colour, stroke: colour, textColor: "#0C2340", fontSize: 15 }),
        });
        diag.connect(root, branch, { color: colour, routing: "curve", width: 3.5, head: "none" });
        for (const topic of topics) {
          const leaf = diag.shape(topic, {
            width: 190, height: 34,
            style: new Style({ radius: 17, fill: "#0C2340", stroke: colour, strokeWidth: 1.5, textColor: "#F0F9FF", fontSize: 13 }),
          });
          diag.connect(branch, leaf, { color: colour, routing: "curve", width: 1.8, head: "none" });
        }
      }
    },
  );
}

runIfMain(import.meta.url, diagram);
