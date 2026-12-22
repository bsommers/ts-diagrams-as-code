/** Example architecture: Tier IV Concurrently Maintainable Datacenter (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Tier IV Concurrently Maintainable Datacenter", { theme: "blueprint" }, (diag) => {
    let grid_a!: Shape, grid_b!: Shape, ups_train_a!: Shape, ups_train_b!: Shape, crac_loop_a!: Shape, crac_loop_b!: Shape, mission_rack!: Shape;
    const g_1 = diag.group("Utility Service", (_g) => {
      grid_a = diag.add(new Shape("grid_a", "Substation Grid Line A", { icon: "ups", feed: "34.5kV Dedicated Feed" })) as Shape;
      grid_b = diag.add(new Shape("grid_b", "Substation Grid Line B", { icon: "ups", feed: "34.5kV Diverse Path" })) as Shape;
      grid_b.below(grid_a, { margin: 30 });
    });
    const g_2 = diag.group("Power Path A", (_g) => {
      ups_train_a = diag.add(new Shape("ups_train_a", "UPS 2(N+1) Train A", { icon: "ups", efficiency: "97% Double Conversion" })) as Shape;
    });
    const g_3 = diag.group("Power Path B", (_g) => {
      ups_train_b = diag.add(new Shape("ups_train_b", "UPS 2(N+1) Train B", { icon: "ups", efficiency: "97% Double Conversion" })) as Shape;
    });
    const g_4 = diag.group("Cooling Path A", (_g) => {
      crac_loop_a = diag.add(new Shape("crac_loop_a", "Chilled Water Path A", { icon: "cooling", pumps: "Variable Secondary" })) as Shape;
    });
    const g_5 = diag.group("Cooling Path B", (_g) => {
      crac_loop_b = diag.add(new Shape("crac_loop_b", "Chilled Water Path B", { icon: "cooling", pumps: "Variable Secondary" })) as Shape;
    });
    const g_6 = diag.group("White Space Floor", (_g) => {
      mission_rack = diag.add(new Shape("mission_rack", "Mission-Critical Server Cabinets", { icon: "server_rack", sla: "99.995% Availability" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });
    g_6.rightOf(g_5, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(grid_a, ups_train_a, { label: "Source Feed 1", style: "solid" });
    diag.connect(grid_b, ups_train_b, { label: "Source Feed 2", style: "solid" });
    diag.connect(ups_train_a, mission_rack, { label: "Power Bus Duct A", style: "solid" });
    diag.connect(ups_train_b, mission_rack, { label: "Power Bus Duct B", style: "dashed" });
    diag.connect(crac_loop_a, mission_rack, { label: "Underfloor Supply A", style: "solid" });
    diag.connect(crac_loop_b, mission_rack, { label: "Underfloor Supply B", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
