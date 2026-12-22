/** Example architecture: Auto-Laid-Out Training Pipeline (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Training Pipeline", { theme: "dracula", layout: "auto" }, (diag) => {
    let raw_lake!: Shape, feature_store!: Shape;
    const data = diag.group("Data", () => {
      raw_lake = diag.shape("Raw Lake", { icon: "database" });
      feature_store = diag.shape("Feature Store", { icon: "database" });
    });
    let trainer!: Shape, tracker!: Shape;
    const training = diag.group("Training", () => {
      trainer = diag.shape("Trainer", { icon: "chip" });
      tracker = diag.shape("Experiment Tracker", { icon: "dashboard" });
    });
    let registry!: Shape, inference!: Shape;
    const serving = diag.group("Serving", () => {
      registry = diag.shape("Model Registry", { icon: "database" });
      inference = diag.shape("Inference API", { icon: "api_gateway" });

    });
    diag.edge("ETL").connect(raw_lake, feature_store);
    diag.edge("features").connect(feature_store, trainer);
    diag.edge("metrics").connect(trainer, tracker);
    diag.edge("register").connect(trainer, registry);
    diag.edge("deploy").connect(registry, inference);
  });
}

runIfMain(import.meta.url, diagram);
