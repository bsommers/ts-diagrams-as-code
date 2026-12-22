/** Example architecture: AGV Fleet Telemetry & Traffic Management (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("AGV Fleet Telemetry & Traffic Management", { theme: "emerald" }, (diag) => {
    let agv_1!: Shape, agv_2!: Shape;
    const g_1 = diag.group("AGV Vehicles", () => {
      agv_1 = diag.add(new Shape("agv_1", "AGV Unit 01 (Forklift)", { icon: "robot", battery: "LiFePO4 48V" })) as Shape;
      agv_2 = diag.add(new Shape("agv_2", "AGV Unit 02 (Tugger)", { icon: "robot", payload: "1000kg" })) as Shape;
      agv_2.below(agv_1, { margin: 30 });

    });
    let ap_mesh!: Shape;
    const g_2 = diag.group("Facility Mesh", () => {
      ap_mesh = diag.add(new Shape("ap_mesh", "Industrial Wi-Fi 6 APs", { icon: "router", coverage: "Plant-wide" })) as Shape;

    });
    let fleet_srv!: Shape, hmi_disp!: Shape;
    const g_3 = diag.group("Fleet Control", () => {
      fleet_srv = diag.add(new Shape("fleet_srv", "Fleet Traffic Manager", { icon: "server", algo: "Dynamic Routing" })) as Shape;
      hmi_disp = diag.add(new Shape("hmi_disp", "Dispatcher Console", { icon: "hmi", view: "Realtime Floor Map" })) as Shape;
      hmi_disp.below(fleet_srv, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Wi-Fi Telemetry", { style: "solid" }).connect(agv_1, ap_mesh);
    diag.edge("Wi-Fi Telemetry", { style: "solid" }).connect(agv_2, ap_mesh);
    diag.edge("MQTT / UDP", { style: "solid" }).connect(ap_mesh, fleet_srv);
    diag.edge("WebSocket UI", { style: "solid" }).connect(fleet_srv, hmi_disp);
  });
}

runIfMain(import.meta.url, diagram);
