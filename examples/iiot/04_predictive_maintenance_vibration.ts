/** Example architecture: Predictive Maintenance Vibration Analysis (IIOT domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Predictive Maintenance Vibration Analysis", { theme: "blueprint" }, (diag) => {
    let sensor_x!: Shape, temp_sensor!: Shape;
    const g_1 = diag.group("Rotary Equipment", () => {
      sensor_x = diag.add(new Shape("sensor_x", "3-Axis Accelerometer", { icon: "sensor", sampling: "10kHz", axis: "X/Y/Z" })) as Shape;
      temp_sensor = diag.add(new Shape("temp_sensor", "Bearing Thermocouple", { icon: "sensor", range: "-40..150C" })) as Shape;
      temp_sensor.below(sensor_x, { margin: 30 });

    });
    let edge_dsp!: Shape, historian!: Shape;
    const g_2 = diag.group("Edge Analytics", () => {
      edge_dsp = diag.add(new Shape("edge_dsp", "DSP Anomaly Detector", { icon: "gateway", algorithm: "FFT Peak Detection" })) as Shape;
      historian = diag.add(new Shape("historian", "Plant Historian", { icon: "historian", retention: "90 Days" })) as Shape;
      historian.below(edge_dsp, { margin: 30 });

    });
    let cloud_ml!: Shape;
    const g_3 = diag.group("Cloud ML Platform", () => {
      cloud_ml = diag.add(new Shape("cloud_ml", "Predictive ML Model", { icon: "server", rul: "Remaining Useful Life" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Analog 4-20mA", { style: "solid" }).connect(sensor_x, edge_dsp);
    diag.edge("Modbus RS-485", { style: "solid" }).connect(temp_sensor, edge_dsp);
    diag.edge("OPC UA Stream", { style: "solid" }).connect(edge_dsp, historian);
    diag.edge("MQTT TLS", { style: "solid" }).connect(edge_dsp, cloud_ml);
  });
}

runIfMain(import.meta.url, diagram);
