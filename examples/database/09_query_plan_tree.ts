/**
 * Example architecture: Physical Query Plan Tree for a Join and Top-N (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [W, H] = [236.0, 58.0];
const CX = 330.0; // x of the spine of the tree
const OP = new Style({ fill: "#FFFFFF", fontSize: 12 });
const BLOCKING = new Style({ fill: "#ECECEF", fontSize: 12, double: 3 });
const SCAN = new Style({ fill: "#DADCE2", fontSize: 12 });
const FLOW = { routing: "direct", width: 1.2, head: "triangle", arrowSize: 0.8 };
const SMALL = 11.0;

const SQL =
  "**SELECT** c.region, **SUM**(o.total_cents)\n" +
  "**FROM** customers c\n" +
  "**JOIN** orders o **ON** o.customer_id = c.customer_id\n" +
  "**WHERE** o.placed_at >= '2026-01-01'\n" +
  "**GROUP BY** c.region\n" +
  "**ORDER BY** 2 **DESC LIMIT** 10;";

export function diagram(): Diagram {
  return Diagram.run("Physical Query Plan Tree for a Join and Top-N", { theme: "paper" }, (diag) => {
    const op = (title: string, detail: string, x: number, y: number, style: Style = OP) =>
      diag.shape(`**${title}**\n${detail}`, { width: W, height: H, style }).at(x, y, "top_center");

    const rows = (text: string, x: number, y: number, anchor = "left_center"): void => {
      diag.text(text, { size: SMALL, padding: 2 }).at(x, y, anchor);
    };

    const limit = op("Limit", "rows = 10 · cost 4210", CX, 60);
    const sort = op("Sort  (top-N heapsort)", "key: sum DESC · cost 4209", CX, 160, BLOCKING);
    const agg = op("HashAggregate", "group by c.region · cost 4190", CX, 260, BLOCKING);
    const join = op("Hash Join", "o.customer_id = c.customer_id", CX, 360);
    const scanO = op("Index Scan on orders", "idx_orders_placed_at", CX - 150, 480, SCAN);
    const build = op("Hash", "build side, 12 MB", CX + 150, 480, BLOCKING);
    const scanC = op("Seq Scan on customers", "50 000 rows, 640 pages", CX + 150, 590, SCAN);

    diag.connect(sort.anchor("top", 0.5), limit.anchor("bottom", 0.5), FLOW);
    diag.connect(agg.anchor("top", 0.5), sort.anchor("bottom", 0.5), FLOW);
    diag.connect(join.anchor("top", 0.5), agg.anchor("bottom", 0.5), FLOW);
    diag.connect(scanO.anchor("top", 0.5), join.anchor("bottom", 0.2), FLOW);
    diag.connect(build.anchor("top", 0.5), join.anchor("bottom", 0.8), FLOW);
    diag.connect(scanC.anchor("top", 0.5), build.anchor("bottom", 0.5), FLOW);

    rows("10 rows", CX + 8, 138);
    rows("12 groups", CX + 8, 238);
    rows("$\\approx 1.2 \\times 10^{5}$ rows", CX + 8, 338);
    rows("*probe*  $\\sigma = 0.08$", CX - 126, 440, "right_center");
    rows("*build*", CX + 132, 440);
    rows("$5 \\times 10^{4}$ rows", CX + 150 + 8, 568);

    diag.text("**Query**", { size: 13 }).at(640, 60);
    diag.text(SQL, { size: 12, lineHeight: 1.45 }).at(640, 84);
    diag
      .text(
        "**Reading the plan**\n" +
          "Rows flow upward, from the leaf scans to the root.\n" +
          "Cost is cumulative and in arbitrary units:\n" +
          "$C_{\\mathrm{join}} = C_{\\mathrm{build}} + C_{\\mathrm{probe}} + c_{t} \\cdot N_{\\mathrm{out}}$\n" +
          "Selectivity $\\sigma$ is the fraction of *orders* that\n" +
          "pass the date predicate on the index.",
        { size: 12, lineHeight: 1.45 },
      )
      .at(640, 250);
    diag
      .text(
        "Double border: blocking operator. It reads its whole\n" +
          "input before emitting a row, so the plan runs as three\n" +
          "pipelines: build, probe-and-aggregate, sort-and-limit.",
        { size: 12, font: "serif", italic: true, lineHeight: 1.45 },
      )
      .at(640, 430);
    diag.caption(
      "**Figure 9:** Physical plan chosen by a cost-based optimiser; arrows show the direction rows flow",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
