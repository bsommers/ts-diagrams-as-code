/** Example architecture: Metro DWDM Optical Transport Ring (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Metro DWDM Optical Transport Ring", { theme: "iiot_light" }, (diag) => {
    let roadm_w!: Shape, roadm_e!: Shape, roadm_s!: Shape, patch_bay!: Shape, transponder!: Shape;
    const g_1 = diag.group("West Datacenter Node", (_g) => {
      roadm_w = diag.add(new Shape("roadm_w", "ROADM Metro West", { icon: "fiber_optic", waves: "96 C-Band Channels" })) as Shape;
    });
    const g_2 = diag.group("East Datacenter Node", (_g) => {
      roadm_e = diag.add(new Shape("roadm_e", "ROADM Metro East", { icon: "fiber_optic", waves: "96 C-Band Channels" })) as Shape;
    });
    const g_3 = diag.group("South Aggregation Hub", (_g) => {
      roadm_s = diag.add(new Shape("roadm_s", "ROADM Metro South", { icon: "fiber_optic", amp: "EDFA In-Line Amp" })) as Shape;
      patch_bay = diag.add(new Shape("patch_bay", "Optical Patch Panel", { icon: "patch_panel", capacity: "144-Fiber LC/APC" })) as Shape;
      patch_bay.below(roadm_s, { margin: 30 });
    });
    const g_4 = diag.group("Client Framing Tier", (_g) => {
      transponder = diag.add(new Shape("transponder", "100G Muxponder", { icon: "switch", client: "10x 10GbE into 100G OTU4" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(roadm_w, roadm_e, { label: "Dark Fiber 45km", style: "solid" });
    diag.connect(roadm_e, roadm_s, { label: "Dark Fiber 60km", style: "solid" });
    diag.connect(roadm_s, roadm_w, { label: "Dark Fiber 38km", style: "solid" });
    diag.connect(roadm_s, patch_bay, { label: "Structured Patching", style: "solid" });
    diag.connect(patch_bay, transponder, { label: "Client Hand-off", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
