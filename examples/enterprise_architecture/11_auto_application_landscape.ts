/** Example architecture: Auto-Laid-Out Retail Application Landscape (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Retail Application Landscape", { theme: "dracula", layout: "auto" }, (diag) => {
    const web_shop = diag.shape("Web Shop", { icon: "laptop" });
    const store_pos = diag.shape("Store POS", { icon: "terminal" });
    const api_gateway = diag.shape("API Gateway", { icon: "api_gateway" });
    const order_mgmt = diag.shape("Order Management", { icon: "workflow" });
    const crm = diag.shape("CRM", { icon: "user" });
    const erp = diag.shape("ERP", { icon: "server" });
    const warehouse = diag.shape("Warehouse Mgmt", { icon: "storage" });
    const data_platform = diag.shape("Data Platform", { icon: "database" });

    diag.edge("orders").connect(web_shop, api_gateway);
    diag.edge("sales").connect(store_pos, api_gateway);
    diag.edge().connect(api_gateway, order_mgmt);
    diag.edge("loyalty").connect(api_gateway, crm);
    diag.edge("invoices").connect(order_mgmt, erp);
    diag.edge("picks").connect(order_mgmt, warehouse);
    diag.edge().connect(erp, data_platform);
    diag.edge("stock").connect(warehouse, data_platform);
  });
}

runIfMain(import.meta.url, diagram);
