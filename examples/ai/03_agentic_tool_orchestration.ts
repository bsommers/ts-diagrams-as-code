/** Example architecture: Autonomous Agent Tool Orchestration (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Autonomous Agent Tool Orchestration", { theme: "dracula" }, (diag) => {
    let user!: Shape;
    const g_1 = diag.group("User Tier", () => {
      user = diag.add(new Shape("user", "Enterprise Operator", { icon: "user", auth: "SSO RBAC" })) as Shape;

    });
    let agent!: Shape;
    const g_2 = diag.group("Orchestration Tier", () => {
      agent = diag.add(new Shape("agent", "Agent Controller", { icon: "agent", reasoning: "ReAct Loop" })) as Shape;

    });
    let tool_repl!: Shape, tool_search!: Shape, tool_sql!: Shape;
    const g_3 = diag.group("Tool Execution Tier", () => {
      tool_repl = diag.add(new Shape("tool_repl", "Python REPL Sandbox", { icon: "terminal", env: "Isolated WASM / gVisor" })) as Shape;
      tool_search = diag.add(new Shape("tool_search", "Vector Document Search", { icon: "vector_db", engine: "Qdrant" })) as Shape;
      tool_search.below(tool_repl, { margin: 30 });
      tool_sql = diag.add(new Shape("tool_sql", "SQL Analytics Engine", { icon: "database", engine: "DuckDB" })) as Shape;
      tool_sql.below(tool_search, { margin: 30 });

    });
    let memory!: Shape;
    const g_4 = diag.group("Memory Tier", () => {
      memory = diag.add(new Shape("memory", "Conversation Buffer", { icon: "storage", type: "Short-Term / Long-Term" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Task Request", { style: "solid" }).connect(user, agent);
    diag.edge("Recall History", { style: "dashed" }).connect(agent, memory);
    diag.edge("Execute Code", { style: "solid" }).connect(agent, tool_repl);
    diag.edge("Semantic Lookup", { style: "solid" }).connect(agent, tool_search);
    diag.edge("Run Query", { style: "solid" }).connect(agent, tool_sql);
    diag.edge("Verified Plan & Result", { style: "dashed" }).connect(agent, user);
  });
}

runIfMain(import.meta.url, diagram);
