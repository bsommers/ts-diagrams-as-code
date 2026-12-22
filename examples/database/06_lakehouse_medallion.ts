/**
 * Example architecture: Lakehouse Medallion Architecture, Bronze to Gold (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const TABLE = { kind: "cylinder", width: 180, height: 78 };
const BOX = { width: 160, height: 78 };
const ROW_GAP = 40;

export function diagram(): Diagram {
  return Diagram.run("Lakehouse Medallion Architecture, Bronze to Gold", { theme: "emerald" }, (diag) => {
    const add = (id: string, label: string, options: Record<string, unknown>): Shape => {
      const s = new Shape(id, label, options);
      diag.add(s);
      return s;
    };

    const cSrc = diag.group("Sources");
    const gSrc = cSrc.enter();
    const iot = add("iot", "Device Events", { icon: "sensor", ...BOX, rate: "40k msg/s" });
    const oltp = add("oltp", "OLTP CDC Feed", { icon: "database", ...BOX, via: "Debezium" });
    const saas = add("saas", "CRM SaaS API", { icon: "cloud", ...BOX, cadence: "hourly" });
    cSrc.exit();

    const cIng = diag.group("Ingestion");
    const gIng = cIng.enter();
    const stream = add("stream", "Streaming Ingest", { icon: "queue", ...BOX, trigger: "continuous" });
    const cdc = add("cdc", "CDC Ingest", { icon: "queue", ...BOX, trigger: "continuous" });
    const batch = add("batch", "Batch Loader", { icon: "workflow", ...BOX, trigger: "hourly" });
    cIng.exit();

    const cBronze = diag.group("Bronze  (raw, append-only)");
    const gBronze = cBronze.enter();
    const bEvents = add("b_events", "bronze.events_raw", { ...TABLE, format: "Delta" });
    const bOrders = add("b_orders", "bronze.orders_cdc", { ...TABLE, format: "Delta" });
    const bCrm = add("b_crm", "bronze.crm_accounts", { ...TABLE, format: "JSON in Delta" });
    cBronze.exit();

    const cSilver = diag.group("Silver  (cleaned, conformed)");
    const gSilver = cSilver.enter();
    const sEvents = add("s_events", "silver.sessions", { ...TABLE, dedup: "event_id" });
    const sOrders = add("s_orders", "silver.orders", { ...TABLE, merge: "MERGE on order_id" });
    const sCustomers = add("s_customers", "silver.customers", { ...TABLE, scd: "type 2" });
    cSilver.exit();

    const cGold = diag.group("Gold  (business aggregates)");
    const gGold = cGold.enter();
    const gFunnel = add("g_funnel", "gold.conversion_daily", { ...TABLE, grain: "day x channel" });
    const gRevenue = add("g_revenue", "gold.revenue_mart", { ...TABLE, grain: "order line" });
    cGold.exit();

    const cUse = diag.group("Consumers");
    const gUse = cUse.enter();
    const bi = add("bi", "BI Dashboards", { icon: "dashboard", ...BOX, tool: "SQL warehouse" });
    const ml = add("ml", "ML Feature Store", { icon: "brain", ...BOX, refresh: "daily" });
    const retl = add("retl", "Reverse ETL to CRM", { icon: "api_gateway", ...BOX, sync: "15 min" });
    cUse.exit();

    // Three lanes, one per source; every column shares the same rows.
    const lanes: (Shape | null)[][] = [
      [iot, stream, bEvents, sEvents, gFunnel, bi],
      [oltp, cdc, bOrders, sOrders, gRevenue, ml],
      [saas, batch, bCrm, sCustomers, null, retl],
    ];
    for (let li = 0; li + 1 < lanes.length; li++) {
      const [upper, lower] = [lanes[li]!, lanes[li + 1]!];
      for (let k = 0; k < upper.length; k++) {
        const [a, b] = [upper[k]!, lower[k]!];
        if (a !== null && b !== null) b.below(a, { margin: ROW_GAP });
      }
    }
    gRevenue.below(gFunnel, { margin: ROW_GAP });

    const cGov = diag.group("Governance and Operations");
    const gGov = cGov.enter();
    const catalog = add("catalog", "Unified Catalog + Lineage", { icon: "shield", width: 200, scope: "all layers" });
    const quality = add("quality", "Data Quality Expectations", { icon: "shield_check", width: 200, on_fail: "quarantine row" });
    const orch = add("orch", "Job Orchestrator", { icon: "workflow", width: 200, sla: "gold by 06:00" });
    quality.rightOf(catalog, { margin: 60 });
    orch.rightOf(quality, { margin: 60 });
    cGov.exit();

    gSrc.at(60.0, 80.0);
    gIng.at(330.0, 80.0);
    gBronze.at(600.0, 80.0);
    gSilver.at(900.0, 80.0);
    gGold.at(1200.0, 80.0);
    gUse.at(1500.0, 80.0);
    gGov.at(630.0, 520.0);

    diag.connect(iot, stream);
    diag.connect(oltp, cdc);
    diag.connect(saas, batch);
    diag.connect(stream, bEvents, { label: "append" });
    diag.connect(cdc, bOrders, { label: "append" });
    diag.connect(batch, bCrm, { label: "COPY INTO" });
    diag.connect(bEvents, sEvents, { label: "dedup" });
    diag.connect(bOrders, sOrders, { label: "MERGE" });
    diag.connect(bCrm, sCustomers, { label: "SCD2" });
    diag.connect(sEvents, gFunnel, { label: "aggregate" });
    diag.connect(sOrders, gRevenue, { label: "aggregate" });
    diag.connect(sCustomers.anchor("right", 0.5), gRevenue.anchor("bottom", 0.5), { label: "join" });
    diag.connect(gFunnel, bi);
    diag.connect(gRevenue, ml);
    diag.connect(gRevenue.anchor("right", 0.75), retl.anchor("left", 0.5));
    diag.connect(quality.anchor("top", 0.5), sCustomers.anchor("bottom", 0.5), { label: "expectations", style: "dotted" });
    void [catalog, orch];
  });
}

runIfMain(import.meta.url, diagram);
