/** Example architecture: SOC & SIEM Telemetry Analytics Pipeline (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("SOC & SIEM Telemetry Analytics Pipeline", { theme: "crimson" }, (diag) => {
    let edr!: Shape, net_fw!: Shape, cloud_trail!: Shape;
    const g_1 = diag.group("Telemetry Sources", () => {
      edr = diag.add(new Shape("edr", "Endpoint EDR Fleet", { icon: "malware_scan", agents: "5000 Nodes" })) as Shape;
      net_fw = diag.add(new Shape("net_fw", "Firewall Syslog", { icon: "firewall", protocol: "Syslog/TLS" })) as Shape;
      net_fw.below(edr, { margin: 30 });
      cloud_trail = diag.add(new Shape("cloud_trail", "Cloud Audit Trail", { icon: "cloud", source: "API Events" })) as Shape;
      cloud_trail.below(net_fw, { margin: 30 });

    });
    let aggregator!: Shape, siem!: Shape;
    const g_2 = diag.group("SIEM Analytics Core", () => {
      aggregator = diag.add(new Shape("aggregator", "Log Aggregator", { icon: "server", throughput: "100k EPS" })) as Shape;
      siem = diag.add(new Shape("siem", "SIEM Correlation Engine", { icon: "siem", engine: "Realtime ML" })) as Shape;
      siem.below(aggregator, { margin: 30 });

    });
    let soar!: Shape, soc!: Shape;
    const g_3 = diag.group("Incident Response", () => {
      soar = diag.add(new Shape("soar", "SOAR Automated Playbook", { icon: "workflow", action: "Auto-Containment" })) as Shape;
      soc = diag.add(new Shape("soc", "SOC Analyst Console", { icon: "soc", tier: "Tier 2 SOC" })) as Shape;
      soc.below(soar, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("gRPC Telemetry", { style: "solid" }).connect(edr, aggregator);
    diag.edge("Syslog", { style: "solid" }).connect(net_fw, aggregator);
    diag.edge("Event Bridge", { style: "solid" }).connect(cloud_trail, aggregator);
    diag.edge("Enriched Stream", { style: "solid" }).connect(aggregator, siem);
    diag.edge("High Priority Alert", { style: "solid" }).connect(siem, soar);
    diag.edge("Case Escalation", { style: "solid" }).connect(siem, soc);
    diag.edge("Status Report", { style: "dashed" }).connect(soar, soc);
  });
}

runIfMain(import.meta.url, diagram);
