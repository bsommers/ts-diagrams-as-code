/** Example architecture: Global Supply Chain RFQ & Sourcing (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Global Supply Chain RFQ & Sourcing", { theme: "blueprint" }, (diag) => {
    let demand_plan!: Shape;
    let rfq_portal!: Shape;
    let bid_eval!: Shape;
    let freight!: Shape;
    let customs!: Shape;
    let dc_intake!: Shape;
    const g_1 = diag.group("Supply Planning", () => {
      demand_plan = diag.add(new Shape("demand_plan", "Material Demand Forecast", { icon: "analytics", horizon: "Quarterly Plan" })) as Shape;
    });

    const g_2 = diag.group("Procurement", () => {
      rfq_portal = diag.add(new Shape("rfq_portal", "Global Supplier RFQ Portal", { icon: "document", suppliers: "Global Tier 1 Vendors" })) as Shape;
      bid_eval = diag.add(new Shape("bid_eval", "Multi-Criteria Bid Scoring", { icon: "decision", criteria: "Price, Quality, Lead Time" })) as Shape;
      bid_eval.below(rfq_portal, { margin: 30 });
    });

    const g_3 = diag.group("Logistics Operations", () => {
      freight = diag.add(new Shape("freight", "Ocean & Air Freight Booking", { icon: "router", incoterms: "FOB Port of Origin" })) as Shape;
      customs = diag.add(new Shape("customs", "Customs Broker Clearance", { icon: "shield", tariff: "Harmonized Code Verified" })) as Shape;
      customs.below(freight, { margin: 30 });
    });

    const g_4 = diag.group("Warehouse Fulfillment", () => {
      dc_intake = diag.add(new Shape("dc_intake", "Central Distribution Center", { icon: "storage_array", pallet: "Automated AS/RS Intake" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Trigger Requisition", { style: "solid" }).connect(demand_plan, rfq_portal);
    diag.edge("Compile Bids", { style: "solid" }).connect(rfq_portal, bid_eval);
    diag.edge("Award Contract & Ship", { style: "solid" }).connect(bid_eval, freight);
    diag.edge("Present Bill of Lading", { style: "solid" }).connect(freight, customs);
    diag.edge("Release Cargo to Racks", { style: "solid" }).connect(customs, dc_intake);
  });
}

runIfMain(import.meta.url, diagram);
