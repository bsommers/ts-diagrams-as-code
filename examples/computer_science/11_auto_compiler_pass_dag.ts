/**
 * Example architecture: Auto-Laid-Out Compiler Pass DAG (COMPUTER_SCIENCE domain).
 *
 * The middle end of an optimising compiler as a pass dependency DAG: analyses
 * (dominator tree, alias analysis) feed the transforms that need them, and a
 * pass runs only after every pass it depends on.
 *
 * No positions are given: the layered layout engine ranks every pass from the
 * edges alone.
 */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Compiler Pass DAG", { theme: "dracula", layout: "auto", direction: "LR" }, (diag) => {
    const irgen = diag.shape("IR Generator", { icon: "document" });
    const mem2reg = diag.shape("SSA Construction\n(mem2reg)");
    const domtree = diag.shape("Dominator Tree", { icon: "analytics" });
    const alias = diag.shape("Alias Analysis", { icon: "analytics" });
    const inliner = diag.shape("Inliner");
    const sccp = diag.shape("Sparse Cond.\nConstant Prop.");
    const gvn = diag.shape("Global Value\nNumbering");
    const licm = diag.shape("Loop-Invariant\nCode Motion");
    const dce = diag.shape("Dead Code\nElimination");
    const isel = diag.shape("Instruction\nSelection", { icon: "chip" });

    diag.edge("IR").connect(irgen, mem2reg);
    diag.edge().connect(mem2reg, inliner);
    diag.edge().connect(mem2reg, domtree);
    diag.edge().connect(mem2reg, alias);
    diag.edge().connect(inliner, sccp);
    diag.edge().connect(domtree, gvn);
    diag.edge().connect(domtree, licm);
    diag.edge().connect(alias, licm);
    diag.edge().connect(sccp, dce);
    diag.edge().connect(gvn, dce);
    diag.edge().connect(licm, dce);
    diag.edge("optimised SSA").connect(dce, isel);
  });
}

runIfMain(import.meta.url, diagram);
