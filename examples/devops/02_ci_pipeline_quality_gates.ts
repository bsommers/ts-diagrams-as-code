/**
 * Example architecture: CI pipeline with quality gates (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Continuous Integration Pipeline with Quality Gates", { theme: "paper" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let pr!: Shape, lint!: Shape, unit!: Shape, compile_!: Shape, image!: Shape, integ!: Shape, sast!: Shape, deps!: Shape;
    let gate_cov!: Shape, gate_sec!: Shape, registry!: Shape, deploy!: Shape;

    const g_1 = diag.group("1 Commit stage", () => {
      pr = add(new Shape("pr", "Pull Request", { icon: "document", trigger: "push to feature branch" }));
      lint = add(new Shape("lint", "Lint and Format", { icon: "terminal", tools: "ruff, eslint" }));
      unit = add(new Shape("unit", "Unit Tests", { icon: "terminal", budget: "under 5 min" }));
      lint.below(pr, { margin: 30 });
      unit.below(lint, { margin: 30 });
    });

    const g_2 = diag.group("2 Build stage", () => {
      compile_ = add(new Shape("compile", "Compile and Package", { icon: "server", cache: "remote build cache" }));
      image = add(new Shape("image", "Build Container Image", { icon: "container", tag: "git SHA" }));
      image.below(compile_, { margin: 30 });
    });

    const g_3 = diag.group("3 Verify stage", () => {
      integ = add(new Shape("integ", "Integration Tests", { icon: "database", env: "ephemeral compose stack" }));
      sast = add(new Shape("sast", "Static Analysis (SAST)", { icon: "shield", tools: "Semgrep, SonarQube" }));
      deps = add(new Shape("deps", "Dependency and Image Scan", { icon: "malware_scan", tools: "Trivy, Snyk" }));
      sast.below(integ, { margin: 30 });
      deps.below(sast, { margin: 30 });
    });

    const g_4 = diag.group("4 Quality gates", () => {
      gate_cov = add(new Shape("gate_cov", "Coverage at least 80%\nand tests green?", { kind: "diamond", width: 190, height: 110 }));
      gate_sec = add(new Shape("gate_sec", "No critical CVEs\nor code smells?", { kind: "diamond", width: 190, height: 110 }));
      gate_sec.rightOf(gate_cov, { margin: 60 });
    });

    const g_5 = diag.group("5 Publish", () => {
      registry = add(new Shape("registry", "Artifact Registry", { icon: "storage", state: "immutable tag" }));
      deploy = add(new Shape("deploy", "Deploy to Staging", { icon: "cloud", handoff: "CD pipeline" }));
      deploy.below(registry, { margin: 30 });
    });

    const blocked = add(new Shape("blocked", "Merge Blocked\nauthor notified in the PR", { icon: "lock" }));

    g_1.at(40, 70);
    g_2.rightOf(g_1, { margin: 70, align: "top" });
    g_3.rightOf(g_2, { margin: 70, align: "top" });
    g_4.below(g_3, { margin: 60 });
    g_5.rightOf(g_4, { margin: 70 });
    blocked.below(g_4, { margin: 50 });

    diag.edge("trigger", { style: "solid" }).connect(pr, lint);
    diag.edge("pass", { style: "solid" }).connect(lint, unit);
    diag.edge("pass", { style: "solid" }).connect(unit, compile_);
    diag.edge("artifact", { style: "solid" }).connect(compile_, image);
    diag.edge("image", { style: "solid" }).connect(image, integ);
    diag.edge("report", { style: "solid" }).connect(integ, sast);
    diag.edge("report", { style: "solid" }).connect(sast, deps);
    diag.edge("all reports", { style: "solid" }).connect(deps, gate_cov);
    diag.edge("yes", { style: "solid" }).connect(gate_cov, gate_sec);
    diag.edge("yes", { style: "solid" }).connect(gate_sec, registry);
    diag.edge("promote", { style: "solid" }).connect(registry, deploy);
    diag.edge("no", { style: "dashed", color: "#B03A2E" }).connect(gate_cov, blocked);
    diag.edge("no", { style: "dashed", color: "#B03A2E" }).connect(gate_sec, blocked);
  });
}

runIfMain(import.meta.url, diagram);
