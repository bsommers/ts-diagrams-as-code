/**
 * Main entry point for IIoT Diagrams-as-Code.
 *
 * Demonstrates the directed diagrams placement engine, hierarchical auto-bounding groups,
 * custom vector shapes, Manhattan orthogonal routing, and automated Bill of Materials generation.
 */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const diag = new Diagram("IIoT Reference Architecture", { theme: "iiot_dark_gold" });
  let plc!: Shape, edge!: Shape, broker!: Shape, db!: Shape, scada!: Shape;
  let plant!: Group, cloud!: Group, ops!: Group;

  diag.build(() => {
    // Edge Tier Group
    plant = diag.group("Plant Floor (Edge Tier)", { padding: 30.0, headerHeight: 40.0 }, () => {
      plc = diag
        .shape("Automation PLC", {
          width: 150.0,
          height: 65.0,
          kind: "box",
          icon: "sensor",
          metadata: { vendor: "Siemens S7-1500", protocol: "OPC UA" },
        })
        .at(60.0, 100.0);

      edge = diag
        .shape("IIoT Edge Gateway", {
          width: 150.0,
          height: 65.0,
          kind: "box",
          icon: "gateway",
          metadata: { software: "Node-RED / Ignition Edge", specs: "4-Core IPC" },
        })
        .below(plc, { margin: 80.0 });

      diag.edge({ label: "OPC UA / Modbus", sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(plc, edge);
    });

    // Cloud Platform Group
    cloud = diag.group("Cloud Platform (UNS Tier)", { padding: 30.0, headerHeight: 40.0 }, () => {
      broker = diag.shape("Enterprise MQTT Broker", {
        width: 160.0,
        height: 65.0,
        kind: "server_rack",
        icon: "broker",
        metadata: { engine: "Enterprise MQTT Broker Cluster", ha: "3-Node Multi-AZ" },
      });

      db = diag
        .shape("Time-Series Database", {
          width: 160.0,
          height: 65.0,
          kind: "database",
          icon: "database",
          metadata: { engine: "InfluxDB Enterprise", retention: "365 Days" },
        })
        .below(broker, { margin: 80.0 });

      diag.edge({ label: "Historian Ingest", sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(broker, db);
    });

    cloud.rightOf(plant, { margin: 80.0, align: "top" });

    // Enterprise Monitoring Group
    ops = diag.group("Enterprise Operations", { padding: 30.0, headerHeight: 40.0 }, () => {
      scada = diag.shape("Executive Dashboard", {
        width: 160.0,
        height: 65.0,
        kind: "box",
        icon: "dashboard",
        metadata: { platform: "Grafana Enterprise", kpis: "OEE / MTBF / Scada" },
      });
    });

    ops.rightOf(cloud, { margin: 80.0, align: "top" });

    // Inter-group data connections
    diag.edge({ label: "Secure TLS Bridge", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(edge, broker);
    diag.edge({ label: "Analytics Stream", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(broker, scada);
  });

  return diag;
}

runIfMain(import.meta.url, diagram);
