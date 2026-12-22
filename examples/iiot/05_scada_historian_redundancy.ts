/** Example architecture: SCADA & Historian Dual Redundancy (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("SCADA & Historian Dual Redundancy", { theme: "iiot_light" }, (diag) => {
    let plc_main!: Shape;
    const g_1 = diag.group("Control Network", () => {
      plc_main = diag.add(new Shape("plc_main", "Plant Main PLC", { icon: "plc", cpu: "Redundant Rack" })) as Shape;

    });
    let scada_pri!: Shape, scada_sec!: Shape;
    const g_2 = diag.group("SCADA Server Pair", () => {
      scada_pri = diag.add(new Shape("scada_pri", "Primary SCADA Server", { icon: "scada", state: "Active Host" })) as Shape;
      scada_sec = diag.add(new Shape("scada_sec", "Standby SCADA Server", { icon: "scada", state: "Hot Standby" })) as Shape;
      scada_sec.below(scada_pri, { margin: 30 });

    });
    let hist_pri!: Shape, hist_sec!: Shape;
    const g_3 = diag.group("Historian Archive", () => {
      hist_pri = diag.add(new Shape("hist_pri", "Primary Historian", { icon: "historian", storage: "NVMe RAID" })) as Shape;
      hist_sec = diag.add(new Shape("hist_sec", "Replica Historian", { icon: "historian", sync: "Async Stream" })) as Shape;
      hist_sec.below(hist_pri, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("OPC UA :4840", { style: "solid" }).connect(plc_main, scada_pri);
    diag.edge("OPC UA :4840", { style: "solid" }).connect(plc_main, scada_sec);
    diag.edge("Heartbeat Sync", { style: "dashed" }).connect(scada_pri, scada_sec);
    diag.edge("Tag Ingest", { style: "solid" }).connect(scada_pri, hist_pri);
    diag.edge("DB Replication", { style: "solid" }).connect(hist_pri, hist_sec);
  });
}

runIfMain(import.meta.url, diagram);
