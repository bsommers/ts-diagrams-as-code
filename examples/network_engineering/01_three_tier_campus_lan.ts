/** Example architecture: Three-Tier Hierarchical Campus LAN (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Three-Tier Hierarchical Campus LAN", { theme: "blueprint" }, (diag) => {
    let core1!: Shape, core2!: Shape, dist1!: Shape, dist2!: Shape, acc1!: Shape, acc2!: Shape;
    const g_1 = diag.group("Campus Core Layer", (_g) => {
      core1 = diag.add(new Shape("core1", "Core Switch Alpha", { icon: "switch", model: "Catalyst 9600" })) as Shape;
      core2 = diag.add(new Shape("core2", "Core Switch Beta", { icon: "switch", model: "Catalyst 9600" })) as Shape;
      core2.below(core1, { margin: 30 });
    });
    const g_2 = diag.group("Distribution Aggregation", (_g) => {
      dist1 = diag.add(new Shape("dist1", "Distribution Switch 1", { icon: "switch", routing: "OSPF / HSRP" })) as Shape;
      dist2 = diag.add(new Shape("dist2", "Distribution Switch 2", { icon: "switch", routing: "OSPF / HSRP" })) as Shape;
      dist2.below(dist1, { margin: 30 });
    });
    const g_3 = diag.group("Access Edge Layer", (_g) => {
      acc1 = diag.add(new Shape("acc1", "Floor 1 Access Switch", { icon: "switch", poe: "802.3bt PoE++" })) as Shape;
      acc2 = diag.add(new Shape("acc2", "Floor 2 Access Switch", { icon: "switch", poe: "802.3bt PoE++" })) as Shape;
      acc2.below(acc1, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(core1, core2, { label: "100G Interconnect", style: "solid" });
    diag.connect(core1, dist1, { label: "40G Uplink", style: "solid" });
    diag.connect(core2, dist2, { label: "40G Uplink", style: "solid" });
    diag.connect(dist1, core2, { label: "Cross-Link", style: "solid" });
    diag.connect(dist2, core1, { label: "Cross-Link", style: "solid" });
    diag.connect(dist1, acc1, { label: "10G Trunk", style: "solid" });
    diag.connect(dist2, acc2, { label: "10G Trunk", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
