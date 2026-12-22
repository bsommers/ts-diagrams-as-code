/** Example architecture: Datacenter In-Row CRAC & Cooling Loops (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Datacenter In-Row CRAC & Cooling Loops", { theme: "nord" }, (diag) => {
    let hot_aisle!: Shape, crac1!: Shape, crac2!: Shape, water_loop!: Shape, chiller!: Shape, towers!: Shape;
    const g_1 = diag.group("Containment Zone", (_g) => {
      hot_aisle = diag.add(new Shape("hot_aisle", "Hot Aisle Enclosure (38°C)", { icon: "cooling", exhaust: "Encapsulated Airflow" })) as Shape;
    });
    const g_2 = diag.group("Cooling Units", (_g) => {
      crac1 = diag.add(new Shape("crac1", "In-Row CRAC Unit 01", { icon: "cooling", fan: "Variable Speed EC Fans" })) as Shape;
      crac2 = diag.add(new Shape("crac2", "In-Row CRAC Unit 02", { icon: "cooling", fan: "Variable Speed EC Fans" })) as Shape;
      crac2.below(crac1, { margin: 30 });
    });
    const g_3 = diag.group("Central Plant", (_g) => {
      water_loop = diag.add(new Shape("water_loop", "Chilled Water Primary Loop", { icon: "cooling", temperature: "7°C Supply / 14°C Return" })) as Shape;
      chiller = diag.add(new Shape("chiller", "Variable Speed Centrifugal Chiller", { icon: "cooling", cop: "6.2 COP Efficiency" })) as Shape;
      chiller.below(water_loop, { margin: 30 });
    });
    const g_4 = diag.group("External Plant", (_g) => {
      towers = diag.add(new Shape("towers", "Rooftop Evaporative Cooling Towers", { icon: "cooling", wet_bulb: "24°C Design" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(hot_aisle, crac1, { label: "Duct Intake", style: "solid" });
    diag.connect(hot_aisle, crac2, { label: "Duct Intake", style: "solid" });
    diag.connect(crac1, water_loop, { label: "Heat Exchange", style: "solid" });
    diag.connect(crac2, water_loop, { label: "Heat Exchange", style: "solid" });
    diag.connect(water_loop, chiller, { label: "Chilled Water Feed", style: "solid" });
    diag.connect(chiller, towers, { label: "Condenser Water Loop", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
