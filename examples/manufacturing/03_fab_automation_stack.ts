/**
 * Example architecture: 300 mm Fab Automation, MES to AMHS to Tool (MANUFACTURING domain).
 *
 * The host layer decides what runs where: the MES dispatches lots, the material
 * control system (MCS) turns moves into AMHS transport jobs, and the equipment
 * automation program (EAP) drives each tool over SECS/GEM. Overhead hoist
 * transport (OHT) vehicles carry FOUPs between stockers and tool load ports,
 * handing off under SEMI E84. Inside the tool the EFEM opens the FOUP and moves
 * wafers to the chambers, while the equipment controller streams trace data to
 * fault detection over EDA (Interface A).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const COL = [80.0, 340.0, 600.0, 860.0]; // x of each column of shapes
const ROW = [120.0, 380.0, 580.0]; // y of each row of shapes
const [W, H] = [160.0, 64.0];

export function diagram(): Diagram {
  return Diagram.run("300 mm Fab Automation: MES to AMHS to Tool", { theme: "nord" }, (diag) => {
    const node = (label: string, icon: string, col: number, row: number, meta: Record<string, string>): Shape =>
      diag.shape(label, { width: W, height: H, icon, metadata: meta }).at(COL[col]!, ROW[row]!);

    let mcs!: Shape, mes!: Shape, eap!: Shape, fdc!: Shape;
    diag.group("Fab Host Systems (CIM)", () => {
      mcs = node("Material Control\nSystem (MCS)", "workflow", 0, 0, { role: "transport orchestration" });
      mes = node("MES + Real-Time\nDispatcher", "server", 1, 0, { role: "lot tracking, what-next" });
      eap = node("Equipment Automation\nProgram (EAP)", "gateway", 2, 0, { role: "tool host" });
      fdc = node("FDC / Trace\nData Collector", "analytics", 3, 0, { role: "fault detection" });
    });

    let stocker!: Shape, oht!: Shape;
    diag.group("AMHS", () => {
      stocker = node("FOUP Stocker", "storage_array", 0, 1, { capacity: "hundreds of FOUPs" });
      oht = node("OHT Vehicle\n(ceiling rail)", "queue", 1, 1, { payload: "1 FOUP, 25 wafers" });
    });

    let loadPort!: Shape, controller!: Shape, efem!: Shape, chamber!: Shape;
    diag.group("Process Tool", () => {
      loadPort = node("Load Port", "plc", 2, 1, { standard: "SEMI E15.1 / E87" });
      controller = node("Equipment\nController", "plc", 3, 1, { interfaces: "HSMS, EDA" });
      efem = node("EFEM\nWafer Robot", "robot", 2, 2, { environment: "mini-environment" });
      chamber = node("Process\nChambers", "chip", 3, 2, { example: "etch or CVD" });
    });

    diag.edge("move request").connect(mes, mcs);
    diag.edge("lot start, recipe").connect(mes, eap);
    diag.edge("store / retrieve").connect(mcs, stocker);
    diag.edge("transport job").connect(mcs.anchor("bottom", 0.8), oht.anchor("top", 0.2));
    diag.edge("FOUP").connect(stocker, oht);
    diag.edge("E84 hand-off").connect(oht, loadPort);
    diag.edge("E87 dock, open FOUP").connect(loadPort, efem);
    diag.edge("E90 wafer moves").connect(efem, chamber);
    diag.edge("SECS/GEM (HSMS)").connect(eap.anchor("bottom", 0.8), controller.anchor("top", 0.2));
    diag.edge("E40 / E94 jobs").connect(controller, chamber);
    diag.edge("EDA / Interface A").connect(controller.anchor("top", 0.8), fdc.anchor("bottom", 0.8));
  });
}

runIfMain(import.meta.url, diagram);
