/** The MAPK signalling cascade: receptor, Ras, Raf, MEK, ERK, with inhibitors and negative feedback. */
import { Diagram } from "../../src/diagram.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const f = pyRepr;
const INK = "#1F2F57";
const RED = "#B03A3A";
const KINASE = new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.6, radius: 8 });
const SMALL = new Style({ fill: "#F4E9C8", stroke: INK, strokeWidth: 1.4, radius: 8 });
const DRUG = new Style({ fill: "#F0C4C4", stroke: RED, strokeWidth: 1.4, radius: 8 });
const GENE = new Style({ fill: "#E9F2E1", stroke: "#2E6B3F", strokeWidth: 1.4, radius: 8 });
const [CX, W, H] = [340.0, 170.0, 36.0];
const [INH_X, INH_W] = [640.0, 200.0];
const LEFT_X = 90.0;

/**
 * A rounded rectangle as a path (a backdrop, not a node).
 * x0 and w are floats and y0, h and r are ints at every call, so x values print with a fraction.
 */
function band(x0: number, y0: number, w: number, h: number, r: number): string {
  const [x1, y1] = [x0 + w, y0 + h];
  const i = String;
  return (
    `M ${f(x0 + r)} ${i(y0)} L ${f(x1 - r)} ${i(y0)} Q ${f(x1)} ${i(y0)} ${f(x1)} ${i(y0 + r)} L ${f(x1)} ${i(y1 - r)} Q ${f(x1)} ${i(y1)} ${f(x1 - r)} ${i(y1)} ` +
    `L ${f(x0 + r)} ${i(y1)} Q ${f(x0)} ${i(y1)} ${f(x0)} ${i(y1 - r)} L ${f(x0)} ${i(y0 + r)} Q ${f(x0)} ${i(y0)} ${f(x0 + r)} ${i(y0)} Z`
  );
}

