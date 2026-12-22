/** Example architecture: Autonomous Mobile Robot (AMR) SLAM Engine (AI domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Autonomous Mobile Robot (AMR) SLAM Engine", { theme: "emerald" }, (diag) => {
    let lidar!: Shape, camera!: Shape, imu!: Shape;
    const g_1 = diag.group("Sensor Array", () => {
      lidar = diag.add(new Shape("lidar", "3D Flash LiDAR", { icon: "sensor", frequency: "20Hz 128-Beam" })) as Shape;
      camera = diag.add(new Shape("camera", "Stereo Depth Camera", { icon: "vision", fov: "120 Degree FOV" })) as Shape;
      camera.below(lidar, { margin: 30 });
      imu = diag.add(new Shape("imu", "High-Precision IMU", { icon: "sensor", axes: "6-DOF Accelerometer/Gyro" })) as Shape;
      imu.below(camera, { margin: 30 });

    });
    let ekf!: Shape;
    const g_2 = diag.group("Perception Compute", () => {
      ekf = diag.add(new Shape("ekf", "Sensor Fusion EKF", { icon: "chip", algorithm: "Extended Kalman Filter" })) as Shape;

    });
    let slam!: Shape, planner!: Shape;
    const g_3 = diag.group("Navigation Core", () => {
      slam = diag.add(new Shape("slam", "Cartographer 3D SLAM", { icon: "brain", map: "Occupancy Grid Map" })) as Shape;
      planner = diag.add(new Shape("planner", "TEB Local Planner", { icon: "workflow", obstacle_avoidance: "Dynamic" })) as Shape;
      planner.below(slam, { margin: 30 });

    });
    let motors!: Shape;
    const g_4 = diag.group("Actuation Tier", () => {
      motors = diag.add(new Shape("motors", "CAN Motor Controller", { icon: "plc", bus: "CANopen 1Mbps" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Point Cloud Data", { style: "solid" }).connect(lidar, ekf);
    diag.edge("Depth Frames", { style: "solid" }).connect(camera, ekf);
    diag.edge("Inertial Odometry", { style: "solid" }).connect(imu, ekf);
    diag.edge("Fused State Vector", { style: "solid" }).connect(ekf, slam);
    diag.edge("Robot Pose & Global Map", { style: "solid" }).connect(slam, planner);
    diag.edge("Velocity Commands (Twist)", { style: "solid" }).connect(planner, motors);
  });
}

runIfMain(import.meta.url, diagram);
