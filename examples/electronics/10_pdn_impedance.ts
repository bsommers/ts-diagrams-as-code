/**
 * Power delivery network impedance: capacitor groups hand off to keep |Z| under a target.
 *
 * A 1 V rail with a 10 A load step and 5% allowed ripple needs |Z| below 5 mOhm. Five capacitor
 * groups (bulk, mid, low, fine, high-frequency) are modelled as series RLC branches in parallel
 * with the VRM output impedance; the plot shows each branch, the total seen by the die and the
 * anti-resonance peaks between groups.
 */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyFormatFixed, pyFormatG } from "../../src/py/format.js";
import { pyHypot, pyPow } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";
import { WHITE, WIRE, capacitor, ground, seg } from "./_symbols.js";

type Cx = [number, number];

const [V_NOM, RIPPLE, DI] = [1.0, 0.05, 10.0]; // volt, fraction allowed, ampere load step
const [R_VRM, F_VRM] = [2e-3, 1e5]; // VRM output resistance (ohm) and loop bandwidth (Hz)
const [F_LO, F_HI] = [500.0, 1e8];
// (name, count, C farad, ESR ohm, ESL henry, colour)
const GROUPS: [string, number, number, number, number, string][] = [
  ["bulk", 2, 470e-6, 8e-3, 4e-9, "#1F2F57"],
  ["mid", 8, 22e-6, 3e-3, 1.2e-9, "#2B7A78"],
  ["low", 16, 2.2e-6, 4e-3, 0.8e-9, "#7A4B9C"],
  ["fine", 16, 0.47e-6, 8e-3, 0.5e-9, "#C26A1B"],
  ["hf", 40, 100e-9, 25e-3, 0.5e-9, "#2F6B3A"],
];
const [RED, GREY] = ["#9C2F2F", "#8A8F9C"];
const fx = (x: number, d: number): string => pyFormatFixed(x, d);

/** Python complex division (CPython `_Py_c_quot`). */
function cdiv(a: Cx, b: Cx): Cx {
  const [abr, abi] = [Math.abs(b[0]), Math.abs(b[1])];
  if (abr >= abi) {
    const ratio = b[1] / b[0];
    const denom = b[0] + b[1] * ratio;
    return [(a[0] + a[1] * ratio) / denom, (a[1] - a[0] * ratio) / denom];
  }
  const ratio = b[0] / b[1];
  const denom = b[0] * ratio + b[1];
  return [(a[0] * ratio + a[1]) / denom, (a[1] * ratio - a[0]) / denom];
}

function vrmZ(f: number): Cx {
  return [R_VRM * 1 - 0 * (f / F_VRM), R_VRM * (f / F_VRM) + 0 * 1];
}

function groupZ(f: number, n: number, c: number, esr: number, esl: number): Cx {
  const w = 2 * Math.PI * f;
  return cdiv([esr, w * esl - 1 / (w * c)], [n, 0]);
}

function totalZ(f: number): Cx {
  let y = cdiv([1, 0], vrmZ(f));
  for (const [, n, c, esr, esl] of GROUPS) {
    const g = cdiv([1, 0], groupZ(f, n, c, esr, esl));
    y = [y[0] + g[0], y[1] + g[1]];
  }
  return cdiv([1, 0], y);
}

const cabs = (z: Cx): number => pyHypot(z[0], z[1]);

function unit(v: number): string {
  return v >= 1e-6 ? `${pyFormatG(v * 1e6)} $\\mu$F` : `${pyFormatG(v * 1e9)} nF`;
}

