/** Example: Enterprise Integration Architecture: API, Event and ESB Patterns (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [200.0, 72.0];
const COL = [60.0, 390.0, 720.0, 1050.0];
const ROW = [100.0, 230.0, 360.0, 490.0, 620.0];

function node(diag: Diagram, label: string, col: number, row: number, icon: string, meta: Record<string, string>): Shape {
  return diag.shape(label, { width: W, height: H, icon, metadata: meta }).at(COL[col]!, ROW[row]!) as Shape;
}

export function diagram(): Diagram {
  return Diagram.run("Enterprise Integration Architecture: API, Event and ESB Patterns", { theme: "blueprint" }, (diag) => {
    let web!: Shape, partner!: Shape, edi!: Shape;
    diag.group("Consumers & Partners", () => {
      web = node(diag, "**Web & Mobile Apps**", 0, 1, "mobile", { pattern: "API consumer" });
      partner = node(diag, "**Partner APIs**\nmarketplaces, brokers", 0, 2, "cloud", { pattern: "API consumer" });
      edi = node(diag, "**EDI Trading Partners**\nX12 / EDIFACT", 0, 4, "document", { pattern: "File exchange" });
    });

    let oauth!: Shape, gateway!: Shape, mft!: Shape;
    diag.group("API Management", () => {
      oauth = node(diag, "**Authorisation Server**\nOAuth 2.0 / OIDC", 1, 0, "key", { product: "Okta" });
      gateway = node(diag, "**API Gateway**\nrate limits, keys", 1, 1, "api_gateway", { product: "Apigee X" });
      mft = node(diag, "**Managed File Transfer**\nSFTP / AS2", 1, 4, "storage", { product: "GoAnywhere" });
    });

    let ipaas!: Shape, kafka!: Shape, esb!: Shape;
    diag.group("Integration Platform", () => {
      ipaas = node(diag, "**iPaaS**\nprocess & system APIs", 2, 1, "workflow", { product: "MuleSoft Anypoint" });
      kafka = node(diag, "**Event Streaming**\ndomain topics", 2, 2, "queue", { product: "Confluent Cloud" });
      esb = node(diag, "**Legacy ESB**\ncontainment only", 2, 4, "broker", { product: "IBM App Connect", lifecycle: "Tolerate" });
    });

    let crm!: Shape, erp!: Shape, lake!: Shape, mainframe!: Shape;
    diag.group("Systems of Record", () => {
      crm = node(diag, "**Salesforce CRM**", 3, 1, "cloud", { domain: "Customer" });
      erp = node(diag, "**SAP S/4HANA**", 3, 2, "server", { domain: "Finance & Supply" });
      lake = node(diag, "**Enterprise Data Lake**", 3, 3, "storage", { domain: "Analytics" });
      mainframe = node(diag, "**z/OS Mainframe**\nCICS policy admin", 3, 4, "database", { domain: "Policy" });
    });

    diag.edge("REST / HTTPS").connect(web, gateway);
    diag.edge("REST + mTLS").connect(partner.anchor("right", 0.5), gateway.anchor("bottom", 0.3));
    diag.edge("token check", { sourcePort: Port.NORTH, targetPort: Port.SOUTH }).connect(gateway, oauth);
    diag.edge("routes").connect(gateway, ipaas);
    diag.edge("Bulk API").connect(ipaas, crm);
    diag.edge("publish", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(ipaas, kafka);
    diag.edge("CDC events").connect(erp, kafka);
    diag.edge("sink connector").connect(kafka.anchor("bottom", 0.7), lake.anchor("left", 0.5));
    diag.edge("AS2 / SFTP").connect(edi, mft);
    diag.edge("file events").connect(mft, esb);
    diag.edge("IBM MQ").connect(esb, mainframe);
  });
}

runIfMain(import.meta.url, diagram);
