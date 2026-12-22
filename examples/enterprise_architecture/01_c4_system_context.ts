/** Example: C4 System Context: Retail Internet Banking (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [230.0, 92.0];

export function diagram(): Diagram {
  return Diagram.run("C4 System Context: Retail Internet Banking", { theme: "pastel_light" }, (diag) => {
    const customer = diag
      .shape("**Personal Customer**\n[Person]\nHolds current and savings accounts", {
        width: W, height: H, icon: "user", id: "customer", metadata: { c4: "Person", scope: "External" },
      })
      .at(380, 40) as Shape;

    let banking!: Shape, mainframe!: Shape, staff!: Shape;
    diag.group("Big Bank plc: Enterprise Boundary", { padding: 30 }, () => {
      banking = diag
        .shape("**Internet Banking System**\n[Software System]\nView balances, make payments", {
          width: W, height: H, icon: "server", id: "banking", metadata: { c4: "Software System", owner: "Digital Channels" },
        })
        .at(380, 250) as Shape;
      mainframe = diag
        .shape("**Core Banking Mainframe**\n[Software System]\nAccounts, ledger, transactions", {
          width: W, height: H, icon: "database", id: "mainframe", metadata: { c4: "Software System", owner: "Core Platforms" },
        })
        .at(380, 440) as Shape;
      staff = diag
        .shape("**Customer Service Staff**\n[Person]\nAnswers customer queries", {
          width: W, height: H, icon: "user", id: "staff", metadata: { c4: "Person", scope: "Internal" },
        })
        .at(70, 440) as Shape;
    });

    const idp = diag
      .shape("**Open Banking Directory**\n[External System]\nThird-party provider registry", {
        width: W, height: H, icon: "key", id: "idp", metadata: { c4: "External System", provider: "OBIE" },
      })
      .at(860, 40) as Shape;
    const email = diag
      .shape("**E-mail Service**\n[External System]\nTransactional e-mail (SaaS)", {
        width: W, height: H, icon: "message", id: "email", metadata: { c4: "External System", provider: "SendGrid" },
      })
      .at(860, 250) as Shape;
    const credit = diag
      .shape("**Credit Bureau**\n[External System]\nCredit scores and checks", {
        width: W, height: H, icon: "analytics", id: "credit", metadata: { c4: "External System", provider: "Experian" },
      })
      .at(860, 440) as Shape;

    diag.edge("views accounts, pays [HTTPS]", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(customer, banking);
    diag.edge("reads / posts [XML over MQ]", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(banking, mainframe);
    diag.edge("sends statements [SMTP]").connect(banking.anchor("right", 0.5), email.anchor("left", 0.5));
    diag.edge("verifies TPPs [mTLS]", { style: "dashed" }).connect(banking.anchor("right", 0.2), idp.anchor("bottom", 0.3));
    diag.edge("uses [3270]").connect(staff, mainframe);
    diag.edge("checks credit [REST]").connect(mainframe, credit);
  });
}

runIfMain(import.meta.url, diagram);
