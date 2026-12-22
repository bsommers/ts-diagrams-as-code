/** Example architecture: Multi-Cloud Active-Passive Disaster Recovery (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Multi-Cloud Active-Passive Disaster Recovery", { theme: "nord" }, (diag) => {
    let dns_mgr!: Shape;
    const g_1 = diag.group("Traffic Routing", () => {
      dns_mgr = diag.add(new Shape("dns_mgr", "Global Traffic Manager", { icon: "dns", check: "5s Probe" })) as Shape;

    });
    let aws_alb!: Shape, aws_app!: Shape, aws_db!: Shape;
    const g_2 = diag.group("AWS Primary (Active)", () => {
      aws_alb = diag.add(new Shape("aws_alb", "Primary AWS Ingress", { icon: "api_gateway", region: "us-east-1" })) as Shape;
      aws_app = diag.add(new Shape("aws_app", "AWS ECS Application", { icon: "container", platform: "Fargate" })) as Shape;
      aws_app.below(aws_alb, { margin: 30 });
      aws_db = diag.add(new Shape("aws_db", "AWS Aurora Master", { icon: "database", ha: "Multi-AZ" })) as Shape;
      aws_db.below(aws_app, { margin: 30 });

    });
    let azure_agw!: Shape, azure_app!: Shape, azure_db!: Shape;
    const g_3 = diag.group("Azure Disaster Recovery", () => {
      azure_agw = diag.add(new Shape("azure_agw", "Secondary Azure Gateway", { icon: "api_gateway", region: "eastus2" })) as Shape;
      azure_app = diag.add(new Shape("azure_app", "Azure Container App", { icon: "container", platform: "Warm Standby" })) as Shape;
      azure_app.below(azure_agw, { margin: 30 });
      azure_db = diag.add(new Shape("azure_db", "Azure Postgres Replica", { icon: "database", role: "Read Standby" })) as Shape;
      azure_db.below(azure_app, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Active (Weight 100)", { style: "solid" }).connect(dns_mgr, aws_alb);
    diag.edge("Standby (Weight 0)", { style: "dashed", clearance: 45 }).connect(dns_mgr, azure_agw);
    diag.edge("Proxy Route", { style: "solid" }).connect(aws_alb, aws_app);
    diag.edge("SQL R/W", { style: "solid" }).connect(aws_app, aws_db);
    diag.edge("Failover Traffic", { style: "dashed" }).connect(azure_agw, azure_app);
    diag.edge("Read Query", { style: "dashed" }).connect(azure_app, azure_db);
    diag.edge("Cross-Cloud Replication", { style: "dotted" }).connect(aws_db, azure_db);
  });
}

runIfMain(import.meta.url, diagram);
