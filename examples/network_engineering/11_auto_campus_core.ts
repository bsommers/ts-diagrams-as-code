/** Example architecture: Auto-Laid-Out Campus Core (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Campus Core", { theme: "emerald", layout: "auto", direction: "TB" }, (diag) => {
    const internet = diag.shape("Internet", { icon: "cloud" });
    const edge_router = diag.shape("Edge Router", { icon: "router" });
    const core_switch = diag.shape("Core Switch", { icon: "switch" });
    const dist_a = diag.shape("Distribution A", { icon: "switch" });
    const dist_b = diag.shape("Distribution B", { icon: "switch" });
    const access_a = diag.shape("Access A", { icon: "switch" });
    const access_b = diag.shape("Access B", { icon: "switch" });
    diag.connect(internet, edge_router, { label: "BGP" });
    diag.connect(edge_router, core_switch);
    diag.connect(core_switch, dist_a);
    diag.connect(core_switch, dist_b);
    diag.connect(dist_a, access_a);
    diag.connect(dist_b, access_b);
  });
}

runIfMain(import.meta.url, diagram);
