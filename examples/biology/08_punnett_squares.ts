/** Punnett squares: a monohybrid and a dihybrid cross, with genotype and phenotype tallies counted from the squares. */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
void INK;
const HEAD = new Style({ fill: "#1F2F57", stroke: "#FFFFFF", strokeWidth: 1.4, textColor: "#FFFFFF" });
const MONO_FILL: Record<string, string> = { tall: "#CFE6C4", short: "#F4D9A8" };
const DI_FILL: Record<string, string> = {
  "round yellow": "#FBF1B8",
  "round green": "#CFE6C4",
  "wrinkled yellow": "#F4D9A8",
  "wrinkled green": "#D8C6E6",
};

const isLower = (a: string): boolean => a !== a.toUpperCase() && a === a.toLowerCase();

/** Alleles of one gene, dominant (upper case) first. */
function order(pair: string): string {
  return [...pair]
    .sort((a, b) => {
      const [ka, kb] = [isLower(a) ? 1 : 0, isLower(b) ? 1 : 0];
      if (ka !== kb) return ka - kb;
      return a < b ? -1 : a > b ? 1 : 0;
    })
    .join("");
}

/** Genotype of each cell of the square (rows follow parent B, columns parent A). */
function cross(gametesA: string[], gametesB: string[]): string[][] {
  const rows: string[][] = [];
  for (const gb of gametesB) {
    const row: string[] = [];
    for (const ga of gametesA) {
      const genes: string[] = [];
      for (let i = 0; i < ga.length; i++) genes.push(order(ga[i]! + gb[i]!));
      row.push(genes.join(""));
    }
    rows.push(row);
  }
  return rows;
}

function counter(items: Iterable<string>): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of items) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}

/** A header row, a header column and the body of the square. */
function grid(diag: Diagram, x0: number, y0: number, cw: number, ch: number, cols: string[], rowsLabels: string[], cells: string[][], fills: string[][], size = 14): void {
  diag.shape("", { width: cw, height: ch, style: HEAD, fitLabel: false }).at(x0, y0, "top_left");
  cols.forEach((g, j) => {
    diag.shape(`**${g}**`, { width: cw, height: ch, style: HEAD, fitLabel: false }).at(x0 + (j + 1) * cw, y0, "top_left");
  });
  rowsLabels.forEach((g, i) => {
    diag.shape(`**${g}**`, { width: cw, height: ch, style: HEAD, fitLabel: false }).at(x0, y0 + (i + 1) * ch, "top_left");
    cells[i]!.forEach((text, j) => {
      diag
        .shape(text, { width: cw, height: ch, style: new Style({ fill: fills[i]![j]!, stroke: "#8A93A8", strokeWidth: 1.2, fontSize: size }), fitLabel: false })
        .at(x0 + (j + 1) * cw, y0 + (i + 1) * ch, "top_left");
    });
  });
}

function swatchRow(diag: Diagram, x: number, y: number, items: [string, string][]): void {
  items.forEach(([fill, text], k) => {
    diag.shape("", { width: 16, height: 16, style: new Style({ fill, stroke: "#8A93A8", strokeWidth: 1.0 }), fitLabel: false }).at(x, y + k * 24, "top_left");
    diag.text(text, { size: 12 }).at(x + 24, y + 8 + k * 24, "left_center");
  });
}

export function diagram(): Diagram {
  // ---- monohybrid -------------------------------------------------------
  const gam = ["T", "t"];
  const mono = cross(gam, gam);
  const monoPheno = mono.map((row) => row.map((c) => (c.includes("T") ? "tall" : "short")));
  const monoGen = counter(mono.flat());
  const monoPh = counter(monoPheno.flat());
  // ---- dihybrid ---------------------------------------------------------
  const dgam: string[] = [];
  for (const r of "Rr") for (const y of "Yy") dgam.push(r + y); // RY, Ry, rY, ry
  const di = cross(dgam, dgam);

  const phenotype = (g: string): string => {
    const shape = g.includes("R") ? "round" : "wrinkled";
    const colour = g.includes("Y") ? "yellow" : "green";
    return `${shape} ${colour}`;
  };

  const diPheno = di.map((row) => row.map(phenotype));
  const diPh = counter(diPheno.flat());

  return Diagram.run("Punnett squares", { theme: "paper" }, (diag) => {
    diag.text("**Monohybrid cross**  $Tt \\times Tt$", { size: 15 }).at(60, 78, "top_left");
    diag.text("T tall is dominant to t short", { size: 12, color: "#555555" }).at(60, 100, "top_left");
    grid(diag, 60, 135, 90, 58, gam, gam, mono, monoPheno.map((row) => row.map((p) => MONO_FILL[p]!)), 16);
    diag.text("Gametes of one parent across the top, of the other down the side.", { size: 11, color: "#555555" }).at(60, 135 + 3 * 58 + 10, "top_left");
    let y = 135 + 3 * 58 + 44;
    diag.text(`**Genotypes** 1 TT : 2 Tt : 1 tt   (counted: ${monoGen.get("TT")} : ${monoGen.get("Tt")} : ${monoGen.get("tt")})`, { size: 12 }).at(60, y, "top_left");
    diag.text(`**Phenotypes** 3 tall : 1 short   (counted: ${monoPh.get("tall")} : ${monoPh.get("short")})`, { size: 12 }).at(60, y + 22, "top_left");
    swatchRow(diag, 60, y + 56, [[MONO_FILL["tall"]!, "tall (TT, Tt)"], [MONO_FILL["short"]!, "short (tt)"]]);

    const x0 = 440;
    diag.text("**Dihybrid cross**  $RrYy \\times RrYy$", { size: 15 }).at(x0, 78, "top_left");
    diag.text("R round > r wrinkled; Y yellow > y green; independent assortment", { size: 12, color: "#555555" }).at(x0, 100, "top_left");
    grid(diag, x0, 135, 84, 48, dgam, dgam, di, diPheno.map((row) => row.map((p) => DI_FILL[p]!)), 13);
    y = 135 + 5 * 48 + 22;
    diag
      .text(
        `**Phenotypes** 9 : 3 : 3 : 1   (counted: ${diPh.get("round yellow")} : ${diPh.get("round green")} : ` +
          `${diPh.get("wrinkled yellow")} : ${diPh.get("wrinkled green")})`,
        { size: 12 },
      )
      .at(x0, y, "top_left");
    swatchRow(diag, x0, y + 30, [
      [DI_FILL["round yellow"]!, `round yellow  (${diPh.get("round yellow")}/16)`],
      [DI_FILL["round green"]!, `round green  (${diPh.get("round green")}/16)`],
      [DI_FILL["wrinkled yellow"]!, `wrinkled yellow  (${diPh.get("wrinkled yellow")}/16)`],
      [DI_FILL["wrinkled green"]!, `wrinkled green  (${diPh.get("wrinkled green")}/16)`],
    ]);
    diag.caption(
      "**Figure 8:** Punnett squares. A heterozygous monohybrid cross gives a 3:1 phenotype ratio and a 1:2:1 genotype ratio;\n" +
        "a dihybrid cross of double heterozygotes gives 9:3:3:1 because the two genes assort independently",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
