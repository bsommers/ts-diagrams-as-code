/** Example architecture: Fibre Channel Storage Area Network (SAN) (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Fibre Channel Storage Area Network (SAN)", { theme: "iiot_dark_gold" }, (diag) => {
    let host_app!: Shape, fc_switch_a!: Shape, fc_switch_b!: Shape, ctrl_a!: Shape, ctrl_b!: Shape, disk_shelf!: Shape;
    const g_1 = diag.group("Compute Hosts", (_g) => {
      host_app = diag.add(new Shape("host_app", "Enterprise Application Host", { icon: "server", hba: "Dual 32G FC HBAs" })) as Shape;
    });
    const g_2 = diag.group("Fabric A", (_g) => {
      fc_switch_a = diag.add(new Shape("fc_switch_a", "Brocade 32G FC Switch A", { icon: "router", zone: "Storage Zone A" })) as Shape;
    });
    const g_3 = diag.group("Fabric B", (_g) => {
      fc_switch_b = diag.add(new Shape("fc_switch_b", "Brocade 32G FC Switch B", { icon: "router", zone: "Storage Zone B" })) as Shape;
    });
    const g_4 = diag.group("Storage Array", (_g) => {
      ctrl_a = diag.add(new Shape("ctrl_a", "Storage Controller A", { icon: "storage_array", cache: "128GB Mirrored" })) as Shape;
      ctrl_b = diag.add(new Shape("ctrl_b", "Storage Controller B", { icon: "storage_array", cache: "128GB Mirrored" })) as Shape;
      ctrl_b.below(ctrl_a, { margin: 30 });
      disk_shelf = diag.add(new Shape("disk_shelf", "24x NVMe SSD Drive Shelf", { icon: "storage", capacity: "153 TB Raw" })) as Shape;
      disk_shelf.below(ctrl_b, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(host_app, fc_switch_a, { label: "32G FC Link", style: "solid" });
    diag.connect(host_app, fc_switch_b, { label: "32G FC Link", style: "dashed" });
    diag.connect(fc_switch_a, ctrl_a, { label: "Target Port A1", style: "solid" });
    diag.connect(fc_switch_b, ctrl_b, { label: "Target Port B1", style: "dashed" });
    diag.connect(ctrl_a, disk_shelf, { label: "SAS-4 24G Loop", style: "solid" });
    diag.connect(ctrl_b, disk_shelf, { label: "SAS-4 24G Loop", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
