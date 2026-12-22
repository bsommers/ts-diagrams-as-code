/** Example architecture: AI Safety Guardrails & Jailbreak Defense (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("AI Safety Guardrails & Jailbreak Defense", { theme: "pastel_light" }, (diag) => {
    let user_input!: Shape;
    const g_1 = diag.group("Ingress Gate", () => {
      user_input = diag.add(new Shape("user_input", "Untrusted User Prompt", { icon: "user", risk: "Potential Jailbreak" })) as Shape;

    });
    let guard_in!: Shape, pii_mask!: Shape;
    const g_2 = diag.group("Security Filter", () => {
      guard_in = diag.add(new Shape("guard_in", "NeMo Input Guardrail", { icon: "firewall", check: "Prompt Injection / Jailbreak" })) as Shape;
      pii_mask = diag.add(new Shape("pii_mask", "PII Redaction Engine", { icon: "shield", compliance: "HIPAA / GDPR" })) as Shape;
      pii_mask.below(guard_in, { margin: 30 });

    });
    let llm_core!: Shape;
    const g_3 = diag.group("Model Execution", () => {
      llm_core = diag.add(new Shape("llm_core", "Core Reasoning LLM", { icon: "model", temperature: "0.2" })) as Shape;

    });
    let guard_out!: Shape;
    const g_4 = diag.group("Egress Filter", () => {
      guard_out = diag.add(new Shape("guard_out", "Toxicity & Hallucination Filter", { icon: "shield", metric: "Faithfulness Score" })) as Shape;

    });
    let audit_log!: Shape;
    const g_5 = diag.group("Compliance Store", () => {
      audit_log = diag.add(new Shape("audit_log", "Security Audit Log", { icon: "storage", retention: "7 Years Immutable" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Raw Prompt", { style: "solid" }).connect(user_input, guard_in);
    diag.edge("Sanitized Input", { style: "solid" }).connect(guard_in, pii_mask);
    diag.edge("Anonymized Prompt", { style: "solid" }).connect(pii_mask, llm_core);
    diag.edge("Draft Response", { style: "solid" }).connect(llm_core, guard_out);
    diag.edge("Log Prompt & Evaluation", { style: "dashed" }).connect(guard_out, audit_log);
    diag.edge("Verified Safe Response", { style: "solid" }).connect(guard_out, user_input);
  });
}

runIfMain(import.meta.url, diagram);
