/** Example architecture: High-Performance Compute Storage Pipeline (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("High-Performance Compute Storage Pipeline", { theme: "cyber_slate" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group;
    let cpuHost!: Shape, gpuAccel!: Shape, nvmeRaid!: Shape, nic100g!: Shape, nvmeOverFabrics!: Shape;
    g1 = diag.group("Compute Subsystem", () => {
      cpuHost = diag.add(new Shape("cpu_host", "AMD Threadripper PRO 64-Core", { icon: "chip", pcie: "128 Lanes PCIe Gen5" })) as Shape;
      gpuAccel = diag.add(new Shape("gpu_accel", "NVIDIA RTX 6000 Ada GPU", { icon: "chip", vram: "48GB ECC GDDR6" })) as Shape;
      gpuAccel.below(cpuHost, { margin: 30 });
    });
    g2 = diag.group("Storage Subsystem", () => {
      nvmeRaid = diag.add(new Shape("nvme_raid", "4x Micron 9400 Enterprise NVMe", { icon: "storage_array", bandwidth: "28 GB/s Read" })) as Shape;
    });
    g3 = diag.group("Network Subsystem", () => {
      nic100g = diag.add(new Shape("nic_100g", "ConnectX-6 100GbE NIC", { icon: "router", protocol: "RoCEv2 RDMA" })) as Shape;
      nvmeOverFabrics = diag.add(new Shape("nvme_over_fabrics", "Remote NVMe-oF Target", { icon: "storage", latency: "15 microseconds" })) as Shape;
      nvmeOverFabrics.below(nic100g, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("PCIe 5.0 x16", { style: "solid" }).connect(cpuHost, gpuAccel);
    diag.edge("GPUDirect Storage (GDS)", { style: "solid" }).connect(gpuAccel, nvmeRaid);
    diag.edge("NVMe Driver", { style: "dashed" }).connect(cpuHost, nvmeRaid);
    diag.edge("RDMA Direct Pass", { style: "solid" }).connect(gpuAccel, nic100g);
    diag.edge("100GbE Fiber Link", { style: "solid" }).connect(nic100g, nvmeOverFabrics);
  });
}

runIfMain(import.meta.url, diagram);
