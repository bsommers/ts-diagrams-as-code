/** Example architecture: Industrial PLC Hardware & IO Subsystem (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Industrial PLC Hardware & IO Subsystem", { theme: "blueprint" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group;
    let plcCpu!: Shape, diModule!: Shape, aiModule!: Shape, relayOut!: Shape, stepper!: Shape;
    g1 = diag.group("Control CPU", () => {
      plcCpu = diag.add(new Shape("plc_cpu", "Siemens S7-1500 PLC", { icon: "plc", firmware: "v3.1", cycle: "2ms Scan" })) as Shape;
    });
    g2 = diag.group("Signal Modules", () => {
      diModule = diag.add(new Shape("di_module", "16-Channel Digital Input", { icon: "sensor", voltage: "24V DC Optical Isolation" })) as Shape;
      aiModule = diag.add(new Shape("ai_module", "8-Channel Analog Input", { icon: "sensor", signal: "4-20mA / 0-10V" })) as Shape;
      aiModule.below(diModule, { margin: 30 });
    });
    g3 = diag.group("Actuator Modules", () => {
      relayOut = diag.add(new Shape("relay_out", "Relay Output Driver", { icon: "terminal", rating: "250V AC 5A" })) as Shape;
      stepper = diag.add(new Shape("stepper", "Stepper Motor Drive Module", { icon: "chip", protocol: "Pulse / Direction 200kHz" })) as Shape;
      stepper.below(relayOut, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Backplane Bus", { style: "solid" }).connect(diModule, plcCpu);
    diag.edge("Backplane Bus", { style: "solid" }).connect(aiModule, plcCpu);
    diag.edge("Control Signals", { style: "solid" }).connect(plcCpu, relayOut);
    diag.edge("PTO Motion Pulses", { style: "solid" }).connect(plcCpu, stepper);
  });
}

runIfMain(import.meta.url, diagram);
