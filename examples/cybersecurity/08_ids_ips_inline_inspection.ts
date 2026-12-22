/** Example architecture: Inline IDS/IPS Deep Packet Inspection (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Inline IDS/IPS Deep Packet Inspection", { theme: "cyber_slate" }, (diag) => {
    let border_rtr!: Shape;
    const g_1 = diag.group("Perimeter Ingress", () => {
      border_rtr = diag.add(new Shape("border_rtr", "Border Transit Router", { icon: "core_router", bandwidth: "100 Gbps" })) as Shape;

    });
    let npb!: Shape, decryptor!: Shape, suricata_ips!: Shape;
    const g_2 = diag.group("Inspection Network", () => {
      npb = diag.add(new Shape("npb", "Packet Broker TAP", { icon: "switch", mode: "Hardware Bypass" })) as Shape;
      decryptor = diag.add(new Shape("decryptor", "SSL/TLS Decryptor", { icon: "key", hardware: "ASIC Accelerator" })) as Shape;
      decryptor.below(npb, { margin: 30 });
      suricata_ips = diag.add(new Shape("suricata_ips", "Suricata IPS Cluster", { icon: "malware_scan", engine: "Inline Drop Mode" })) as Shape;
      suricata_ips.below(decryptor, { margin: 30 });

    });
    let core_sw!: Shape;
    const g_3 = diag.group("Internal Core Fabric", () => {
      core_sw = diag.add(new Shape("core_sw", "Campus Core Switch", { icon: "switch", segment: "Clean Corporate LAN" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Raw Ingress", { style: "solid" }).connect(border_rtr, npb);
    diag.edge("Encrypted Copy", { style: "solid" }).connect(npb, decryptor);
    diag.edge("Decrypted Stream", { style: "solid" }).connect(decryptor, suricata_ips);
    diag.edge("Scrubbed Flow", { style: "solid" }).connect(suricata_ips, npb);
    diag.edge("Permitted Packets", { style: "solid" }).connect(npb, core_sw);
  });
}

runIfMain(import.meta.url, diagram);
