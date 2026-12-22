/** Example architecture: Serverless Event Processing Pipeline (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Serverless Event Processing Pipeline", { theme: "blueprint" }, (diag) => {
    let app!: Shape;
    const g_1 = diag.group("Client Tier", () => {
      app = diag.add(new Shape("app", "Mobile App Client", { icon: "mobile", sdk: "Amplify SDK" })) as Shape;

    });
    let apigw!: Shape;
    const g_2 = diag.group("Ingress Layer", () => {
      apigw = diag.add(new Shape("apigw", "REST API Gateway", { icon: "api_gateway", throttling: "10k req/s" })) as Shape;

    });
    let worker!: Shape;
    const g_3 = diag.group("Compute Tier", () => {
      worker = diag.add(new Shape("worker", "Lambda Ingest Worker", { icon: "serverless", runtime: "Python 3.12" })) as Shape;

    });
    let queue!: Shape;
    const g_4 = diag.group("Messaging Tier", () => {
      queue = diag.add(new Shape("queue", "SQS Buffer Queue", { icon: "queue", retention: "14 Days" })) as Shape;

    });
    let dynamo!: Shape, s3!: Shape;
    const g_5 = diag.group("Data Layer", () => {
      dynamo = diag.add(new Shape("dynamo", "DynamoDB Real-Time State", { icon: "storage", billing: "On-Demand" })) as Shape;
      s3 = diag.add(new Shape("s3", "S3 Archive Lake", { icon: "storage", tier: "Intelligent-Tiering" })) as Shape;
      s3.below(dynamo, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("HTTPS REST", { style: "solid" }).connect(app, apigw);
    diag.edge("Event Dispatch", { style: "solid" }).connect(apigw, worker);
    diag.edge("Enqueue Event", { style: "solid" }).connect(worker, queue);
    diag.edge("Write State", { style: "solid" }).connect(queue, dynamo);
    diag.edge("Parquet Dump", { style: "solid" }).connect(queue, s3);
  });
}

runIfMain(import.meta.url, diagram);
