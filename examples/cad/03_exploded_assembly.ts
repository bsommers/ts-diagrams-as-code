/** Exploded bolted joint (CAD domain): half-section parts, centreline, numbered balloons and a parts list. */
import { Diagram } from "../../src/diagram.js";
import { Draft } from "../../src/draft.js";
import type { Pt } from "../../src/draft.js";
import { pyFormatFixed as ff, pyInt, pyRepr as r, pyFormatG } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const S = 4.0; // px per mm
const INK = "#1F2F57";
const [D_BOLT, L_BOLT, AF, K_HEAD] = [10.0, 40.0, 17.0, 6.4];
const [PL_W, PL_T, PL_HOLE] = [60.0, 12.0, 11.0];
const [WA_OD, WA_ID, WA_T] = [20.0, 10.5, 2.0];
const NUT_M = 8.4;
const GAP = 34.0;
const CX = 230.0;


function rect(x0: number, y0: number, x1: number, y1: number): Pt[] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

export function diagram(): Diagram {
  const grip = PL_T + WA_T;
  const proj = L_BOLT - grip - NUT_M;
  return Diagram.run("Exploded bolted joint", { theme: "paper" }, (diag) => {
    const k = new Draft(diag);
    let y = 40.0;
    const parts = new Map<string, [number, number]>();

    const band = (tag: string, h: number): void => {
      parts.set(tag, [y, y + h]);
      y += h + GAP;
    };

    band("bolt", (K_HEAD + L_BOLT) * S);
    band("plate", PL_T * S);
    band("washer", WA_T * S);
    band("nut", NUT_M * S);
    const face = new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 2.0 });

    const section = (poly: Pt[]): void => {
      diag.polygon(poly, { style: face, z: -3 });
      k.hatch(poly, { angle: 45, gap: 6 });
    };

    // Bolt: hex head (elevation) and threaded shank.
    let [y0, y1] = parts.get("bolt")!;
    const hh = K_HEAD * S;
    diag.polygon(rect(CX - (AF * S) / 2, y0, CX + (AF * S) / 2, y0 + hh), { style: face });
    diag.polygon(rect(CX - (D_BOLT * S) / 2, y0 + hh, CX + (D_BOLT * S) / 2, y1), { style: face });
    for (let t = pyInt(y0 + hh + 10); t < pyInt(y1 - 8); t += 7) {
      k.d.path(`M ${r(CX - (D_BOLT * S) / 2)} ${t} L ${r(CX + (D_BOLT * S) / 2)} ${t - 3}`, {
        style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.7 }),
      });
    }
    // Plate in half section: two hatched halves around the hole.
    [y0, y1] = parts.get("plate")!;
    for (const sgn of [-1, 1]) {
      const [xa, xb] = [CX + (sgn * PL_HOLE * S) / 2, CX + (sgn * PL_W * S) / 2].sort((p, q) => p - q);
      section(rect(xa!, y0, xb!, y1));
    }
    // Washer.
    [y0, y1] = parts.get("washer")!;
    for (const sgn of [-1, 1]) {
      const [xa, xb] = [CX + (sgn * WA_ID * S) / 2, CX + (sgn * WA_OD * S) / 2].sort((p, q) => p - q);
      section(rect(xa!, y0, xb!, y1));
    }
    // Nut (hole at the thread minor diameter, 8.4).
    [y0, y1] = parts.get("nut")!;
    for (const sgn of [-1, 1]) {
      const [xa, xb] = [CX + (sgn * 8.4 * S) / 2, CX + (sgn * AF * S) / 2].sort((p, q) => p - q);
      section(rect(xa!, y0, xb!, y1));
    }
    // Centreline and explode lines.
    k.centerline([CX, 18], [CX, y - GAP + 22]);
    // Balloons and leaders.
    const bx = CX + 190;
    const mid = (tag: string): number => (parts.get(tag)![0] + parts.get(tag)![1]) / 2;
    const marks: [string, number, Pt][] = [
      ["bolt", 1, [CX + (AF * S) / 2, parts.get("bolt")![0] + 12]],
      ["plate", 2, [CX + (PL_W * S) / 2, mid("plate")]],
      ["washer", 3, [CX + (WA_OD * S) / 2, mid("washer")]],
      ["nut", 4, [CX + (AF * S) / 2, mid("nut")]],
    ];
    for (const [tag, n, tip] of marks) {
      const by = tag !== "bolt" ? mid(tag) : parts.get(tag)![0] + 40;
      k.d.path(`M ${r(tip[0])} ${r(tip[1])} L ${r(bx - 14)} ${r(by)}`, { style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.8 }) });
      diag.path(`M ${r(bx - 14)} ${r(by)} a 14 14 0 1 0 28 0 a 14 14 0 1 0 -28 0`, { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.3 }), z: 2 });
      diag.text(String(n), { size: 13, z: 3 }).at(bx, by, "center");
    }
    // Dimensions on the bolt and plate.
    k.dimension([CX - (AF * S) / 2, parts.get("bolt")![0] + hh], [CX - (AF * S) / 2, parts.get("bolt")![1]], `$L = ${pyFormatG(L_BOLT)}$`, { offset: 44, side: 1 });
    k.dimension([CX - (PL_W * S) / 2, parts.get("plate")![0]], [CX - (PL_W * S) / 2, parts.get("plate")![1]], `$${pyFormatG(PL_T)}$`, { offset: 34, side: 1 });
    // Parts list.
    const [tx, ty] = [bx + 70, 70.0];
    const cols: [string, number][] = [["ITEM", 44], ["QTY", 40], ["DESCRIPTION", 210]];
    const rows: string[][] = [
      ["1", "1", `Hex bolt M10 $\\times$ ${pyFormatG(L_BOLT)}`],
      ["2", "1", `Plate ${pyFormatG(PL_W)} $\\times$ ${pyFormatG(PL_T)}, $\\emptyset${pyFormatG(PL_HOLE)}$ hole`],
      ["3", "1", `Washer $\\emptyset${pyFormatG(WA_ID)}$ / $\\emptyset${pyFormatG(WA_OD)}$ $\\times$ ${pyFormatG(WA_T)}`],
      ["4", "1", `Hex nut M10, $m = ${pyFormatG(NUT_M)}$`],
    ];
    const rh = 28.0;
    const cell = new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.0 });
    const hdr = new Style({ fill: "#E6ECF5", stroke: INK, strokeWidth: 1.0 });
    [cols.map((c) => c[0]), ...rows].forEach((row, ri) => {
      let x = tx;
      cols.forEach(([title, w], ci) => {
        const txt = row[ci]!;
        diag.polygon(rect(x, ty + ri * rh, x + w, ty + (ri + 1) * rh), { style: ri === 0 ? hdr : cell });
        diag.text(txt, { size: 11 }).at(title === "DESCRIPTION" ? x + 8 : x + w / 2, ty + ri * rh + rh / 2, title === "DESCRIPTION" ? "left_center" : "center");
        x += w;
      });
    });
    diag
      .text(
        `Grip length $= ${pyFormatG(PL_T)} + ${pyFormatG(WA_T)} = ${pyFormatG(grip)}$ mm.\n` +
          `Thread projecting past the nut $= ${pyFormatG(L_BOLT)} - ${pyFormatG(grip)} - ${pyFormatG(NUT_M)} = ${ff(proj, 1)}$ mm.`,
        { size: 12 },
      )
      .at(tx, ty + 6 * rh, "top_left");
    diag.caption(
      "**Figure 3:** Exploded view of a bolted joint with numbered balloons, centreline and parts list; the plate, washer and nut are cut in half section",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
