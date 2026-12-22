/**
 * Column-level lineage from raw tables to a revenue mart (DATA ENGINEERING domain).
 * Table-level lineage says that fct_daily_revenue depends on raw.orders. Column
 * lineage says which columns feed which: amount_cents is divided by 100 and
 * summed into revenue_usd, order_id is counted, ts is truncated to a date, and
 * customers.country_code reaches the mart only through a join on customer_id.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const COL = new Style({ fill: "#FFFFFF", fontSize: 11 });
const KEY = new Style({ fill: "#FBEFCB", fontSize: 11 });
const OUT = new Style({ fill: "#D5EFD9", fontSize: 11 });
const TABLE = new Style({ fill: "#F1F3F8" });
const [CW, CH, PITCH] = [220.0, 30.0, 42.0];
const XS = [50.0, 430.0, 810.0] as const;
const LINE = { routing: "direct", width: 1.3 };

function table(diag: Diagram, name: string, x: number, y: number, cols: Array<[string, Style]>): Record<string, Shape> {
  const out: Record<string, Shape> = {};
  diag.group(name, { padding: 14, headerHeight: 30, style: TABLE }, () => {
    cols.forEach(([label, style], i) => {
      out[label.split("\n")[0]!.split(" ")[0]!] = diag.shape(label, { width: CW, height: CH, style, fitLabel: false }).at(x, y + i * PITCH);
    });
  });
  return out;
}

export function diagram(): Diagram {
  return Diagram.run("Column-Level Lineage", { theme: "paper" }, (diag) => {
    const rawO = table(diag, "raw.orders", XS[0], 110, [["order_id", COL], ["customer_id", KEY], ["amount_cents", COL], ["ts", COL]]);
    const rawC = table(diag, "raw.customers", XS[0], 330, [["id", KEY], ["country_code", COL]]);
    const stgO = table(diag, "stg_orders", XS[1], 110, [
      ["order_id", COL], ["customer_id", KEY], ["amount_usd = amount_cents / 100", COL], ["ordered_at = cast(ts)", COL],
    ]);
    const stgC = table(diag, "stg_customers", XS[1], 330, [["customer_id = id", KEY], ["country = upper(country_code)", COL]]);
    const fct = table(diag, "fct_daily_revenue", XS[2], 110, [
      ["order_count = count(order_id)", OUT], ["country (via join)", OUT],
      ["revenue_usd = sum(amount_usd)", OUT], ["order_date = date(ordered_at)", OUT],
    ]);
    const r = [rawO["order_id"]!, rawO["customer_id"]!, rawO["amount_cents"]!, rawO["ts"]!];
    const s = [stgO["order_id"]!, stgO["customer_id"]!, stgO["amount_usd"]!, stgO["ordered_at"]!];
    r.forEach((a, i) => {
      diag.connect(a.anchor("right", 0.5), s[i]!.anchor("left", 0.5), LINE);
    });
    diag.connect(rawC["id"]!.anchor("right", 0.5), stgC["customer_id"]!.anchor("left", 0.5), LINE);
    diag.connect(rawC["country_code"]!.anchor("right", 0.5), stgC["country"]!.anchor("left", 0.5), LINE);
    const f = [fct["order_count"]!, fct["country"]!, fct["revenue_usd"]!, fct["order_date"]!];
    diag.connect(stgO["order_id"]!.anchor("right", 0.5), f[0]!.anchor("left", 0.5), LINE);
    diag.connect(stgC["country"]!.anchor("right", 0.5), f[1]!.anchor("left", 0.5), LINE);
    diag.connect(stgO["amount_usd"]!.anchor("right", 0.5), f[2]!.anchor("left", 0.5), LINE);
    diag.connect(stgO["ordered_at"]!.anchor("right", 0.5), f[3]!.anchor("left", 0.5), LINE);
    diag
      .text(
        "Amber columns are the join key (customer_id = id). The join does not copy customer_id into the mart,\n" +
          "but it decides which country each order gets, so it is lineage for country (a filter/join dependency).\n" +
          "A change to raw.orders.amount_cents therefore reaches only revenue_usd, not order_count or country.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(50, 460);
  });
}

runIfMain(import.meta.url, diagram);
