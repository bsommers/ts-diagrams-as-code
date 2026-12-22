/** Simple distillation apparatus (chemistry domain): boiling flask, still head with thermometer, Liebig condenser and receiver. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff } from "../../src/py/format.js";
import { pyCos, pyHypot, pyPow, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [INK, WATER, GLASS, LIQUID] = ["#1F2F57", "#CFE0F2", "#FFFFFF", "#F2E3B8"];
const [RED, BLUE] = ["#9C2F2F", "#2F5FA8"];
const [HEAD_X, JUNCTION_Y] = [200.0, 228.0]; // still head axis and side-arm height
const SLOPE = 0.34; // condenser drop per px of run
const END_X = 640.0; // where the condenser tube ends
const BENCH_Y = 560.0;

function onAxis(x: number): Pt {
  return [x, JUNCTION_Y + SLOPE * (x - HEAD_X)];
}

/** Python `str(n)` of an int. */
const s = (n: number): string => String(n);

/** Round-bottom flask outline: neck lines joined by the large arc of the circle. */
function flaskPath(cx: number, cy: number, r: number, neckTop: number, half = 15.0): string {
  const y = cy - Math.sqrt(r * r - half * half);
  return (
    `M ${ff(cx - half, 2)} ${ff(neckTop, 2)} L ${ff(cx - half, 2)} ${ff(y, 2)} ` +
    `A ${s(r)} ${s(r)} 0 1 0 ${ff(cx + half, 2)} ${ff(y, 2)} L ${ff(cx + half, 2)} ${ff(neckTop, 2)}`
  );
}

function liquidPath(cx: number, cy: number, r: number, level: number): string {
  const half = Math.sqrt(r * r - pyPow(level - cy, 2));
  return (
    `M ${ff(cx - half, 2)} ${ff(level, 2)} L ${ff(cx + half, 2)} ${ff(level, 2)} ` +
    `A ${s(r)} ${s(r)} 0 0 1 ${ff(cx - half, 2)} ${ff(level, 2)} Z`
  );
}

function circle(diag: Diagram, x: number, y: number, r: number, fill: string, stroke = INK, width = 1.0, z = 3): void {
  const pts: Pt[] = [];
  for (let k = 0; k < 24; k++) pts.push([x + r * pyCos((k * Math.PI) / 12), y + r * pySin((k * Math.PI) / 12)]);
  diag.polygon(pts, { style: new Style({ fill, stroke, strokeWidth: width }), z });
}

