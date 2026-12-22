/**
 * Example architecture: Operating Systems Concepts Study Notes (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [650.0, 280.0];
const PITCH = 44.0; // vertical distance between neighbouring sub-topics
const GAP = 30.0; // extra space between two chapter blocks on one side

const CHAPTERS: [string, [string, string, string[]][]][] = [
  ["left", [
    ["Processes", "#268BD2", ["Process Control Block", "CPU Scheduling (RR, MLFQ)", "Context Switch", "Threads vs Processes"]],
    ["Concurrency", "#DC322F", ["Mutexes & Semaphores", "Deadlock: 4 Conditions", "Monitors"]],
    ["Security", "#6C71C4", ["User vs Kernel Mode", "System Calls"]],
  ]],
  ["right", [
    ["Memory", "#2AA198", ["Paging & Page Tables", "TLB Hits and Misses", "Virtual Memory", "Page Replacement (LRU)"]],
    ["File Systems", "#B58900", ["Inodes & Directories", "Journaling", "VFS Layer"]],
    ["I/O Devices", "#D33682", ["Interrupts & DMA", "Device Drivers"]],
  ]],
];

export function diagram(): Diagram {
  return Diagram.run("Operating Systems Concepts Study Notes", { theme: "solarized_light" }, (diag) => {
    const root = diag
      .shape("**Operating Systems**\nExam Revision", {
        width: 210, height: 78,
        style: new Style({ radius: 39, fill: "#073642", stroke: "#073642", textColor: "#FDF6E3", fontSize: 18 }),
      })
      .at(CX, CY, "center");

    for (const [side, chapters] of CHAPTERS) {
      const sign = side === "left" ? -1 : 1;
      const inner = side === "left" ? "right" : "left";
      const total = pySum(chapters.map((c) => c[2].length * PITCH)) + GAP * (chapters.length - 1);
      let top = CY - total / 2;
      for (const [label, colour, topics] of chapters) {
        const block = topics.length * PITCH;
        const by = top + block / 2;
        const chapter = diag
          .shape(`**${label}**`, {
            width: 140, height: 46,
            style: new Style({ radius: 23, fill: colour, stroke: colour, textColor: "#FDF6E3", fontSize: 15 }),
          })
          .at(CX + sign * 250, by, "center");
        diag.connect(root.anchor(side, 0.5), chapter.anchor(inner, 0.5), {
          routing: "curve", color: colour, width: 3.5, head: "none",
        });
        topics.forEach((topic, i) => {
          const leaf = diag
            .shape(topic, {
              width: 200, height: 32,
              style: new Style({ radius: 16, fill: "#FDF6E3", stroke: colour, strokeWidth: 1.5, textColor: "#586E75", fontSize: 13 }),
            })
            .at(CX + sign * 490, top + PITCH * (i + 0.5), "center");
          diag.connect(chapter.anchor(side, 0.5), leaf.anchor(inner, 0.5), {
            routing: "curve", color: colour, width: 1.8, head: "none",
          });
        });
        top += block + GAP;
      }
    }
  });
}

runIfMain(import.meta.url, diagram);
