/** Example architecture: Water & Wastewater Remote RTU Mesh (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Water & Wastewater Remote RTU Mesh", { theme: "cyber_slate" }, (diag) => {
    let pump_sens!: Shape, solar_rtu!: Shape;
    const g_1 = diag.group("Remote Lift Stations", () => {
      pump_sens = diag.add(new Shape("pump_sens", "Well Level & Flow Sensor", { icon: "sensor", sensor: "Submersible 4-20mA" })) as Shape;
      solar_rtu = diag.add(new Shape("solar_rtu", "Solar Powered RTU", { icon: "plc", power: "Solar / 24V Batt" })) as Shape;
      solar_rtu.below(pump_sens, { margin: 30 });

    });
    let cell_tower!: Shape;
    const g_2 = diag.group("Cellular Network", () => {
      cell_tower = diag.add(new Shape("cell_tower", "Cellular LTE-M Tower", { icon: "router", apn: "Private Utility APN" })) as Shape;

    });
    let scada_hub!: Shape, alert_sys!: Shape;
    const g_3 = diag.group("Central Utility SCADA", () => {
      scada_hub = diag.add(new Shape("scada_hub", "Central Utility SCADA", { icon: "scada", protocol: "DNP3 over IP" })) as Shape;
      alert_sys = diag.add(new Shape("alert_sys", "Emergency Dialout System", { icon: "mobile", sms: "SMS / Voice Alert" })) as Shape;
      alert_sys.below(scada_hub, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Analog Input", { style: "solid" }).connect(pump_sens, solar_rtu);
    diag.edge("DNP3 LTE-M", { style: "solid" }).connect(solar_rtu, cell_tower);
    diag.edge("IPSec VPN Tunnel", { style: "solid" }).connect(cell_tower, scada_hub);
    diag.edge("High Alarm Trigger", { style: "solid" }).connect(scada_hub, alert_sys);
  });
}

runIfMain(import.meta.url, diagram);
