/** Example architecture: High-Density AI Supercomputing Pod (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("High-Density AI Supercomputing Pod", { theme: "crimson" }, (diag) => {
    let dgx_rack1!: Shape, dgx_rack2!: Shape, ib_spine!: Shape, nvlink_switch!: Shape, storage_appliance!: Shape, telemetry_node!: Shape;
    const g_1 = diag.group("SuperPOD Racks", (_g) => {
      dgx_rack1 = diag.add(new Shape("dgx_rack1", "DGX H100 Rack 01", { icon: "server_rack", compute: "8x H100 SXM5 640GB" })) as Shape;
      dgx_rack2 = diag.add(new Shape("dgx_rack2", "DGX H100 Rack 02", { icon: "server_rack", compute: "8x H100 SXM5 640GB" })) as Shape;
      dgx_rack2.below(dgx_rack1, { margin: 30 });
    });
    const g_2 = diag.group("Fabric Network", (_g) => {
      ib_spine = diag.add(new Shape("ib_spine", "Quantum-2 InfiniBand Switch", { icon: "router", speed: "NDR 400 Gbps" })) as Shape;
      nvlink_switch = diag.add(new Shape("nvlink_switch", "NVLink Network Switch Tray", { icon: "router", bandwidth: "7.2 TB/s Bisection" })) as Shape;
      nvlink_switch.below(ib_spine, { margin: 30 });
    });
    const g_3 = diag.group("Storage Cluster", (_g) => {
      storage_appliance = diag.add(new Shape("storage_appliance", "AI Lustre Parallel File Appliance", { icon: "storage_array", iops: "10 Million IOPS" })) as Shape;
    });
    const g_4 = diag.group("Management", (_g) => {
      telemetry_node = diag.add(new Shape("telemetry_node", "Cluster Health & Thermal Monitor", { icon: "dashboard", sensors: "Cooling / Leak Detect" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(dgx_rack1, nvlink_switch, { label: "NVLink 4.0", style: "solid" });
    diag.connect(dgx_rack2, nvlink_switch, { label: "NVLink 4.0", style: "solid" });
    diag.connect(dgx_rack1, ib_spine, { label: "8x 400G InfiniBand", style: "solid" });
    diag.connect(dgx_rack2, ib_spine, { label: "8x 400G InfiniBand", style: "solid" });
    diag.connect(ib_spine, storage_appliance, { label: "RDMA Storage Mount", style: "solid" });
    diag.connect(dgx_rack1, telemetry_node, { label: "IPMI / BMC Telemetry", style: "dotted" });
  });
}

runIfMain(import.meta.url, diagram);
