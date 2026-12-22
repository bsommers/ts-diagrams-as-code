/** Example: Value Stream to Capability Cross-Map: Acquire a Home Loan (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const STAGES = ["Explore Options", "Apply", "Assess & Approve", "Settle", "Service Loan"];
const CAPS: [string, boolean][][] = [
  [["Product Comparison", false], ["Affordability Calculator", false], ["Broker Channel Mgmt", false]],
  [["Digital Application", false], ["Identity Verification", true], ["Consent Management", true]],
  [["Credit Decisioning", false], ["Property Valuation", false], ["Exception Underwriting", false]],
  [["Settlement Booking", false], ["Funds Disbursement", false], ["Title Registration", true]],
  [["Repayment Collection", false], ["Hardship Support", false], ["Refinance Retention", true]],
];
const SPANS: [string, number, number, number][] = [
  ["Customer Information Management", 0, 4, 0],
  ["Document & Evidence Management", 1, 2, 1],
  ["Collateral Management", 3, 4, 1],
];

const [CHEV_W, CHEV_H, NOTCH] = [240.0, 70.0, 24.0];
const PITCH = CHEV_W - NOTCH + 8.0;
const [X0, Y0] = [300.0, 60.0];
const [CAP_W, CAP_H, CAP_GAP] = [184.0, 46.0, 18.0];
const CAP_Y = Y0 + CHEV_H + 60.0;
const SPAN_Y = CAP_Y + 3 * (CAP_H + CAP_GAP) + 40.0;

const GAP_STYLE = new Style({ dash: "5,3", fill: "#FFFFFF" });
const HAVE_STYLE = new Style({ fill: "#E6E6E6" });

function chevron(x: number, first: boolean): [number, number][] {
  const pts: [number, number][] = [
    [x, Y0], [x + CHEV_W - NOTCH, Y0], [x + CHEV_W, Y0 + CHEV_H / 2],
    [x + CHEV_W - NOTCH, Y0 + CHEV_H], [x, Y0 + CHEV_H],
  ];
  if (!first) pts.push([x + NOTCH, Y0 + CHEV_H / 2]);
  return pts;
}

function columnCentre(i: number): number {
  return X0 + i * PITCH + (CHEV_W + (i ? NOTCH : 0.0)) / 2;
}

export function diagram(): Diagram {
  return Diagram.run("Value Stream to Capability Cross-Map: Acquire a Home Loan", { theme: "monochrome" }, (diag) => {
    const buyer = diag
      .shape("**Home Buyer**\ntriggering stakeholder", {
        width: 160.0, height: CHEV_H, icon: "user", metadata: { role: "Triggering stakeholder" },
      })
      .at(40.0, Y0) as Shape;
    STAGES.forEach((stage, i) => {
      diag.polygon(chevron(X0 + i * PITCH, i === 0), `**${i + 1}. ${stage}**`, {
        style: new Style({ fill: "#CFCFCF", strokeWidth: 1.2 }),
      });
    });
    const endX = X0 + (STAGES.length - 1) * PITCH + CHEV_W + 100.0;
    const value = diag
      .shape("**Home owned**\nvalue proposition", {
        width: 170.0, height: CHEV_H, icon: "key", metadata: { role: "Value item" },
      })
      .at(endX, Y0) as Shape;

    diag.text("**Enabling**\n**capabilities**\n*(level 2)*", { size: 13 }).at(40.0, CAP_Y);
    const tops: Shape[] = [];
    CAPS.forEach((column, i) => {
      const x = columnCentre(i) - CAP_W / 2;
      column.forEach(([name, gap], row) => {
        const cap = diag
          .shape(name, {
            width: CAP_W, height: CAP_H, style: gap ? GAP_STYLE : HAVE_STYLE,
            metadata: { stage: STAGES[i]!, status: gap ? "Gap" : "In place" },
          })
          .at(x, CAP_Y + row * (CAP_H + CAP_GAP)) as Shape;
        if (row === 0) tops.push(cap);
      });
    });

    diag.text("**Cross-stage**\n**capabilities**", { size: 13 }).at(40.0, SPAN_Y);
    for (const [name, first, last, row] of SPANS) {
      const left = columnCentre(first) - CAP_W / 2;
      const right = columnCentre(last) + CAP_W / 2;
      diag
        .shape(name, {
          width: right - left, height: CAP_H, style: HAVE_STYLE,
          metadata: { stages: `${first + 1}-${last + 1}`, status: "In place" },
        })
        .at(left, SPAN_Y + row * (CAP_H + CAP_GAP));
    }

    diag.connect(buyer, [X0, Y0 + CHEV_H / 2], { label: "triggers", routing: "direct", head: "open" });
    const lastTip = X0 + (STAGES.length - 1) * PITCH + CHEV_W;
    diag.connect([lastTip, Y0 + CHEV_H / 2], value, { label: "delivers", routing: "direct", head: "open" });
    tops.forEach((cap, i) => {
      diag.connect([columnCentre(i), Y0 + CHEV_H], cap, {
        routing: "direct", style: "dashed", width: 0.9, head: "open", arrowSize: 0.8,
      });
    });

    diag.text("**Legend**", { size: 13 }).at(endX, CAP_Y);
    diag.shape("In place", { width: 130.0, height: 34.0, style: HAVE_STYLE, metadata: { legend: "status" } }).at(endX, CAP_Y + 34.0);
    diag.shape("Gap (to build)", { width: 130.0, height: 34.0, style: GAP_STYLE, metadata: { legend: "status" } }).at(endX, CAP_Y + 84.0);
  });
}

runIfMain(import.meta.url, diagram);
