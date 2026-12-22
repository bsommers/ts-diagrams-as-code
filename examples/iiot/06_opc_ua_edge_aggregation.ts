/** Example architecture: OPC UA TSN Edge Aggregator (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("OPC UA TSN Edge Aggregator", { theme: "iiot_light" }, (diag) => {
    let plc_cell1!: Shape, plc_cell2!: Shape, robot_cell!: Shape;
    const g_1 = diag.group("Cell Devices", () => {
      plc_cell1 = diag.add(new Shape("plc_cell1", "Assembly Cell PLC", { icon: "plc", vendor: "Siemens" })) as Shape;
      plc_cell2 = diag.add(new Shape("plc_cell2", "Packaging Cell PLC", { icon: "plc", vendor: "Rockwell" })) as Shape;
      plc_cell2.below(plc_cell1, { margin: 30 });
      robot_cell = diag.add(new Shape("robot_cell", "Welding Robot Controller", { icon: "robot", protocol: "Profinet" })) as Shape;
      robot_cell.below(plc_cell2, { margin: 30 });

    });
    let agg_gw!: Shape;
    const g_2 = diag.group("Aggregation Layer", () => {
      agg_gw = diag.add(new Shape("agg_gw", "OPC UA Edge Aggregator", { icon: "gateway", model: "Unified Node-RED" })) as Shape;

    });
    let mes!: Shape;
    const g_3 = diag.group("MES & UNS", () => {
      mes = diag.add(new Shape("mes", "Manufacturing Exec System", { icon: "server", tier: "ISA-95 Level 3" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("OPC UA Client", { style: "solid" }).connect(plc_cell1, agg_gw);
    diag.edge("EtherNet/IP", { style: "solid" }).connect(plc_cell2, agg_gw);
    diag.edge("Profinet IO", { style: "solid" }).connect(robot_cell, agg_gw);
    diag.edge("MQTT Sparkplug", { style: "solid" }).connect(agg_gw, mes);
  });
}

runIfMain(import.meta.url, diagram);
