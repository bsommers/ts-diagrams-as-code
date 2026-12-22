/** Example architecture: Foundation Model LoRA Fine-Tuning Pipeline (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Foundation Model LoRA Fine-Tuning Pipeline", { theme: "cyber_slate" }, (diag) => {
    let base_model!: Shape, dataset!: Shape;
    const g_1 = diag.group("Input Artifacts", () => {
      base_model = diag.add(new Shape("base_model", "Base Llama-3 70B Weights", { icon: "model", precision: "FP16 Baseline" })) as Shape;
      dataset = diag.add(new Shape("dataset", "Curated Instruction Corpus", { icon: "document", samples: "50,000 Verified Q&A" })) as Shape;
      dataset.below(base_model, { margin: 30 });

    });
    let lora_trainer!: Shape;
    const g_2 = diag.group("Training Compute", () => {
      lora_trainer = diag.add(new Shape("lora_trainer", "LoRA PEFT Trainer", { icon: "chip", rank: "r=64, alpha=128" })) as Shape;

    });
    let adapter!: Shape;
    const g_3 = diag.group("Trained Artifacts", () => {
      adapter = diag.add(new Shape("adapter", "LoRA Adapter Checkpoint", { icon: "brain", size: "320MB SafeTensors" })) as Shape;

    });
    let quantizer!: Shape, registry!: Shape;
    const g_4 = diag.group("Packaging Tier", () => {
      quantizer = diag.add(new Shape("quantizer", "AWQ / GGUF Quantizer", { icon: "workflow", target: "4-bit AWQ / Q4_K_M" })) as Shape;
      registry = diag.add(new Shape("registry", "Hugging Face Model Registry", { icon: "storage", status: "Production Release" })) as Shape;
      registry.below(quantizer, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Load Frozen Weights", { style: "solid" }).connect(base_model, lora_trainer);
    diag.edge("Instruction Tuning Batch", { style: "solid" }).connect(dataset, lora_trainer);
    diag.edge("Export Delta Weights", { style: "solid" }).connect(lora_trainer, adapter);
    diag.edge("Fuse & Quantize", { style: "solid" }).connect(adapter, quantizer);
    diag.edge("Register Model Package", { style: "solid" }).connect(quantizer, registry);
  });
}

runIfMain(import.meta.url, diagram);
