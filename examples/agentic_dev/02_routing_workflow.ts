/**
 * Routing workflow, after Anthropic's "Building effective agents".
 *
 * A classifier LLM call inspects the input once and sends it to exactly one
 * specialised downstream path, each with its own prompt, tools and model size.
 * Cheap, common questions go to a small model; hard ones go to a larger one.
 */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Routing Workflow", { theme: "pastel_light", layout: "auto", direction: "LR" }, (diag) => {
    const inp = diag.shape("User Request", { icon: "user" });
    const router = diag.shape("Router\nLLM classifier", { icon: "decision" });
    const general = diag.shape("General Q&A\nsmall, fast model", { icon: "model" });
    const refunds = diag.shape("Refund Handler\nprompt + billing tool", { icon: "workflow" });
    const tech = diag.shape("Technical Support\nlarge model + docs search", { icon: "model" });
    const out = diag.shape("Response", { icon: "document" });

    diag.edge("input").connect(inp, router);
    diag.edge().connect(router, general);
    diag.edge().connect(router, refunds);
    diag.edge().connect(router, tech);
    diag.edge().connect(general, out);
    diag.edge().connect(refunds, out);
    diag.edge().connect(tech, out);
  });
}

runIfMain(import.meta.url, diagram);
