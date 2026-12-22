/** Example architecture: ITSM Major Incident Escalation & Response (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("ITSM Major Incident Escalation & Response", { theme: "solarized_light" }, (diag) => {
    let alert_source!: Shape;
    let l1_triage!: Shape;
    let decision_gate!: Shape;
    let war_room!: Shape;
    let status_page!: Shape;
    let postmortem!: Shape;
    const g_1 = diag.group("Monitoring", () => {
      alert_source = diag.add(new Shape("alert_source", "Prometheus / Datadog Alert", { icon: "message", threshold: "API Error Rate > 5%" })) as Shape;
    });

    const g_2 = diag.group("Incident Response", () => {
      l1_triage = diag.add(new Shape("l1_triage", "L1 Operations NOC", { icon: "user", sla: "5 min Response" })) as Shape;
      decision_gate = diag.add(new Shape("decision_gate", "Severity 1 Assessment", { icon: "decision", criteria: "Revenue Impacting" })) as Shape;
      decision_gate.below(l1_triage, { margin: 30 });
    });

    const g_3 = diag.group("Swarm Engineering", () => {
      war_room = diag.add(new Shape("war_room", "SRE Major Incident Bridge", { icon: "workflow", bridge: "Zoom Incident Command" })) as Shape;
    });

    const g_4 = diag.group("Stakeholder Comms", () => {
      status_page = diag.add(new Shape("status_page", "Public Status Page Update", { icon: "document", comms: "status.company.com" })) as Shape;
    });

    const g_5 = diag.group("Post-Incident", () => {
      postmortem = diag.add(new Shape("postmortem", "Blameless RCA Postmortem", { icon: "document", template: "Corrective Action Plan" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("PagerDuty Trigger", { style: "solid" }).connect(alert_source, l1_triage);
    diag.edge("Evaluate Outage", { style: "solid" }).connect(l1_triage, decision_gate);
    diag.edge("Escalate to Sev-1", { style: "solid" }).connect(decision_gate, war_room);
    diag.edge("Publish Degradation", { style: "dashed" }).connect(war_room, status_page);
    diag.edge("Resolve & File RCA", { style: "solid" }).connect(war_room, postmortem);
  });
}

runIfMain(import.meta.url, diagram);
