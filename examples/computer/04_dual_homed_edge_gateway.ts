/** Example architecture: Dual-Homed Industrial Edge Gateway (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Dual-Homed Industrial Edge Gateway", { theme: "blueprint" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group, g4!: Group;
    let fieldSensors!: Shape, edgeIpc!: Shape, otNic!: Shape, itNic!: Shape, corpServer!: Shape;
    g1 = diag.group("OT Factory Floor", () => {
      fieldSensors = diag.add(new Shape("field_sensors", "RS-485 Modbus RTU Slaves", { icon: "sensor", baud: "115200 bps" })) as Shape;
    });
    g2 = diag.group("Edge Demarcation", () => {
      edgeIpc = diag.add(new Shape("edge_ipc", "Rugged Industrial PC Gateway", { icon: "laptop", os: "Debian Linux Real-Time" })) as Shape;
    });
    g3 = diag.group("Network Interfaces", () => {
      otNic = diag.add(new Shape("ot_nic", "Isolated OT Ethernet Port", { icon: "router", ip: "192.168.100.1 (Airgapped)" })) as Shape;
      itNic = diag.add(new Shape("it_nic", "Encrypted IT Ethernet Port", { icon: "router", ip: "10.0.50.25 (Corporate LAN)" })) as Shape;
      itNic.below(otNic, { margin: 30 });
    });
    g4 = diag.group("Corporate IT Network", () => {
      corpServer = diag.add(new Shape("corp_server", "Enterprise SCADA Host", { icon: "server", database: "PostgreSQL Timescale" })) as Shape;
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });
    g4.rightOf(g3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Serial RS-485", { style: "solid" }).connect(fieldSensors, edgeIpc);
    diag.edge("Internal Bus", { style: "dashed" }).connect(edgeIpc, otNic);
    diag.edge("Firewall NAT", { style: "dashed" }).connect(edgeIpc, itNic);
    diag.edge("TLS MQTT / Sparkplug", { style: "solid" }).connect(itNic, corpServer);
  });
}

runIfMain(import.meta.url, diagram);
