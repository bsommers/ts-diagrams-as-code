/** Example architecture: Multimodal Vision Inference Pipeline (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Multimodal Vision Inference Pipeline", { theme: "synthwave" }, (diag) => {
    let cam!: Shape;
    const g_1 = diag.group("Perception Tier", () => {
      cam = diag.add(new Shape("cam", "IP Surveillance Camera", { icon: "vision", stream: "RTSP 4K 60fps" })) as Shape;

    });
    let sampler!: Shape;
    const g_2 = diag.group("Preprocessing", () => {
      sampler = diag.add(new Shape("sampler", "Frame Sampler & Decoder", { icon: "serverless", resolution: "1080p 15fps" })) as Shape;

    });
    let vit!: Shape, yolo!: Shape;
    const g_3 = diag.group("Inference Tier", () => {
      vit = diag.add(new Shape("vit", "Vision Transformer (ViT)", { icon: "brain", backbone: "ViT-H/14" })) as Shape;
      yolo = diag.add(new Shape("yolo", "YOLO Object Detector", { icon: "chip", framework: "TensorRT" })) as Shape;
      yolo.below(vit, { margin: 30 });

    });
    let alert!: Shape;
    const g_4 = diag.group("Notification Tier", () => {
      alert = diag.add(new Shape("alert", "Alert Event Dispatcher", { icon: "message", webhook: "Enterprise Slack / PagerDuty" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("RTSP Feed", { style: "solid" }).connect(cam, sampler);
    diag.edge("Normalized Tensors", { style: "solid" }).connect(sampler, vit);
    diag.edge("Feature Embeddings", { style: "solid" }).connect(vit, yolo);
    diag.edge("Hazard Detected", { style: "solid" }).connect(yolo, alert);
  });
}

runIfMain(import.meta.url, diagram);
