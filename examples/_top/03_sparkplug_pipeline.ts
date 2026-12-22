/**
 * Example 03: Sparkplug B IIoT Pipeline Architecture.
 *
 * Recreates diagram-sparklplug.py using the new directed placement engine
 * with hierarchical nested groups, protocol badges, and multi-consumer fanout.
 */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const diag = new Diagram("IIoT Unified Namespace (UNS) with Sparkplug B", { theme: "iiot_dark_gold" });
  let plc!: Shape, eon!: Shape, broker!: Shape, kafka!: Shape, influx!: Shape, scada!: Shape;
  let mfg!: Group, central!: Group, consumers!: Group;

  diag.build(() => {
    // Group 1: Manufacturing Cell / Edge of Network (EoN)
    mfg = diag.group("Manufacturing Cell", { padding: 30.0, headerHeight: 40.0 }, () => {
      plc = diag
        .shape("Sensors & PLCs", {
          width: 140.0,
          height: 60.0,
          kind: "box",
          icon: "sensor",
          metadata: { data: "Raw Field Telemetry", bus: "Modbus / OPC UA" },
        })
        .at(60.0, 100.0);

      eon = diag
        .shape("IIoT Edge", {
          width: 140.0,
          height: 60.0,
          kind: "box",
          icon: "gateway",
          metadata: { role: "Sparkplug B Host / EoN", format: "Protobuf spBv1.0" },
        })
        .below(plc, { margin: 60.0 });

      // OT link between PLC and EoN Edge gateway
      diag.edge({ label: "Modbus/OPC UA", sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(plc, eon);
    });

    // Group 2: Enterprise UNS (Central IIoT Platform)
    central = diag.group("Enterprise UNS (Central IIoT)", { padding: 30.0, headerHeight: 40.0 }, () => {
      broker = diag.shape("IIoT Broker", {
        width: 150.0,
        height: 65.0,
        kind: "server_rack",
        icon: "broker",
        metadata: { role: "State Provider", namespace: "spBv1.0/Plant1" },
      });

      // Nested Group: State Consumers
      consumers = diag.group("State Consumers", { padding: 20.0, headerHeight: 30.0 }, () => {
        kafka = diag.shape("Kafka", {
          width: 150.0,
          height: 55.0,
          kind: "box",
          icon: "queue",
          metadata: { system: "Event Streaming Data Lake" },
        });

        influx = diag
          .shape("InfluxDB", {
            width: 150.0,
            height: 55.0,
            kind: "cylinder",
            icon: "database",
            metadata: { system: "Time-Series Historian" },
          })
          .below(kafka, { margin: 25.0 });

        scada = diag
          .shape("Ignition SCADA", {
            width: 150.0,
            height: 55.0,
            kind: "box",
            icon: "dashboard",
            metadata: { system: "Primary Operational HMI/SCADA" },
          })
          .below(influx, { margin: 25.0 });
      });

      consumers.rightOf(broker, { margin: 80.0, align: "center" });
    });

    central.rightOf(mfg, { margin: 80.0, align: "top" });

    // Edge to Central Broker Sparkplug B communication
    diag.edge({ label: "spBv1.0 Payload", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(eon, broker);

    // Decoupled consumption via extensions and subscriptions
    diag.edge({ label: "Extension", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(broker, kafka);
    diag.edge({ label: "Extension", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(broker, influx);
    diag.edge({ label: "MQTT Subscription", sourcePort: Port.EAST, targetPort: Port.WEST }).connect(broker, scada);
  });

  return diag;
}

runIfMain(import.meta.url, diagram);
