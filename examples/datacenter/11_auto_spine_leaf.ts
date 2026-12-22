/** Example architecture: Auto-Laid-Out Spine-Leaf Fabric (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Spine-Leaf Fabric", { theme: "blueprint", layout: "auto", direction: "TB" }, (diag) => {
    let spine_1!: Shape, spine_2!: typeof spine_1;
    let leaf_1!: typeof spine_1, leaf_2!: typeof spine_1, leaf_3!: typeof spine_1;
    let rack_a!: typeof spine_1, rack_b!: typeof spine_1, rack_c!: typeof spine_1;
    diag.group("Spine", (_g) => {
      spine_1 = diag.shape("Spine 1", { icon: "switch" });
      spine_2 = diag.shape("Spine 2", { icon: "switch" });
    });
    diag.group("Leaf", (_g) => {
      leaf_1 = diag.shape("Leaf 1", { icon: "switch" });
      leaf_2 = diag.shape("Leaf 2", { icon: "switch" });
      leaf_3 = diag.shape("Leaf 3", { icon: "switch" });
    });
    diag.group("Racks", (_g) => {
      rack_a = diag.shape("Rack A", { icon: "server" });
      rack_b = diag.shape("Rack B", { icon: "server" });
      rack_c = diag.shape("Rack C", { icon: "server" });
    });

    for (const spine_node of [spine_1, spine_2]) {
      for (const leaf_node of [leaf_1, leaf_2, leaf_3]) {
        diag.connect(spine_node, leaf_node, { label: "40G" });
      }
    }

    diag.connect(leaf_1, rack_a, { label: "10G" });
    diag.connect(leaf_2, rack_b, { label: "10G" });
    diag.connect(leaf_3, rack_c, { label: "10G" });
  });
}

runIfMain(import.meta.url, diagram);
