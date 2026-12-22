/** Example: Insurance Business Capability Map with Maturity Heatmap (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

/** Python `str.capitalize`. */
const capitalize = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : s);

/** Maturity heat: strong, adequate, weak. */
const HEAT: Record<string, Style> = {
  strong: new Style({ fill: "#D4EFDA", stroke: "#3C8D53" }),
  adequate: new Style({ fill: "#FBEBC4", stroke: "#B8860B" }),
  weak: new Style({ fill: "#F6D0CC", stroke: "#B03A2E" }),
};

/** Level-1 domain -> level-2 group -> [(level-3 capability, maturity)]. */
const CAPABILITIES: Record<string, Record<string, [string, string][]>> = {
  "Customer Engagement": {
    Distribution: [["Broker Mgmt", "strong"], ["Direct Sales", "adequate"]],
    Service: [["Omnichannel\nContact", "weak"], ["Self-Service", "adequate"]],
  },
  "Product & Underwriting": {
    "Product Design": [["Product\nConfiguration", "adequate"], ["Rating &\nPricing", "strong"]],
    Underwriting: [["Risk\nAssessment", "strong"], ["Referral Mgmt", "weak"]],
  },
  "Policy & Claims": {
    "Policy Admin": [["Issuance", "strong"], ["Endorsements", "adequate"]],
    Claims: [["First Notice\nof Loss", "weak"], ["Settlement", "adequate"]],
  },
  "Finance & Risk": {
    Finance: [["Billing &\nCollections", "adequate"], ["General\nLedger", "strong"]],
    "Risk & Compliance": [["Solvency II\nReporting", "weak"], ["Reinsurance", "adequate"]],
  },
};

const ENABLERS = ["Customer Master Data", "Document Management", "Workflow & Rules", "Enterprise Data Platform"];

const [L3_W, L3_H] = [128.0, 50.0];
const L3_GAP = 16.0;
const COL_W = 2 * L3_W + L3_GAP + 2 * 22.0 + 2 * 25.0; // two boxes, inner and outer padding
const COL_GAP = 40.0;
const [X0, Y0] = [60.0, 80.0];

export function diagram(): Diagram {
  return Diagram.run("Insurance Business Capability Map with Maturity Heatmap", { theme: "iiot_light" }, (diag) => {
    const bottoms: Shape[] = [];
    Object.entries(CAPABILITIES).forEach(([domain, groups], col) => {
      const x = X0 + 25.0 + 22.0 + col * (COL_W + COL_GAP);
      diag.group(domain, { padding: 25 }, () => {
        let y = Y0 + 35.0 + 35.0;
        let last: Shape | null = null;
        for (const [l2, caps] of Object.entries(groups)) {
          diag.group(l2, { padding: 22, headerHeight: 32 }, () => {
            caps.forEach(([cap, heat], i) => {
              last = diag
                .shape(cap, {
                  width: L3_W, height: L3_H, style: HEAT[heat]!,
                  metadata: { level: "L3", domain, group: l2, maturity: heat },
                })
                .at(x + i * (L3_W + L3_GAP), y) as Shape;
            });
          });
          y += L3_H + 22.0 + 32.0 + 22.0 + 18.0;
        }
        bottoms.push(last!);
      });
    });

    const enablerY = Y0 + 2 * (L3_H + 22.0 + 32.0 + 22.0 + 18.0) + 35.0 + 35.0 + 60.0;
    const enablers: Shape[] = [];
    diag.group("Shared Enablers", { padding: 25 }, () => {
      ENABLERS.forEach((name, col) => {
        const x = X0 + col * (COL_W + COL_GAP) + COL_W / 2 - 115.0;
        enablers.push(
          diag
            .shape(name, {
              width: 230.0, height: 50.0, icon: name.includes("Data") ? "database" : "workflow",
              metadata: { level: "L1", type: "Enabling" },
            })
            .at(x, enablerY) as Shape,
        );
      });
    });

    const n = Math.min(enablers.length, bottoms.length);
    for (let k = 0; k < n; k++) {
      const [enabler, top] = [enablers[k]!, bottoms[k]!];
      // Leave the enabler under the right-hand capability so the line runs straight up.
      const frac = (115.0 + (L3_W + L3_GAP) / 2) / 230.0;
      diag.edge("supports", { style: "dashed" }).connect(enabler.anchor("top", frac), top.anchor("bottom", 0.5));
    }

    const lx = enablers[enablers.length - 1]!.bounds.right + 25.0 - 14.0 - 3 * 120.0 - 2 * 14.0;
    const legendY = enablerY + 50.0 + 25.0 + 40.0 + 32.0;
    diag.group("Maturity", { padding: 14, headerHeight: 30 }, () => {
      Object.entries(HEAT).forEach(([name, style], i) => {
        diag
          .shape(capitalize(name), { width: 120.0, height: 32.0, style, metadata: { legend: "maturity" } })
          .at(lx + i * 134.0, legendY);
      });
    });
  });
}

runIfMain(import.meta.url, diagram);
