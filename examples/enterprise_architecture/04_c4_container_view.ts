/** Example: C4 Container View: Internet Banking System (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import type { DiagramShapeOptions } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [210.0, 84.0];
const [C1, C2, C3] = [400.0, 700.0, 1000.0];
const [EXT_L, EXT_R] = [60.0, 1320.0];
const [Y_USER, Y_CLIENT, Y_GW, Y_SVC, Y_DATA] = [40.0, 220.0, 380.0, 540.0, 710.0];

function box(diag: Diagram, title: string, tech: string, desc: string, x: number, y: number, opts: DiagramShapeOptions = {}): Shape {
  return diag.shape(`**${title}**\n[${tech}]\n${desc}`, { width: W, height: H, metadata: { c4: tech }, ...opts }).at(x, y) as Shape;
}

export function diagram(): Diagram {
  return Diagram.run("C4 Container View: Internet Banking System", { theme: "nord" }, (diag) => {
    // Wide enough that its two lines drop straight onto the client apps.
    const cx = (C2 + C3 + W) / 2 - 200.0;
    const customer = diag
      .shape("**Personal Customer**\n[Person]\nUses web and mobile banking", {
        width: 400.0, height: H, icon: "user", metadata: { c4: "Person" },
      })
      .at(cx, Y_USER) as Shape;

    let spa!: Shape, mobile!: Shape, gateway!: Shape, accounts!: Shape, payments!: Shape, bus!: Shape;
    let accountsDb!: Shape, paymentsDb!: Shape, notifier!: Shape;
    diag.group("Internet Banking System [Software System]", { padding: 32 }, () => {
      spa = box(diag, "Single-Page App", "Container: React", "Banking UI in browser", C2, Y_CLIENT, { icon: "laptop" });
      mobile = box(diag, "Mobile App", "Container: Swift / Kotlin", "Banking on the phone", C3, Y_CLIENT, { icon: "mobile" });
      gateway = box(diag, "API Gateway", "Container: Kong", "Auth, quotas, routing", C2, Y_GW, { icon: "api_gateway" });
      accounts = box(diag, "Accounts Service", "Container: Java / Spring", "Balances, statements", C1, Y_SVC, { icon: "container" });
      payments = box(diag, "Payments Service", "Container: Go", "Transfers, standing orders", C2, Y_SVC, { icon: "container" });
      bus = box(diag, "Event Bus", "Container: Kafka", "Domain events", C3, Y_SVC, { icon: "queue" });
      accountsDb = diag
        .shape("**Accounts Cache**\n[PostgreSQL]", { width: W, height: H, kind: "cylinder", metadata: { c4: "Container: Database" } })
        .at(C1, Y_DATA) as Shape;
      paymentsDb = diag
        .shape("**Payments Ledger**\n[PostgreSQL]", { width: W, height: H, kind: "cylinder", metadata: { c4: "Container: Database" } })
        .at(C2, Y_DATA) as Shape;
      notifier = box(diag, "Notification Worker", "Container: Node.js", "Builds e-mails", C3, Y_DATA, { icon: "serverless" });
    });

    const mainframe = box(diag, "Core Banking", "External: Mainframe", "System of record", EXT_L, Y_SVC, { icon: "database" });
    const fraud = box(diag, "Fraud Scoring", "External: SaaS", "Real-time risk score", EXT_R, Y_SVC, { icon: "shield_check" });
    const email = box(diag, "E-mail Service", "External: SaaS", "Sends e-mail", EXT_R, Y_DATA, { icon: "message" });

    const ns = { sourcePort: Port.SOUTH, targetPort: Port.NORTH };
    diag.edge("HTTPS").connect(customer.anchor("bottom", (C2 + W / 2 - cx) / 400.0), spa.anchor("top", 0.5));
    diag.edge("HTTPS").connect(customer.anchor("bottom", (C3 + W / 2 - cx) / 400.0), mobile.anchor("top", 0.5));
    diag.edge("JSON / HTTPS", ns).connect(spa, gateway);
    diag.edge("JSON / HTTPS").connect(mobile.anchor("bottom", 0.5), gateway.anchor("right", 0.5));
    diag.edge("REST").connect(gateway.anchor("left", 0.5), accounts.anchor("top", 0.5));
    diag.edge("REST", ns).connect(gateway, payments);
    diag.edge("reads / writes", ns).connect(accounts, accountsDb);
    diag.edge("reads / writes", ns).connect(payments, paymentsDb);
    diag.edge("MQ").connect(accounts, mainframe);
    diag.edge("publishes").connect(payments, bus);
    diag.edge("payment events").connect(bus, fraud);
    diag.edge("subscribes", ns).connect(bus, notifier);
    diag.edge("SMTP").connect(notifier, email);
  });
}

runIfMain(import.meta.url, diagram);
