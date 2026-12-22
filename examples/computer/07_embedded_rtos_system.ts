/** Example architecture: Embedded Real-Time Operating System (RTOS) (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Embedded Real-Time Operating System (RTOS)", { theme: "monochrome" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group;
    let armMcu!: Shape, crypto!: Shape, freertos!: Shape, taskSensor!: Shape, taskComms!: Shape;
    g1 = diag.group("Silicon Core", () => {
      armMcu = diag.add(new Shape("arm_mcu", "ARM Cortex-M4 Microcontroller", { icon: "chip", clock: "168 MHz", flash: "1MB" })) as Shape;
      crypto = diag.add(new Shape("crypto", "Hardware Security Enclave", { icon: "shield", features: "Secure Boot / True RNG" })) as Shape;
      crypto.below(armMcu, { margin: 30 });
    });
    g2 = diag.group("System Software", () => {
      freertos = diag.add(new Shape("freertos", "FreeRTOS Preemptive Kernel", { icon: "workflow", tick: "1ms SysTick" })) as Shape;
    });
    g3 = diag.group("RTOS Tasks", () => {
      taskSensor = diag.add(new Shape("task_sensor", "Sensor Acquisition Task", { icon: "sensor", priority: "High (Level 3)" })) as Shape;
      taskComms = diag.add(new Shape("task_comms", "CAN Bus Protocol Task", { icon: "router", priority: "Medium (Level 2)" })) as Shape;
      taskComms.below(taskSensor, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Initialize OS", { style: "solid" }).connect(armMcu, freertos);
    diag.edge("Schedule Task", { style: "solid" }).connect(freertos, taskSensor);
    diag.edge("Schedule Task", { style: "solid" }).connect(freertos, taskComms);
    diag.edge("Sign Outgoing Packet", { style: "dashed" }).connect(taskComms, crypto);
  });
}

runIfMain(import.meta.url, diagram);
