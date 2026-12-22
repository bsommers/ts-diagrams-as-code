/** Example architecture: Professional Workstation Hardware Topology (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Professional Workstation Hardware Topology", { theme: "iiot_light" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group, g4!: Group, g5!: Group;
    let pcHost!: Shape, display1!: Shape, display2!: Shape, keyboard!: Shape, dac!: Shape, backupSsd!: Shape;
    g1 = diag.group("Compute Core", () => {
      pcHost = diag.add(new Shape("pc_host", "Workstation Host Tower", { icon: "laptop", cpu: "AMD Ryzen 9 7950X", ram: "64GB DDR5" })) as Shape;
    });
    g2 = diag.group("Display Peripherals", () => {
      display1 = diag.add(new Shape("display1", "Primary 4K Monitor", { icon: "mobile", resolution: "3840x2160 @ 144Hz" })) as Shape;
      display2 = diag.add(new Shape("display2", "Secondary Vertical Display", { icon: "mobile", resolution: "2160x3840 @ 60Hz" })) as Shape;
      display2.below(display1, { margin: 30 });
    });
    g3 = diag.group("Input Devices", () => {
      keyboard = diag.add(new Shape("keyboard", "Custom Mechanical Keyboard", { icon: "terminal", switch: "Hot-Swap Mechanical" })) as Shape;
    });
    g4 = diag.group("Audio Hardware", () => {
      dac = diag.add(new Shape("dac", "USB High-Res DAC Audio", { icon: "router", sample: "32-bit / 384kHz" })) as Shape;
    });
    g5 = diag.group("Storage Expansion", () => {
      backupSsd = diag.add(new Shape("backup_ssd", "External NVMe RAID SSD", { icon: "storage", interface: "Thunderbolt 4 40Gbps" })) as Shape;
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 190 });
    g3.rightOf(g2, { margin: 80 });
    g4.rightOf(g3, { margin: 80 });
    g5.rightOf(g4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("DisplayPort 2.1", { style: "solid" }).connect(pcHost, display1);
    diag.edge("DisplayPort 1.4", { style: "solid" }).connect(pcHost, display2);
    diag.edge("USB-C 2.0", { style: "solid" }).connect(keyboard, pcHost);
    diag.edge("USB Audio Class 2", { style: "solid" }).connect(pcHost, dac);
    diag.edge("Thunderbolt 4", { style: "solid" }).connect(pcHost, backupSsd);
  });
}

runIfMain(import.meta.url, diagram);
