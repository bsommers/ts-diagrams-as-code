/** Example architecture: Microservices Service Mesh Architecture (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Microservices Service Mesh Architecture", { theme: "nord", width: 900, height: 520 }, (diag) => {
    let ingress!: Shape;
    const g_1 = diag.group("Edge Routing", () => {
      ingress = diag.add(new Shape("ingress", "Ingress Envoy Gateway", { icon: "api_gateway", protocol: "HTTP/2 gRPC" })) as Shape;

    });
    let auth_svc!: Shape, catalog_svc!: Shape, order_svc!: Shape;
    const g_2 = diag.group("Services Mesh", () => {
      auth_svc = diag.add(new Shape("auth_svc", "Auth Microservice", { icon: "serverless", framework: "Go / Gin" })) as Shape;
      catalog_svc = diag.add(new Shape("catalog_svc", "Catalog Service", { icon: "server", framework: "NestJS" })) as Shape;
      catalog_svc.below(auth_svc, { margin: 30 });
      order_svc = diag.add(new Shape("order_svc", "Order Service", { icon: "server", framework: "Spring Boot" })) as Shape;
      order_svc.below(catalog_svc, { margin: 30 });

    });
    let redis!: Shape, db_orders!: Shape;
    const g_3 = diag.group("Data Layer", () => {
      redis = diag.add(new Shape("redis", "Redis Session Cache", { icon: "storage", cluster: "Redis 7" })) as Shape;
      db_orders = diag.add(new Shape("db_orders", "Orders Database", { icon: "database", engine: "Aurora Postgres" })) as Shape;
      db_orders.below(redis, { margin: 30 });

    });
    // Position starting group
    g_1.at(40.0, 210.0);

    // Edge group sits level with the middle service so the fan-out is symmetric
    g_2.at(360.0, 120.0);
    g_3.at(680.0, 120.0);

    // Establish inter-element connections with protocol annotations
    diag.edge("Validate JWT", { style: "solid" }).connect(ingress, auth_svc);
    diag.edge("mTLS Route", { style: "solid" }).connect(ingress, catalog_svc);
    diag.edge("mTLS Route", { style: "solid" }).connect(ingress, order_svc);
    diag.edge("Cache Session", { style: "solid" }).connect(auth_svc, redis);
    diag.edge("Persist Order", { style: "solid" }).connect(order_svc, db_orders);
  });
}

runIfMain(import.meta.url, diagram);
