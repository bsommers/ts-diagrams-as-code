/** Example: Enterprise Data Governance and Master Data Management (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [200.0, 70.0];
const [A, B, C, D] = [60.0, 390.0, 700.0, 1030.0];

export function diagram(): Diagram {
  return Diagram.run("Enterprise Data Governance and Master Data Management", { theme: "emerald" }, (diag) => {
    let cdo!: Shape, council!: Shape, stewards!: Shape;
    diag.group("Governance Organisation", () => {
      cdo = diag
        .shape("**Chief Data Officer**\naccountable executive", { width: W, height: H, icon: "user", metadata: { raci: "Accountable" } })
        .at(A, 90) as Shape;
      council = diag
        .shape("**Data Governance Council**\nmonthly, cross-BU", { width: W, height: H, icon: "user", metadata: { raci: "Decides" } })
        .at(B, 90) as Shape;
      stewards = diag
        .shape("**Domain Data Stewards**\ncustomer, product, supplier", { width: W, height: H, icon: "user", metadata: { raci: "Responsible" } })
        .at(C, 90) as Shape;
    });

    let sources!: Shape[];
    diag.group("Source Systems", () => {
      const rows: [string, string, string, number][] = [
        ["Salesforce CRM", "cloud", "Customer", 270],
        ["SAP S/4HANA", "server", "Product, Supplier", 370],
        ["E-commerce Platform", "laptop", "Customer", 470],
        ["Supplier Portal", "document", "Supplier", 570],
      ];
      sources = rows.map(
        ([name, icon, domain, y]) =>
          diag.shape(`**${name}**`, { width: W, height: 64.0, icon, metadata: { domain } }).at(A, y) as Shape,
      );
    });

    let rules!: Shape, match!: Shape, golden!: Shape, workbench!: Shape;
    diag.group("MDM Hub (Informatica)", () => {
      rules = diag
        .shape("**Data Quality Rules**\n312 active rules", { width: W, height: H, icon: "shield_check", metadata: { component: "DQ engine" } })
        .at(C, 270) as Shape;
      match = diag
        .shape("**Match & Merge**\nfuzzy + deterministic", { width: W, height: H, icon: "workflow", metadata: { component: "Matching" } })
        .at(B, 400) as Shape;
      golden = diag
        .shape("**Golden Records**\n4.1M parties, 220k SKUs", { width: W, height: H, kind: "cylinder", metadata: { component: "Hub store" } })
        .at(C, 400) as Shape;
      workbench = diag
        .shape("**Stewardship Workbench**\nmerge exceptions", {
          width: W, height: H, icon: "dashboard", metadata: { component: "Data stewardship UI" },
        })
        .at(B, 530) as Shape;
    });

    let edw!: Shape, apps!: Shape;
    diag.group("Consumers", () => {
      edw = diag
        .shape("**Enterprise Data Warehouse**", { width: W, height: H, icon: "database", metadata: { access: "CDC" } })
        .at(D, 530) as Shape;
      apps = diag
        .shape("**Operational Apps**\nREST lookup", { width: W, height: H, icon: "api_gateway", metadata: { access: "API" } })
        .at(D, 400) as Shape;
    });

    let catalog!: Shape, policy!: Shape;
    diag.group("Metadata & Policy", () => {
      catalog = diag
        .shape("**Data Catalogue**\nglossary and lineage", { width: W, height: H, icon: "document", metadata: { product: "Collibra" } })
        .at(C, 720) as Shape;
      policy = diag
        .shape("**Classification & Access**\nPII tags, masking", { width: W, height: H, icon: "lock", metadata: { product: "Immuta" } })
        .at(D, 720) as Shape;
    });

    diag.edge("chairs").connect(cdo, council);
    diag.edge("delegates").connect(council, stewards);
    diag.edge("define", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(stewards, rules);
    diag.fanIn(sources, match, { trunk: 60.0, label: "" });
    diag.edge("survivorship").connect(match, golden);
    diag.edge("validate", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(rules, golden);
    diag.edge("exceptions", { sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(match, workbench);
    diag.edge("publish").connect(golden, apps);
    diag.edge("CDC").connect(golden.anchor("right", 0.8), edw.anchor("left", 0.5));
    // Right of centre, clear of the title of the group it enters.
    diag.edge("lineage").connect(golden.anchor("bottom", 0.8), catalog.anchor("top", 0.8));
    diag.edge("tags").connect(catalog, policy);
  });
}

runIfMain(import.meta.url, diagram);
