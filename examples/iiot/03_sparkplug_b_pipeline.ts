/** Example architecture: Sparkplug B Unified Namespace (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Sparkplug B Unified Namespace", { theme: "blueprint" }, (diag) => {
    let sensors!: Shape;
    const g_1 = diag.group("Field Sensors", () => {
      sensors = diag.add(new Shape("sensors", "Sensors & PLCs", { icon: "sensor", io: "4-20mA / Modbus" })) as Shape;

    });
    let eon!: Shape;
    const g_2 = diag.group("Edge Node", () => {
      eon = diag.add(new Shape("eon", "Sparkplug B Edge Node", { icon: "gateway", compression: "Gzip", payload: "Protobuf" })) as Shape;

    });
    let broker!: Shape;
    const g_3 = diag.group("Unified Namespace", () => {
      broker = diag.add(new Shape("broker", "UNS Central Broker", { icon: "broker", namespace: "spBv1.0/Plant1" })) as Shape;

    });
    let scada!: Shape;
    const g_4 = diag.group("Consumer Applications", () => {
      scada = diag.add(new Shape("scada", "Host SCADA Application", { icon: "scada", role: "Primary Application" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Modbus RTU", { style: "solid" }).connect(sensors, eon);
    diag.edge("NBIRTH / NDATA", { style: "solid" }).connect(eon, broker);
    diag.edge("MQTT Subscription", { style: "solid" }).connect(broker, scada);
  });
}

runIfMain(import.meta.url, diagram);
