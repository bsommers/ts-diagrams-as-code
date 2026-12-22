/** Example architecture: Auto-Laid-Out Order to Cash (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Order to Cash", { theme: "pastel_light", layout: "auto" }, (diag) => {
    const order_received = diag.shape("Order Received");
    const credit_check = diag.shape("Credit Check", { kind: "diamond" });
    const fulfil_order = diag.shape("Fulfil Order");
    const invoice = diag.shape("Invoice");
    const payment_received = diag.shape("Payment Received");
    const collections = diag.shape("Collections");

    diag.edge().connect(order_received, credit_check);
    diag.edge("approved").connect(credit_check, fulfil_order);
    diag.edge("rejected").connect(credit_check, collections);
    diag.edge().connect(fulfil_order, invoice);
    diag.edge().connect(invoice, payment_received);
    diag.edge("overdue").connect(invoice, collections);
  });
}

runIfMain(import.meta.url, diagram);
