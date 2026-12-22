/**
 * Example architecture: ISA-95 Functional Hierarchy, Levels 0 to 4 (MANUFACTURING domain).
 *
 * The ISA-95 (IEC 62264) model splits a plant into five levels, each working on
 * its own time scale. Level 4 plans the business in months to days; level 3
 * runs manufacturing operations in shifts to minutes; level 2 supervises in
 * seconds; level 1 senses and manipulates the process in milliseconds; level 0
 * is the process itself. Orders flow down the stack and actual production data
 * flows back up; the level 3 to 4 boundary is the one IEC 62264 standardises
 * (B2MML messages).
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import type { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

const WIDTH = 780.0; // every band the same width
const [W, H, GAP] = [170.0, 60.0, 70.0];
const LEVELS: [string, string, [string, string][]][] = [
  ["Level 4: Business Planning & Logistics", "Months, weeks, days",
    [["PLM", "document"], ["Supply Chain Planning", "analytics"], ["ERP", "server"]]],
  ["Level 3: Manufacturing Operations Management", "Days, shifts, hours, minutes",
    [["Quality / LIMS", "shield_check"], ["Plant Historian", "historian"], ["MES / Dispatch", "server"]]],
  ["Level 2: Monitoring & Supervisory Control", "Hours, minutes, seconds",
    [["Operator HMI", "hmi"], ["Batch Sequencer", "workflow"], ["SCADA", "scada"]]],
  ["Level 1: Sensing & Manipulation", "Seconds, milliseconds",
    [["Safety PLC", "shield"], ["DCS Controller", "plc"], ["PLC", "plc"]]],
  ["Level 0: Physical Production Process", "Continuous",
    [["Robots", "robot"], ["Drives & Valves", "gateway"], ["Sensors & Actuators", "sensor"]]],
];
const FLOWS: [string, string][] = [
  ["production schedule (B2MML)", "production performance"],
  ["work orders, recipes", "actuals, genealogy"],
  ["setpoints, sequences", "tags, alarms"],
  ["outputs", "I/O signals"],
];

export function diagram(): Diagram {
  return Diagram.run("ISA-95 Functional Hierarchy, Levels 0 to 4", { theme: "iiot_light" }, (diag) => {
    const rows: Shape[][] = [];
    const bands: Group[] = [];
    for (const [title, timescale, items] of LEVELS) {
      let shapes: Shape[] = [];
      const band = diag.band(title, { notes: [`*${timescale}*`], minWidth: WIDTH, noteWidth: 130 }, () => {
        shapes = items.map(([name, icon]) => diag.shape(name, { width: W, height: H, icon }));
        for (let i = 0; i < shapes.length - 1; i++) shapes[i + 1]!.rightOf(shapes[i]!, { margin: GAP });
      });
      rows.push(shapes);
      bands.push(band);
    }
    rows[0]![0]!.at(90, 110);
    for (let i = 0; i < bands.length - 1; i++) bands[i + 1]!.below(bands[i]!, { margin: 50 });

    // Down the right-hand column go orders, and data comes back up beside them,
    // clear of the band titles on the left.
    FLOWS.forEach(([down, up], i) => {
      const [upper, lower] = [rows[i]!, rows[i + 1]!];
      diag.edge(down).connect(upper[2]!.anchor("bottom", 0.25), lower[2]!.anchor("top", 0.25));
      diag.edge(up).connect(lower[2]!.anchor("top", 0.75), upper[2]!.anchor("bottom", 0.75));
    });
  });
}

runIfMain(import.meta.url, diagram);
