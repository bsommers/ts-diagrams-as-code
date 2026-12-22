/**
 * Example architecture: ingress, namespaces and Services in a Kubernetes cluster (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import type { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Kubernetes Ingress, Namespace and Service Topology", { theme: "pastel_light" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let ctrl!: Shape, svc_web!: Shape, web!: Shape, svc_api!: Shape, api!: Shape, svc_pay!: Shape, pay!: Shape;
    let policy!: Shape, svc_db!: Shape, db!: Shape;

    const internet = add(new Shape("internet", "Internet Clients", { icon: "user", host: "shop.example.com" }));
    const dns = add(new Shape("dns", "DNS Record", { icon: "dns", type: "A to load balancer" }));

    const lb = add(new Shape("lb", "Cloud Load Balancer", { icon: "load_balancer", kind: "Service type LoadBalancer" }));

    let ns_ing!: Group, shop!: Group, pays!: Group, data!: Group;
    diag.group("Kubernetes cluster", () => {
      ns_ing = diag.group("Namespace: ingress-nginx", () => {
        ctrl = add(new Shape("ctrl", "Ingress Controller Pods", { width: 180, icon: "api_gateway", reads: "Ingress rules, TLS secrets" }));
      });

      const ns_shop = diag.group("Namespace: shop", () => {
        svc_web = add(new Shape("svc_web", "Service web (ClusterIP)", { width: 180, icon: "gateway", port: "80" }));
        web = add(new Shape("web", "Deployment web", { icon: "container", replicas: "3" }));
        svc_api = add(new Shape("svc_api", "Service api (ClusterIP)", { width: 180, icon: "gateway", port: "8080" }));
        api = add(new Shape("api", "Deployment api", { icon: "container", replicas: "4" }));
        svc_web.at(30, 60);
        web.at(300, 60);
        svc_api.at(30, 200);
        api.at(300, 200);
      });

      const ns_pay = diag.group("Namespace: payments", () => {
        svc_pay = add(new Shape("svc_pay", "Service payments", { width: 180, icon: "gateway", port: "9000" }));
        pay = add(new Shape("pay", "Deployment payments", { icon: "container", replicas: "2" }));
        policy = add(new Shape("policy", "NetworkPolicy:\nallow from shop only", { width: 180, icon: "shield", rule: "default deny, allow from shop" }));
        svc_pay.at(30, 60);
        pay.at(300, 60);
        policy.at(30, 180);
      });

      const ns_data = diag.group("Namespace: data", () => {
        svc_db = add(new Shape("svc_db", "Headless Service db", { width: 180, icon: "gateway", port: "5432" }));
        db = add(new Shape("db", "StatefulSet db", { icon: "database", volumes: "PVC per pod" }));
        svc_db.at(30, 60);
        db.at(300, 60);
      });
      shop = ns_shop;
      pays = ns_pay;
      data = ns_data;
    });

    dns.at(40, 60);
    internet.at(40, 170);
    lb.at(40, 280);
    ns_ing.at(300, 220);
    shop.at(640, 80);
    pays.at(1100, 80);
    data.at(1100, 370);

    diag.connect(internet, dns, { label: "resolve", style: "dashed" });
    diag.edge("HTTPS 443", { style: "solid" }).connect(internet, lb);
    diag.edge("forward", { style: "solid" }).connect(lb, ctrl);
    diag.connect(ctrl, svc_web, { label: "host shop.example.com, path /", routing: "orthogonal" });
    diag.connect(ctrl, svc_api, { label: "path /api", routing: "orthogonal" });
    diag.edge("selector app=web", { style: "solid" }).connect(svc_web, web);
    diag.edge("selector app=api", { style: "solid" }).connect(svc_api, api);
    diag.edge("payments.svc.cluster.local", { style: "solid" }).connect(api, svc_pay);
    diag.edge("selector app=payments", { style: "solid" }).connect(svc_pay, pay);
    diag.edge("db.data.svc.cluster.local", { style: "solid", sourcePort: "south" }).connect(api, svc_db);
    diag.edge("pod DNS", { style: "solid" }).connect(svc_db, db);
  });
}

runIfMain(import.meta.url, diagram);
