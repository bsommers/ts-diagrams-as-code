/** Example architecture: Simple VPC Web Application (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Simple VPC Web Application", { theme: "blueprint" }, (diag) => {
    let client!: Shape;
    const g_1 = diag.group("Public Zone", () => {
      client = diag.add(new Shape("client", "Web Client", { icon: "mobile", type: "Mobile/Browser" })) as Shape;

    });
    let alb!: Shape;
    const g_2 = diag.group("Public Subnet", () => {
      alb = diag.add(new Shape("alb", "Application LB", { icon: "api_gateway", layer: "Layer 7", protocol: "HTTPS" })) as Shape;

    });
    let web1!: Shape, web2!: Shape;
    const g_3 = diag.group("Private App Subnet", () => {
      web1 = diag.add(new Shape("web1", "Web Server 01", { icon: "server", cpu: "2 vCPU", mem: "4GB" })) as Shape;
      web2 = diag.add(new Shape("web2", "Web Server 02", { icon: "server", cpu: "2 vCPU", mem: "4GB" })) as Shape;
      web2.below(web1, { margin: 30 });

    });
    let db!: Shape;
    const g_4 = diag.group("Private DB Subnet", () => {
      db = diag.add(new Shape("db", "Primary PostgreSQL", { icon: "database", engine: "PostgreSQL 16", ha: "Multi-AZ" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("HTTPS :443", { style: "solid" }).connect(client, alb);
    diag.edge("HTTP :8080", { style: "solid" }).connect(alb, web1);
    diag.edge("HTTP :8080", { style: "solid" }).connect(alb, web2);
    diag.edge("TCP :5432", { style: "solid" }).connect(web1, db);
    diag.edge("TCP :5432", { style: "solid" }).connect(web2, db);
  });
}

runIfMain(import.meta.url, diagram);
