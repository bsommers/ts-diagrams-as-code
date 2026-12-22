/** Example architecture: Enterprise Cloud Data Lakehouse Ingest (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Enterprise Cloud Data Lakehouse Ingest", { theme: "cyber_slate" }, (diag) => {
    let producers!: Shape;
    const g_1 = diag.group("Data Sources", () => {
      producers = diag.add(new Shape("producers", "Event Producers", { icon: "mobile", protocol: "HTTPS Webhooks" })) as Shape;

    });
    let kinesis!: Shape, firehose!: Shape;
    const g_2 = diag.group("Ingest Layer", () => {
      kinesis = diag.add(new Shape("kinesis", "Amazon Kinesis Stream", { icon: "queue", shards: "16 Shards" })) as Shape;
      firehose = diag.add(new Shape("firehose", "Kinesis Data Firehose", { icon: "serverless", buffer: "5MB/300s" })) as Shape;
      firehose.below(kinesis, { margin: 30 });

    });
    let s3_raw!: Shape, s3_curated!: Shape;
    const g_3 = diag.group("Lakehouse Tier", () => {
      s3_raw = diag.add(new Shape("s3_raw", "S3 Raw Bucket", { icon: "storage", format: "JSON Gzip" })) as Shape;
      s3_curated = diag.add(new Shape("s3_curated", "S3 Curated Lake", { icon: "storage", format: "Snappy Parquet" })) as Shape;
      s3_curated.below(s3_raw, { margin: 30 });

    });
    let glue!: Shape;
    const g_4 = diag.group("Governance Tier", () => {
      glue = diag.add(new Shape("glue", "AWS Glue Metastore", { icon: "workflow", catalog: "Iceberg" })) as Shape;

    });
    let athena!: Shape;
    const g_5 = diag.group("Analytics Tier", () => {
      athena = diag.add(new Shape("athena", "Athena Serverless SQL", { icon: "terminal", engine: "Trino SQL" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Stream Push", { style: "solid" }).connect(producers, kinesis);
    diag.edge("Buffer Batch", { style: "solid" }).connect(kinesis, firehose);
    diag.edge("Object Put", { style: "solid" }).connect(firehose, s3_raw);
    diag.edge("Crawl Schema", { style: "dashed" }).connect(s3_raw, glue);
    diag.edge("ETL Transform", { style: "solid" }).connect(glue, s3_curated);
    diag.edge("Direct SQL", { style: "solid" }).connect(athena, s3_curated);
  });
}

runIfMain(import.meta.url, diagram);
