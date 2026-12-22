/**
 * Planner-executor agent with a re-planning loop.
 *
 * A planner LLM turns the goal into an ordered list of steps. An executor runs
 * the next step with its tools and records the observation. After each step a
 * check decides whether to continue, finish, or send the observations back to
 * the planner to revise the remaining steps (the re-planner step of
 * plan-and-execute agents).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Planner-Executor with Re-planning", { theme: "blueprint" }, (diag) => {
    const put = (shape: Shape, col: number, row: number): Shape => shape.at(120 + col * 240, 110 + row * 190, "center");

    const goal = put(diag.shape("Goal", { icon: "user" }), 0, 0);
    const planner = put(diag.shape("Planner LLM\nwrite step list", { icon: "brain" }), 1, 0);
    const plan = put(diag.shape("Plan\nstep 1..n", { icon: "document" }), 2, 0);
    const executor = put(diag.shape("Executor\nrun next step", { icon: "agent" }), 3, 0);
    const tools = put(diag.shape("Tools\nsearch, code, APIs", { icon: "terminal" }), 4, 0);
    const check = put(diag.shape("Step done.\nPlan still valid?", { kind: "diamond", width: 190, height: 120 }), 3, 1);
    const answer = put(diag.shape("Final Answer", { icon: "document" }), 3, 2);

    diag.edge().connect(goal, planner);
    diag.edge("emit").connect(planner, plan);
    diag.edge("next step").connect(plan, executor);
    diag.edge("call").connect(executor, tools);
    diag.edge("observation", { sourcePort: "south", targetPort: "east" }).connect(tools, check);
    diag.edge("more steps", { style: "dashed", sourcePort: "north", targetPort: "south" }).connect(check, executor);
    diag.edge("replan with observations", { style: "dashed", sourcePort: "west", targetPort: "south" }).connect(check, planner);
    diag.edge("all steps done", { sourcePort: "south", targetPort: "north" }).connect(check, answer);
  });
}

runIfMain(import.meta.url, diagram);
