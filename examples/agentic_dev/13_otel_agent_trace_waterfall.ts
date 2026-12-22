/**
 * An OpenTelemetry trace of one agent run, as a span waterfall.
 *
 * One trace, one root span per run: ``invoke_agent`` covers the whole request and
 * its children are the model calls and tool calls, in the order they started,
 * drawn against a shared time axis. The first ``refund_api`` call fails with a
 * 503 and is retried after a backoff wait; the retry succeeds. The ``http`` span
 * nested under a tool call is a child of that tool span. Span names follow the
 * OpenTelemetry generative-AI conventions; the timings are illustrative.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const LABEL_X = 20.0; // left edge of the span-name column
const AXIS_X = 330.0; // x of t = 0
const PX_PER_MS = 0.078;
const ROW = 34.0;
const BAR = 20.0;
const TOP = 70.0; // y of the first row
const INDENT = 18.0;
const TOTAL_MS = 9200;
const BODY = 13.0;

const KINDS: Record<string, [string, string, string]> = {
  // kind -> (legend text, fill, stroke)
  agent: ["agent run (root)", "#D9DEE8", "#14213D"],
  llm: ["model call", "#C9D3E6", "#1F2F57"],
  tool: ["tool call", "#DCDCDC", "#444444"],
  http: ["outbound HTTP", "#EFEFEF", "#666666"],
  wait: ["retry backoff", "#FFFFFF", "#888888"],
  error: ["failed span (status ERROR)", "#E8C4C4", "#8A2B2B"],
};

// (depth, name, kind, start ms, end ms, note)
const SPANS: [number, string, string, number, number, string][] = [
  [0, "invoke_agent support-bot", "agent", 0, 9200, "9.2 s"],
  [1, "chat claude: plan", "llm", 50, 1800, "1.75 s, 1,204 in / 96 out tokens"],
  [1, "execute_tool search_orders", "tool", 1850, 2700, "0.85 s"],
  [2, "GET orders-api /v1/orders", "http", 1900, 2650, "0.75 s, 200"],
  [1, "execute_tool refund_api (attempt 1)", "error", 2750, 3400, "0.65 s, 503"],
  [2, "POST payments-api /v1/refunds", "error", 2800, 3350, "0.55 s, 503"],
  [1, "retry backoff", "wait", 3400, 4000, "0.6 s"],
  [1, "execute_tool refund_api (attempt 2)", "tool", 4000, 4900, "0.9 s"],
  [2, "POST payments-api /v1/refunds", "http", 4050, 4850, "0.8 s, 201"],
  [1, "chat claude: answer", "llm", 4950, 8900, "3.95 s, 2,310 in / 412 out tokens"],
];

function xOf(ms: number): number {
  return AXIS_X + ms * PX_PER_MS;
}

function dashed(kind: string): string | null {
  return kind === "wait" ? "4,3" : null;
}

export function diagram(): Diagram {
  return Diagram.run("OpenTelemetry trace of an agent run", { theme: "paper" }, (diag) => {
    const bottom = TOP + ROW * SPANS.length + 6;
    const grid = new Style({ stroke: "#C4C4C4", strokeWidth: 0.6 });

    diag.text("**Span**", { size: BODY }).at(LABEL_X, TOP - 32);
    diag.text("trace_id 4bf92f3577b34da6a3ce929d0e0e4736", { size: 11 }).at(LABEL_X, 14);

    // Time axis: a baseline with a tick label and a gridline every second.
    diag.connect([AXIS_X, TOP - 12], [xOf(TOTAL_MS) + 20, TOP - 12], { routing: "direct", width: 1.2, arrowHead: false });
    for (let ms = 0; ms < TOTAL_MS + 1; ms += 1000) {
      diag.polyline([[xOf(ms), TOP - 12], [xOf(ms), bottom]], { style: grid });
      // Python's `{ms / 1000:g}`: ms / 1000 is whole here, so `g` prints it without a fraction.
      diag.text(String(ms / 1000), { size: 11 }).at(xOf(ms), TOP - 16, "bottom_center");
    }
    diag.text("time since the request began (s)", { size: 11 }).at(xOf(TOTAL_MS) + 20, TOP - 34, "bottom_right");

    SPANS.forEach(([depth, name, kind, start, end, note], row) => {
      const y = TOP + row * ROW;
      const [, fill, stroke] = KINDS[kind]!;
      const style = new Style({ fill, stroke, strokeWidth: 1.2, radius: 2, dash: dashed(kind) });
      diag.text(name, { size: BODY }).at(LABEL_X + depth * INDENT, y + BAR / 2, "left_center");
      diag.shape("", { width: (end - start) * PX_PER_MS, height: BAR, style }).at(xOf(start), y);
      // The note sits beside the bar, on the side with room.
      if (end > 6000) {
        diag.text(note, { size: 11 }).at(xOf(start) - 6, y + BAR / 2, "right_center");
      } else {
        diag.text(note, { size: 11 }).at(xOf(end) + 6, y + BAR / 2, "left_center");
      }
    });

    // Legend.
    let lx = LABEL_X;
    const ly = bottom + 24;
    for (const [kind, [text, fill, stroke]] of Object.entries(KINDS)) {
      const swatch = new Style({ fill, stroke, strokeWidth: 1.2, radius: 2, dash: dashed(kind) });
      diag.shape("", { width: 26, height: 14, style: swatch }).at(lx, ly);
      diag.text(text, { size: 11 }).at(lx + 34, ly + 7, "left_center");
      lx += 34 + 7.0 * text.length + 22;
    }

    diag.caption(
      "**Figure 13:** A span waterfall for one agent request: a model call, a tool call, " +
        "a failed call that is retried, and the final answer",
      { size: 16, gap: 60 },
    );
  });
}

runIfMain(import.meta.url, diagram);
