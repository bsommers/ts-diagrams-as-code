/**
 * Example architecture: Automotive Plant Flow, Press to Final Assembly (MANUFACTURING domain).
 *
 * A car body moves through four shops. The press shop stamps panels; the body
 * shop welds them into a body-in-white (underbody, framing at the geometry
 * station, then closures); the paint shop pretreats, e-coats, seals and
 * top-coats it; general assembly fits trim, marries the body to the powertrain
 * or battery pack, and finishes the car for end-of-line test. Buffers between
 * the shops (the white-body and painted-body stores) decouple their downtime,
 * and the painted-body store restores the build sequence that just-in-sequence
 * suppliers deliver against.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [150.0, 64.0];
const COL = [0, 1, 2, 3, 4].map((i) => 70.0 + i * 220.0);
const ROW = [140.0, 350.0, 560.0, 750.0];

export function diagram(): Diagram {
  return Diagram.run("Automotive Plant Flow: Press, Body, Paint, Assembly", { theme: "emerald" }, (diag) => {
    const node = (label: string, icon: string, c: number, r: number, meta: Record<string, string>): Shape =>
      diag.shape(label, { width: W, height: H, icon, metadata: meta }).at(COL[c]!, ROW[r]!);

    let press!: Shape;
    diag.group("Press Shop", () => {
      press = node("Tandem Press Line", "robot", 0, 0, { output: "stamped panels" });
    });

    let underbody!: Shape, framing!: Shape, closures!: Shape;
    diag.group("Body Shop (Body-in-White)", () => {
      underbody = node("Underbody\nWelding", "robot", 1, 0, { joining: "resistance spot weld" });
      framing = node("Framing\nGeo Station", "robot", 2, 0, { fixes: "body geometry" });
      closures = node("Closures &\nRespot", "robot", 3, 0, { parts: "doors, hood, liftgate" });
    });

    const wbs = node("White Body\nStore", "queue", 4, 0, { role: "buffer" });

    let ecoat!: Shape, sealer!: Shape, topcoat!: Shape, paintInspect!: Shape;
    diag.group("Paint Shop", () => {
      ecoat = node("Pretreat &\nE-Coat", "robot", 4, 1, { layer: "corrosion protection" });
      sealer = node("Sealer &\nPrimer", "robot", 3, 1, { method: "robotic seam seal" });
      topcoat = node("Basecoat &\nClearcoat", "robot", 2, 1, { booths: "robotic bells" });
      paintInspect = node("Paint Inspection", "vision", 1, 1, { check: "surface defects" });
    });

    const pbs = node("Painted Body\nStore", "queue", 0, 1, { role: "resequence to build order" });

    let trim!: Shape, marriage!: Shape, final!: Shape, eol!: Shape;
    diag.group("General Assembly", () => {
      trim = node("Trim Line", "user", 0, 2, { work: "harness, glass, seats" });
      marriage = node("Chassis\nMarriage", "robot", 1, 2, { joins: "body to drivetrain" });
      final = node("Final Line", "user", 2, 2, { work: "fluids, wheels, doors back on" });
      eol = node("End-of-Line\nTest", "plc", 3, 2, { checks: "alignment, rolls, water" });
    });

    const yard = node("Vehicle Yard", "dashboard", 4, 2, { next: "ship to dealer" });
    const jis = node("JIS Supplier\nSeats & Cockpit", "message", 0, 3, { delivery: "just in sequence" });
    const powertrain = node("Powertrain /\nBattery Sub-Assy", "robot", 1, 3, { variant: "ICE or EV" });

    diag.edge("panels").connect(press, underbody);
    diag.edge().connect(underbody, framing);
    diag.edge().connect(framing, closures);
    diag.edge().connect(closures, wbs);
    diag.edge("BIW").connect(wbs, ecoat);
    diag.edge().connect(ecoat, sealer);
    diag.edge().connect(sealer, topcoat);
    diag.edge().connect(topcoat, paintInspect);
    diag.edge().connect(paintInspect, pbs);
    diag.edge("sequenced bodies").connect(pbs.anchor("bottom", 0.85), trim.anchor("top", 0.85));
    diag.edge().connect(trim, marriage);
    diag.edge().connect(marriage, final);
    diag.edge().connect(final, eol);
    diag.edge("pass").connect(eol, yard);
    diag.edge("seats").connect(jis, trim);
    diag.edge("drivetrain").connect(powertrain, marriage);
  });
}

runIfMain(import.meta.url, diagram);
