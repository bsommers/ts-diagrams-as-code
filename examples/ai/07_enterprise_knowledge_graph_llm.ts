/** Example architecture: GraphRAG & Knowledge Graph Augmented LLM (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("GraphRAG & Knowledge Graph Augmented LLM", { theme: "pastel_light" }, (diag) => {
    let raw_corpus!: Shape;
    const g_1 = diag.group("Source Corpus", () => {
      raw_corpus = diag.add(new Shape("raw_corpus", "Unstructured PDF / Confluence", { icon: "document", volume: "100,000 Documents" })) as Shape;

    });
    let extractor!: Shape;
    const g_2 = diag.group("Graph Construction", () => {
      extractor = diag.add(new Shape("extractor", "Entity/Relation Extractor", { icon: "brain", model: "GPT-4o NER" })) as Shape;

    });
    let neo4j!: Shape;
    const g_3 = diag.group("Graph Store", () => {
      neo4j = diag.add(new Shape("neo4j", "Neo4j Knowledge Graph", { icon: "database", nodes: "2M Entities, 8M Edges" })) as Shape;

    });
    let graph_retriever!: Shape, synth_llm!: Shape;
    const g_4 = diag.group("Query Layer", () => {
      graph_retriever = diag.add(new Shape("graph_retriever", "Multi-Hop Cypher Retriever", { icon: "workflow", hops: "3-Hop Expansion" })) as Shape;
      synth_llm = diag.add(new Shape("synth_llm", "Synthesis LLM Engine", { icon: "model", prompt: "Graph Context Injected" })) as Shape;
      synth_llm.below(graph_retriever, { margin: 30 });

    });
    let analyst!: Shape;
    const g_5 = diag.group("End Consumer", () => {
      analyst = diag.add(new Shape("analyst", "Intelligence Analyst", { icon: "user", role: "Investigative Research" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Document Chunks", { style: "solid" }).connect(raw_corpus, extractor);
    diag.edge("Merge Cypher Triples", { style: "solid" }).connect(extractor, neo4j);
    diag.edge("Natural Language Query", { style: "solid" }).connect(analyst, graph_retriever);
    diag.edge("Execute Graph Traversal", { style: "solid" }).connect(graph_retriever, neo4j);
    diag.edge("Sub-graph Context", { style: "solid" }).connect(graph_retriever, synth_llm);
    diag.edge("Grounded Graph Synthesis", { style: "dashed" }).connect(synth_llm, analyst);
  });
}

runIfMain(import.meta.url, diagram);
