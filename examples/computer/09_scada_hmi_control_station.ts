/** Example architecture: SCADA Dual-Console Operator Control Station (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("SCADA Dual-Console Operator Control Station", { theme: "cyber_slate" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group;
    let hmiLeft!: Shape, hmiRight!: Shape, scadaPri!: Shape, scadaSec!: Shape, fieldRtu!: Shape;
    g1 = diag.group("Control Room", () => {
      hmiLeft = diag.add(new Shape("hmi_left", "Primary Operator Touchscreen", { icon: "dashboard", display: "32-inch Industrial Touch" })) as Shape;
      hmiRight = diag.add(new Shape("hmi_right", "Secondary Alarm Monitor", { icon: "dashboard", display: "32-inch High Contrast" })) as Shape;
      hmiRight.below(hmiLeft, { margin: 30 });
    });
    g2 = diag.group("Server Room", () => {
      scadaPri = diag.add(new Shape("scada_pri", "SCADA Server Primary", { icon: "server_rack", redundancy: "Active Hot Standby" })) as Shape;
      scadaSec = diag.add(new Shape("scada_sec", "SCADA Server Secondary", { icon: "server_rack", redundancy: "Warm Standby" })) as Shape;
      scadaSec.below(scadaPri, { margin: 30 });
    });
    g3 = diag.group("Substation Field", () => {
      fieldRtu = diag.add(new Shape("field_rtu", "Remote Terminal Units (RTUs)", { icon: "plc", protocol: "DNP3 / IEC 60870-5" })) as Shape;
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("OPC UA Graphics", { style: "solid" }).connect(hmiLeft, scadaPri);
    diag.edge("Live Alarm Feed", { style: "solid" }).connect(hmiRight, scadaPri);
    diag.edge("Heartbeat Sync", { style: "dotted" }).connect(scadaPri, scadaSec);
    diag.edge("Serial DNP3 Over IP", { style: "solid" }).connect(scadaPri, fieldRtu);
  });
}

runIfMain(import.meta.url, diagram);
