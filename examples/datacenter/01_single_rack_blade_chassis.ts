/** Example architecture: High-Density Blade Server Enclosure (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("High-Density Blade Server Enclosure", { theme: "iiot_dark_gold" }, (diag) => {
    let tor1!: Shape, tor2!: Shape, chassis_mgmt!: Shape, blade1!: Shape, blade2!: Shape, blade3!: Shape;
    const g_1 = diag.group("Rack Enclosure 42U", (_g) => {
      tor1 = diag.add(new Shape("tor1", "Top-of-Rack Switch A", { icon: "router", speed: "100GbE Uplinks" })) as Shape;
      tor2 = diag.add(new Shape("tor2", "Top-of-Rack Switch B", { icon: "router", speed: "100GbE Uplinks" })) as Shape;
      tor2.below(tor1, { margin: 30 });
    });
    const g_2 = diag.group("Blade Chassis 10U", (_g) => {
      chassis_mgmt = diag.add(new Shape("chassis_mgmt", "Chassis Management Module", { icon: "terminal", interface: "IPMI / Redfish" })) as Shape;
      blade1 = diag.add(new Shape("blade1", "Blade Compute Node 01", { icon: "server", specs: "2x Xeon Gold, 512GB" })) as Shape;
      blade1.below(chassis_mgmt, { margin: 30 });
      blade2 = diag.add(new Shape("blade2", "Blade Compute Node 02", { icon: "server", specs: "2x Xeon Gold, 512GB" })) as Shape;
      blade2.below(blade1, { margin: 30 });
      blade3 = diag.add(new Shape("blade3", "Blade Compute Node 03", { icon: "server", specs: "2x Xeon Gold, 512GB" })) as Shape;
      blade3.below(blade2, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 190 });

    // Establish inter-element connections with protocol annotations
    diag.connect(tor1, blade1, { label: "10GbE Fabric", style: "solid" });
    diag.connect(tor2, blade1, { label: "10GbE Fabric Redundant", style: "dashed" });
    diag.connect(tor1, blade2, { label: "10GbE Fabric", style: "solid" });
    diag.connect(tor2, blade2, { label: "10GbE Fabric Redundant", style: "dashed" });
    diag.connect(chassis_mgmt, blade1, { label: "Telemetry Bus", style: "dotted" });
    diag.connect(chassis_mgmt, blade2, { label: "Telemetry Bus", style: "dotted" });
  });
}

runIfMain(import.meta.url, diagram);
