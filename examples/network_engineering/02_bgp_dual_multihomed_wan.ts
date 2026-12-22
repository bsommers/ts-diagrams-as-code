/** Example architecture: Dual-Homed eBGP Enterprise WAN Peering (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Dual-Homed eBGP Enterprise WAN Peering", { theme: "blueprint" }, (diag) => {
    let isp1!: Shape, isp2!: Shape, edge1!: Shape, edge2!: Shape, core_fabric!: Shape;
    const g_1 = diag.group("Upstream Transit Providers", (_g) => {
      isp1 = diag.add(new Shape("isp1", "Tier-1 ISP A (AS 174)", { icon: "bgp", routes: "Full BGP Table" })) as Shape;
      isp2 = diag.add(new Shape("isp2", "Tier-1 ISP B (AS 2914)", { icon: "bgp", routes: "Full BGP Table" })) as Shape;
      isp2.below(isp1, { margin: 30 });
    });
    const g_2 = diag.group("Enterprise Edge AS 65001", (_g) => {
      edge1 = diag.add(new Shape("edge1", "BGP Edge Router 1", { icon: "core_router", hardware: "Juniper MX204" })) as Shape;
      edge2 = diag.add(new Shape("edge2", "BGP Edge Router 2", { icon: "core_router", hardware: "Juniper MX204" })) as Shape;
      edge2.below(edge1, { margin: 30 });
    });
    const g_3 = diag.group("Enterprise Internal Core", (_g) => {
      core_fabric = diag.add(new Shape("core_fabric", "Campus Core Fabric", { icon: "switch", backbone: "ECMP Routing" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(isp1, edge1, { label: "eBGP Peering", style: "solid" });
    diag.connect(isp2, edge2, { label: "eBGP Peering", style: "solid" });
    diag.connect(edge1, edge2, { label: "iBGP Full Mesh", style: "solid" });
    diag.connect(edge1, core_fabric, { label: "OSPF Internal", style: "solid" });
    diag.connect(edge2, core_fabric, { label: "OSPF Internal", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
