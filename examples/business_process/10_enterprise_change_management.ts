/** Example architecture: ITSM Enterprise Change Advisory Board (CAB) (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("ITSM Enterprise Change Advisory Board (CAB)", { theme: "emerald" }, (diag) => {
    let engineer!: Shape;
    let rfc_doc!: Shape;
    let risk_calc!: Shape;
    let cab_board!: Shape;
    let maint_window!: Shape;
    let health_verify!: Shape;
    let rollback!: Shape;
    const g_1 = diag.group("RFC Initiation", () => {
      engineer = diag.add(new Shape("engineer", "Systems Engineer", { icon: "user", role: "Cloud Platform Lead" })) as Shape;
      rfc_doc = diag.add(new Shape("rfc_doc", "Request for Change (RFC)", { icon: "document", type: "Critical Kernel Patch" })) as Shape;
      rfc_doc.below(engineer, { margin: 30 });
    });

    const g_2 = diag.group("Governance Gates", () => {
      risk_calc = diag.add(new Shape("risk_calc", "Risk & Impact Matrix", { icon: "decision", score: "Severity High / Low Risk" })) as Shape;
      cab_board = diag.add(new Shape("cab_board", "Change Advisory Board (CAB)", { icon: "user", quorum: "Security, Network, Product Leads" })) as Shape;
      cab_board.below(risk_calc, { margin: 30 });
    });

    const g_3 = diag.group("Execution Phase", () => {
      maint_window = diag.add(new Shape("maint_window", "Maintenance Window Execution", { icon: "terminal", schedule: "Sunday 02:00 UTC" })) as Shape;
    });

    const g_4 = diag.group("Verification", () => {
      health_verify = diag.add(new Shape("health_verify", "Automated Post-Change Health Check", { icon: "shield", test: "Synthetic Smoke Tests" })) as Shape;
      rollback = diag.add(new Shape("rollback", "Automated Rollback Safeguard", { icon: "workflow", trigger: "P99 Latency Regression" })) as Shape;
      rollback.below(health_verify, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Draft RFC Proposal", { style: "solid" }).connect(engineer, rfc_doc);
    diag.edge("Calculate Impact Score", { style: "solid" }).connect(rfc_doc, risk_calc);
    diag.edge("Present to CAB Review", { style: "solid" }).connect(risk_calc, cab_board);
    diag.edge("Approve Execution Window", { style: "solid" }).connect(cab_board, maint_window);
    diag.edge("Run Post-Change Verification", { style: "solid" }).connect(maint_window, health_verify);
    diag.edge("Abnormal Signals Detected", { style: "dashed" }).connect(health_verify, rollback);
  });
}

runIfMain(import.meta.url, diagram);
