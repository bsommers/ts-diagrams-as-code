/** Example architecture: Cloud IoT Fleet Telemetry & Management (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Cloud IoT Fleet Telemetry & Management", { theme: "iiot_dark_gold" }, (diag) => {
    let fleet!: Shape;
    const g_1 = diag.group("Edge Devices", () => {
      fleet = diag.add(new Shape("fleet", "Connected Vehicle Fleet", { icon: "sensor", units: "100k Vehicles" })) as Shape;

    });
    let iot_core!: Shape;
    const g_2 = diag.group("IoT Ingest Tier", () => {
      iot_core = diag.add(new Shape("iot_core", "AWS IoT Core Broker", { icon: "broker", protocol: "MQTT v5" })) as Shape;

    });
    let rules!: Shape;
    const g_3 = diag.group("Processing Tier", () => {
      rules = diag.add(new Shape("rules", "IoT Rules Engine", { icon: "workflow", filter: "SQL Evaluation" })) as Shape;

    });
    let shadow!: Shape;
    const g_4 = diag.group("Device State Tier", () => {
      shadow = diag.add(new Shape("shadow", "Device Shadow Store", { icon: "database", format: "JSON Delta" })) as Shape;

    });
    let kinesis!: Shape;
    const g_5 = diag.group("Streaming Tier", () => {
      kinesis = diag.add(new Shape("kinesis", "Kinesis Analytics", { icon: "queue", window: "10s Tumbling" })) as Shape;

    });
    let timescale!: Shape;
    const g_6 = diag.group("Telemetry Storage", () => {
      timescale = diag.add(new Shape("timescale", "TimescaleDB Cluster", { icon: "database", hypertables: "Compressed" })) as Shape;

    });
    let dash!: Shape;
    const g_7 = diag.group("Visualization", () => {
      dash = diag.add(new Shape("dash", "Grafana Live Telemetry", { icon: "dashboard", refresh: "1s Stream" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });
    g_6.rightOf(g_5, { margin: 80 });
    g_7.rightOf(g_6, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("MQTT :8883", { style: "solid" }).connect(fleet, iot_core);
    diag.edge("Filter Topic", { style: "solid" }).connect(iot_core, rules);
    diag.edge("Sync State", { style: "solid" }).connect(rules, shadow);
    diag.edge("High Frequency Stream", { style: "solid" }).connect(rules, kinesis);
    diag.edge("Batch Insert", { style: "solid" }).connect(kinesis, timescale);
    diag.edge("SQL Query", { style: "solid" }).connect(timescale, dash);
  });
}

runIfMain(import.meta.url, diagram);
