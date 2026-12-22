/**
 * Example architecture: canary versus blue-green rollout (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Progressive Delivery: Blue-Green Cutover vs Canary Rollout", { theme: "nord" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let bg_users!: Shape, bg_router!: Shape, blue_app!: Shape, green_app!: Shape, bg_db!: Shape;
    let cn_users!: Shape, cn_router!: Shape, stable_app!: Shape, canary_app!: Shape, analysis!: Shape, controller!: Shape;

    const bg = diag.group("Blue-green: two full environments, one switch", () => {
      bg_users = add(new Shape("bg_users", "Users", { icon: "user", traffic: "all requests" }));
      bg_router = add(new Shape("bg_router", "Router / Load Balancer", { icon: "load_balancer", control: "atomic switch" }));
      const blue = diag.group("Blue (v1, live)", () => {
        blue_app = add(new Shape("blue_app", "v1 Application Pods", { width: 190, icon: "container", replicas: "6" }));
      });
      const green = diag.group("Green (v2, standby)", () => {
        green_app = add(new Shape("green_app", "v2 Application Pods", { width: 190, icon: "container", replicas: "6" }));
      });
      bg_db = add(new Shape("bg_db", "Shared Database", { icon: "database", schema: "backward compatible" }));
      bg_users.at(30, 60);
      bg_router.at(30, 200);
      blue.at(300, 60);
      green.at(300, 250);
      bg_db.at(600, 195);
      diag.text("Rollback is the same switch,\nflipped back to blue.", { size: 11, italic: true }).at(30, 300);
    });

    const cn = diag.group("Canary: a small slice of traffic, promoted by metrics", () => {
      cn_users = add(new Shape("cn_users", "Users", { icon: "user", traffic: "all requests" }));
      cn_router = add(new Shape("cn_router", "Ingress with Weighted Routing", { icon: "load_balancer", control: "weight per step" }));
      const stable = diag.group("Stable ReplicaSet (v1)", () => {
        stable_app = add(new Shape("stable_app", "v1 Pods", { width: 190, icon: "container", replicas: "9" }));
      });
      const canary = diag.group("Canary ReplicaSet (v2)", () => {
        canary_app = add(new Shape("canary_app", "v2 Pods", { width: 190, icon: "container", replicas: "1" }));
      });
      analysis = add(new Shape("analysis", "Metric Analysis", { icon: "analytics", slis: "error rate, p99 latency" }));
      controller = add(new Shape("controller", "Rollout Controller", { icon: "kubernetes", steps: "5, 25, 50, 100 percent" }));
      cn_users.at(30, 60);
      cn_router.at(30, 200);
      stable.at(300, 60);
      canary.at(300, 250);
      analysis.at(600, 280);
      controller.at(30, 420);
    });

    bg.at(40, 60);
    cn.at(40, 560);

    diag.edge("requests", { style: "solid" }).connect(bg_users, bg_router);
    diag.edge("100%", { style: "solid" }).connect(bg_router, blue_app);
    diag.edge("0%, smoke tests only", { style: "dashed" }).connect(bg_router, green_app);
    diag.edge("SQL", { style: "solid" }).connect(blue_app, bg_db);
    diag.edge("SQL", { style: "solid" }).connect(green_app, bg_db);

    diag.edge("requests", { style: "solid" }).connect(cn_users, cn_router);
    diag.edge("90%", { style: "solid" }).connect(cn_router, stable_app);
    diag.edge("10%", { style: "solid", color: "#D08770" }).connect(cn_router, canary_app);
    diag.edge("SLI queries", { style: "dashed" }).connect(canary_app, analysis);
    diag.edge("pass / fail", { style: "solid", sourcePort: "south", targetPort: "east" }).connect(analysis, controller);
    diag.edge("set weight or abort", { style: "dashed", color: "#D08770" }).connect(controller, cn_router);
  });
}

runIfMain(import.meta.url, diagram);
