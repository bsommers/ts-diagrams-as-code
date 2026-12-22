/** Example architecture: Distributed Multi-GPU Training Cluster (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Distributed Multi-GPU Training Cluster", { theme: "dracula" }, (diag) => {
    let param_server!: Shape;
    const g_1 = diag.group("Coordination", () => {
      param_server = diag.add(new Shape("param_server", "Parameter Server Coordinator", { icon: "server", framework: "Megatron-LM" })) as Shape;

    });
    let gpu1!: Shape, gpu2!: Shape, gpu3!: Shape, gpu4!: Shape;
    const g_2 = diag.group("GPU Workers", () => {
      gpu1 = diag.add(new Shape("gpu1", "Worker Node 01 (8x H100)", { icon: "chip", interconnect: "NVLink 900GB/s" })) as Shape;
      gpu2 = diag.add(new Shape("gpu2", "Worker Node 02 (8x H100)", { icon: "chip", interconnect: "NVLink 900GB/s" })) as Shape;
      gpu2.below(gpu1, { margin: 30 });
      gpu3 = diag.add(new Shape("gpu3", "Worker Node 03 (8x H100)", { icon: "chip", interconnect: "NVLink 900GB/s" })) as Shape;
      gpu3.below(gpu2, { margin: 30 });
      gpu4 = diag.add(new Shape("gpu4", "Worker Node 04 (8x H100)", { icon: "chip", interconnect: "NVLink 900GB/s" })) as Shape;
      gpu4.below(gpu3, { margin: 30 });

    });
    let lustre!: Shape;
    const g_3 = diag.group("Dataset Storage", () => {
      lustre = diag.add(new Shape("lustre", "Lustre Parallel Storage", { icon: "storage_array", throughput: "2.5 TB/s" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Broadcast Weights", { style: "solid" }).connect(param_server, gpu1);
    diag.edge("Broadcast Weights", { style: "solid" }).connect(param_server, gpu2);
    diag.edge("Broadcast Weights", { style: "solid" }).connect(param_server, gpu3);
    diag.edge("Broadcast Weights", { style: "solid" }).connect(param_server, gpu4);
    diag.edge("Ring AllReduce", { style: "dashed" }).connect(gpu1, gpu2);
    diag.edge("Ring AllReduce", { style: "dashed" }).connect(gpu2, gpu3);
    diag.edge("Ring AllReduce", { style: "dashed" }).connect(gpu3, gpu4);
    diag.edge("Sharded Batch Feed", { style: "solid" }).connect(lustre, gpu1);
  });
}

runIfMain(import.meta.url, diagram);
