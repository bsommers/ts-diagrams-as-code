/**
 * The central dogma of molecular biology, worked through one three-codon gene.
 *
 * DNA is replicated (semiconservative), transcribed into mRNA and translated into protein.
 * The sequences are consistent: the template strand is complementary to the coding strand, the
 * mRNA is complementary to the template (so it reads like the coding strand with U for T) and
 * each codon is looked up in the standard genetic code: AUG = Met, GCU = Ala, UGG = Trp.
 */
import { Diagram } from "../../src/diagram.js";
import { pyRepr } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const [BLUE, RED, GREEN, AMBER] = ["#2F5FA8", "#B03A3A", "#2E6B3F", "#8A5A00"];
const BASE_COLOR: Record<string, string> = { A: RED, T: BLUE, U: BLUE, G: GREEN, C: AMBER };
const PAIR: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
const RNA_PAIR: Record<string, string> = { A: "U", T: "A", G: "C", C: "G" };
const CODING = "ATGGCTTGG";
const CODON_TABLE: Record<string, string> = { AUG: "Met", GCU: "Ala", UGG: "Trp" };
const [X0, DX] = [260.0, 34.0];
const [Y_DNA, Y_RNA, Y_PROT] = [110.0, 300.0, 450.0];

function letters(diag: Diagram, seq: string, y: number, x0 = X0): void {
  [...seq].forEach((b, i) => {
    diag.text(`**${b}**`, { size: 17, color: BASE_COLOR[b]! }).at(x0 + i * DX, y, "center");
  });
}

export function diagram(): Diagram {
  const template = [...CODING].map((b) => PAIR[b]).join(""); // read 3' -> 5' under the coding strand
  const mrna = [...template].map((b) => RNA_PAIR[b]).join("");
  const codons: string[] = [];
  for (let i = 0; i < mrna.length; i += 3) codons.push(mrna.slice(i, i + 3));
  const end = X0 + (CODING.length - 1) * DX;
  // X0 and Y_DNA are floats, so Python's f-string prints them with a fraction.
  const f = (x: number): string => pyRepr(x);
  return Diagram.run("Central dogma of molecular biology", { theme: "paper" }, (diag) => {
    // DNA double helix as a ladder of paired bases.
    letters(diag, CODING, Y_DNA - 20);
    letters(diag, template, Y_DNA + 20);
    for (let i = 0; i < CODING.length; i++) {
      const x = X0 + i * DX;
      diag.polyline([[x, Y_DNA - 8], [x, Y_DNA + 8]], { style: new Style({ stroke: "#8A93A8", strokeWidth: 1.4 }) });
    }
    for (const [y, a, b] of [[Y_DNA - 20, "5'", "3'"], [Y_DNA + 20, "3'", "5'"]] as const) {
      diag.text(a, { size: 13 }).at(X0 - 24, y, "right_center");
      diag.text(b, { size: 13 }).at(end + 24, y, "left_center");
    }
    diag.text("**DNA**\ncoding strand\ntemplate strand", { size: 13 }).at(40, Y_DNA, "left_center");

    // Replication: a loop arrow leaving and re-entering the DNA.
    diag.path(
      `M ${f(X0 - 60)} ${f(Y_DNA - 36)} C ${f(X0 - 120)} ${f(Y_DNA - 100)}, ${f(X0 - 120)} ${f(Y_DNA + 100)}, ${f(X0 - 60)} ${f(Y_DNA + 36)}`,
      { style: new Style({ fill: "none", stroke: INK, strokeWidth: 2.2 }) },
    );
    diag.connect([X0 - 70, Y_DNA + 44], [X0 - 56, Y_DNA + 34], { routing: "direct", width: 2.2, color: INK, head: "stealth" });

    diag.text("**Replication**\nDNA polymerase", { size: 12 }).at(X0 - 100, Y_DNA + 78, "top_center");

    // Transcription DNA -> mRNA.
    diag.connect([X0 + 70, Y_DNA + 50], [X0 + 70, Y_RNA - 40], { routing: "direct", width: 2.6, color: INK, head: "stealth" });
    diag.text("**Transcription**\nRNA polymerase\nreads the template 3' to 5'", { size: 12 }).at(X0 + 82, (Y_DNA + Y_RNA) / 2 + 4, "left_center");
    // Reverse transcription (a special transfer), dashed.
    diag.connect([end + 10, Y_RNA - 40], [end + 10, Y_DNA + 50], { routing: "direct", width: 1.8, color: INK, head: "stealth", style: "dashed" });
    diag.text("*reverse transcription*\n(retroviruses)", { size: 12 }).at(end + 22, (Y_DNA + Y_RNA) / 2 + 4, "left_center");

    // mRNA.
    letters(diag, mrna, Y_RNA);
    diag.text("5'", { size: 13 }).at(X0 - 24, Y_RNA, "right_center");
    diag.text("3'", { size: 13 }).at(end + 24, Y_RNA, "left_center");
    diag.text("**mRNA**\ncodons", { size: 13 }).at(40, Y_RNA, "left_center");
    for (let k = 0; k < codons.length; k++) {
      const [x1, x2] = [X0 + 3 * k * DX - 15, X0 + (3 * k + 2) * DX + 15];
      diag.polyline([[x1, Y_RNA + 22], [x1, Y_RNA + 28], [x2, Y_RNA + 28], [x2, Y_RNA + 22]], {
        style: new Style({ stroke: INK, strokeWidth: 1.2 }),
      });
    }

    // Translation mRNA -> protein.
    diag.connect([X0 + 70, Y_RNA + 40], [X0 + 70, Y_PROT - 40], { routing: "direct", width: 2.6, color: INK, head: "stealth" });
    diag.text("**Translation**\nribosome + tRNA\n(next figure)", { size: 12 }).at(X0 + 82, (Y_RNA + Y_PROT) / 2 + 2, "left_center");

    // Protein: one residue per codon, joined by peptide bonds.
    diag.text("**Protein**\nresidues", { size: 13 }).at(40, Y_PROT, "left_center");
    codons.forEach((c, k) => {
      const cx = X0 + (3 * k + 1) * DX;
      diag
        .shape(CODON_TABLE[c]!, {
          width: 78,
          height: 34,
          style: new Style({ fill: "#DCE6F2", stroke: INK, strokeWidth: 1.6, radius: 17 }),
          fitLabel: false,
        })
        .at(cx, Y_PROT, "center");
      if (k) diag.polyline([[cx - 3 * DX + 39, Y_PROT], [cx - 39, Y_PROT]], { style: new Style({ stroke: INK, strokeWidth: 2.4 }) });
    });
    diag.text("N", { size: 12 }).at(X0 - 60, Y_PROT, "right_center");
    diag.text("C", { size: 12 }).at(end + 60, Y_PROT, "left_center");

    diag
      .text(
        "Information flows DNA to RNA to protein; the dashed arrow is a special transfer.\n" +
          "Replication copies DNA with DNA polymerase; each daughter duplex keeps one old strand.",
        { size: 12, color: "#444444" },
      )
      .at(40, 520, "top_left");
    diag.caption(
      "**Figure 1:** The central dogma on one three-codon gene. The mRNA is complementary to the template strand, so it matches the coding strand with U in place of T;\n" +
        "each codon specifies one amino acid (AUG Met, GCU Ala, UGG Trp)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
