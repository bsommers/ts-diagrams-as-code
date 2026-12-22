/** Example architecture: Endpoint Detection & Threat Hunting Grid (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Endpoint Detection & Threat Hunting Grid", { theme: "dracula" }, (diag) => {
    let win_host!: Shape, linux_srv!: Shape, mac_host!: Shape;
    const g_1 = diag.group("Managed Endpoints", () => {
      win_host = diag.add(new Shape("win_host", "Finance Desktop", { icon: "laptop", os: "Windows 11" })) as Shape;
      linux_srv = diag.add(new Shape("linux_srv", "Production Server", { icon: "server", os: "RHEL 9" })) as Shape;
      linux_srv.below(win_host, { margin: 30 });
      mac_host = diag.add(new Shape("mac_host", "Executive Laptop", { icon: "laptop", os: "macOS Sonoma" })) as Shape;
      mac_host.below(linux_srv, { margin: 30 });

    });
    let sensor_hub!: Shape, mitre_engine!: Shape;
    const g_2 = diag.group("Threat Analytics Engine", () => {
      sensor_hub = diag.add(new Shape("sensor_hub", "Telemetry Ingestion", { icon: "malware_scan", protocol: "gRPC Streaming" })) as Shape;
      mitre_engine = diag.add(new Shape("mitre_engine", "ATT&CK Correlator", { icon: "siem", rules: "Behavioral Heuristics" })) as Shape;
      mitre_engine.below(sensor_hub, { margin: 30 });

    });
    let analyst_ws!: Shape, quarantine!: Shape;
    const g_3 = diag.group("Security Operations", () => {
      analyst_ws = diag.add(new Shape("analyst_ws", "Threat Hunter Console", { icon: "soc", role: "Lead Investigator" })) as Shape;
      quarantine = diag.add(new Shape("quarantine", "Host Isolation Action", { icon: "lock", status: "Isolated at NIC" })) as Shape;
      quarantine.below(analyst_ws, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Process Events", { style: "solid" }).connect(win_host, sensor_hub);
    diag.edge("Auditd Telemetry", { style: "solid" }).connect(linux_srv, sensor_hub);
    diag.edge("Endpoint Events", { style: "solid" }).connect(mac_host, sensor_hub);
    diag.edge("Structured Events", { style: "solid" }).connect(sensor_hub, mitre_engine);
    diag.edge("TTP Incident", { style: "solid" }).connect(mitre_engine, analyst_ws);
    diag.edge("Execute Containment", { style: "solid" }).connect(analyst_ws, quarantine);
    diag.edge("Isolate NIC", { style: "dashed" }).connect(quarantine, win_host);
  });
}

runIfMain(import.meta.url, diagram);
