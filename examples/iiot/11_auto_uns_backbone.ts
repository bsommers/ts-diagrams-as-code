/** Example architecture: Auto-Laid-Out UNS Backbone (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out UNS Backbone", { theme: "iiot_dark_gold", layout: "auto" }, (diag) => {
    let plc!: Shape, sensor_array!: Shape;
    const plant_floor = diag.group("Plant Floor", () => {
      plc = diag.shape("PLC", { icon: "plc" });
      sensor_array = diag.shape("Sensor Array", { icon: "sensor" });
    });
    let edge_gateway!: Shape;
    const edge = diag.group("Edge", () => {
      edge_gateway = diag.shape("Edge Gateway", { icon: "gateway" });
    });
    let mqtt_broker!: Shape, historian!: Shape, dashboard!: Shape;
    const enterprise = diag.group("Enterprise", () => {
      mqtt_broker = diag.shape("MQTT Broker", { icon: "broker" });
      historian = diag.shape("Historian", { icon: "database" });
      dashboard = diag.shape("Dashboard", { icon: "dashboard" });

    });
    diag.edge("OPC UA").connect(plc, edge_gateway);
    diag.edge("Modbus").connect(sensor_array, edge_gateway);
    diag.edge("Sparkplug B").connect(edge_gateway, mqtt_broker);
    diag.edge("ingest").connect(mqtt_broker, historian);
    diag.edge("subscribe").connect(mqtt_broker, dashboard);
  });
}

runIfMain(import.meta.url, diagram);
