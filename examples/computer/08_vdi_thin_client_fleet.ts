/** Example architecture: Enterprise Virtual Desktop Infrastructure (VDI) (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Enterprise Virtual Desktop Infrastructure (VDI)", { theme: "monochrome" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group;
    let thin1!: Shape, thin2!: Shape, broker!: Shape, adDc!: Shape, esxiCluster!: Shape, sanStorage!: Shape;
    g1 = diag.group("Office Floor", () => {
      thin1 = diag.add(new Shape("thin1", "Dell Wyse Thin Client 01", { icon: "laptop", os: "ThinOS" })) as Shape;
      thin2 = diag.add(new Shape("thin2", "Dell Wyse Thin Client 02", { icon: "laptop", os: "ThinOS" })) as Shape;
      thin2.below(thin1, { margin: 30 });
    });
    g2 = diag.group("Control Plane", () => {
      broker = diag.add(new Shape("broker", "VDI Connection Broker", { icon: "api_gateway", auth: "MFA RADIUS" })) as Shape;
      adDc = diag.add(new Shape("ad_dc", "Active Directory Domain Controller", { icon: "server", domain: "corp.internal" })) as Shape;
      adDc.below(broker, { margin: 30 });
    });
    g3 = diag.group("Virtual Desktop Farm", () => {
      esxiCluster = diag.add(new Shape("esxi_cluster", "VMware ESXi Compute Cluster", { icon: "cluster", hosts: "6x Dual Xeon Servers" })) as Shape;
      sanStorage = diag.add(new Shape("san_storage", "All-Flash SAN Storage", { icon: "storage_array", latency: "0.2ms IOPS" })) as Shape;
      sanStorage.below(esxiCluster, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Blast Extreme :443", { style: "solid" }).connect(thin1, broker);
    diag.edge("Blast Extreme :443", { style: "solid" }).connect(thin2, broker);
    diag.edge("Kerberos Ticket", { style: "dashed" }).connect(broker, adDc);
    diag.edge("Allocate VM Session", { style: "solid" }).connect(broker, esxiCluster);
    diag.edge("VMDK Disk I/O", { style: "solid" }).connect(esxiCluster, sanStorage);
  });
}

runIfMain(import.meta.url, diagram);
