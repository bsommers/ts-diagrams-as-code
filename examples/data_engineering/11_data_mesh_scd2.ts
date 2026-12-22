/**
 * A data mesh, and the slowly changing dimension (SCD Type 2) that one domain publishes (DATA ENGINEERING domain).
 * Left: the four data mesh principles as layers. Domain teams own their data as products
 * (Orders, Customers, Payments), each with a schema contract and an SLA. A self-serve
 * platform gives every team the same storage, pipelines and catalog, so no team builds its
 * own. Federated governance sets the global rules (PII, retention, interoperability) as
 * policy as code that the platform enforces. Consumers read products, not source tables.
 * Right: inside the Customers product, `dim_customer` keeps history as SCD Type 2. When a
 * customer's tier changes, the current row is closed (`valid_to` = the change date,
 * `is_current` = false) and a new row is inserted, so a fact can join to the tier the customer
 * had on the day of the order. The rows are computed once in the script; the tables drawn
 * and the as-of lookup quoted are the same data.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const OPEN_END = "9999-12-31";
// (surrogate key, customer id, tier, valid_from, valid_to, is_current)
type Row = [number, string, string, string, string, boolean];
const ROWS: Row[] = [
  [1, "C-1001", "Silver", "2023-01-15", "2024-03-01", false],
  [2, "C-1001", "Gold", "2024-03-01", "2025-06-10", false],
  [3, "C-1001", "Platinum", "2025-06-10", OPEN_END, true],
  [4, "C-1002", "Silver", "2024-02-20", OPEN_END, true],
];
const HEADER = ["customer_sk", "customer_id", "tier", "valid_from", "valid_to", "is_current"];
const COL_W = [92, 92, 84, 100, 100, 84];
const ORDER_DATE = "2024-09-30";
// the version in force on ORDER_DATE: valid_from <= date < valid_to
const AS_OF = ROWS.find((r) => r[1] === "C-1001" && r[3] <= ORDER_DATE && ORDER_DATE < r[4])!;
const PRODUCT = new Style({ fill: "#DCEBFA", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const PLATFORM = new Style({ fill: "#FBEFCB", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const GOV = new Style({ fill: "#E9DDF3", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const CONSUMER = new Style({ fill: "#E2F0E0", stroke: INK, strokeWidth: 1.3, fontSize: 12 });
const ARROW = { routing: "orthogonal", width: 1.5 };
const [TX, TY, RH] = [980.0, 110.0, 30.0]; // table origin and row height

export function diagram(): Diagram {
  return Diagram.run("Data mesh and an SCD Type 2 dimension (schematic, illustrative data)", { theme: "paper" }, (diag) => {
    let src!: ReturnType<Diagram["shape"]>;
    let orders!: typeof src;
    let payments!: typeof src;
    let customers!: typeof src;
    let ingest!: typeof src;
    let lake!: typeof src;
    let cat!: typeof src;
    let comp!: typeof src;
    diag.band("Domain data products (contract + SLA each)", { minWidth: 880 }, () => {
      src = diag.shape("Operational\nsources", { width: 150, height: 56, style: new Style({ fill: "#EEEEEE", stroke: INK, strokeWidth: 1.3, fontSize: 12 }) }).at(60, 80);
      orders = diag.shape("**Orders** (Sales)\nfact_orders\nowner: Sales team", { width: 190, height: 76, style: PRODUCT }).at(300, 70);
      payments = diag.shape("**Payments** (Finance)\nfact_payments\nowner: Finance team", { width: 190, height: 76, style: PRODUCT }).at(510, 70);
      customers = diag.shape("**Customers** (CRM)\ndim_customer, SCD Type 2\nowner: CRM team", { width: 190, height: 76, style: PRODUCT }).at(720, 70);
    });
    diag.band("Self-serve platform", { minWidth: 880 }, () => {
      ingest = diag.shape("Ingest\nCDC + streams", { width: 130, height: 56, style: PLATFORM }).at(60, 260);
      lake = diag.shape("Lakehouse storage\nIceberg tables", { width: 190, height: 56, style: PLATFORM }).at(330, 260);
      cat = diag.shape("Catalog + lineage\nsearch, owners", { width: 150, height: 56, style: PLATFORM }).at(580, 260);
      comp = diag.shape("Compute\nSQL + Spark", { width: 130, height: 56, style: PLATFORM }).at(770, 260);
    });
    diag.band("Federated governance (policy as code)", { minWidth: 880 }, () => {
      diag.shape("PII masking\n+ retention", { width: 150, height: 56, style: GOV }).at(60, 430);
      diag.shape("Schema contracts\n+ quality checks", { width: 150, height: 56, style: GOV }).at(290, 430);
      diag.shape("Access control\n(per product)", { width: 150, height: 56, style: GOV }).at(520, 430);
      diag.shape("Interoperability\nstandards", { width: 150, height: 56, style: GOV }).at(750, 430);
    });
    diag.connect(src, orders, { label: "CDC / events", ...ARROW });
    for (const [prod, port] of [[orders, 0.2], [payments, 0.5], [customers, 0.8]] as const) {
      diag.connect(prod.anchor("bottom", 0.5), lake.anchor("top", port), ARROW);
    }
    diag.connect(ingest, lake, ARROW);
    diag.connect(lake, cat, ARROW);
    diag.connect(cat, comp, ARROW);
    // consumers
    const bi = diag.shape("BI dashboards", { width: 140, height: 56, style: CONSUMER }).at(980, 420);
    diag.shape("ML features", { width: 140, height: 56, style: CONSUMER }).at(1150, 420);
    diag.shape("Data apps", { width: 140, height: 56, style: CONSUMER }).at(1320, 420);
    diag.connect(comp.anchor("right", 0.5), bi.anchor("left", 0.5), ARROW);

    // ------------------------------------------------------------------ SCD2 table
    diag.text("Inside the Customers product: `dim_customer`, SCD Type 2", { size: 13 }).at(TX, TY - 28, "left_center");
    let x = TX;
    HEADER.forEach((name, i) => {
      const w = COL_W[i]!;
      diag.shape(name, { width: w, height: RH, style: new Style({ fill: "#C8D6EC", stroke: INK, strokeWidth: 1.1, fontSize: 11 }) }).at(x, TY);
      x += w;
    });
    ROWS.forEach((row, r) => {
      let cx = TX;
      const y = TY + RH * (r + 1);
      const fill = row[5] ? "#E2F0E0" : "#FFFFFF";
      row.forEach((val, c) => {
        const w = COL_W[c]!;
        const cell = typeof val === "boolean" ? String(val) : String(val);
        diag.shape(cell, { width: w, height: RH, style: new Style({ fill, stroke: INK, strokeWidth: 1.0, fontSize: 11 }) }).at(cx, y);
        cx += w;
      });
    });
    diag
      .text(
        "On a tier change: close the current row (set `valid_to` and\n" +
          "`is_current` = false), then insert the new row. Green = current.",
        { size: 11.5 },
      )
      .at(TX, TY + RH * (ROWS.length + 1) + 12, "top_left");
    diag
      .text(
        `As-of join: an order of C-1001 on ${ORDER_DATE} gets tier ${AS_OF[2]} (sk ${AS_OF[0]}),\n` +
          `because \`valid_from\` <= ${ORDER_DATE} < \`valid_to\`. Today's tier is ` +
          `${ROWS.find((r) => r[1] === "C-1001" && r[5])![2]}.`,
        { size: 11.5 },
      )
      .at(TX, TY + RH * (ROWS.length + 1) + 58, "top_left");
    diag.caption(
      "**Figure 11:** A data mesh (domain-owned products on a self-serve platform under federated " +
        "governance) and the SCD Type 2 history one product keeps. Illustrative data.",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
