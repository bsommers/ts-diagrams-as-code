/**
 * A driven series RLC circuit, drawn from circuit symbols built as paths.
 *
 * Kirchhoff's voltage law gives L q'' + R q' + q/C = v_s(t). The resonance quantities follow from
 * R = 100 ohm, L = 10 mH and C = 1 uF: omega_0 = 1/sqrt(LC), Q = omega_0 L / R and the damping
 * ratio zeta = 1/(2Q).
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pyFormatG, pyFormatThousands } from "../../src/py/format.js";
import { pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];

const [R, L, C] = [100.0, 10e-3, 1e-6]; // ohm, henry, farad
const INK = "#111111";
const WIRE = new Style({ fill: "none", stroke: INK, strokeWidth: 2.0 });
const [LEFT, RIGHT, TOP, BOTTOM] = [110.0, 570.0, 110.0, 310.0];
const f2 = (x: number): string => pyFormatFixed(x, 2);

function seg(...pts: Pt[]): string {
  return "M " + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(" L ");
}

/** Zigzag between x0 and x1 with a 12 px lead at each end. */
function resistor(x0: number, x1: number, y: number, peaks = 6, amp = 11.0): string {
  const [a, b] = [x0 + 12, x1 - 12];
  const pts: Pt[] = [[x0, y], [a, y]];
  const step = (b - a) / peaks;
  for (let k = 0; k < peaks; k++) {
    pts.push([a + step * (k + 0.5), y + (k % 2 === 0 ? -amp : amp)]);
  }
  pts.push([b, y], [x1, y]);
  return seg(...pts);
}

/** A row of semicircular humps between two leads. */
function inductor(x0: number, x1: number, y: number, loops = 4, lead = 12.0): string {
  const [a, b] = [x0 + lead, x1 - lead];
  const r = (b - a) / loops / 2;
  let d = `M ${f2(x0)} ${f2(y)} L ${f2(a)} ${f2(y)}`;
  for (let i = 0; i < loops; i++) d += ` a ${f2(r)} ${f2(r)} 0 0 1 ${f2(2 * r)} 0`;
  return d + ` L ${f2(x1)} ${f2(y)}`;
}

/** Two parallel plates on a vertical wire from y0 to y1. */
function capacitor(x: number, y0: number, y1: number, gap = 14.0, plate = 44.0): string {
  const mid = (y0 + y1) / 2;
  const [top, bot] = [mid - gap / 2, mid + gap / 2];
  return (
    `${seg([x, y0], [x, top])} ${seg([x - plate / 2, top], [x + plate / 2, top])} ` +
    `${seg([x - plate / 2, bot], [x + plate / 2, bot])} ${seg([x, bot], [x, y1])}`
  );
}

function sine(x: number, y: number, w = 26.0, h = 9.0): string {
  const pts: Pt[] = [];
  for (let i = 0; i < 41; i++) pts.push([x - w / 2 + (w * i) / 40, y - h * pySin((2 * Math.PI * i) / 40)]);
  return seg(...pts);
}

export function diagram(): Diagram {
  const w0 = 1 / Math.sqrt(L * C);
  const f0 = w0 / (2 * Math.PI);
  const q = (w0 * L) / R;
  const zeta = 1 / (2 * q);
  const alpha = R / (2 * L);
  const wd = zeta < 1 ? w0 * Math.sqrt(1 - zeta * zeta) : 0.0;
  const midY = (TOP + BOTTOM) / 2;
  const [r0, r1] = [200.0, 290.0]; // resistor span
  const [l0, l1] = [360.0, 480.0]; // inductor span
  return Diagram.run("Series RLC circuit", { theme: "paper" }, (diag) => {
    const wires = [
      seg([LEFT, midY - 30], [LEFT, TOP], [r0, TOP]),
      seg([r1, TOP], [l0, TOP]),
      seg([l1, TOP], [RIGHT, TOP], [RIGHT, midY - 40]),
      seg([RIGHT, midY + 40], [RIGHT, BOTTOM], [LEFT, BOTTOM], [LEFT, midY + 30]),
    ];
    diag.path(wires.join(" "), { style: WIRE });
    diag.path(resistor(r0, r1, TOP), { style: WIRE });
    diag.path(inductor(l0, l1, TOP), { style: WIRE });
    diag.path(capacitor(RIGHT, midY - 40, midY + 40), { style: WIRE });
    // AC source: circle with a sine inside.
    const rad = 30.0;
    const [ra, ya] = [pyRepr(rad), pyRepr(midY)];
    diag.path(
      `M ${pyRepr(LEFT - rad)} ${ya} A ${ra} ${ra} 0 1 0 ${pyRepr(LEFT + rad)} ${ya} A ${ra} ${ra} 0 1 0 ${pyRepr(LEFT - rad)} ${ya} Z`,
      { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 2.0 }), z: 1 },
    );
    diag.path(sine(LEFT, midY), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.6 }), z: 2 });

    const text = (s: string, x: number, y: number, anchor = "center", size = 14, color?: string): void => {
      diag.text(s, color === undefined ? { size } : { size, color }).at(x, y, anchor);
    };

    text("$v_s(t)$", LEFT - rad - 10, midY, "right_center", 15);
    text(`$R = ${pyFormatG(R)}\\,\\Omega$`, (r0 + r1) / 2, TOP - 26, "bottom_center");
    text(`$L = ${pyFormatG(L * 1e3)}\\,\\mathrm{mH}$`, (l0 + l1) / 2, TOP - 26, "bottom_center");
    text(`$C = ${pyFormatG(C * 1e6)}\\,\\mu\\mathrm{F}$`, RIGHT + 40, midY, "left_center");
    // Voltage drops under each part, current arrow on the top wire.
    text("$v_R$", (r0 + r1) / 2, TOP + 24, "top_center", 14, "#9C2F2F");
    text("$v_L$", (l0 + l1) / 2, TOP + 24, "top_center", 14, "#9C2F2F");
    text("$v_C$", RIGHT - 34, midY, "right_center", 14, "#9C2F2F");
    diag.connect([LEFT + 40, TOP - 14], [LEFT + 80, TOP - 14], { routing: "direct", width: 1.6, head: "stealth" });
    text("$i(t)$", LEFT + 60, TOP - 22, "bottom_center");
    // Plus and minus on the capacitor.
    text("+", RIGHT + 30, midY - 30, "center", 14);
    text("\u2212", RIGHT + 30, midY + 30, "center", 14);

    text(
      "Kirchhoff's voltage law around the loop:\n" +
        "$v_s = L \\, di/dt + R \\, i + q / C$, with $i = dq/dt$,\n" +
        "so $L \\, q'' + R \\, q' + q / C = v_s$.",
      LEFT - rad, BOTTOM + 36, "top_left", 13,
    );
    text(
      `$\\omega_0 = (LC)^{-1/2} = ${pyFormatThousands(w0, 0)}$ rad/s  ($f_0 = ${pyFormatThousands(f0, 0)}$ Hz)\n` +
        `$Q = \\omega_0 L / R = ${f2(q)}$,  $\\zeta = 1 / 2Q = ${f2(zeta)}$\n` +
        `decay rate $R / 2L = ${pyFormatThousands(alpha, 0)}$ s$^{-1}$,  $\\omega_d = ${pyFormatThousands(wd, 0)}$ rad/s`,
      RIGHT + 40, TOP + 10, "top_left", 13,
    );
    diag.caption("**Figure 3:** A series RLC circuit driven by an AC source, with the quantities that set its resonance", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
