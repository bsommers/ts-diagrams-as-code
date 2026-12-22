/** Example architecture: Procure-to-Pay (P2P) Sourcing Process (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Procure-to-Pay (P2P) Sourcing Process", { theme: "solarized_light" }, (diag) => {
    let requester!: Shape;
    let req_approval!: Shape;
    let po_dispatch!: Shape;
    let vendor!: Shape;
    let match_3way!: Shape;
    let ap_disburse!: Shape;
    const g_1 = diag.group("Requisition", () => {
      requester = diag.add(new Shape("requester", "Internal Department Lead", { icon: "user", dept: "Engineering" })) as Shape;
    });

    const g_2 = diag.group("Approval Gates", () => {
      req_approval = diag.add(new Shape("req_approval", "Manager Spend Approval", { icon: "decision", threshold: "Under $50k Budget" })) as Shape;
    });

    const g_3 = diag.group("Procurement", () => {
      po_dispatch = diag.add(new Shape("po_dispatch", "ERP Purchase Order (PO)", { icon: "document", system: "SAP S/4HANA" })) as Shape;
    });

    const g_4 = diag.group("Vendor Domain", () => {
      vendor = diag.add(new Shape("vendor", "Approved Enterprise Vendor", { icon: "user", terms: "Net 45" })) as Shape;
    });

    const g_5 = diag.group("Accounting", () => {
      match_3way = diag.add(new Shape("match_3way", "3-Way Match Verification", { icon: "shield", match: "PO vs Receipt vs Invoice" })) as Shape;
      ap_disburse = diag.add(new Shape("ap_disburse", "Accounts Payable Payment", { icon: "storage", method: "Automated ACH Transfer" })) as Shape;
      ap_disburse.below(match_3way, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Submit Requisition", { style: "solid" }).connect(requester, req_approval);
    diag.edge("Authorize Spend", { style: "solid" }).connect(req_approval, po_dispatch);
    diag.edge("Transmit PO", { style: "solid" }).connect(po_dispatch, vendor);
    diag.edge("Deliver Goods & Invoice", { style: "solid" }).connect(vendor, match_3way);
    diag.edge("Approve Payment", { style: "solid" }).connect(match_3way, ap_disburse);
  });
}

runIfMain(import.meta.url, diagram);
