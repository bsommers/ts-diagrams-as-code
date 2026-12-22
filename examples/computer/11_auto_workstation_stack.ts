/** Example architecture: Auto-Laid-Out Workstation Stack (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Workstation Stack", { theme: "solarized_light", layout: "auto", direction: "TB" }, (diag) => {
    const applications = diag.shape("Applications", { icon: "laptop" });
    const runtime = diag.shape("Runtime", { icon: "server" });
    const kernel = diag.shape("Kernel", { icon: "chip" });
    const drivers = diag.shape("Drivers", { icon: "chip" });
    const hardware = diag.shape("Hardware", { icon: "server" });

    diag.edge("syscalls").connect(applications, runtime);
    diag.edge("ABI").connect(runtime, kernel);
    diag.edge("I/O").connect(kernel, drivers);
    diag.edge("MMIO").connect(drivers, hardware);
  });
}

runIfMain(import.meta.url, diagram);