export function diagram(): Diagram {
  return Diagram.run("MAPK signalling cascade", { theme: "paper" }, (diag) => {
    // Plasma membrane band and nuclear envelope.
    diag.path(band(LEFT_X - 50, 120, 640, 30, 4), { style: new Style({ fill: "#EFE3C2", stroke: "#8A5A00", strokeWidth: 1.2 }), z: -2 });
    diag.text("plasma membrane", { size: 11, color: "#8A5A00" }).at(LEFT_X - 40, 152, "top_left");
    diag.path(band(LEFT_X - 50, 612, 640, 130, 22), { style: new Style({ fill: "#F3F6FB", stroke: INK, strokeWidth: 1.4, dash: "6,4" }), z: -2 });
    diag.text("**Nucleus**", { size: 13 }).at(LEFT_X - 36, 622, "top_left");

    // Ligand and receptor dimer.
    const egf = diag.shape("Growth factor (EGF)", { width: W, height: H, style: SMALL, fitLabel: false }).at(CX, 66, "center");
    diag.shape("RTK", { width: 70, height: 44, style: KINASE, fitLabel: false }).at(CX - 38, 135, "center");
    diag.shape("RTK", { width: 70, height: 44, style: KINASE, fitLabel: false }).at(CX + 38, 135, "center");
    diag.connect(egf, [CX, 112], { routing: "direct", width: 2.0, color: INK, head: "stealth" });
    diag.text("binds and dimerises\nthe receptor", { size: 11, color: "#333333" }).at(CX + 12, 99, "left_center");
    diag.text("autophosphorylated Tyr\nrecruits Grb2", { size: 11, color: "#333333" }).at(CX + 12, 182, "left_center");

    // The cascade.
    const grb = diag.shape("Grb2 / SOS (adaptor, GEF)", { width: W + 20, height: H, style: SMALL, fitLabel: false }).at(CX, 225, "center");
    const ras = diag.shape("Ras  (GDP to GTP)", { width: W, height: H, style: KINASE, fitLabel: false }).at(CX, 300, "center");
    const raf = diag.shape("Raf  (MAPKKK)", { width: W, height: H, style: KINASE, fitLabel: false }).at(CX, 380, "center");
    const mek = diag.shape("MEK1/2  (MAPKK)", { width: W, height: H, style: KINASE, fitLabel: false }).at(CX, 460, "center");
    const erk = diag.shape("ERK1/2  (MAPK)", { width: W, height: H, style: KINASE, fitLabel: false }).at(CX, 540, "center");
    const tf = diag.shape("Elk-1, Myc, Fos (transcription factors)", { width: 250, height: H, style: GENE, fitLabel: false }).at(CX, 676, "center");
    const genes = diag.shape("Cyclin D, growth genes", { width: 170, height: H, style: GENE, fitLabel: false }).at(CX + 270, 676, "center");
    diag.connect([CX, 157], grb, { routing: "direct", width: 2.0, color: INK, head: "stealth" });
    for (const [a, b, y, text] of [
      [grb, ras, 262, "SOS swaps GDP for GTP"],
      [ras, raf, 340, "Ras-GTP recruits Raf"],
      [raf, mek, 420, "phosphorylates MEK (Ser/Ser)"],
      [mek, erk, 500, "phosphorylates ERK (Thr/Tyr)"],
    ] as const) {
      diag.connect(a, b, { routing: "direct", width: 2.0, color: INK, head: "stealth" });
      diag.text(text, { size: 11, color: "#333333" }).at(CX + 24, y, "left_center");
    }
    for (const y of [420, 500]) {
      // phosphate badges on the two kinase steps
      diag
        .shape("P", { width: 20, height: 20, style: new Style({ fill: RED, stroke: RED, strokeWidth: 1.0, radius: 10, textColor: "#FFFFFF" }), fitLabel: false })
        .at(CX - 14, y, "center");
    }
    diag.connect(erk, tf, { routing: "direct", width: 2.0, color: INK, head: "stealth" });
    diag.text("enters the nucleus", { size: 11, color: "#333333" }).at(CX + 24, 586, "left_center");
    diag.connect(tf, genes, { routing: "direct", width: 2.0, color: INK, head: "stealth" });
    diag.text("proliferation", { size: 11, color: "#333333" }).at(CX + 270, 700, "top_center");

    // Inhibitors: flat-ended bars.
    for (const [label, , y] of [
      ["RasGAP\n(Ras-GTP to Ras-GDP)", ras, 300],
      ["Vemurafenib\n(mutant BRAF inhibitor)", raf, 380],
      ["Trametinib\n(MEK inhibitor)", mek, 460],
    ] as const) {
      const box = diag.shape(label, { width: INH_W, height: 44, style: DRUG, fitLabel: false }).at(INH_X, y, "center");
      diag.connect(box.anchor("left", 0.5), [CX + W / 2 + 7, y], { routing: "direct", width: 2.2, color: RED, head: "bar" });
    }
    const dusp = diag.shape("DUSP / MKP\n(phosphatase)", { width: INH_W, height: 44, style: DRUG, fitLabel: false }).at(INH_X, 540, "center");
    diag.connect(dusp.anchor("left", 0.5), [CX + W / 2 + 7, 540], { routing: "direct", width: 2.2, color: RED, head: "bar" });
    // ERK feedback onto SOS (negative feedback), routed up the left side.
    const fbX = CX - W / 2 - 54;
    diag.connect(erk.anchor("left", 0.5), [CX - (W + 20) / 2 - 7, 225], {
      routing: "direct", width: 2.2, color: RED, head: "bar",
      via: [[fbX, 540], [fbX, 225]],
    });
    diag.text("negative feedback:\nERK phosphorylates SOS", { size: 11, color: RED }).at(fbX - 8, 380, "right_center");

    // Key.
    diag.connect([LEFT_X - 40, 780], [LEFT_X + 10, 780], { routing: "direct", width: 2.0, color: INK, head: "stealth" });
    diag.text("activation / phosphorylation", { size: 11 }).at(LEFT_X + 20, 780, "left_center");
    diag.connect([LEFT_X + 220, 780], [LEFT_X + 270, 780], { routing: "direct", width: 2.2, color: RED, head: "bar" });
    diag.text("inhibition", { size: 11 }).at(LEFT_X + 280, 780, "left_center");
    diag.caption(
      "**Figure 4:** The MAPK cascade: a three-kinase relay (Raf, MEK, ERK) amplifies a receptor signal into a transcriptional response.\n" +
        "Red bar-headed lines mark inhibition by a GAP, drugs, a phosphatase and ERK's own negative feedback",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
