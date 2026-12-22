/** Example architecture: Ransomware Defense & Optical Air-Gapped Vault (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Ransomware Defense & Optical Air-Gapped Vault", { theme: "monochrome" }, (diag) => {
    let prod_san!: Shape, backup_mgr!: Shape;
    const g_1 = diag.group("Primary Datacenter", () => {
      prod_san = diag.add(new Shape("prod_san", "Production SAN Volume", { icon: "storage_array", storage: "NVMe-oF" })) as Shape;
      backup_mgr = diag.add(new Shape("backup_mgr", "Backup Master Node", { icon: "server", job: "Continuous Snapshot" })) as Shape;
      backup_mgr.below(prod_san, { margin: 30 });

    });
    let diode!: Shape;
    const g_2 = diag.group("Air-Gap Boundary", () => {
      diode = diag.add(new Shape("diode", "Optical Data Diode", { icon: "lock", physics: "Transmit Only (Tx)" })) as Shape;

    });
    let immutable_vault!: Shape, clean_vm!: Shape;
    const g_3 = diag.group("Isolated Recovery Vault", () => {
      immutable_vault = diag.add(new Shape("immutable_vault", "Immutable WORM Vault", { icon: "vault", retention: "Object Lock Hardened" })) as Shape;
      clean_vm = diag.add(new Shape("clean_vm", "Cleanroom Analysis VM", { icon: "malware_scan", scan: "YARA Malware Heuristics" })) as Shape;
      clean_vm.below(immutable_vault, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Snapshot Export", { style: "solid" }).connect(prod_san, backup_mgr);
    diag.edge("Unidirectional Tx", { style: "solid" }).connect(backup_mgr, diode);
    diag.edge("Zero-ACK Pulse", { style: "solid" }).connect(diode, immutable_vault);
    diag.edge("Read-Only Mount", { style: "solid" }).connect(immutable_vault, clean_vm);
  });
}

runIfMain(import.meta.url, diagram);
