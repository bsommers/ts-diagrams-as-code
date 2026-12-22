/**
 * Example architecture: Change Data Capture Pipeline from WAL to Kafka (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Change Data Capture Pipeline from WAL to Kafka", { theme: "dracula" }, (diag) => {
    const add = (id: string, label: string, options: Record<string, unknown>): Shape => {
      const s = new Shape(id, label, options);
      diag.add(s);
      return s;
    };

    const cSrc = diag.group("Source OLTP");
    const gSrc = cSrc.enter();
    const app = add("app", "Checkout Service", { icon: "server", width: 160, lang: "Go" });
    const db = add("db", "PostgreSQL 16 Primary", { icon: "database", width: 160, wal_level: "logical" });
    const wal = add("wal", "WAL + Replication Slot", { icon: "document", width: 160, plugin: "pgoutput" });
    db.below(app, { margin: 70 });
    wal.below(db, { margin: 70 });
    cSrc.exit();

    const cCap = diag.group("Capture (Kafka Connect)");
    const gCap = cCap.enter();
    const debezium = add("debezium", "Debezium Source Connector", { icon: "workflow", width: 190, snapshot: "initial, then streaming" });
    const registry = add("registry", "Schema Registry", { icon: "document", width: 190, compatibility: "BACKWARD" });
    registry.below(debezium, { margin: 70 });
    cCap.exit();

    const cKafka = diag.group("Event Streaming");
    const gKafka = cKafka.enter();
    const topic = add("topic", "orders.public.orders", { icon: "queue", width: 190, partitions: "12, key = order_id" });
    const dlq = add("dlq", "Dead-Letter Topic", { icon: "queue", width: 190, retention: "14 d" });
    dlq.below(topic, { margin: 70 });
    cKafka.exit();

    const cSink = diag.group("Sink Connectors");
    const gSink = cSink.enter();
    const search = add("search", "Search Index", { icon: "analytics", width: 170, mode: "upsert by key" });
    const dwh = add("dwh", "Cloud Warehouse", { icon: "storage", width: 170, load: "micro-batch 1 min" });
    const lake = add("lake", "Data Lake (Iceberg)", { icon: "storage", width: 170, format: "Parquet" });
    const cache = add("cache", "Cache Invalidator", { icon: "serverless", width: 170, target: "Redis" });
    dwh.below(search, { margin: 40 });
    lake.below(dwh, { margin: 40 });
    cache.below(lake, { margin: 40 });
    cSink.exit();

    gSrc.at(60.0, 80.0);
    gCap.at(380.0, 160.0);
    gKafka.at(720.0, 160.0);
    gSink.at(1060.0, 80.0);

    diag.connect(app, db, { label: "INSERT / UPDATE" });
    diag.connect(db, wal, { label: "commit" });
    diag.connect(wal, debezium, { label: "logical decoding" });
    diag.connect(debezium, registry, { label: "register schema", style: "dashed" });
    diag.connect(debezium, topic, { label: "change events" });
    diag.fanOut(topic, [search, dwh, lake, cache], { trunk: 50 });
    diag.connect(topic.anchor("bottom", 0.5), dlq.anchor("top", 0.5), { label: "poison records", style: "dashed" });

    diag
      .text(
        "Event envelope: **before**, **after**, **op** (c/u/d), **source.lsn**, **ts_ms**.\n" +
          "The slot holds WAL until Debezium acknowledges the LSN, so lag shows up as disk use on the primary.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(380.0, 470.0);
  });
}

runIfMain(import.meta.url, diagram);
