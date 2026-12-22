/** Example: Application Portfolio Rationalisation (TIME Model) (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [W, H] = [200.0, 58.0];
const ROW = 82.0;
const [LEFT_X, RIGHT_A, RIGHT_B] = [110.0, 490.0, 720.0];
const [TOP_Y, BOTTOM_Y] = [150.0, 520.0];

const QUADRANT: Record<string, Style> = {
  migrate: new Style({ fill: "#FDF0D5", stroke: "#B58900" }),
  invest: new Style({ fill: "#E3F1DA", stroke: "#5F8F2F" }),
  eliminate: new Style({ fill: "#F9DEDC", stroke: "#C0392B" }),
  tolerate: new Style({ fill: "#E4ECF5", stroke: "#268BD2" }),
};

/** Python `str.capitalize`. */
const capitalize = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1).toLowerCase() : s);

/** One application box, carrying its portfolio facts for the BOM. */
function app(diag: Diagram, label: string, x: number, y: number, lifecycle: string, meta: Record<string, string>): Shape {
  return diag
    .shape(label, {
      width: W, height: H, icon: lifecycle !== "eliminate" ? "server" : "document",
      metadata: { lifecycle: capitalize(lifecycle), ...meta },
    })
    .at(x, y) as Shape;
}

export function diagram(): Diagram {
  return Diagram.run("Application Portfolio Rationalisation (TIME Model)", { theme: "solarized_light" }, (diag) => {
    let siebel!: Shape, as400!: Shape, notes!: Shape;
    diag.group("MIGRATE: high value, poor fit", { childStyle: QUADRANT["migrate"]! }, () => {
      siebel = app(diag, "**Siebel CRM 8.1**\nend of support 2026", LEFT_X, TOP_Y, "migrate", { owner: "Sales", cost: "$1.4M/yr" });
      as400 = app(diag, "**AS/400 Order Entry**\nRPG, 2 SMEs left", LEFT_X, TOP_Y + ROW, "migrate", { owner: "Operations", cost: "$0.9M/yr" });
      notes = app(diag, "**Lotus Notes Workflows**\n140 databases", LEFT_X, TOP_Y + 2 * ROW, "migrate", { owner: "Shared Services", cost: "$0.3M/yr" });
    });

    let sfdc!: Shape, s4!: Shape, snow!: Shape;
    diag.group("INVEST: high value, good fit", { childStyle: QUADRANT["invest"]! }, () => {
      sfdc = app(diag, "**Salesforce Sales Cloud**", RIGHT_A, TOP_Y, "invest", { owner: "Sales", cost: "$2.1M/yr" });
      s4 = app(diag, "**SAP S/4HANA**", RIGHT_A, TOP_Y + ROW, "invest", { owner: "Finance", cost: "$3.8M/yr" });
      snow = app(diag, "**ServiceNow Platform**", RIGHT_A, TOP_Y + 2 * ROW, "invest", { owner: "IT", cost: "$1.2M/yr" });
      app(diag, "**Snowflake Data Cloud**", RIGHT_B, TOP_Y, "invest", { owner: "Data Office", cost: "$0.8M/yr" });
      app(diag, "**Workday HCM**", RIGHT_B, TOP_Y + ROW, "invest", { owner: "HR", cost: "$1.0M/yr" });
    });

    let access!: Shape, crystal!: Shape;
    diag.group("ELIMINATE: low value, poor fit", { childStyle: QUADRANT["eliminate"]! }, () => {
      access = app(diag, "**Access Pricing Tool**\nshadow IT", LEFT_X, BOTTOM_Y, "eliminate", { owner: "Marketing", cost: "$0.05M/yr" });
      crystal = app(diag, "**Crystal Reports Server**\n2,300 reports", LEFT_X, BOTTOM_Y + ROW, "eliminate", { owner: "Finance", cost: "$0.2M/yr" });
      app(diag, "**Custom FTP Gateway**\nunpatched", LEFT_X, BOTTOM_Y + 2 * ROW, "eliminate", { owner: "IT", cost: "$0.1M/yr" });
    });

    let cpq!: Shape, archive!: Shape;
    diag.group("TOLERATE: low value, good fit", { childStyle: QUADRANT["tolerate"]! }, () => {
      cpq = app(diag, "**Pricing Rules Engine**", RIGHT_A, BOTTOM_Y, "tolerate", { owner: "Marketing", cost: "$0.2M/yr" });
      archive = app(diag, "**OpenText Archive**", RIGHT_A, BOTTOM_Y + ROW, "tolerate", { owner: "Records", cost: "$0.4M/yr" });
      app(diag, "**SharePoint 2019**", RIGHT_A, BOTTOM_Y + 2 * ROW, "tolerate", { owner: "Workplace", cost: "$0.3M/yr" });
      app(diag, "**Kronos Timekeeping**", RIGHT_B, BOTTOM_Y, "tolerate", { owner: "HR", cost: "$0.2M/yr" });
    });

    diag.edge("replace").connect(siebel, sfdc);
    diag.edge("re-platform").connect(as400, s4);
    diag.edge("rebuild").connect(notes, snow);
    diag.edge("absorb", { style: "dashed" }).connect(access, cpq);
    diag.edge("archive", { style: "dashed" }).connect(crystal, archive);

    diag.text("**Business value**  higher ↑", { size: 13 }).at(LEFT_X - 25, TOP_Y - 95);
    diag.text("**Technical fit**  better →", { size: 13 }).at(RIGHT_B + W + 25, BOTTOM_Y + 2 * ROW + H + 50, "top_right");
  });
}

runIfMain(import.meta.url, diagram);
