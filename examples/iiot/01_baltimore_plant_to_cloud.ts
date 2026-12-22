/** Example architecture: Baltimore Plant to Managed Cloud (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Baltimore Plant to Managed Cloud", { theme: "iiot_dark_gold" }, (diag) => {
    let plc!: Shape, edge!: Shape;
    const g_1 = diag.group("On-Premise (Baltimore)", () => {
      plc = diag.add(new Shape("plc", "Automation PLC", { icon: "sensor", vendor: "Siemens S7-1500", protocol: "Modbus" })) as Shape;
      edge = diag.add(new Shape("edge", "IIoT Edge Gateway", { icon: "gateway", runtime: "Node-RED", specs: "IPC" })) as Shape;
      edge.below(plc, { margin: 30 });

    });
    let broker!: Shape;
    const g_2 = diag.group("IIoT Cloud (Managed)", () => {
      broker = diag.add(new Shape("broker", "Central MQTT Broker", { icon: "broker", service: "UNS Broker", qos: "QoS 1" })) as Shape;

    });
    let dashboard!: Shape;
    const g_3 = diag.group("Remote Monitoring", () => {
      dashboard = diag.add(new Shape("dashboard", "Grafana Executive View", { icon: "dashboard", app: "Grafana Cloud", kpis: "OEE" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Modbus TCP", { style: "solid" }).connect(plc, edge);
    diag.edge("MQTT TLS", { style: "solid" }).connect(edge, broker);
    diag.edge("Dashboard Stream", { style: "solid" }).connect(broker, dashboard);
  });
}

runIfMain(import.meta.url, diagram);
