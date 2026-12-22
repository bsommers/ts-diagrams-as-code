/** Example architecture: Leaf-Spine Clos Datacenter Network (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Leaf-Spine Clos Datacenter Network", { theme: "cyber_slate" }, (diag) => {
    let spine1!: Shape, spine2!: Shape, leaf1!: Shape, leaf2!: Shape, leaf3!: Shape, pod1!: Shape, pod2!: Shape;
    const g_1 = diag.group("Spine Layer", (_g) => {
      spine1 = diag.add(new Shape("spine1", "Core Spine Switch 01", { icon: "router", throughput: "32x 400GbE Ports" })) as Shape;
      spine2 = diag.add(new Shape("spine2", "Core Spine Switch 02", { icon: "router", throughput: "32x 400GbE Ports" })) as Shape;
      spine2.below(spine1, { margin: 30 });
    });
    const g_2 = diag.group("Leaf Layer", (_g) => {
      leaf1 = diag.add(new Shape("leaf1", "Leaf Switch 01 (Rack A)", { icon: "router", uplink: "2x 100GbE to Spines" })) as Shape;
      leaf2 = diag.add(new Shape("leaf2", "Leaf Switch 02 (Rack B)", { icon: "router", uplink: "2x 100GbE to Spines" })) as Shape;
      leaf2.below(leaf1, { margin: 30 });
      leaf3 = diag.add(new Shape("leaf3", "Leaf Switch 03 (Rack C)", { icon: "router", uplink: "2x 100GbE to Spines" })) as Shape;
      leaf3.below(leaf2, { margin: 30 });
    });
    const g_3 = diag.group("Server Pods", (_g) => {
      pod1 = diag.add(new Shape("pod1", "Compute Pod 01", { icon: "cluster", density: "40 Compute Nodes" })) as Shape;
      pod2 = diag.add(new Shape("pod2", "Compute Pod 02", { icon: "cluster", density: "40 Compute Nodes" })) as Shape;
      pod2.below(pod1, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 90 });
    g_3.rightOf(g_2, { margin: 90 });

    // Establish inter-element connections with protocol annotations
    diag.connect(leaf1, spine1, { label: "ECMP Route", style: "solid" });
    diag.connect(leaf1, spine2, { label: "ECMP Route", style: "solid" });
    diag.connect(leaf2, spine1, { label: "ECMP Route", style: "solid" });
    diag.connect(leaf2, spine2, { label: "ECMP Route", style: "solid" });
    diag.connect(leaf3, spine1, { label: "ECMP Route", style: "solid" });
    diag.connect(leaf3, spine2, { label: "ECMP Route", style: "solid" });
    diag.connect(pod1, leaf1, { label: "TOR Trunk", style: "solid" });
    diag.connect(pod2, leaf2, { label: "TOR Trunk", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
