/** Example: Multi-Business-Unit Cloud Landing Zone and Operating Model (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [210.0, 70.0];
const C = [60.0, 390.0, 720.0, 1050.0, 1380.0];
const R = [120.0, 295.0, 425.0, 650.0];

function block(diag: Diagram, label: string, col: number, row: number, icon: string, meta: Record<string, string>): Shape {
  return diag.shape(label, { width: W, height: H, icon, metadata: meta }).at(C[col]!, R[row]!) as Shape;
}

export function diagram(): Diagram {
  return Diagram.run("Multi-Business-Unit Cloud Landing Zone and Operating Model", { theme: "cyber_slate" }, (diag) => {
    let ccoe!: Shape, platform!: Shape;
    diag.group("Operating Model", () => {
      ccoe = block(diag, "**Cloud Centre of Excellence**\npolicy and standards", 0, 0, "user", { team: "CCoE" });
      platform = block(diag, "**Platform Engineering**\nlanding zone as code", 0, 1, "terminal", { team: "Platform" });
    });

    let tower!: Shape, vending!: Shape, finops!: Shape;
    diag.group("Management Account", () => {
      tower = block(diag, "**Control Tower**\npreventive guardrails", 1, 0, "shield_check", { service: "AWS Control Tower" });
      vending = block(diag, "**Account Vending**\nAFT pipeline", 1, 1, "workflow", { service: "Account Factory for Terraform" });
      finops = block(diag, "**FinOps & Budgets**\nshowback per BU", 1, 2, "analytics", { service: "Cost Explorer + CUR" });
    });

    let logs!: Shape, audit!: Shape;
    diag.group("Security OU", () => {
      logs = block(diag, "**Log Archive**\nimmutable, 7 years", 2, 0, "storage", { account: "log-archive" });
      audit = block(diag, "**Security Tooling**\nGuardDuty, Security Hub", 3, 0, "siem", { account: "audit" });
    });

    let retail!: Shape, nonprod!: Shape, data!: Shape;
    diag.group("Workloads OU: Retail and Wholesale BUs", () => {
      retail = block(diag, "**Retail BU: Prod**\n14 accounts", 2, 1, "vpc", { bu: "Retail", env: "prod" });
      block(diag, "**Wholesale BU: Prod**\n6 accounts (acquired)", 3, 1, "vpc", { bu: "Wholesale", env: "prod" });
      nonprod = block(diag, "**Retail BU: Non-prod**\n22 accounts", 2, 2, "vpc", { bu: "Retail", env: "non-prod" });
      data = block(diag, "**Shared Data Platform**\nlakehouse accounts", 3, 2, "storage", { bu: "Group Data", env: "prod" });
    });

    let hub!: Shape;
    diag.group("Infrastructure OU", () => {
      hub = block(diag, "**Network Hub**\nTransit Gateway, egress", 2, 3, "router", { account: "network" });
      block(diag, "**Shared Services**\nDNS, directory, CI runners", 3, 3, "dns", { account: "shared-services" });
    });

    let okta!: Shape, entra!: Shape, sso!: Shape;
    diag.group("Identity Federation", () => {
      okta = block(diag, "**Okta (Wholesale BU)**\nacquired directory", 4, 0, "key", { idp: "Okta" });
      entra = block(diag, "**Microsoft Entra ID**\ncorporate directory", 4, 1, "key", { idp: "Entra ID" });
      sso = block(diag, "**IAM Identity Center**\npermission sets", 4, 2, "lock", { service: "AWS IAM Identity Center" });
    });

    let dc!: Shape;
    diag.group("On-Premises", () => {
      dc = block(diag, "**Corporate Data Centre**\nSAP, mainframe", 0, 3, "server_rack", { site: "Dallas DC1" });
    });

    diag.edge("guardrails").connect(ccoe, tower);
    diag.edge("standards", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(ccoe, platform);
    diag.edge("Terraform").connect(platform, vending);
    diag.edge("org trail").connect(tower, logs);
    diag.edge("findings").connect(logs, audit);
    diag.edge("vends accounts").connect(vending, retail);
    diag.edge("cost & usage").connect(nonprod, finops);
    diag.edge("Direct Connect 10G").connect(dc, hub);
    // Right of centre, clear of the Infrastructure OU title.
    diag.edge("TGW attachments").connect(hub.anchor("top", 0.75), nonprod.anchor("bottom", 0.75));
    diag.edge("federation", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(okta, entra);
    diag.edge("SAML + SCIM", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(entra, sso);
    diag.edge("permission sets").connect(sso, data);
  });
}

runIfMain(import.meta.url, diagram);
