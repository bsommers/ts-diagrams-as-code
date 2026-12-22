/** Example architecture: MPLS Layer 3 VPN Service Provider Backbone (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("MPLS Layer 3 VPN Service Provider Backbone", { theme: "nord" }, (diag) => {
    let ce1!: Shape, pe1!: Shape, p_core!: Shape, pe2!: Shape, ce2!: Shape;
    const g_1 = diag.group("Customer Site Alpha", (_g) => {
      ce1 = diag.add(new Shape("ce1", "Customer Router Alpha", { icon: "router", vrf: "VRF-Finance" })) as Shape;
    });
    const g_2 = diag.group("Service Provider MPLS Core", (_g) => {
      pe1 = diag.add(new Shape("pe1", "Provider Edge 1", { icon: "mpls", labels: "LDP / RSVP-TE" })) as Shape;
      p_core = diag.add(new Shape("p_core", "Core Transit LSR", { icon: "core_router", speed: "400Gbps Backbone" })) as Shape;
      p_core.below(pe1, { margin: 30 });
      pe2 = diag.add(new Shape("pe2", "Provider Edge 2", { icon: "mpls", labels: "MP-BGP VPNv4" })) as Shape;
      pe2.below(p_core, { margin: 30 });
    });
    const g_3 = diag.group("Customer Site Beta", (_g) => {
      ce2 = diag.add(new Shape("ce2", "Customer Router Beta", { icon: "router", vrf: "VRF-Finance" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(ce1, pe1, { label: "BGP Peering", style: "solid" });
    diag.connect(pe1, p_core, { label: "MPLS Label Push", style: "solid" });
    diag.connect(p_core, pe2, { label: "MPLS Label Swap", style: "solid" });
    diag.connect(pe2, ce2, { label: "MPLS Label Pop", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
