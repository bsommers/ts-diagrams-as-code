/**
 * Example architecture: GitOps pull versus push deployment (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import type { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("GitOps: Push-Based CD vs Pull-Based Reconciliation (Argo CD / Flux)", { theme: "pastel_light" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let p_dev!: Shape, p_repo!: Shape, p_ci!: Shape, p_reg!: Shape, p_cluster!: Shape;
    let q_dev!: Shape, q_app!: Shape, q_ci!: Shape, q_reg!: Shape, q_cfg!: Shape, q_agent!: Shape, q_work!: Shape;

    const push = diag.group("Push model: the pipeline holds cluster credentials", () => {
      p_dev = add(new Shape("p_dev", "Developer", { icon: "laptop", action: "git push" }));
      p_repo = add(new Shape("p_repo", "App Repository", { icon: "document", content: "source + manifests" }));
      p_ci = add(new Shape("p_ci", "CI/CD Runner", { icon: "terminal", steps: "build, test, deploy" }));
      p_reg = add(new Shape("p_reg", "Container Registry", { icon: "storage", artifact: "image:sha" }));
      p_cluster = add(new Shape("p_cluster", "Production Cluster", { icon: "kubernetes", api: "kube-apiserver" }));
      p_dev.at(40, 70);
      p_repo.rightOf(p_dev, { margin: 60 });
      p_ci.rightOf(p_repo, { margin: 60 });
      p_reg.rightOf(p_ci, { margin: 60 });
      p_cluster.below(p_ci, { margin: 50 });
      diag
        .text("The CI network can reach the cluster API;\ncluster credentials live in the pipeline.", { size: 11, italic: true })
        .rightOf(p_cluster, { margin: 20 });
    });

    let cl!: Group;
    const pull = diag.group("Pull model: an in-cluster agent reconciles Git", () => {
      q_dev = add(new Shape("q_dev", "Developer", { icon: "laptop", action: "git push / PR" }));
      q_app = add(new Shape("q_app", "App Repository", { icon: "document", content: "source code" }));
      q_ci = add(new Shape("q_ci", "CI Runner", { icon: "terminal", steps: "build, test, scan" }));
      q_reg = add(new Shape("q_reg", "Container Registry", { icon: "storage", artifact: "image:sha" }));
      q_cfg = add(new Shape("q_cfg", "Config Repository", { icon: "document", content: "desired state" }));
      cl = diag.group("Production Cluster", () => {
        q_agent = add(new Shape("q_agent", "Argo CD / Flux Controller", { icon: "shield_check", loop: "reconcile 3 min" }));
        q_work = add(new Shape("q_work", "Workloads", { icon: "container", state: "live state" }));
        q_work.at(60, 0);
        q_agent.rightOf(q_work, { margin: 70 });
      });
      q_dev.at(40, 70);
      q_app.rightOf(q_dev, { margin: 60 });
      q_ci.rightOf(q_app, { margin: 60 });
      q_reg.rightOf(q_ci, { margin: 60 });
      q_cfg.below(q_ci, { margin: 50 });
      cl.below(q_cfg, { margin: 45 });
    });

    push.at(40, 60);
    pull.at(40, 400);

    diag.edge("commit", { style: "solid" }).connect(p_dev, p_repo);
    diag.edge("webhook", { style: "solid" }).connect(p_repo, p_ci);
    diag.edge("push image", { style: "solid" }).connect(p_ci, p_reg);
    diag.edge("kubectl apply / helm upgrade", { style: "dashed", color: "#B03A2E" }).connect(p_ci, p_cluster);

    diag.edge("commit", { style: "solid" }).connect(q_dev, q_app);
    diag.edge("webhook", { style: "solid" }).connect(q_app, q_ci);
    diag.edge("push image", { style: "solid" }).connect(q_ci, q_reg);
    diag.edge("bump image tag", { style: "solid" }).connect(q_ci, q_cfg);
    diag.edge("pull + diff", { style: "dashed", color: "#1E8449", sourcePort: "north", targetPort: "east" }).connect(q_agent, q_cfg);
    diag.edge("apply", { style: "solid" }).connect(q_agent, q_work);
  });
}

runIfMain(import.meta.url, diagram);
