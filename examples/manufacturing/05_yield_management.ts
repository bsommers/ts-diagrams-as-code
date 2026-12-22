/**
 * Example architecture: Semiconductor Yield Management Data Flow (MANUFACTURING domain).
 *
 * Inline metrology, defect inspection with SEM review, scribe-line parametric
 * test and wafer sort all land in one yield data warehouse, keyed by lot, wafer
 * and die. Yield analytics look for spatial wafer-map signatures, tool
 * commonality across low-yield lots, and the kill ratio of each defect class.
 * An excursion alert reaches the yield engineer, who holds lots or tools
 * through the MES.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const COL = [60.0, 290.0, 520.0, 750.0, 980.0];
const [W, H] = [170.0, 64.0];
const [ROW0, ROW1, ROW2, ROW3] = [130.0, 340.0, 530.0, 690.0];
const [WH_X, WH_W] = [60.0, 860.0]; // warehouse spans the first four columns

export function diagram(): Diagram {
  return Diagram.run("Semiconductor Yield Management Data Flow", { theme: "cyber_slate" }, (diag) => {
    const node = (label: string, icon: string, col: number, row: number, meta: Record<string, string>): Shape =>
      diag.shape(label, { width: W, height: H, icon, metadata: meta }).at(COL[col]!, row);

    let metrology!: Shape, inspection!: Shape, review!: Shape;
    diag.group("Fab Inline Data", () => {
      metrology = node("Inline Metrology", "sensor", 0, ROW0, { measures: "film thickness, CD" });
      inspection = node("Optical Defect\nInspection", "vision", 1, ROW0, { mode: "bright / dark field" });
      review = node("SEM Review + ADC", "vision", 2, ROW0, { output: "defect class codes" });
    });

    let pcm!: Shape, sort!: Shape;
    diag.group("Electrical Test", () => {
      pcm = node("Parametric E-Test\n(scribe line)", "chip", 3, ROW0, { structures: "PCM test keys" });
      sort = node("Wafer Sort\n(probe)", "chip", 4, ROW0, { output: "die bin map" });
    });

    const warehouse = diag.shape(
      "Yield Data Warehouse\nlot / wafer / die keyed",
      { width: WH_W, height: 80, kind: "cylinder", icon: "database", metadata: { store: "columnar" } },
    ).at(WH_X, ROW1);

    let signature!: Shape, commonality!: Shape, killRatio!: Shape;
    diag.group("Yield Analytics", () => {
      signature = node("Wafer-Map Spatial\nSignatures", "analytics", 0, ROW2, { method: "zone / cluster" });
      commonality = node("Tool Commonality\nAnalysis", "analytics", 1, ROW2, { method: "lot history join" });
      killRatio = node("Defect Kill Ratio\nby Class", "analytics", 2, ROW2, { method: "defect-to-bin overlay" });
    });

    const alert = node("Excursion Alert", "message", 3, ROW2, { trigger: "yield below limit" });
    const engineer = node("Yield Engineer", "user", 4, ROW2, { role: "disposition" });
    const mes = node("MES Lot / Tool Hold", "server", 4, ROW3, { action: "hold, scrap, rework" });

    const intoWarehouse = (source: Shape, col: number, label: string): void => {
      const x = COL[col]! + W / 2;
      diag.edge(label).connect(source.anchor("bottom", 0.5), warehouse.anchor("top", (x - WH_X) / WH_W));
    };

    diag.edge("defect map").connect(inspection, review);
    intoWarehouse(metrology, 0, "measurements");
    intoWarehouse(review, 2, "classified defects");
    intoWarehouse(pcm, 3, "Vt, Idsat, R");
    diag.edge("bin maps").connect(sort.anchor("bottom", 0.5), warehouse.anchor("right", 0.5));

    [signature, commonality, killRatio].forEach((target, col) => {
      const x = COL[col]! + 0.8 * W; // clear of the group title
      diag.edge().connect(warehouse.anchor("bottom", (x - WH_X) / WH_W), target.anchor("top", 0.8));
    });

    diag.fanIn([signature.anchor("bottom", 0.5), commonality.anchor("bottom", 0.5),
      killRatio.anchor("bottom", 0.5)], alert.anchor("bottom", 0.5), { trunk: 40 });
    diag.edge("notify").connect(alert, engineer);
    diag.edge("disposition").connect(engineer, mes);
  });
}

runIfMain(import.meta.url, diagram);
