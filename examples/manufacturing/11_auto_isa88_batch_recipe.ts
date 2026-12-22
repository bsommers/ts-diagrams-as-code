/**
 * Example architecture: Auto-Laid-Out ISA-88 Batch Recipe Hierarchy (MANUFACTURING domain).
 *
 * ISA-88 separates what to make from the equipment that makes it. A general
 * recipe is narrowed to a site recipe and then to a master recipe for one
 * process cell; each batch runs a control recipe copied from the master. The
 * recipe's procedure breaks down into unit procedures, operations and phases,
 * and each phase is executed by an equipment phase in an equipment module of
 * the unit. The layered engine places every node from the edges alone.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out ISA-88 Batch Recipe Hierarchy", { theme: "dracula", layout: "auto" }, (diag) => {
    let general!: Shape, site!: Shape, master!: Shape, control!: Shape;
    diag.group("Recipe Types", () => {
      general = diag.shape("General Recipe", { icon: "document" });
      site = diag.shape("Site Recipe", { icon: "document" });
      master = diag.shape("Master Recipe", { icon: "document" });
      control = diag.shape("Control Recipe\n(one batch)", { icon: "document" });
    });

    let procedure!: Shape, unitProc!: Shape, charge!: Shape, react!: Shape, add!: Shape, transfer!: Shape, heat!: Shape, pump!: Shape;
    diag.group("Procedural Control", () => {
      procedure = diag.shape("Procedure\nMake Batch", { icon: "workflow" });
      unitProc = diag.shape("Unit Procedure\nReactor R-101", { icon: "workflow" });
      charge = diag.shape("Operation\nCharge", { icon: "workflow" });
      react = diag.shape("Operation\nReact", { icon: "workflow" });
      add = diag.shape("Phase\nAdd Solvent", { icon: "queue" });
      transfer = diag.shape("Operation\nTransfer", { icon: "workflow" });
      heat = diag.shape("Phase\nHeat to Setpoint", { icon: "queue" });
      pump = diag.shape("Phase\nPump to Hold Tank", { icon: "queue" });
    });

    let dosing!: Shape, jacket!: Shape, pumpEm!: Shape;
    diag.group("Physical Model", () => {
      dosing = diag.shape("Equipment Module\nDosing", { icon: "plc" });
      jacket = diag.shape("Equipment Module\nJacket Heating", { icon: "plc" });
      pumpEm = diag.shape("Equipment Module\nTransfer Pump", { icon: "plc" });
    });

    diag.edge("localise").connect(general, site);
    diag.edge("to cell").connect(site, master);
    diag.edge("per batch").connect(master, control);
    diag.edge("runs").connect(control, procedure);
    diag.edge().connect(procedure, unitProc);
    diag.edge().connect(unitProc, charge);
    diag.edge().connect(unitProc, react);
    diag.edge().connect(unitProc, transfer);
    diag.edge().connect(charge, add);
    diag.edge().connect(transfer, pump);
    diag.edge().connect(react, heat);
    diag.edge("executes on").connect(add, dosing);
    diag.edge("executes on").connect(heat, jacket);
    diag.edge("executes on").connect(pump, pumpEm);
  });
}

runIfMain(import.meta.url, diagram);
