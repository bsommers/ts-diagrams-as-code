/**
 * Example 02: IIoT High Availability UNS Architecture.
 *
 * Recreates diagram-iiot-high-availability.py using the new directed placement engine
 * with load balancing, redundant cluster nodes, and dotted peer discovery.
 */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const diag = new Diagram("IIoT High Availability UNS", { theme: "iiot_dark_gold" });
  let sensors!: Shape, edge!: Shape, lb!: Shape, node1!: Shape, node2!: Shape, node3!: Shape;
  let plant!: Group, cluster!: Group;

  diag.build(() => {
    // Site 1: Production Plant (Baltimore)
    plant = diag.group("Production Site (Baltimore)", { padding: 30.0, headerHeight: 40.0 }, () => {
      sensors = diag
        .shape("Plant Assets", {
          width: 140.0,
          height: 60.0,
          kind: "box",
          icon: "sensor",
          metadata: { type: "Sensors & Actuators", protocol: "Modbus/TCP" },
        })
        .at(60.0, 100.0);

      edge = diag
        .shape("IIoT Edge", {
          width: 140.0,
          height: 60.0,
          kind: "box",
          icon: "gateway",
          metadata: { role: "Edge Gateway", tier: "Production Tier 1" },
        })
        .below(sensors, { margin: 80.0 });

      // Local raw sensor ingestion
      diag.edge({ label: "Raw Data", sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(sensors, edge);
    });

    // Ingress / Layer 4-7 Load Balancer
    lb = diag
      .shape("Load Balancer", {
        width: 130.0,
        height: 70.0,
        kind: "diamond",
        icon: "gateway",
        metadata: { type: "HAProxy / AWS NLB", layer: "Transport" },
      })
      .rightOf(plant, { margin: 80.0, align: "center" });

    // Control Plane HA Cluster with Redundant Nodes
    cluster = diag.group("IIoT HA Cluster (Control Plane)", { padding: 30.0, headerHeight: 40.0 }, () => {
      node1 = diag.shape("Node 1", {
        width: 140.0,
        height: 60.0,
        kind: "server_rack",
        icon: "broker",
        metadata: { role: "UNS Primary Leader", cluster_id: "ha-cluster-01" },
      });

      node2 = diag
        .shape("Node 2", {
          width: 140.0,
          height: 60.0,
          kind: "server_rack",
          icon: "broker",
          metadata: { role: "UNS Replica Follower", cluster_id: "ha-cluster-01" },
        })
        .below(node1, { margin: 30.0 });

      node3 = diag
        .shape("Node 3", {
          width: 140.0,
          height: 60.0,
          kind: "server_rack",
          icon: "broker",
          metadata: { role: "UNS Replica Follower", cluster_id: "ha-cluster-01" },
        })
        .below(node2, { margin: 30.0 });
    });

    cluster.rightOf(lb, { margin: 80.0, align: "center" });

    // Edge to Load Balancer ingestion
    diag.edge({ label: "MQTT / TLS", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(edge, lb);

    // Load Balancer distributing ingress across all redundant nodes
    diag.edge({ label: "Round-Robin", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(lb, [node1, node2, node3]);

    // Inter-node peer discovery and consensus state sharing
    diag.edge({ label: "Cluster Discovery", style: "dotted", arrowHead: false, arrowTail: false }).connect(node1, node2);
    diag.edge({ style: "dotted", arrowHead: false, arrowTail: false }).connect(node2, node3);
  });

  return diag;
}

runIfMain(import.meta.url, diagram);
