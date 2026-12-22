/** Example architecture: Simple Retrieval Augmented Generation (RAG) (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Simple Retrieval Augmented Generation (RAG)", { theme: "synthwave" }, (diag) => {
    let user!: Shape;
    const g_1 = diag.group("Interface Tier", () => {
      user = diag.add(new Shape("user", "User Query Client", { icon: "user", channel: "Chat UI" })) as Shape;

    });
    let embed!: Shape;
    const g_2 = diag.group("Vectorization Tier", () => {
      embed = diag.add(new Shape("embed", "Embedding Model", { icon: "brain", model: "text-embedding-3-small" })) as Shape;

    });
    let vectordb!: Shape, retriever!: Shape;
    const g_3 = diag.group("Search Tier", () => {
      vectordb = diag.add(new Shape("vectordb", "Milvus Vector DB", { icon: "vector_db", index: "HNSW / Cosine" })) as Shape;
      retriever = diag.add(new Shape("retriever", "Context Retriever", { icon: "workflow", top_k: "5 Chunks" })) as Shape;
      retriever.below(vectordb, { margin: 30 });

    });
    let llm!: Shape;
    const g_4 = diag.group("Generation Tier", () => {
      llm = diag.add(new Shape("llm", "Foundation Model LLM", { icon: "model", model: "Claude 3.5 Sonnet" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Input Query", { style: "solid" }).connect(user, embed);
    diag.edge("Embedding Vector", { style: "solid" }).connect(embed, vectordb);
    diag.edge("K-NN Neighbors", { style: "solid" }).connect(vectordb, retriever);
    diag.edge("Augmented Prompt", { style: "solid" }).connect(retriever, llm);
    diag.edge("Synthesized Answer", { style: "dashed" }).connect(llm, user);
  });
}

runIfMain(import.meta.url, diagram);
