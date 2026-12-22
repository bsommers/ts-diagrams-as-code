/**
 * Evaluator-optimizer loop, after Anthropic's "Building effective agents".
 *
 * One LLM call generates a response; a second call evaluates it against explicit
 * criteria and returns feedback. The generator revises until the evaluator
 * accepts or an iteration cap is hit. It pays off when criteria are clear and
 * feedback measurably improves the result, such as literary translation.
 */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Evaluator-Optimizer Loop", { theme: "solarized_light", layout: "auto", direction: "LR" }, (diag) => {
    const task = diag.shape("Task +\nacceptance criteria", { icon: "user" });
    const gen = diag.shape("Generator LLM\nproduce or revise", { icon: "model" });
    const ev = diag.shape("Evaluator LLM\nscore vs criteria", { icon: "shield_check" });
    const ok = diag.shape("Accepted?", { kind: "diamond", width: 150, height: 90 });
    const out = diag.shape("Final Answer", { icon: "document" });
    const cap = diag.shape("Iteration cap\nreturn best so far", { icon: "queue" });

    diag.edge().connect(task, gen);
    diag.edge("candidate").connect(gen, ev);
    diag.edge("score + critique").connect(ev, ok);
    diag.edge("yes").connect(ok, out);
    diag.edge("no: feedback", { style: "dashed", sourcePort: "south", targetPort: "south" }).connect(ok, gen);
    diag.edge("max rounds", { style: "dashed" }).connect(ok, cap);
  });
}

runIfMain(import.meta.url, diagram);
