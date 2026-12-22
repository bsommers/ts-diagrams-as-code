/** Example architecture: Order-to-Cash (O2C) Business Process (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Order-to-Cash (O2C) Business Process", { theme: "monochrome" }, (diag) => {
    let customer!: Shape;
    let order_entry!: Shape;
    let credit_check!: Shape;
    let invoice!: Shape;
    let warehouse!: Shape;
    let shipping!: Shape;
    const g_1 = diag.group("Customer Realm", () => {
      customer = diag.add(new Shape("customer", "Purchasing Customer", { icon: "user", channel: "B2B Ecommerce" })) as Shape;
    });

    const g_2 = diag.group("Sales Processing", () => {
      order_entry = diag.add(new Shape("order_entry", "Order Intake & Validation", { icon: "document", validation: "SKU Availability" })) as Shape;
    });

    const g_3 = diag.group("Finance & Risk", () => {
      credit_check = diag.add(new Shape("credit_check", "Credit Limit Approval", { icon: "decision", rule: "Automated Scorecard" })) as Shape;
      invoice = diag.add(new Shape("invoice", "ERP Accounts Receivable", { icon: "document", terms: "Net 30 Invoicing" })) as Shape;
      invoice.below(credit_check, { margin: 30 });
    });

    const g_4 = diag.group("Fulfillment", () => {
      warehouse = diag.add(new Shape("warehouse", "Warehouse Pick & Pack", { icon: "workflow", wms: "Robotic Automated Storage" })) as Shape;
      shipping = diag.add(new Shape("shipping", "Freight Logistics Carrier", { icon: "router", tracking: "EDI 214 Carrier Status" })) as Shape;
      shipping.below(warehouse, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Submit Purchase Order", { style: "solid" }).connect(customer, order_entry);
    diag.edge("Credit Request", { style: "solid" }).connect(order_entry, credit_check);
    diag.edge("Release Order", { style: "solid" }).connect(credit_check, warehouse);
    diag.edge("Dispatch Cargo", { style: "solid" }).connect(warehouse, shipping);
    diag.edge("Proof of Delivery", { style: "solid" }).connect(shipping, invoice);
    diag.edge("Send Invoice", { style: "dashed" }).connect(invoice, customer);
  });
}

runIfMain(import.meta.url, diagram);
