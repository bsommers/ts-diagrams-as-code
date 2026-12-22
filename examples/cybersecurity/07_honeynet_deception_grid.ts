/** Example architecture: Deception Technology Honeynet Grid (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Deception Technology Honeynet Grid", { theme: "cyber_slate" }, (diag) => {
    let adversary!: Shape;
    const g_1 = diag.group("Attacker Vector", () => {
      adversary = diag.add(new Shape("adversary", "Adversary Terminal", { icon: "terminal", origin: "Compromised Node" })) as Shape;

    });
    let decoy_ssh!: Shape, decoy_web!: Shape, decoy_db!: Shape;
    const g_2 = diag.group("Decoy VLAN Subnet", () => {
      decoy_ssh = diag.add(new Shape("decoy_ssh", "Decoy SSH Bastion", { icon: "honeypot", service: "OpenSSH 8.2 Decoy" })) as Shape;
      decoy_web = diag.add(new Shape("decoy_web", "Decoy Admin Portal", { icon: "honeypot", service: "Fake Jenkins UI" })) as Shape;
      decoy_web.below(decoy_ssh, { margin: 30 });
      decoy_db = diag.add(new Shape("decoy_db", "Honeytoken SQL DB", { icon: "honeypot", data: "Canary Records" })) as Shape;
      decoy_db.below(decoy_web, { margin: 30 });

    });
    let honey_siem!: Shape;
    const g_3 = diag.group("Deception Controller", () => {
      honey_siem = diag.add(new Shape("honey_siem", "Deception Telemetry", { icon: "siem", analysis: "Session Recording" })) as Shape;

    });
    let blackhole!: Shape;
    const g_4 = diag.group("Automated Defense", () => {
      blackhole = diag.add(new Shape("blackhole", "BGP Flowspec Sinkhole", { icon: "lock", action: "Null-Route IP" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Brute Force Attempt", { style: "solid" }).connect(adversary, decoy_ssh);
    diag.edge("HTTP Exploit Attempt", { style: "solid" }).connect(adversary, decoy_web);
    diag.edge("SQL Injection", { style: "solid" }).connect(adversary, decoy_db);
    diag.edge("Session PCAP", { style: "solid" }).connect(decoy_ssh, honey_siem);
    diag.edge("Payload Dump", { style: "solid" }).connect(decoy_web, honey_siem);
    diag.edge("Honeytoken Tripwire", { style: "solid" }).connect(decoy_db, honey_siem);
    diag.edge("Trigger Block", { style: "solid" }).connect(honey_siem, blackhole);
  });
}

runIfMain(import.meta.url, diagram);
