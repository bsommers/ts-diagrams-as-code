/** Example architecture: High Availability Broker Cluster (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("High Availability Broker Cluster", { theme: "iiot_dark_gold" }, (diag) => {
    let lb!: Shape;
    const g_1 = diag.group("Production Ingress", () => {
      lb = diag.add(new Shape("lb", "Load Balancer", { icon: "load_balancer", algorithm: "Round Robin", vip: "10.0.0.10" })) as Shape;

    });
    let node1!: Shape, node2!: Shape, node3!: Shape;
    const g_2 = diag.group("IIoT HA Cluster", () => {
      node1 = diag.add(new Shape("node1", "Broker Node 1", { icon: "broker", role: "Active", zone: "Zone A" })) as Shape;
      node2 = diag.add(new Shape("node2", "Broker Node 2", { icon: "broker", role: "Active", zone: "Zone B" })) as Shape;
      node2.below(node1, { margin: 30 });
      node3 = diag.add(new Shape("node3", "Broker Node 3", { icon: "broker", role: "Active", zone: "Zone C" })) as Shape;
      node3.below(node2, { margin: 30 });

    });
    let db!: Shape;
    const g_3 = diag.group("Storage & Analytics", () => {
      db = diag.add(new Shape("db", "Clustered Database", { icon: "database", engine: "PostgreSQL 16", ha: "Multi-AZ" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("TCP :1883", { style: "solid" }).connect(lb, node1);
    diag.edge("TCP :1883", { style: "solid" }).connect(lb, node2);
    diag.edge("TCP :1883", { style: "solid" }).connect(lb, node3);
    diag.edge("Event Store", { style: "solid" }).connect(node1, db);
    diag.edge("Event Store", { style: "solid" }).connect(node2, db);
    diag.edge("Event Store", { style: "solid" }).connect(node3, db);
  });
}

runIfMain(import.meta.url, diagram);
