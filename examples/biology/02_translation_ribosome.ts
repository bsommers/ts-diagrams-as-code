/**
 * Translation at the ribosome: mRNA codons, charged tRNAs and the growing peptide.
 *
 * The ribosome (large and small subunits) holds three tRNA sites. The mRNA 5'-AUG GCU UGG GAA-3'
 * is read 5' to 3'. Each tRNA carries the amino acid for its codon and its anticodon pairs
 * antiparallel with the codon (codon GCU pairs with anticodon 3'-CGA-5', written 5'-AGC-3').
 * The ribosome moves 5' to 3' along the mRNA; the peptide is on the tRNA in the P site and is
 * transferred onto the amino acid held in the A site.
 */
import { Diagram } from "../../src/diagram.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const f = pyRepr;
const INK = "#1F2F57";
const [BLUE, RED, GREEN] = ["#2F5FA8", "#B03A3A", "#2E6B3F"];
const CODONS = ["AUG", "GCU", "UGG", "GAA"];
const COMP: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };
const [X0, W] = [170.0, 120.0]; // first codon left edge, codon width
const Y_MRNA = 410.0;
const CODON_X = CODONS.map((_, i) => X0 + i * W);

/** Anticodon written 3' to 5' under the codon (it pairs base for base). */
function anticodon35(codon: string): string {
  return [...codon].map((b) => COMP[b]!).join("");
}

