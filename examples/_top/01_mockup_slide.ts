/**
 * Example 01: IIoT Architecture Slide Recreation.
 *
 * Recreates mock-up.txt and diagram-architecture-slide.py using the new
 * directed placement engine with hierarchical group flow and orthogonal routing.
 */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const diag = new Diagram("IIoT Client Reference UNS", { theme: "iiot_dark_gold" });
  let asset!: Shape, edge!: Shape, cloudBroker!: Shape, dashboard!: Shape;
  let plant!: Group, cloud!: Group, monitoring!: Group;

  diag.build(() => {
    // Column 1: On-Premise Site (Baltimore)
    plant = diag.group("On-Premise (Baltimore)", { padding: 30.0, headerHeight: 40.0 }, () => {
      asset = diag
        .shape("Asset / PLC", {
          width: 150.0,
          height: 70.0,
          kind: "box",
          icon: "sensor",
          metadata: { equipment: "Allen-Bradley PLC", protocol: "OPC UA / Modbus", layer: "Physical Automation" },
        })
        .at(60.0, 100.0);

      edge = diag
        .shape("IIoT Edge", {
          width: 150.0,
          height: 70.0,
          kind: "box",
          icon: "gateway",
          metadata: { role: "Edge Gateway", software: "Edge MQTT Publisher", layer: "Edge Processing" },
        })
        .below(asset, { margin: 100.0 });

      // Raw internal OT data flow
      diag.edge({ label: "Modbus/TCP", sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(asset, edge);
    });

    // Column 2: IIoT Cloud Managed Cluster
    cloud = diag.group("IIoT Cloud (Managed)", { padding: 30.0, headerHeight: 40.0 }, () => {
      cloudBroker = diag.shape("Central Broker", {
        width: 160.0,
        height: 70.0,
        kind: "server_rack",
        icon: "broker",
        metadata: { service: "Enterprise UNS Broker", provider: "Managed Cloud", qos: "QoS 1 TLS" },
      });
    });

    cloud.rightOf(plant, { margin: 80.0, align: "top" });

    // Column 3: Remote Monitoring & Visualization
    monitoring = diag.group("Remote Monitoring", { padding: 30.0, headerHeight: 40.0 }, () => {
      dashboard = diag.shape("Grafana Executive View", {
        width: 170.0,
        height: 70.0,
        kind: "box",
        icon: "dashboard",
        metadata: { app: "Grafana Cloud", audience: "Operations & Executives" },
      });
    });

    monitoring.rightOf(cloud, { margin: 80.0, align: "top" });

    // Edge-to-Cloud Bridge connection with protocol badge
    diag.edge({ label: "Secure MQTT Bridge", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(edge, cloudBroker);

    // Cloud-to-Monitoring subscription flow
    diag.edge({ label: "Subscribe: #", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(cloudBroker, dashboard);
  });

  return diag;
}

runIfMain(import.meta.url, diagram);