export function diagram(): Diagram {
  const zTarget = (RIPPLE * V_NOM) / DI;
  const fs: number[] = [];
  for (let i = 0; i < 801; i++) fs.push(F_LO * pyPow(F_HI / F_LO, i / 800));
  const zs = fs.map((f) => cabs(totalZ(f)));
  const peaks: [number, number][] = [];
  for (let i = 1; i < 800; i++) if (zs[i]! > zs[i - 1]! && zs[i]! > zs[i + 1]!) peaks.push([fs[i]!, zs[i]!]);
  let worst = 0;
  for (let i = 1; i < fs.length; i++) if (zs[i]! > zs[worst]!) worst = i;
  const [rail, gnd] = [120.0, 250.0];
  const xs = GROUPS.map((_, k) => 215.0 + 105.0 * k);
  return Diagram.run("Power delivery network impedance", { theme: "paper" }, (diag) => {
    const text = (s: string, x: number, yy: number, anchor = "center", size = 13, color?: string): void => {
      diag.text(s, color === undefined ? { size } : { size, color }).at(x, yy, anchor);
    };

    const xDie = xs[xs.length - 1]! + 80;
    const wires: string[] = [seg([150, rail], [xDie, rail]), seg([105, rail + 40], [105, gnd], [xDie + 55, gnd], [xDie + 55, rail + 60])];
    for (const x of xs) wires.push(seg([x, rail], [x, rail + 30]), seg([x, rail + 90], [x, gnd]));
    diag.path(wires.join(" "), { style: WIRE });
    for (const x of xs) {
      diag.path(capacitor([x, rail + 30], [x, rail + 90]), { style: WIRE });
      diag.point(x, rail, { dot: true, radius: 4 });
      diag.point(x, gnd, { dot: true, radius: 4 });
    }
    diag.path(ground(170, gnd), { style: WIRE });
    for (const [x0, y0, x1, y1] of [[60, rail - 20, 150, rail + 40], [xDie, rail - 30, xDie + 110, rail + 60]] as [number, number, number, number][]) {
      diag.polygon([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { style: WHITE });
    }
    text("**VRM**", 105, rail - 6, "center", 14);
    text(`${pyFormatG(R_VRM * 1e3)} m$\\Omega$`, 105, rail + 14, "center", 12);
    text("**Die**", xDie + 55, rail - 8, "center", 14);
    text(`$\\Delta I$ = ${pyFormatG(DI)} A`, xDie + 55, rail + 14, "center", 12);
    text(`${pyFormatG(V_NOM)} V rail`, 200, rail - 10, "bottom_center", 12, "#555555");
    GROUPS.forEach(([name, n, c, esr, esl, colour], k) => {
      const x = xs[k]!;
      text(`**${name}**`, x + 24, rail + 60, "left_center", 12, colour);
      text(`${n} \u00d7 ${unit(c)}\nESR ${pyFormatG(esr * 1e3)} m$\\Omega$\nESL ${pyFormatG(esl * 1e9)} nH`, x, gnd + 14, "top_center", 11);
    });

    const p = new Plot(diag, { x: [F_LO, F_HI], y: [0.1, 1000.0], origin: [100, 740], size: [560, 300], xscale: "log", yscale: "log" });
    p.grid();
    p.axes({ xlabel: "$f$ (Hz)", ylabel: "$|Z|$ (m$\\Omega$)", throughZero: false });
    p.function((f) => cabs(vrmZ(f)) * 1e3, { stroke: GREY, width: 1.3, dash: "5,4", n: 300 });
    for (const [, n, c, esr, esl, colour] of GROUPS) {
      p.function((f) => cabs(groupZ(f, n, c, esr, esl)) * 1e3, { stroke: colour, width: 1.2, n: 300 });
    }
    p.function((f) => cabs(totalZ(f)) * 1e3, { stroke: "#111111", width: 2.8, n: 600 });
    p.hline(zTarget * 1e3, { stroke: RED, dash: "6,4", width: 1.5 });
    p.label(F_LO, zTarget * 1e3, `$Z_{target}$ = ${pyFormatG(zTarget * 1e3)} m$\\Omega$`, { size: 12, anchor: "bottom_left", dx: 8, dy: -4, color: RED });
    for (const [f, z] of peaks) p.dot(f, z * 1e3, { radius: 3.2 });
    const entries: [string, string, string][] = [["total $|Z|$ seen by the die", "#111111", ""], ["VRM (loop bandwidth 100 kHz)", GREY, "5,4"]];
    for (const [name, n, c, , esl, colour] of GROUPS) {
      const srf = 1 / (2 * Math.PI * Math.sqrt(((esl / n) * c) * n));
      entries.push([`${name}: SRF ${pyFormatG(srf / 1e6, 2)} MHz`, colour, ""]);
    }
    p.legend(entries, [740, 420], { size: 11 });
    text(
      `**Target** $Z_{target} = \\Delta V / \\Delta I = (${pyFormatG(RIPPLE * 100)}\\% \\times ${pyFormatG(V_NOM)}\\,\\mathrm{V}) / ${pyFormatG(DI)}\\,\\mathrm{A} = ${pyFormatG(zTarget * 1e3)}$ m$\\Omega$\n` +
        `Worst case from ${pyFormatG(F_LO)} Hz to ${pyFormatG(F_HI / 1e6)} MHz: ${fx(zs[worst]! * 1e3, 2)} m$\\Omega$ at ${fx(fs[worst]! / 1e6, 0)} MHz\n` +
        `(margin ${fx((1 - zs[worst]! / zTarget) * 100, 0)}%), set by the ESL of the last group\n` +
        "Anti-resonance peaks (dots): " + peaks.map(([f, z]) => `${pyFormatG(f / 1e6, 2)} MHz (${fx(z * 1e3, 1)})`).join(", ") + " m$\\Omega$\n" +
        `Branch $|Z| = \\sqrt{ESR^2 + (\\omega\\,ESL - 1/\\omega C)^2} / n$, in parallel with the VRM`,
      740, 580, "top_left", 12,
    );
    diag.caption("**Figure 10:** Capacitor groups hand off to one another to keep the PDN impedance under the target from DC to 100 MHz", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
