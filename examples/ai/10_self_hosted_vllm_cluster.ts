/** Example architecture: Self-Hosted vLLM Ray Cluster with PagedAttention (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Self-Hosted vLLM Ray Cluster with PagedAttention", { theme: "emerald" }, (diag) => {
    let ingress_lb!: Shape;
    const g_1 = diag.group("Load Balancing", () => {
      ingress_lb = diag.add(new Shape("ingress_lb", "Traefik Ingress Router", { icon: "api_gateway", rate_limiting: "Token Bucket" })) as Shape;

    });
    let vllm_router!: Shape, ray_head!: Shape;
    const g_2 = diag.group("Cluster Control", () => {
      vllm_router = diag.add(new Shape("vllm_router", "vLLM Request Coordinator", { icon: "workflow", scheduling: "Continuous Batching" })) as Shape;
      ray_head = diag.add(new Shape("ray_head", "Ray Cluster Head Node", { icon: "server", nodes: "4 Worker Pods" })) as Shape;
      ray_head.below(vllm_router, { margin: 30 });

    });
    let worker1!: Shape, worker2!: Shape;
    const g_3 = diag.group("Tensor Parallel Workers", () => {
      worker1 = diag.add(new Shape("worker1", "GPU Pod 01 (8x H100)", { icon: "chip", tp: "TP=8 / FP8 Cache" })) as Shape;
      worker2 = diag.add(new Shape("worker2", "GPU Pod 02 (8x H100)", { icon: "chip", tp: "TP=8 / FP8 Cache" })) as Shape;
      worker2.below(worker1, { margin: 30 });

    });
    let kv_cache!: Shape;
    const g_4 = diag.group("Memory Management", () => {
      kv_cache = diag.add(new Shape("kv_cache", "PagedAttention RAM Buffer", { icon: "storage", allocation: "Dynamic Block Pool" })) as Shape;

    });
    let metrics!: Shape;
    const g_5 = diag.group("Observability", () => {
      metrics = diag.add(new Shape("metrics", "Prometheus Performance Metrics", { icon: "dashboard", kpi: "Tokens/sec, TTFT, ITL" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("OpenAI Compatible /chat", { style: "solid" }).connect(ingress_lb, vllm_router);
    diag.edge("Dispatch Batch", { style: "solid" }).connect(vllm_router, ray_head);
    diag.edge("Tensor Parallel Rank 0-7", { style: "solid" }).connect(ray_head, worker1);
    diag.edge("Tensor Parallel Rank 8-15", { style: "solid" }).connect(ray_head, worker2);
    diag.edge("Paged Attention Blocks", { style: "dashed" }).connect(worker1, kv_cache);
    diag.edge("Paged Attention Blocks", { style: "dashed" }).connect(worker2, kv_cache);
    diag.edge("Report Latency & TTFT", { style: "dashed" }).connect(vllm_router, metrics);
  });
}

runIfMain(import.meta.url, diagram);
