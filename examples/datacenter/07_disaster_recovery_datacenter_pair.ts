/** Example architecture: Metro Disaster Recovery Datacenter Pair (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Metro Disaster Recovery Datacenter Pair", { theme: "crimson" }, (diag) => {
    let dc_east_compute!: Shape, dc_east_san!: Shape, dwdm!: Shape, dc_west_san!: Shape, dc_west_compute!: Shape, dr_orchestrator!: Shape;
    const g_1 = diag.group("East Datacenter (Active)", (_g) => {
      dc_east_compute = diag.add(new Shape("dc_east_compute", "Primary DC Compute Farm", { icon: "cluster", vms: "2,500 Production VMs" })) as Shape;
      dc_east_san = diag.add(new Shape("dc_east_san", "Primary All-Flash Array", { icon: "storage_array", rpo: "Zero Data Loss" })) as Shape;
      dc_east_san.below(dc_east_compute, { margin: 30 });
    });
    const g_2 = diag.group("Inter-DC Transport", (_g) => {
      dwdm = diag.add(new Shape("dwdm", "Dark Fiber DWDM Metro Link", { icon: "router", latency: "0.8ms Round-Trip" })) as Shape;
    });
    const g_3 = diag.group("West Datacenter (Standby)", (_g) => {
      dc_west_san = diag.add(new Shape("dc_west_san", "Standby Array Replica", { icon: "storage_array", sync: "Synchronous Mirror" })) as Shape;
      dc_west_compute = diag.add(new Shape("dc_west_compute", "Standby Recovery Compute", { icon: "cluster", hosts: "Cold Standby Farm" })) as Shape;
      dc_west_compute.below(dc_west_san, { margin: 30 });
    });
    const g_4 = diag.group("DR Automation", (_g) => {
      dr_orchestrator = diag.add(new Shape("dr_orchestrator", "Disaster Recovery Orchestrator", { icon: "workflow", failover: "1-Click Runbook" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(dc_east_compute, dc_east_san, { label: "SAN Fiber Channel", style: "solid" });
    diag.connect(dc_east_san, dwdm, { label: "Synchronous Replication", style: "solid" });
    diag.connect(dwdm, dc_west_san, { label: "DWDM Wavelength", style: "solid" });
    diag.connect(dr_orchestrator, dc_west_compute, { label: "Automated Power On", style: "dashed" });
    diag.connect(dr_orchestrator, dc_west_san, { label: "Promote LUNs", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
