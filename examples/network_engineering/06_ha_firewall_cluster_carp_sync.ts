/** Example architecture: High-Availability Active/Passive Firewall Cluster (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("High-Availability Active/Passive Firewall Cluster", { theme: "emerald" }, (diag) => {
    let wan_sw!: Shape, fw_pri!: Shape, fw_sec!: Shape, sync_link!: Shape, lan_sw!: Shape;
    const g_1 = diag.group("Public Ingress Zone", (_g) => {
      wan_sw = diag.add(new Shape("wan_sw", "WAN Ingress Switch", { icon: "switch", vip: "198.51.100.1 VIP" })) as Shape;
    });
    const g_2 = diag.group("HA Cluster Enclave", (_g) => {
      fw_pri = diag.add(new Shape("fw_pri", "Primary Firewall Node", { icon: "firewall_ha", role: "MASTER (advbase=1)" })) as Shape;
      fw_sec = diag.add(new Shape("fw_sec", "Standby Firewall Node", { icon: "firewall_ha", role: "BACKUP (advskew=100)" })) as Shape;
      fw_sec.below(fw_pri, { margin: 30 });
      sync_link = diag.add(new Shape("sync_link", "pfsync State Sync", { icon: "fiber_optic", speed: "Dedicated 10GbE" })) as Shape;
      sync_link.below(fw_sec, { margin: 30 });
    });
    const g_3 = diag.group("Internal Core Fabric", (_g) => {
      lan_sw = diag.add(new Shape("lan_sw", "Protected LAN Switch", { icon: "switch", gateway: "10.0.0.1 VIP" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(wan_sw, fw_pri, { label: "Active Ingress", style: "solid" });
    diag.connect(wan_sw, fw_sec, { label: "Standby Ingress", style: "dashed" });
    diag.connect(fw_pri, sync_link, { label: "Session States", style: "solid" });
    diag.connect(sync_link, fw_sec, { label: "Sync Replicate", style: "solid" });
    diag.connect(fw_pri, lan_sw, { label: "Active Gateway", style: "solid" });
    diag.connect(fw_sec, lan_sw, { label: "Standby Gateway", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