export function diagram(): Diagram {
  const [bigTop, bigBot] = [100.0, 300.0]; // large subunit
  const [smallTop, smallBot] = [322.0, 366.0]; // small subunit
  const [trnaTop, trnaBot] = [238.0, 332.0];
  return Diagram.run("Translation at the ribosome", { theme: "paper" }, (diag) => {
    // mRNA as a ribbon of codon cells, 5' on the left.
    CODONS.forEach((c, i) => {
      diag
        .shape(c, { width: W - 6, height: 30, style: new Style({ fill: "#F4E9C8", stroke: INK, strokeWidth: 1.4, radius: 3 }), fitLabel: false })
        .at(CODON_X[i]! + 3, Y_MRNA, "top_left");
    });
    diag.text("5'", { size: 14 }).at(X0 - 12, Y_MRNA + 15, "right_center");
    diag.text("**mRNA**", { size: 13 }).at(X0 - 36, Y_MRNA + 15, "right_center");
    diag.text("3'", { size: 14 }).at(X0 + 4 * W + 12, Y_MRNA + 15, "left_center");

    // Ribosome: large subunit above, small subunit below; E, P and A sites span three codons.
    const [xL, xR] = [X0 - 8, X0 + 3 * W + 8];
    diag.path(
      `M ${f(xL)} ${f(bigBot)} L ${f(xL)} ${f(bigTop + 50)} Q ${f(xL)} ${f(bigTop)} ${f(xL + 50)} ${f(bigTop)} ` +
        `L ${f(xR - 50)} ${f(bigTop)} Q ${f(xR)} ${f(bigTop)} ${f(xR)} ${f(bigTop + 50)} L ${f(xR)} ${f(bigBot)} Z`,
      { style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.8 }), z: -2 },
    );
    diag.path(
      `M ${f(xL)} ${f(smallTop)} L ${f(xR)} ${f(smallTop)} L ${f(xR - 16)} ${f(smallBot)} L ${f(xL + 16)} ${f(smallBot)} Z`,
      { style: new Style({ fill: "#C4D4EA", stroke: INK, strokeWidth: 1.8 }), z: -2 },
    );
    diag.text("**Large subunit**", { size: 13 }).at(xL + 14, bigTop + 16, "left_center");
    diag.text("**Small subunit**", { size: 12 }).at(xL - 8, smallTop + 22, "right_center");

    // tRNAs: E (empty), P (holds the chain), A (incoming charged tRNA).
    const sites: [string, number, string][] = [["E", 0, "AUG"], ["P", 1, "GCU"], ["A", 2, "UGG"]];
    for (const [site, slot, codon] of sites) {
      const cx = CODON_X[slot]! + W / 2;
      const mid = (trnaTop + trnaBot) / 2;
      diag.path(
        `M ${f(cx - 22)} ${f(trnaTop)} Q ${f(cx - 30)} ${f(mid)} ${f(cx - 14)} ${f(trnaBot)} ` +
          `L ${f(cx + 14)} ${f(trnaBot)} Q ${f(cx + 30)} ${f(mid)} ${f(cx + 22)} ${f(trnaTop)} Z`,
        { style: new Style({ fill: "#E9F2E1", stroke: GREEN, strokeWidth: 1.8, dash: site === "E" ? "5,3" : "" }), z: 0 },
      );
      [...anticodon35(codon)].forEach((b, j) => {
        const bx = cx - 30 + j * 30;
        diag.text(`**${b}**`, { size: 14, color: RED }).at(bx, smallTop + 22, "center");
        diag.polyline([[bx, smallBot + 3], [bx, Y_MRNA - 4]], { style: new Style({ stroke: "#8A93A8", strokeWidth: 1.4 }) });
      });
      diag.text(`**${site}**`, { size: 18, color: BLUE }).at(cx - 52, bigBot - 18, "center");
    }
    // Amino acids: E released, P chain Met-Ala, A Trp.
    const [cp, ca, ce] = [CODON_X[1]! + W / 2, CODON_X[2]! + W / 2, CODON_X[0]! + W / 2];
    diag.text("empty tRNA\nleaves", { size: 11, color: "#555555" }).at(ce, trnaTop - 8, "bottom_center");

    const residue = (name: string, cx: number, cy: number): void => {
      diag
        .shape(name, { width: 54, height: 26, style: new Style({ fill: "#F0C4C4", stroke: RED, strokeWidth: 1.6, radius: 13 }), fitLabel: false })
        .at(cx, cy, "center");
    };

    residue("Ala", cp, trnaTop - 18);
    residue("Met", cp, trnaTop - 54);
    diag.polyline([[cp, trnaTop - 41], [cp, trnaTop - 31]], { style: new Style({ stroke: INK, strokeWidth: 2.6 }) });
    residue("Trp", ca, trnaTop - 18);
    diag.connect([cp + 32, trnaTop - 54], [ca - 26, trnaTop - 28], { routing: "direct", width: 2.0, color: RED, head: "stealth", style: "dashed" });
    diag.text("peptidyl transfer", { size: 11, color: RED }).at((cp + ca) / 2 + 14, trnaTop - 66, "bottom_center");

    // Ribosome movement and the next tRNA (ghost) waiting to enter.
    diag.connect([X0 + 4 * W - 30, Y_MRNA + 62], [X0 + 4 * W + 40, Y_MRNA + 62], { routing: "direct", width: 2.2, color: INK, head: "stealth" });
    diag.text("ribosome moves 5' to 3'", { size: 12 }).at(X0 + 4 * W - 38, Y_MRNA + 62, "right_center");
    const nx = CODON_X[3]! + W / 2;
    diag.path(
      `M ${f(nx - 22)} ${f(trnaTop + 30)} Q ${f(nx - 30)} ${f(trnaTop + 62)} ${f(nx - 14)} ${f(trnaBot + 30)} ` +
        `L ${f(nx + 14)} ${f(trnaBot + 30)} Q ${f(nx + 30)} ${f(trnaTop + 62)} ${f(nx + 22)} ${f(trnaTop + 30)} Z`,
      { style: new Style({ fill: "none", stroke: "#8A93A8", strokeWidth: 1.4, dash: "4,3" }) },
    );
    diag.text("next tRNA: Glu\nanticodon 3'-CUU-5'", { size: 11, color: "#555555" }).at(nx + 24, trnaTop + 22, "bottom_center");

    diag
      .text(
        "**Sites**  A aminoacyl (incoming charged tRNA)  |  P peptidyl (holds the chain)  |  E exit\n" +
          "Anticodons are drawn 3' to 5' so they pair base for base under the codons.\n" +
          "Codons: AUG Met, GCU Ala, UGG Trp, GAA Glu.",
        { size: 12, color: "#333333" },
      )
      .at(X0 - 120, Y_MRNA + 100, "top_left");
    diag.caption(
      "**Figure 2:** Translation. Charged tRNAs pair their anticodons with mRNA codons in the A site, the ribosome catalyses peptide-bond formation\n" +
        "and then advances one codon; the empty tRNA leaves from the E site",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
