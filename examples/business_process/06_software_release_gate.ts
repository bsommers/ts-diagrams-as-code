/** Example architecture: Continuous Deployment & Release Gating (BUSINESS_PROCESS domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Continuous Deployment & Release Gating", { theme: "pastel_light" }, (diag) => {
    let developer!: Shape;
    let pr_merge!: Shape;
    let ci_runner!: Shape;
    let sast_gate!: Shape;
    let canary!: Shape;
    let prod_fleet!: Shape;
    const g_1 = diag.group("Engineering", () => {
      developer = diag.add(new Shape("developer", "Software Engineer", { icon: "user", git: "feature-branch" })) as Shape;
      pr_merge = diag.add(new Shape("pr_merge", "Pull Request Peer Review", { icon: "document", approvals: "2 Senior Engineers" })) as Shape;
      pr_merge.below(developer, { margin: 30 });
    });

    const g_2 = diag.group("Build & Test", () => {
      ci_runner = diag.add(new Shape("ci_runner", "GitHub Actions CI Pipeline", { icon: "terminal", matrix: "Tests & Linting" })) as Shape;
    });

    const g_3 = diag.group("Quality Gates", () => {
      sast_gate = diag.add(new Shape("sast_gate", "SonarQube & Snyk Security Gate", { icon: "shield", threshold: "Zero High Vulnerabilities" })) as Shape;
    });

    const g_4 = diag.group("Production Rollout", () => {
      canary = diag.add(new Shape("canary", "Canary Deployment (10%)", { icon: "server", duration: "1 Hour Bake" })) as Shape;
      prod_fleet = diag.add(new Shape("prod_fleet", "Full Production Cluster", { icon: "cluster", traffic: "100% Live Users" })) as Shape;
      prod_fleet.below(canary, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Open Pull Request", { style: "solid" }).connect(developer, pr_merge);
    diag.edge("Trigger CI Test Suite", { style: "solid" }).connect(pr_merge, ci_runner);
    diag.edge("Scan Dependencies & Code", { style: "solid" }).connect(ci_runner, sast_gate);
    diag.edge("Deploy to Canary", { style: "solid" }).connect(sast_gate, canary);
    diag.edge("Promote Release", { style: "solid" }).connect(canary, prod_fleet);
  });
}

runIfMain(import.meta.url, diagram);
