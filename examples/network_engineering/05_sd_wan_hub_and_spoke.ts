/** Example architecture: Enterprise SD-WAN Hub-and-Spoke Topology (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Enterprise SD-WAN Hub-and-Spoke Topology", { theme: "emerald" }, (diag) => {
    let vmanage!: Shape, vsmart!: Shape, hub!: Shape, branch1!: Shape, branch2!: Shape;
    const g_1 = diag.group("SD-WAN Control Plane", (_g) => {
      vmanage = diag.add(new Shape("vmanage", "SD-WAN Orchestrator", { icon: "server", role: "vManage NMS" })) as Shape;
      vsmart = diag.add(new Shape("vsmart", "SD-WAN Route Controller", { icon: "core_router", protocol: "OMP Policy" })) as Shape;
      vsmart.below(vmanage, { margin: 30 });
    });
    const g_2 = diag.group("Headquarters Hub", (_g) => {
      hub = diag.add(new Shape("hub", "Headquarters Hub Router", { icon: "core_router", throughput: "10 Gbps IPsec" })) as Shape;
    });
    const g_3 = diag.group("Remote Branch Sites", (_g) => {
      branch1 = diag.add(new Shape("branch1", "Branch 01 Appliance", { icon: "router", uplink: "Broadband + LTE" })) as Shape;
      branch2 = diag.add(new Shape("branch2", "Branch 02 Appliance", { icon: "router", uplink: "Dual Fiber Broadband" })) as Shape;
      branch2.below(branch1, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(vsmart, hub, { label: "OMP Routing", style: "solid" });
    diag.connect(vsmart, branch1, { label: "OMP Policy", style: "solid" });
    diag.connect(vsmart, branch2, { label: "OMP Policy", style: "solid" });
    diag.connect(hub, branch1, { label: "IPsec Tunnel", style: "solid" });
    diag.connect(hub, branch2, { label: "IPsec Tunnel", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
