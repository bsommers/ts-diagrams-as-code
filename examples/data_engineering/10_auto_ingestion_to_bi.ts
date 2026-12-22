/** Auto-laid-out ingestion to BI path (DATA ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Ingestion to BI", { theme: "pastel_light", layout: "auto", direction: "LR" }, (diag) => {
    const saas = diag.shape("SaaS API", { icon: "cloud" });
    const oltp = diag.shape("Orders DB", { kind: "cylinder" });
    const files = diag.shape("Partner SFTP drop", { icon: "document" });
    const fivetran = diag.shape("Managed Connector", { icon: "workflow" });
    const cdc = diag.shape("CDC Connector", { icon: "workflow" });
    const batch = diag.shape("Batch Loader", { icon: "workflow" });
    const raw = diag.shape("Raw Zone (object store)", { icon: "storage" });
    const wh = diag.shape("Warehouse", { kind: "cylinder" });
    const dbt = diag.shape("dbt Transformations", { icon: "workflow" });
    const marts = diag.shape("Marts", { kind: "cylinder" });
    const sem = diag.shape("Semantic Layer", { icon: "analytics" });
    const bi = diag.shape("BI Dashboards", { icon: "dashboard" });
    const notebook = diag.shape("Analyst Notebooks", { icon: "laptop" });
    diag.connect(saas, fivetran, { label: "REST" });
    diag.connect(oltp, cdc, { label: "log stream" });
    diag.connect(files, batch, { label: "CSV" });
    diag.connect(fivetran, raw);
    diag.connect(cdc, raw);
    diag.connect(batch, raw);
    diag.connect(raw, wh, { label: "COPY INTO" });
    diag.connect(wh, dbt);
    diag.connect(dbt, marts, { label: "models" });
    diag.connect(marts, sem);
    diag.connect(sem, bi);
    diag.connect(marts, notebook, { label: "SQL" });
  });
}

runIfMain(import.meta.url, diagram);
