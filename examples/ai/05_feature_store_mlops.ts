/** Example architecture: Enterprise Feature Store & MLOps Pipeline (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Enterprise Feature Store & MLOps Pipeline", { theme: "cyber_slate" }, (diag) => {
    let stream_in!: Shape, batch_in!: Shape;
    const g_1 = diag.group("Data Ingestion", () => {
      stream_in = diag.add(new Shape("stream_in", "Streaming Kafka Topics", { icon: "queue", rate: "250,000 evt/s" })) as Shape;
      batch_in = diag.add(new Shape("batch_in", "Batch Parquet Dumps", { icon: "storage", frequency: "Hourly ETL" })) as Shape;
      batch_in.below(stream_in, { margin: 30 });

    });
    let feast!: Shape;
    const g_2 = diag.group("Feature Engineering", () => {
      feast = diag.add(new Shape("feast", "Feast Feature Registry", { icon: "workflow", schema: "Protobuf Definitions" })) as Shape;

    });
    let redis_online!: Shape, model_svc!: Shape;
    const g_3 = diag.group("Serving Tier", () => {
      redis_online = diag.add(new Shape("redis_online", "Online Low-Latency Redis", { icon: "storage", latency: "<2ms P99" })) as Shape;
      model_svc = diag.add(new Shape("model_svc", "Online Prediction Service", { icon: "model", framework: "Triton Server" })) as Shape;
      model_svc.below(redis_online, { margin: 30 });

    });
    let warehouse!: Shape;
    const g_4 = diag.group("Training Tier", () => {
      warehouse = diag.add(new Shape("warehouse", "Offline BigQuery Lakehouse", { icon: "database", retention: "3 Years" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Materialize Features", { style: "solid" }).connect(stream_in, feast);
    diag.edge("Load History", { style: "solid" }).connect(batch_in, warehouse);
    diag.edge("Sync Hot Vectors", { style: "solid" }).connect(feast, redis_online);
    diag.edge("Retrieve Entity Vector", { style: "solid" }).connect(model_svc, redis_online);
    diag.edge("Offline Training Features", { style: "dashed" }).connect(warehouse, feast);
  });
}

runIfMain(import.meta.url, diagram);
