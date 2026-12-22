/**
 * Trunk-based development versus GitFlow, drawn as commit graphs.
 *
 * Both panels share one column grid: a column is one step in time. Commits are
 * placed by lane and column from a small data model in this script, so the
 * branching and merging structure can be read off the geometry: trunk-based work
 * stays on one long-lived line with branches that live for a single step, while
 * GitFlow keeps develop, release and hotfix lines alive and merges between them.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [X0, DX, R] = [230.0, 62.0, 8.0];
const INK = "#1F2F57";
const TAG_FILL = "#F3D98B";
const TAG_EDGE = "#8A6D1A";
const COLOURS: Record<string, string> = {
  main: "#2F6DB5", develop: "#2E8B57", release: "#B8860B", hotfix: "#B03A2E",
  feature: "#7B4FB0", short: "#7B4FB0",
};
const LONG_LIVED = ["main", "develop"];

type Node = [string, number];
interface Panel {
  lanes: [string, string, number][];
  commits: Record<string, number[]>;
  merges: Node[];
  links: [Node, Node][];
  tags: [string, number, string][];
  lane_lines: string[];
}
const key = (n: Node): string => `${n[0]}\u0000${n[1]}`;

// lanes: (name, colour key, y); commits: lane -> columns; links join (lane, column) pairs.
const TRUNK: Panel = {
  lanes: [["main", "main", 150.0], ["short-lived branch", "short", 230.0]],
  commits: { main: [0, 1, 2, 4, 5, 7, 8, 10, 11, 12], "short-lived branch": [3, 6, 9] },
  merges: [["main", 4], ["main", 7], ["main", 10]],
  links: [
    [["main", 2], ["short-lived branch", 3]], [["short-lived branch", 3], ["main", 4]],
    [["main", 5], ["short-lived branch", 6]], [["short-lived branch", 6], ["main", 7]],
    [["main", 8], ["short-lived branch", 9]], [["short-lived branch", 9], ["main", 10]],
  ],
  tags: [["main", 4, "v1.0"], ["main", 7, "v1.1"], ["main", 10, "v1.2"]],
  lane_lines: ["main"],
};
const Y1 = 440.0;
const FLOW: Panel = {
  lanes: [
    ["main", "main", Y1], ["hotfix", "hotfix", Y1 + 62], ["release", "release", Y1 + 124],
    ["develop", "develop", Y1 + 186], ["feature/search", "feature", Y1 + 248],
    ["feature/login", "feature", Y1 + 310],
  ],
  commits: {
    main: [0, 9, 11], hotfix: [10], release: [7, 8],
    develop: [0, 3, 6, 9, 11], "feature/search": [4, 5], "feature/login": [1, 2],
  },
  merges: [["main", 9], ["main", 11], ["develop", 3], ["develop", 6], ["develop", 9], ["develop", 11]],
  links: [
    [["develop", 0], ["feature/login", 1]], [["feature/login", 2], ["develop", 3]],
    [["develop", 3], ["feature/search", 4]], [["feature/search", 5], ["develop", 6]],
    [["develop", 6], ["release", 7]], [["release", 8], ["main", 9]], [["release", 8], ["develop", 9]],
    [["main", 9], ["hotfix", 10]], [["hotfix", 10], ["main", 11]], [["hotfix", 10], ["develop", 11]],
  ],
  tags: [["main", 0, "v0.9"], ["main", 9, "v1.0"], ["main", 11, "v1.0.1"]],
  lane_lines: ["main", "develop", "release", "feature/search", "feature/login"],
};

function drawPanel(diag: Diagram, panel: Panel, title: string, top: number): void {
  const pos = new Map<string, [number, number]>();
  const colour: Record<string, string> = {};
  for (const [name, k, y] of panel.lanes) {
    colour[name] = COLOURS[k]!;
    diag.text(`**${name}**`, { size: 12 }).at(X0 - 56, y, "right_center");
    for (const col of panel.commits[name]!) pos.set(key([name, col]), [X0 + col * DX, y]);
  }
  diag.text(`**${title}**`, { size: 15 }).at(40, top, "left_center");
  // Straight runs along each lane, then the branch and merge links between lanes.
  for (const name of panel.lane_lines) {
    const cols = [...panel.commits[name]!].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cols.length; i++) {
      diag.connect(pos.get(key([name, cols[i]!]))!, pos.get(key([name, cols[i + 1]!]))!, {
        routing: "direct", arrowHead: false, width: 2.6, color: colour[name],
      });
    }
  }
  for (const [a, b] of panel.links) {
    const branch = !LONG_LIVED.includes(a[0]) ? a : b;
    diag.connect(pos.get(key(a))!, pos.get(key(b))!, { routing: "direct", arrowHead: false, width: 2.0, color: colour[branch[0]] });
  }
  for (const [k, [x, y]] of pos) {
    const [name, colStr] = k.split("\u0000") as [string, string];
    const ring = panel.merges.some((m) => key(m) === k);
    void colStr;
    const size = 2 * R + (ring ? 4 : 0);
    diag
      .shape("", {
        width: size, height: size, fitLabel: false,
        style: new Style({ fill: ring ? "#FFFFFF" : colour[name], stroke: colour[name], strokeWidth: ring ? 3.0 : 1.5, radius: size / 2, shadow: false }),
      })
      .at(x, y, "center");
  }
  for (const [name, col, text] of panel.tags) {
    const [x, y] = pos.get(key([name, col]))!;
    diag
      .shape(text, {
        width: 54, height: 20, fitLabel: false,
        style: new Style({ fill: TAG_FILL, stroke: TAG_EDGE, radius: 10, shadow: false, fontSize: 11 }),
      })
      .at(x, y - 36, "center");
    diag.connect([x, y - 26], [x, y - R - 4], { routing: "direct", arrowHead: false, width: 1.0, color: TAG_EDGE });
  }
}

export function diagram(): Diagram {
  return Diagram.run("Trunk-based development vs GitFlow", { theme: "paper" }, (diag) => {
    drawPanel(diag, TRUNK, "Trunk-based: one long-lived line, branches live for a day", 70.0);
    diag
      .text("Unfinished work ships dark behind feature flags;\nevery tag is cut straight from main.", { size: 12, italic: true })
      .at(X0 + 12.5 * DX + 30, 150.0, "left_center");
    drawPanel(diag, FLOW, "GitFlow: develop, release and hotfix lines run in parallel", 360.0);
    diag
      .text("Release branches stabilise, then merge to main\nand back to develop; hotfixes branch from main.", { size: 12, italic: true })
      .at(X0 + 12.5 * DX + 30, Y1 + 124, "left_center");
    const ly = Y1 + 400;
    diag
      .shape("", { width: 16, height: 16, fitLabel: false, style: new Style({ fill: INK, stroke: INK, radius: 8, shadow: false }) })
      .at(X0, ly, "center");
    diag.text("commit", { size: 11 }).at(X0 + 16, ly, "left_center");
    diag
      .shape("", { width: 20, height: 20, fitLabel: false, style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 3.0, radius: 10, shadow: false }) })
      .at(X0 + 110, ly, "center");
    diag.text("merge commit", { size: 11 }).at(X0 + 128, ly, "left_center");
    diag
      .shape("v1.0", {
        width: 54, height: 20, fitLabel: false,
        style: new Style({ fill: TAG_FILL, stroke: TAG_EDGE, radius: 10, shadow: false, fontSize: 11 }),
      })
      .at(X0 + 260, ly, "left_center");
    diag.text("release tag", { size: 11 }).at(X0 + 324, ly, "left_center");
  });
}

runIfMain(import.meta.url, diagram);
