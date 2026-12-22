/**
 * Example architecture: Semiconductor Back-End Assembly & Test Line (MANUFACTURING domain).
 *
 * Sorted wafers leave the fab for assembly and test (OSAT). The wafer is thinned,
 * mounted on tape and diced; the wafer-sort bin map tells die attach which dies
 * are good, so failed dies are never packaged. Dies are attached to a lead frame
 * or substrate strip, wire bonded and transfer molded. The strip is marked,
 * balled or plated and singulated into units, which are burned in, final tested
 * on ATE with a handler, and packed into tape and reel. Failing units go to
 * failure analysis.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const [W, H] = [140.0, 64.0];
const [X0, PITCH, GROUP_GAP] = [190.0, 190.0, 60.0];
const [ROW1, ROW2, ROW3] = [230.0, 480.0, 650.0];

/** x of column i; the second group of each row starts after a wider gap. */
function col(i: number): number {
  return X0 + i * PITCH + (i >= 3 ? GROUP_GAP : 0.0);
}

export function diagram(): Diagram {
  return Diagram.run("Semiconductor Back-End Assembly & Test Line", { theme: "solarized_light" }, (diag) => {
    const node = (label: string, icon: string, i: number, row: number, meta: Record<string, string>): Shape =>
      diag.shape(label, { width: W, height: H, icon, metadata: meta }).at(col(i), row);

    let grind!: Shape, mount!: Shape, dice!: Shape;
    diag.group("Wafer Preparation", () => {
      grind = node("Backgrind", "robot", 0, ROW1, { target: "thin to package height" });
      mount = node("Tape Mount", "robot", 1, ROW1, { carrier: "film frame" });
      dice = node("Dicing", "robot", 2, ROW1, { method: "blade, laser or stealth" });
    });

    let attach!: Shape, bond!: Shape, mold!: Shape;
    diag.group("Assembly", () => {
      attach = node("Die Attach", "robot", 3, ROW1, { material: "epoxy or DAF" });
      bond = node("Wire Bond", "robot", 4, ROW1, { wire: "Au or Cu" });
      mold = node("Mold & Cure", "robot", 5, ROW1, { process: "transfer molding" });
    });

    let mark!: Shape, ball!: Shape, singulate!: Shape;
    diag.group("Package Finish", () => {
      mark = node("Laser Mark", "robot", 5, ROW2, { content: "part, lot, date code" });
      ball = node("Ball Attach\nor Plating", "robot", 4, ROW2, { finish: "solder balls or lead plating" });
      singulate = node("Singulation", "robot", 3, ROW2, { method: "saw or punch" });
    });

    let burnIn!: Shape, finalTest!: Shape, pack!: Shape;
    diag.group("Test & Pack", () => {
      burnIn = node("Burn-In", "plc", 2, ROW2, { purpose: "screen infant mortality" });
      finalTest = node("Final Test\nATE + Handler", "chip", 1, ROW2, { temps: "hot / cold" });
      pack = node("Tape & Reel", "queue", 0, ROW2, { output: "to customer" });
    });

    const binMap = diag.shape("Wafer Sort\nBin Map", { width: W, height: H, icon: "database", metadata: { source: "probe" } }).at(
      col(3) + 40, ROW1 - 150);
    const failure = node("Failure Analysis", "vision", 1, ROW3, { tools: "X-ray, decap, SEM" });

    diag.connect([col(0) - 130, ROW1 + H / 2], grind, { routing: "direct", label: "sorted wafers" });
    diag.edge().connect(grind, mount);
    diag.edge().connect(mount, dice);
    diag.edge("diced wafer").connect(dice, attach);
    diag.edge("good-die map").connect(binMap.anchor("bottom", 0.5), attach.anchor("top", 0.786));
    diag.edge().connect(attach, bond);
    diag.edge().connect(bond, mold);
    diag.edge("molded strip").connect(mold, mark);
    diag.edge().connect(mark, ball);
    diag.edge().connect(ball, singulate);
    diag.edge("units").connect(singulate, burnIn);
    diag.edge().connect(burnIn, finalTest);
    diag.edge("pass").connect(finalTest, pack);
    diag.edge("fail bins").connect(finalTest, failure);
  });
}

runIfMain(import.meta.url, diagram);
