/** Example: Core Systems Transition Roadmap: Baseline to Target (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import type { Group } from "../../src/groups.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

/** Python `str.capitalize`. */
const capitalize = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : s);

const LANES = ["Customer", "Policy core", "Data", "Integration"];
/** Each plateau: its name, and per lane (label, state) with state in {"kept", "new", "retiring"}. */
const PLATEAUS: [string, [string, string][]][] = [
  ["Baseline 2025", [["Siebel CRM 8.1", "retiring"], ["Mainframe policy admin", "kept"],
    ["Nightly ETL to EDW", "kept"], ["Point-to-point + ESB", "retiring"]]],
  ["Plateau 1: 2026", [["Salesforce CRM", "new"], ["Mainframe policy admin", "retiring"],
    ["EDW + cloud data lake", "new"], ["API gateway + ESB", "new"]]],
  ["Plateau 2: 2027", [["Salesforce CRM", "kept"], ["Guidewire PolicyCenter", "new"],
    ["Lakehouse (EDW retired)", "new"], ["Event streaming", "new"]]],
  ["Target 2028", [["Salesforce + service AI", "new"], ["Guidewire Cloud", "new"],
    ["Governed lakehouse + MDM", "new"], ["Event-driven APIs", "kept"]]],
];
const WORK_PACKAGES: [string, string][] = [
  ["**WP1**\nCRM and API\nfoundation", "$4.2M, 9 months"],
  ["**WP2**\nPolicy core\nreplacement", "$11.8M, 14 months"],
  ["**WP3**\nDecommission\nand optimise", "$2.6M, 6 months"],
];

const STATE: Record<string, Style> = {
  kept: new Style({ fill: "#FFFFFF" }),
  new: new Style({ fill: "#DADADA" }),
  retiring: new Style({ fill: "#FFFFFF", dash: "4,3" }),
};
const [W, H] = [190.0, 50.0];
const LANE_PITCH = 76.0;
const [WP_W, WP_H] = [124.0, 92.0];
const PAD = 22.0;
const GAP = WP_W + 2 * 40.0;
const [X0, Y0] = [170.0, 110.0];
const PITCH = W + 2 * PAD + GAP;

export function diagram(): Diagram {
  return Diagram.run("Core Systems Transition Roadmap: Baseline to Target", { theme: "paper" }, (diag) => {
    LANES.forEach((name, lane) => {
      diag.text(`**${name}**`, { size: 13 }).at(X0 - PAD - 18.0, Y0 + lane * LANE_PITCH + H / 2, "right_center");
    });

    const plateaus: Group[] = [];
    PLATEAUS.forEach(([title, blocks], col) => {
      const x = X0 + col * PITCH;
      const plateau = diag.group(title, { padding: PAD, headerHeight: 34.0 }, () => {
        blocks.forEach(([label, state], lane) => {
          diag
            .shape(label, {
              width: W, height: H, style: STATE[state]!,
              metadata: { plateau: title, domain: LANES[lane]!, state },
            })
            .at(x, Y0 + lane * LANE_PITCH);
        });
      });
      plateaus.push(plateau);
    });

    // Level with the middle of the plateau frames, so the arrows run straight.
    const midY = (Y0 - PAD - 34.0 + Y0 + 3 * LANE_PITCH + H + PAD) / 2;
    WORK_PACKAGES.forEach(([label, cost], col) => {
      const x = X0 + col * PITCH + W + PAD + 40.0;
      const wp = diag
        .shape(label, {
          width: WP_W, height: WP_H, style: new Style({ double: 3.0 }),
          metadata: { type: "Work Package", budget: cost },
        })
        .at(x, midY - WP_H / 2) as Shape;
      diag.edge({ width: 1.4 }).connect(plateaus[col], wp);
      diag.edge({ width: 1.4 }).connect(wp, plateaus[col + 1]);
      diag.text(`*${cost}*`, { size: 11 }).at(x + WP_W / 2, midY + WP_H / 2 + 8.0, "top_center");
    });

    const legendY = Y0 + 4 * LANE_PITCH + 30.0;
    Object.entries(STATE).forEach(([state, style], i) => {
      diag
        .shape(capitalize(state), { width: 110.0, height: 30.0, style, metadata: { legend: "state" } })
        .at(X0 + i * 130.0, legendY);
    });

    diag.caption("**Figure 2:** Plateaus are stable states; double-bordered work packages move between them", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
