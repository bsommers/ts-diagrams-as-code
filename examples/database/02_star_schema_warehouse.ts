/**
 * Example architecture: Retail Sales Star Schema Data Warehouse (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [ROW, HEAD, W] = [18.0, 34.0, 250.0];
const DIM = new Style({ fontSize: 14 });
const FACT = new Style({ fontSize: 15, fill: "#FBEFD5", strokeWidth: 2.0 });
const LINE = { width: 1.4, head: "none", arrowHead: false };

type Col = [string, string, string];
// name -> (x, y, columns, style); columns are (name, type, key)
const TABLES: Record<string, [number, number, Col[], Style]> = {
  dim_date: [60, 60, [
    ["date_key", "int", "PK"], ["calendar_date", "date", ""], ["fiscal_week", "smallint", ""],
    ["fiscal_quarter", "char(6)", ""], ["is_holiday", "boolean", ""],
  ], DIM],
  dim_product: [820, 60, [
    ["product_key", "int", "PK"], ["sku", "varchar(32)", ""], ["brand", "varchar(60)", ""],
    ["category", "varchar(60)", ""], ["unit_cost", "numeric(10,2)", ""],
  ], DIM],
  fact_sales: [430, 210, [
    ["date_key", "int", "FK"], ["product_key", "int", "FK"], ["store_key", "int", "FK"],
    ["customer_key", "int", "FK"], ["promotion_key", "int", "FK"],
    ["quantity", "int", "M"], ["net_amount", "numeric(12,2)", "M"],
    ["discount_amount", "numeric(12,2)", "M"], ["gross_margin", "numeric(12,2)", "M"],
  ], FACT],
  dim_store: [60, 400, [
    ["store_key", "int", "PK"], ["store_code", "char(8)", ""], ["city", "varchar(80)", ""],
    ["region", "varchar(40)", ""], ["square_metres", "int", ""],
  ], DIM],
  dim_customer: [820, 400, [
    ["customer_key", "int", "PK"], ["customer_id", "bigint", "NK"], ["segment", "varchar(30)", ""],
    ["valid_from", "date", "SCD2"], ["valid_to", "date", "SCD2"],
  ], DIM],
  dim_promotion: [450, 520, [
    ["promotion_key", "int", "PK"], ["promo_code", "varchar(20)", ""],
    ["channel", "varchar(20)", ""], ["discount_pct", "numeric(5,2)", ""],
  ], DIM],
};

function height(table: string): number {
  return HEAD + ROW * TABLES[table]![2].length + 10;
}

function frac(table: string, column: string): number {
  const index = TABLES[table]![2].map((c) => c[0]).indexOf(column);
  return (HEAD + ROW * index + ROW / 2 + 4) / height(table);
}

export function diagram(): Diagram {
  return Diagram.run("Retail Sales Star Schema Data Warehouse", { theme: "solarized_light" }, (diag) => {
    const boxes: Record<string, Shape> = {};
    for (const [name, [x, y, columns, style]] of Object.entries(TABLES)) {
      const label = `**${name}**` + (name === "fact_sales" ? "\u2003*fact, grain = sales line*" : "");
      const box = diag
        .shape(label, {
          width: W + (name === "fact_sales" ? 40 : 0), height: height(name),
          labelPosition: "top", style, fitLabel: false, id: `tbl_${name}`,
        })
        .at(x, y);
      const text = { size: 12, lineHeight: ROW / 12 };
      const keys = columns.map(([, , k]) => (k === "PK" ? `**${k}**` : k ? `*${k}*` : " ")).join("\n");
      diag.text(keys, text).inside(box, "top_left", 10, HEAD);
      diag.text(columns.map(([c]) => c).join("\n"), text).inside(box, "top_left", 54, HEAD);
      diag.text(columns.map(([, t]) => t).join("\n"), { color: "#657B83", ...text }).inside(box, "top_left", 162, HEAD);
      boxes[name] = box;
    }
    const fact = boxes["fact_sales"]!;

    diag.connect(boxes["dim_date"]!.anchor("right", frac("dim_date", "date_key")), fact.anchor("left", frac("fact_sales", "date_key")), LINE);
    diag.connect(boxes["dim_store"]!.anchor("right", frac("dim_store", "store_key")), fact.anchor("left", frac("fact_sales", "store_key")), LINE);
    diag.connect(boxes["dim_product"]!.anchor("left", frac("dim_product", "product_key")), fact.anchor("right", frac("fact_sales", "product_key")), LINE);
    diag.connect(boxes["dim_customer"]!.anchor("left", frac("dim_customer", "customer_key")), fact.anchor("right", frac("fact_sales", "customer_key")), LINE);
    diag.connect(fact.anchor("bottom", 0.5), boxes["dim_promotion"]!.anchor("top", 0.5), LINE);

    diag
      .text(
        "**PK** surrogate key   *FK* foreign key   *M* additive measure\n" +
          "*NK* natural key   *SCD2* type-2 history columns",
        { size: 12, color: "#657B83", lineHeight: 1.4 },
      )
      .at(60, 560);
    diag
      .text(
        "Queries join the fact to the dimensions\n" +
          "they filter or group by, then aggregate\n" +
          "the measures: **SUM(net_amount)** by\n" +
          "region and fiscal quarter.",
        { size: 12, color: "#657B83", lineHeight: 1.4 },
      )
      .at(820, 560);
  });
}

runIfMain(import.meta.url, diagram);
