/** Example architecture: Global Edge CDN & Origin Distribution (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Global Edge CDN & Origin Distribution", { theme: "solarized_light" }, (diag) => {
    let user_na!: Shape, user_eu!: Shape;
    const g_1 = diag.group("Global Users", () => {
      user_na = diag.add(new Shape("user_na", "North America Clients", { icon: "user", latency: "<15ms" })) as Shape;
      user_eu = diag.add(new Shape("user_eu", "Europe Clients", { icon: "user", latency: "<20ms" })) as Shape;
      user_eu.below(user_na, { margin: 30 });

    });
    let dns!: Shape;
    const g_2 = diag.group("Routing Tier", () => {
      dns = diag.add(new Shape("dns", "Route 53 Global DNS", { icon: "dns", routing: "Geolocation" })) as Shape;

    });
    let cdn!: Shape, waf!: Shape;
    const g_3 = diag.group("Edge Infrastructure", () => {
      cdn = diag.add(new Shape("cdn", "CloudFront CDN Edge", { icon: "cdn", cache: "TTL 86400s" })) as Shape;
      waf = diag.add(new Shape("waf", "AWS WAF Perimeter", { icon: "firewall", rules: "OWASP Top 10" })) as Shape;
      waf.below(cdn, { margin: 30 });

    });
    let s3_static!: Shape, alb_api!: Shape;
    const g_4 = diag.group("Origin Tier", () => {
      s3_static = diag.add(new Shape("s3_static", "S3 Static Assets", { icon: "storage", bucket: "prod-web-assets" })) as Shape;
      alb_api = diag.add(new Shape("alb_api", "Regional API Origin", { icon: "api_gateway", vpc: "us-east-1 VPC" })) as Shape;
      alb_api.below(s3_static, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("DNS Query", { style: "solid" }).connect(user_na, dns);
    diag.edge("DNS Query", { style: "solid" }).connect(user_eu, dns);
    diag.edge("Anycast IP", { style: "solid" }).connect(dns, cdn);
    diag.edge("Filter Threats", { style: "dashed" }).connect(cdn, waf);
    diag.edge("Static Cache", { style: "solid" }).connect(cdn, s3_static);
    diag.edge("API Forward", { style: "solid" }).connect(cdn, alb_api);
  });
}

runIfMain(import.meta.url, diagram);
