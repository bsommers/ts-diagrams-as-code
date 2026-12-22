/**
 * dbt model lineage DAG across staging, intermediate and mart layers (DATA ENGINEERING domain).
 * Sources are declared in YAML and read through source(); staging models
 * rename and cast one source table each; intermediate models join and reshape;
 * marts are the wide, business-named tables that BI and reverse-ETL read.
 * ref() calls are what dbt turns into this directed acyclic graph, so the
 * build order and the blast radius of a change both fall out of it.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const SRC = new Style({ fill: "#E8E8EE" });
const STG = new Style({ fill: "#DCEBFA" });
const INT = new Style({ fill: "#FBEFCB" });
const MART = new Style({ fill: "#D5EFD9" });
const EXPO = new Style({ fill: "#F6D9DD" });

export function diagram(): Diagram {
  return Diagram.run("dbt Model Lineage DAG", { theme: "paper", layout: "auto", direction: "LR", rankGap: 70, nodeGap: 26 }, (diag) => {
    const sOrders = diag.shape("raw.orders", { width: 150, height: 46, kind: "cylinder", style: SRC });
    const sCust = diag.shape("raw.customers", { width: 150, height: 46, kind: "cylinder", style: SRC });
    const sPay = diag.shape("raw.payments", { width: 150, height: 46, kind: "cylinder", style: SRC });
    const sSes = diag.shape("raw.web_sessions", { width: 150, height: 46, kind: "cylinder", style: SRC });
    const stgOrders = diag.shape("stg_orders", { width: 150, height: 46, style: STG });
    const stgCust = diag.shape("stg_customers", { width: 150, height: 46, style: STG });
    const stgPay = diag.shape("stg_payments", { width: 150, height: 46, style: STG });
    const stgSes = diag.shape("stg_sessions", { width: 150, height: 46, style: STG });
    const intPay = diag.shape("int_order_payments", { width: 170, height: 46, style: INT });
    const intSes = diag.shape("int_customer_sessions", { width: 170, height: 46, style: INT });
    const fct = diag.shape("fct_orders", { width: 150, height: 46, style: MART });
    const dim = diag.shape("dim_customers", { width: 150, height: 46, style: MART });
    const mrr = diag.shape("fct_daily_revenue", { width: 160, height: 46, style: MART });
    const dash = diag.shape("Revenue dashboard", { width: 160, height: 46, icon: "dashboard", style: EXPO });
    const ml = diag.shape("Churn model features", { width: 160, height: 46, icon: "model", style: EXPO });
    diag.connect(sOrders, stgOrders);
    diag.connect(sCust, stgCust);
    diag.connect(sPay, stgPay);
    diag.connect(sSes, stgSes);
    diag.connect(stgOrders, intPay);
    diag.connect(stgPay, intPay);
    diag.connect(stgSes, intSes);
    diag.connect(stgCust, intSes);
    diag.connect(intPay, fct);
    diag.connect(stgCust, dim);
    diag.connect(intSes, dim);
    diag.connect(fct, mrr);
    diag.connect(mrr, dash);
    diag.connect(dim, ml);
    diag.connect(fct, ml);
    diag.caption(
      "**Legend:** grey = sources, blue = staging (view), amber = intermediate (ephemeral/view), " +
        "green = marts (table/incremental), red = exposures.\n" +
        "dbt build --select +fct_orders+ runs every upstream and downstream node of one model.",
      { smallCaps: false },
    );
  });
}

runIfMain(import.meta.url, diagram);
