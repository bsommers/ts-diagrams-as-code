/**
 * McCabe-Thiele diagram for the benzene-toluene column of figure 2.
 *
 * Equilibrium for constant relative volatility alpha = 2.5 is
 * y = alpha x / (1 + (alpha - 1) x). With reflux ratio R = 2 the rectifying line
 * is y = R x/(R+1) + xD/(R+1); the feed is saturated liquid, so the q-line is the
 * vertical x = zF; and the stripping line joins (xB, xB) to the point where the
 * rectifying line meets the q-line. Stages are stepped from the top, switching to
 * the stripping line at the feed intersection. The minimum reflux ratio comes
 * from the equilibrium point on the q-line.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Plot } from "../../src/plot.js";
import { runIfMain } from "../_run.js";

const [ALPHA, R] = [2.5, 2.0];
const [XD, ZF, XB] = [0.95, 0.5, 0.05];
const [BLUE, RED, GREEN, GREY, INK] = ["#1F4E8C", "#A33A3A", "#2E6B3F", "#777777", "#111111"];

/** Python `format(x, "g")` for the short values used here. */
const fmtG = (x: number): string => String(Number(x.toPrecision(6)));

function eq(x: number): number {
  return (ALPHA * x) / (1 + (ALPHA - 1) * x);
}

function eqInv(y: number): number {
  return y / (ALPHA - (ALPHA - 1) * y);
}

function rect(x: number): number {
  return (R / (R + 1)) * x + XD / (R + 1);
}

function stripLine(x: number): number {
  const yq = rect(ZF);
  const slope = (yq - XB) / (ZF - XB);
  return XB + slope * (x - XB);
}

function op(x: number): number {
  return x >= ZF ? rect(x) : stripLine(x);
}

/** Staircase vertices from (xD, xD) and the number of stages to reach xB. */
function steps(): [[number, number][], number, number | null] {
  const pts: [number, number][] = [[XD, XD]];
  let x = XD;
  let y = XD;
  let n = 0;
  let feed: number | null = null;
  while (x > XB && n < 60) {
    const xNew = eqInv(y);
    pts.push([xNew, y]);
    n += 1;
    if (feed === null && xNew < ZF) feed = n;
    y = op(xNew);
    x = xNew;
    pts.push([x, Math.max(y, XB)]);
  }
  return [pts, n, feed];
}

export function diagram(): Diagram {
  const [pts, nStages, feed] = steps();
  const yq = rect(ZF);
  const slopeMin = (XD - eq(ZF)) / (XD - ZF); // rectifying slope at the pinch on the q-line
  const rMin = slopeMin / (1 - slopeMin);
  return Diagram.run("McCabe-Thiele Diagram, Benzene / Toluene", { theme: "paper" }, (d) => {
    const p = new Plot(d, { x: [0, 1], y: [0, 1], origin: [100.0, 560.0], size: [500.0, 500.0] });
    p.grid({ xstep: 0.1, ystep: 0.1 });
    p.axes({ xlabel: "liquid mole fraction benzene $x$", ylabel: "vapour mole fraction $y$", xstep: 0.1, ystep: 0.1, throughZero: false });
    p.line([0, 0], [1, 1], { stroke: GREY, width: 1.2, dash: "6,4" });
    p.function(eq, 0, 1, { stroke: BLUE, width: 2.8 });
    p.line([XD, rect(XD)], [ZF, yq], { stroke: RED, width: 2.0 });
    p.line([ZF, yq], [XB, XB], { stroke: GREEN, width: 2.0 });
    p.line([ZF, ZF], [ZF, yq], { stroke: GREY, width: 1.4, dash: "3,3" });
    p.polyline(pts, { stroke: INK, width: 1.3 });
    // Stage numbers beside the horizontal step of each stage.
    for (let k = 0; k < nStages; k++) {
      const [xa, ya] = pts[2 * k]!;
      const [xb] = pts[2 * k + 1]!;
      if (k < nStages - 1) {
        p.label(xb, ya, String(k + 1), { dx: -8, dy: -4, anchor: "bottom_right", size: 11 });
      } else {
        // the last step hugs the axes, so its number goes just below the diagonal
        p.label(xa + 0.02, ya - 0.03, String(k + 1), { anchor: "left_center", size: 11 });
      }
    }
    for (const [x, name] of [[XB, "$x_B$"], [ZF, "$z_F$"], [XD, "$x_D$"]] as const) {
      p.vline(x, { stroke: GREY, dash: "2,3", width: 0.8 });
      p.label(x, x !== XB ? 1.0 : 0.95, name, {
        dx: x !== XB ? 0 : 5, dy: x !== XB ? -6 : 0, anchor: x !== XB ? "bottom_center" : "left_center", size: 13,
      });
    }
    p.dot(ZF, yq, { radius: 4, fill: "#FFFFFF", stroke: INK });
    p.label(0.05, 0.78, "equilibrium curve\n$\\alpha$ = 2.5", { anchor: "left_center", size: 13, color: BLUE });
    p.label(0.72, 0.55, "rectifying line\nslope $R/(R+1)$", { dx: 0, anchor: "left_center", size: 12, color: RED });
    p.label(0.3, 0.14, "stripping line", { dx: -4, dy: 34, anchor: "left_center", size: 12, color: GREEN });
    p.label(ZF, 0.43, "q-line", { dx: 6, anchor: "left_center", size: 12, color: GREY });
    p.label(0.62, 0.5, "$y = x$", { dx: 0, dy: 0, anchor: "left_center", size: 12, color: GREY });
    // Data panel.
    const x0 = 650;
    d.text(
      "**Design basis**\n" +
        `$x_D$ = ${pyFormatFixed(XD, 2)}, $z_F$ = ${pyFormatFixed(ZF, 2)}, $x_B$ = ${pyFormatFixed(XB, 2)}\n` +
        "saturated liquid feed, $q = 1$\n" +
        `reflux ratio $R = ${fmtG(R)}$\n` +
        `$R_{\\mathrm{min}} = ${pyFormatFixed(rMin, 2)}$, so $R/R_{\\mathrm{min}} = ${pyFormatFixed(R / rMin, 2)}$\n` +
        `rectifying line meets the q-line at $y = ${pyFormatFixed(yq, 3)}$\n\n` +
        `**Theoretical stages: ${nStages}**\n` +
        `feed on stage ${feed ?? "None"} from the top\n` +
        "(includes the reboiler)",
      { size: 13, lineHeight: 1.5 },
    ).at(x0, 110, "top_left");
    d.text(
      "Stage efficiency of about 55 % turns\n" + `${nStages} stages into ${Math.ceil(nStages / 0.55)} real trays.`,
      { size: 12, italic: true, font: "serif" },
    ).at(x0, 360, "top_left");
    d.caption("**Figure 9:** McCabe-Thiele construction with stage steps between the equilibrium curve and the operating lines", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
