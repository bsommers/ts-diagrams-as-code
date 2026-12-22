/** Example architecture: Smart Factory MES & ERP Integration (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Smart Factory MES & ERP Integration", { theme: "emerald" }, (diag) => {
    let hmi_station!: Shape, barcode_scan!: Shape;
    const g_1 = diag.group("Shop Floor", () => {
      hmi_station = diag.add(new Shape("hmi_station", "Line Operator HMI", { icon: "hmi", screen: "15-inch Touch" })) as Shape;
      barcode_scan = diag.add(new Shape("barcode_scan", "Pallet RFID / Barcode", { icon: "sensor", type: "Fixed Mount" })) as Shape;
      barcode_scan.below(hmi_station, { margin: 30 });

    });
    let ipc_worker!: Shape;
    const g_2 = diag.group("Edge Industrial PC", () => {
      ipc_worker = diag.add(new Shape("ipc_worker", "IPC Edge Controller", { icon: "gateway", runtime: "Linux IPC" })) as Shape;

    });
    let mes_core!: Shape, erp_db!: Shape;
    const g_3 = diag.group("Enterprise ERP", () => {
      mes_core = diag.add(new Shape("mes_core", "Core MES Server", { icon: "server", function: "OEE & Dispatch" })) as Shape;
      erp_db = diag.add(new Shape("erp_db", "SAP ERP Database", { icon: "database", modules: "MM / PP / QM" })) as Shape;
      erp_db.below(mes_core, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Work Order Start", { style: "solid" }).connect(hmi_station, ipc_worker);
    diag.edge("Serial Scan", { style: "solid" }).connect(barcode_scan, ipc_worker);
    diag.edge("REST API :443", { style: "solid" }).connect(ipc_worker, mes_core);
    diag.edge("Batch Sync", { style: "solid" }).connect(mes_core, erp_db);
  });
}

runIfMain(import.meta.url, diagram);
