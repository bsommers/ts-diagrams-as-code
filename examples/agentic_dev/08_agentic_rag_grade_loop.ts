/**
 * Agentic RAG with query rewriting and a document-grading loop.
 *
 * Unlike one-shot RAG, the model decides whether to retrieve at all, a grader
 * checks that the retrieved passages are relevant, and an irrelevant result
 * triggers a query rewrite and another retrieval (bounded by a retry limit)
 * before the answer is generated.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Agentic RAG: Rewrite and Grade Loop", { theme: "dracula" }, (diag) => {
    const put = (shape: Shape, col: number, row: number): Shape => shape.at(120 + col * 240, 130 + row * 190, "center");

    const user = put(diag.shape("User Question", { icon: "user" }), 0, 0);
    const decide = put(diag.shape("Agent: retrieve\nor answer directly?", { kind: "diamond", width: 210, height: 120 }), 1, 0);
    const retriever = put(diag.shape("Retriever", { icon: "vector_db" }), 2, 0);
    const grader = put(diag.shape("Relevance Grader\nLLM judge", { kind: "diamond", width: 210, height: 120 }), 3, 0);
    const gen = put(diag.shape("Answer Generator\ngrounded in passages", { icon: "model", width: 160 }), 4, 0);
    const out = put(diag.shape("Answer + citations", { icon: "document", width: 160 }), 4, 1);
    const rewrite = put(diag.shape("Query Rewriter\nLLM", { icon: "model" }), 2.5, 1);

    diag.edge().connect(user, decide);
    diag.edge("needs facts").connect(decide, retriever);
    diag.edge("top-k passages").connect(retriever, grader);
    diag.edge("relevant").connect(grader, gen);
    diag.edge("not relevant", { style: "dashed", sourcePort: "south", targetPort: "east" }).connect(grader, rewrite);
    diag.edge("new query", { style: "dashed", sourcePort: "west", targetPort: "south" }).connect(rewrite, retriever);
    diag.edge("no retrieval", { style: "dashed", sourcePort: "north", targetPort: "north" }).connect(decide, gen);
    diag.edge({ sourcePort: "south", targetPort: "north" }).connect(gen, out);
  });
}

runIfMain(import.meta.url, diagram);
