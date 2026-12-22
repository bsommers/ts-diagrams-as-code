/**
 * An agent evaluation loop with a regression gate.
 *
 * A versioned dataset of cases (input, expected outcome, rubric) is run through
 * the agent under test. Each run leaves a trace of messages, tool calls and the
 * final output. Graders score the trace three ways: deterministic code checks,
 * an LLM judge applying a rubric, and a small human spot-check that calibrates
 * the judge. Scores roll up into metrics (pass rate, cost, latency), and a
 * regression gate compares them with the baseline of the last released version.
 * A pass ships; a fail sends findings back to the prompt and tools, and the
 * failing cases join the dataset so the same regression cannot return unseen.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const BODY = 14.0;
const BOX = new Style({ fontSize: BODY });
const HOT = new Style({ fontSize: BODY, fill: "#E9E9EC", stroke: "#14213D", strokeWidth: 1.6 });
const [W, H] = [176, 84];

export function diagram(): Diagram {
  return Diagram.run("Agent evaluation loop", { theme: "paper" }, (diag) => {
    const box = (label: string, x: number, y: number, w: number = W, h: number = H, style: Style = BOX): Shape =>
      diag.shape(label, { width: w, height: h, style }).at(x, y, "center");
    let human!: Shape, judge!: Shape;

    const dataset = box("**Dataset**\ncases: input,\nexpected outcome, rubric", 130, 170);
    const run = box("**Agent run**\nagent under test,\ntools in a sandbox", 400, 170);
    const trace = box("**Trace**\nmessages, tool calls,\nfinal output, cost", 670, 170);

    const graders = diag.group("Graders", () => {
      box("**Code checks**\nschema, tests pass,\nforbidden calls", 960, 70, 200, 70);
      judge = box("**LLM judge**\nrubric score with\nreason per case", 960, 188, 200, 70);
      human = box("**Human spot-check**\nsample, calibrates\nthe judge", 960, 306, 200, 70);
    });

    const metrics = box("**Metrics**\npass rate, cost,\nlatency, tool errors", 1250, 170);
    const gate = box("**Regression gate**\nmetrics vs. baseline\nof last release", 1250, 400, W, H, HOT);
    const ship = box("**Ship**\nrecord as new\nbaseline", 1250, 590);
    const feedback = box("**Feedback**\nread failing traces,\nfix prompt or tools", 670, 400);
    const grow = box("**Grow the dataset**\nadd the failing cases", 130, 400);

    diag.edge("run").connect(dataset, run);
    diag.edge("record").connect(run, trace);
    diag.edge("score", { targetPort: "west" }).connect(trace, graders);
    diag.edge("scores").connect(graders, metrics);
    diag.edge("compare").connect(metrics, gate);
    diag.edge("pass").connect(gate, ship);
    diag.edge("fail").connect(gate, feedback);
    diag.edge("new agent version", { sourcePort: "north", targetPort: "south" }).connect(feedback, run);
    diag.edge("cases that failed").connect(feedback, grow);
    diag.edge("versioned", { sourcePort: "north", targetPort: "south" }).connect(grow, dataset);
    diag.edge("calibrate", { style: "dashed", sourcePort: "north", targetPort: "south" }).connect(human, judge);

    diag.caption(
      "**Figure 12:** The evaluation loop: a release ships only when it does not regress against the baseline",
      { size: 16, gap: 18 },
    );
  });
}

runIfMain(import.meta.url, diagram);
