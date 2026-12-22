/** Example architecture: Modular Edge Micro-Datacenter Container (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Modular Edge Micro-Datacenter Container", { theme: "blueprint" }, (diag) => {
    let env_sensors!: Shape, fire_suppress!: Shape, ups_lithium!: Shape, hyperconverged!: Shape, cellular_oob!: Shape;
    const g_1 = diag.group("Facilities Automation", (_g) => {
      env_sensors = diag.add(new Shape("env_sensors", "Environmental & Smoke Sensors", { icon: "sensor", detection: "VESDA Laser Air" })) as Shape;
      fire_suppress = diag.add(new Shape("fire_suppress", "Clean Agent Fire Extinguishing", { icon: "shield", agent: "Novec 1230" })) as Shape;
      fire_suppress.below(env_sensors, { margin: 30 });
    });
    const g_2 = diag.group("Critical Power", (_g) => {
      ups_lithium = diag.add(new Shape("ups_lithium", "Modular Lithium-Ion UPS (10kVA)", { icon: "ups", runtime: "45 Minutes" })) as Shape;
    });
    const g_3 = diag.group("Compute & Virtualization", (_g) => {
      hyperconverged = diag.add(new Shape("hyperconverged", "3-Node Proxmox Micro-Cluster", { icon: "cluster", storage: "Ceph Full Mesh" })) as Shape;
    });
    const g_4 = diag.group("Remote Management", (_g) => {
      cellular_oob = diag.add(new Shape("cellular_oob", "5G Out-of-Band Gateway", { icon: "router", failover: "Dual SIM Cellular" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(env_sensors, fire_suppress, { label: "Interlock Trigger", style: "dashed" });
    diag.connect(ups_lithium, hyperconverged, { label: "AC Power Feed", style: "solid" });
    diag.connect(hyperconverged, cellular_oob, { label: "Remote IPMI Console", style: "solid" });
    diag.connect(env_sensors, cellular_oob, { label: "Telemetry Telemetry", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