export function diagram(): Diagram {
  const [ux, uy] = [1 / pyHypot(1, SLOPE), SLOPE / pyHypot(1, SLOPE)];
  return Diagram.run("Simple distillation apparatus", { theme: "paper" }, (diag) => {
    const k = new Draft(diag, { ink: INK, size: 13 });
    const solid = (w: number, c = INK, fill = "none"): Style => new Style({ fill, stroke: c, strokeWidth: w });

    // Bench, lab jack and heater.
    diag.polyline([[40, BENCH_Y], [820, BENCH_Y]], { style: solid(2.4) });
    diag.polygon([[130, 468], [270, 468], [270, BENCH_Y], [130, BENCH_Y]], { style: solid(1.4, INK, "#E6E6E6"), z: 0 });
    diag.polygon([[120, 432], [280, 432], [280, 468], [120, 468]], { style: solid(1.8, INK, "#BDBDBD"), z: 1 });
    diag.text("heater", { size: 12 }).at(200, 450, "center");

    // Retort stand and clamp holding the boiling flask by its neck.
    diag.polyline([[60, 270], [60, BENCH_Y]], { style: solid(7, "#555555") });
    diag.polyline([[60, 270], [60, BENCH_Y]], { style: solid(4.6, "#C9C9C9") });
    diag.polygon([[40, BENCH_Y], [110, BENCH_Y], [110, BENCH_Y - 8], [40, BENCH_Y - 8]], { style: solid(1.4, INK, "#C9C9C9") });
    diag.polyline([[60, 283], [184, 283]], { style: solid(5, "#555555") });
    diag.polygon([[184, 273], [216, 273], [216, 293], [184, 293]], { style: solid(1.6, "#555555", "#D9D9D9"), z: 3 });

    // Boiling flask with liquid, stir-free boiling chips and bubbles.
    diag.path(liquidPath(200, 365, 62, 372), { style: solid(0, LIQUID, LIQUID), z: 0 });
    diag.path(flaskPath(200, 365, 62, 250), { style: solid(2.0), z: 2 });
    for (const [bx, by, br] of [[180, 400, 3], [205, 410, 3.5], [222, 395, 2.5], [192, 385, 2.5], [215, 380, 3]] as const) {
      circle(diag, bx, by, br, "none", INK, 1.0, 2);
    }

    // Tubes: all dark layers first, then all white layers, so the joints read as one piece.
    const a = onAxis(HEAD_X);
    const [j0, j1] = [onAxis(305), onAxis(590)]; // water jacket extent
    const tubes: [Pt[], number, number][] = [
      [[[HEAD_X, 252], [HEAD_X, 206]], 32, 28], // still head
      [[a, [END_X + 15, onAxis(END_X + 15)[1]]], 16, 12], // side arm and condenser tube
      [[[END_X + 15, onAxis(END_X + 15)[1]], [END_X + 15, 438]], 16, 12], // drop into receiver
    ];
    diag.polyline([[j0[0] - ux * 2, j0[1] - uy * 2], [j1[0] + ux * 2, j1[1] + uy * 2]], { style: solid(46), z: 1 });
    diag.polyline([j0, j1], { style: solid(42, WATER), z: 1.5 });
    for (const [pts, wOut] of tubes) diag.polyline(pts, { style: solid(wOut), z: 2 });
    for (const [pts, , wIn] of tubes) diag.polyline(pts, { style: solid(wIn, GLASS), z: 2.5 });

    // Thermometer through a stopper, bulb level with the side arm.
    diag.polygon([[186, 200], [214, 200], [211, 214], [189, 214]], { style: solid(1.2, "#555555", "#8C8C8C"), z: 4 });
    diag.polyline([[HEAD_X, 128], [HEAD_X, JUNCTION_Y + 4]], { style: solid(7), z: 3 });
    diag.polyline([[HEAD_X, 128], [HEAD_X, JUNCTION_Y + 4]], { style: solid(4.6, GLASS), z: 3.5 });
    diag.polyline([[HEAD_X, JUNCTION_Y + 4], [HEAD_X, 178]], { style: solid(2.2, RED), z: 4 });
    circle(diag, HEAD_X, JUNCTION_Y + 5, 5.5, RED, INK, 1.0, 4);

    // Receiving flask with distillate and a drip from the tube.
    const [rx, ry] = [END_X + 15, 512];
    diag.path(liquidPath(rx, ry, 48, 524), { style: solid(0, LIQUID, LIQUID), z: 0 });
    diag.path(flaskPath(rx, ry, 48, 420), { style: solid(2.0), z: 2 });
    circle(diag, rx, 456, 2.6, LIQUID, INK, 1.0, 4);
    circle(diag, rx, 478, 2.6, LIQUID, INK, 1.0, 4);

    // Flow arrows: vapour (red) and cooling water (blue), drawn as filled heads on top of the glass.
    const arrow = (p: Pt, q: Pt, color: string, head = 9.0): void => {
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const n = pyHypot(dx, dy);
      const [vx, vy] = [dx / n, dy / n];
      const base: Pt = [q[0] - vx * head, q[1] - vy * head];
      diag.polyline([p, base], { style: solid(2.0, color), z: 5 });
      diag.polygon(
        [q, [base[0] - vy * head * 0.4, base[1] + vx * head * 0.4], [base[0] + vy * head * 0.4, base[1] - vx * head * 0.4]],
        { style: new Style({ fill: color, stroke: color, strokeWidth: 0.5 }), z: 5 },
      );
    };
    arrow([HEAD_X, 300], [HEAD_X, 266], RED);
    const sx = onAxis(250);
    arrow([sx[0] - 20, sx[1] - 20 * SLOPE], [sx[0] + 22, sx[1] + 22 * SLOPE], RED);
    const wx = onAxis(600)[0] - 8;
    arrow([wx, 420], [wx, 382], BLUE);
    const ox = onAxis(318)[0] + 6;
    arrow([ox, 246], [ox, 208], BLUE);

    // Labels with leaders.
    k.leader([HEAD_X, 140], [260, 96], "thermometer: bulb level with the side arm", { anchor: "left_center" });
    k.leader([186, 238], [150, 205], "still head", { anchor: "right_center" });
    k.leader([240, 395], [292, 395], "round-bottom flask,\nliquid and boiling chips", { anchor: "left_center" });
    k.leader([200, 500], [305, 505], "heater on a lab jack", { anchor: "left_center" });
    k.leader(onAxis(440), [400, 168], "Liebig condenser (water jacket)", { anchor: "left_center" });
    diag.text("water out\n(top)", { size: 12, color: BLUE }).at(ox, 196, "bottom_center");
    diag.text("cold water in\n(bottom)", { size: 12, color: BLUE }).at(wx, 426, "top_center");
    k.leader([rx + 46, 520], [745, 470], "receiving flask: distillate", { anchor: "left_center" });
    diag.text("vapour", { size: 12, color: RED }).at(sx[0] + 8, sx[1] - 26, "bottom_center");

    diag
      .text(
        "**How it works**\n" +
          "The mixture is heated to its boiling point. The more\n" +
          "volatile component evaporates first, passes through the\n" +
          "side arm, condenses in the cooled tube and drips into\n" +
          "the receiver. The thermometer reads the vapour\n" +
          "temperature, which holds steady while one\n" +
          "component distils.",
        { size: 13 },
      )
      .at(690, 110, "top_left");
    diag
      .text(
        "**Good practice**\n" +
          "Water in at the low end, so the jacket stays full.\n" +
          "Never heat a closed system: vent the receiver.\n" +
          "Simple distillation needs boiling points about\n" +
          "25 K apart or more; otherwise use a\n" +
          "fractionating column.",
        { size: 13 },
      )
      .at(690, 260, "top_left");
    diag.caption("**Figure 7:** Simple distillation apparatus: boiling flask, still head with thermometer, Liebig condenser and receiver", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
