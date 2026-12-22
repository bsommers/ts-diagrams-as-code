/** Example architecture: EVPN-VXLAN Datacenter Spine-Leaf Fabric (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("EVPN-VXLAN Datacenter Spine-Leaf Fabric", { theme: "nord" }, (diag) => {
    let spine1!: Shape, spine2!: Shape, leaf1!: Shape, leaf2!: Shape, host1!: Shape, host2!: Shape;
    const g_1 = diag.group("Spine Layer (Underlay)", (_g) => {
      spine1 = diag.add(new Shape("spine1", "Spine Switch 01", { icon: "switch", speed: "400GbE QSFP-DD" })) as Shape;
      spine2 = diag.add(new Shape("spine2", "Spine Switch 02", { icon: "switch", speed: "400GbE QSFP-DD" })) as Shape;
      spine2.below(spine1, { margin: 30 });
    });
    const g_2 = diag.group("Leaf Layer (Overlay VTEPs)", (_g) => {
      leaf1 = diag.add(new Shape("leaf1", "Leaf 01 (VTEP A)", { icon: "switch", vni: "VXLAN 10010" })) as Shape;
      leaf2 = diag.add(new Shape("leaf2", "Leaf 02 (VTEP B)", { icon: "switch", vni: "VXLAN 10020" })) as Shape;
      leaf2.below(leaf1, { margin: 30 });
    });
    const g_3 = diag.group("Compute Workloads", (_g) => {
      host1 = diag.add(new Shape("host1", "Compute Host 01", { icon: "server", lacp: "Bond0 Active/Active" })) as Shape;
      host2 = diag.add(new Shape("host2", "Compute Host 02", { icon: "server", lacp: "Bond0 Active/Active" })) as Shape;
      host2.below(host1, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(spine1, leaf1, { label: "100G Underlay", style: "solid" });
    diag.connect(spine1, leaf2, { label: "100G Underlay", style: "solid" });
    diag.connect(spine2, leaf1, { label: "100G Underlay", style: "solid" });
    diag.connect(spine2, leaf2, { label: "100G Underlay", style: "solid" });
    diag.connect(leaf1, host1, { label: "25G MLAG", style: "solid" });
    diag.connect(leaf2, host2, { label: "25G MLAG", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
