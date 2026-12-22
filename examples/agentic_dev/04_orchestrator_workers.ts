/**
 * Orchestrator-workers, after Anthropic's "Building effective agents".
 *
 * Unlike plain parallelization, the subtasks are not fixed in advance. A central
 * LLM decides at run time which pieces the task needs (for example which files a
 * change touches), delegates each to a worker, and synthesises their results.
 */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Orchestrator-Workers", { theme: "emerald", layout: "auto", direction: "LR" }, (diag) => {
    const task = diag.shape('Task\n"rename API across repo"', { icon: "user" });
    const orch = diag.shape("Orchestrator LLM\ndecides subtasks at run time", { icon: "agent", width: 190, height: 80 });
    const w1 = diag.shape("Worker 1\nedit file A", { icon: "model" });
    const w2 = diag.shape("Worker 2\nedit file B", { icon: "model" });
    const w3 = diag.shape("Worker N\nedit file ...", { icon: "model" });
    const synth = diag.shape("Synthesizer\nmerge results", { icon: "workflow" });
    const out = diag.shape("Combined Result", { icon: "document" });

    diag.edge().connect(task, orch);
    diag.edge("subtask").connect(orch, w1);
    diag.edge("subtask").connect(orch, w2);
    diag.edge("subtask").connect(orch, w3);
    diag.edge("result").connect(w1, synth);
    diag.edge("result").connect(w2, synth);
    diag.edge("result").connect(w3, synth);
    diag.edge().connect(synth, out);
  });
}

runIfMain(import.meta.url, diagram);
