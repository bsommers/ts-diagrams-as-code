/** Example architecture: Cold Chain Environmental Monitoring (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Cold Chain Environmental Monitoring", { theme: "cyber_slate" }, (diag) => {
    let temp_probe1!: Shape, temp_probe2!: Shape, hum_probe!: Shape;
    const g_1 = diag.group("Refrigerated Zones", () => {
      temp_probe1 = diag.add(new Shape("temp_probe1", "Freezer Probe (-30C)", { icon: "sensor", accuracy: "+-0.1C" })) as Shape;
      temp_probe2 = diag.add(new Shape("temp_probe2", "Chiller Probe (+4C)", { icon: "sensor", accuracy: "+-0.2C" })) as Shape;
      temp_probe2.below(temp_probe1, { margin: 30 });
      hum_probe = diag.add(new Shape("hum_probe", "Humidity Sensor", { icon: "sensor", range: "10-90% RH" })) as Shape;
      hum_probe.below(temp_probe2, { margin: 30 });

    });
    let lora_gw!: Shape;
    const g_2 = diag.group("Telemetry Gateway", () => {
      lora_gw = diag.add(new Shape("lora_gw", "LoRaWAN Gateway", { icon: "gateway", freq: "915 MHz" })) as Shape;

    });
    let audit_db!: Shape;
    const g_3 = diag.group("Cold Chain Compliance", () => {
      audit_db = diag.add(new Shape("audit_db", "21 CFR Part 11 Audit DB", { icon: "database", audit: "Immutable Log" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("LoRa Wireless", { style: "solid" }).connect(temp_probe1, lora_gw);
    diag.edge("LoRa Wireless", { style: "solid" }).connect(temp_probe2, lora_gw);
    diag.edge("LoRa Wireless", { style: "solid" }).connect(hum_probe, lora_gw);
    diag.edge("HTTPS Ingest", { style: "solid" }).connect(lora_gw, audit_db);
  });
}

runIfMain(import.meta.url, diagram);
