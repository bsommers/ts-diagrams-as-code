/**
 * Prompt chaining with a programmatic gate, after Anthropic's "Building effective agents".
 *
 * A task is split into fixed steps. Each LLM call consumes the previous call's
 * output, and a plain-code gate between steps checks the intermediate result
 * before the next call is paid for. A failed gate exits early instead of passing
 * bad output down the chain.
 */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Prompt Chaining with a Gate", { theme: "paper", layout: "auto", direction: "LR" }, (diag) => {
    const inp = diag.shape("Input", { icon: "user" });
    const call1 = diag.shape("LLM Call 1\nOutline", { icon: "model" });
    const gate = diag.shape("Gate\nprogrammatic check", { kind: "diamond", width: 170, height: 100 });
    const call2 = diag.shape("LLM Call 2\nDraft from outline", { icon: "model" });
    const call3 = diag.shape("LLM Call 3\nTranslate / polish", { icon: "model" });
    const out = diag.shape("Output", { icon: "document" });
    const fail = diag.shape("Exit early\nreturn error", { icon: "shield" });

    diag.edge("task").connect(inp, call1);
    diag.edge("outline").connect(call1, gate);
    diag.edge("pass").connect(gate, call2);
    diag.edge("draft").connect(call2, call3);
    diag.edge("final text").connect(call3, out);
    diag.edge("fail", { style: "dashed" }).connect(gate, fail);
  });
}

runIfMain(import.meta.url, diagram);
