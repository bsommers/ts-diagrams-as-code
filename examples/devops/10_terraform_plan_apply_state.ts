/**
 * Example architecture: Terraform init, plan and apply with remote state (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Terraform Plan and Apply: Desired State, Recorded State, Real Infrastructure", { theme: "solarized_light" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let config!: Shape, tfvars!: Shape, init!: Shape, plan!: Shape, review!: Shape, apply_!: Shape, state!: Shape;
    let api!: Shape, infra!: Shape;

    const inputs = diag.group("Desired state (version-controlled)", () => {
      config = add(new Shape("config", "Configuration .tf", { width: 170, icon: "document", content: "resources, modules" }));
      tfvars = add(new Shape("tfvars", "Variables and tfvars", { width: 170, icon: "key", content: "per-environment inputs" }));
      config.at(30, 60);
      tfvars.at(30, 170);
    });

    const flow = diag.group("Terraform workflow (CI job or workstation)", () => {
      init = add(new Shape("init", "terraform init", { width: 150, icon: "terminal", does: "providers, modules, backend" }));
      plan = add(new Shape("plan", "terraform plan", { width: 150, icon: "terminal", does: "refresh, diff, plan file" }));
      review = add(new Shape("review", "Plan\nreviewed?", { kind: "diamond", width: 130, height: 100 }));
      apply_ = add(new Shape("apply", "terraform apply", { width: 150, icon: "terminal", does: "execute saved plan" }));
      init.at(30, 60);
      plan.rightOf(init, { margin: 60 });
      review.rightOf(plan, { margin: 60 });
      apply_.rightOf(review, { margin: 60 });
    });

    const recorded = diag.group("State", () => {
      state = add(new Shape("state", "Remote State Backend with state lock (versioned, encrypted)", { width: 760, icon: "database", lock: "held during apply" }));
      state.at(30, 60);
    });

    const world = diag.group("Real world", () => {
      api = add(new Shape("api", "Cloud Provider API", { width: 190, icon: "cloud", auth: "short-lived credentials" }));
      infra = add(new Shape("infra", "Real Infrastructure", { width: 190, icon: "server", drift: "changed outside Terraform" }));
      api.at(30, 60);
      infra.below(api, { margin: 70 });
      diag.text("plan also refreshes against the\nAPI with read-only calls", { size: 11, italic: true }).below(infra, { margin: 15 });
    });

    inputs.at(40, 60);
    flow.rightOf(inputs, { margin: 70, align: "top" });
    world.rightOf(flow, { margin: 70, align: "top" });
    recorded.below(flow, { margin: 70 });

    diag.edge("read", { style: "solid" }).connect(config, init);
    diag.edge("read", { style: "solid", targetPort: "west" }).connect(tfvars, init);
    diag.edge("", { style: "solid" }).connect(init, plan);
    diag.edge("tfplan", { style: "solid" }).connect(plan, review);
    diag.edge("approved", { style: "solid" }).connect(review, apply_);
    diag.edge("changes requested", { style: "dashed", color: "#B03A2E", sourcePort: "north", targetPort: "north" }).connect(review, config);

    diag.connect(init.anchor("bottom", 0.5), state.anchor("top", 0.1), { label: "configure backend", style: "dashed" });
    diag.connect(plan.anchor("bottom", 0.5), state.anchor("top", 0.375), { label: "read state", style: "dashed" });
    diag.connect(apply_.anchor("bottom", 0.5), state.anchor("top", 0.9), { label: "lock, write new state" });
    diag.edge("create / update / destroy", { style: "solid" }).connect(apply_, api);
    diag.edge("reconcile", { style: "solid" }).connect(api, infra);
  });
}

runIfMain(import.meta.url, diagram);
