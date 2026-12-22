/**
 * Anatomy of a coding-agent harness.
 *
 * The model only emits text and tool calls; the harness around it builds the
 * context window each turn, checks every tool call against a permission policy,
 * runs approved calls in a sandbox, and feeds the result back into the next
 * turn. Persistent memory (project instruction files, saved notes) is loaded
 * into the context at the start of a session.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Coding-Agent Harness", { theme: "high_contrast" }, (diag) => {
    const put = (shape: Shape, x: number, y: number): Shape => shape.at(x, y, "center");
    let mem!: Shape, ctx!: Shape, llm!: Shape, perm!: Shape;

    const user = put(diag.shape("Developer\nprompt and approvals", { icon: "user", width: 170 }), 480, 90);

    diag.group("Harness: agent loop", () => {
      mem = put(diag.shape("Memory\ninstruction files,\nsaved notes", { icon: "storage", width: 160, height: 80 }), 130, 330);
      ctx = put(diag.shape("Context Window\nsystem prompt, history,\ntool results", { icon: "document", width: 180, height: 80 }), 400, 330);
      llm = put(diag.shape("LLM\nnext message or\ntool call", { icon: "model", width: 160, height: 80 }), 670, 330);
      perm = put(diag.shape("Permission Policy\nallow / ask / deny", { icon: "shield_check", width: 170, height: 80 }), 930, 330);
    });

    const sandbox = diag.group("Sandbox: execution boundary", () => {
      put(diag.shape("Shell\ntests, build", { icon: "terminal", width: 150 }), 1230, 230);
      put(diag.shape("File Edits\nworking tree", { icon: "storage", width: 150 }), 1230, 350);
      put(diag.shape("MCP Servers\nexternal tools", { icon: "server", width: 150 }), 1230, 470);
    });

    diag.edge("task", { sourcePort: "south", targetPort: "north" }).connect(user, ctx);
    diag.edge("ask", { style: "dashed", sourcePort: "north", targetPort: "east" }).connect(perm, user);
    diag.edge("load at start", { style: "dashed" }).connect(mem, ctx);
    diag.edge("prompt").connect(ctx, llm);
    diag.edge("tool call").connect(llm, perm);
    diag.edge("approved").connect(perm, sandbox);
    diag.edge("tool results", { style: "dashed", sourcePort: "south", targetPort: "south" }).connect(sandbox, ctx);
  });
}

runIfMain(import.meta.url, diagram);
