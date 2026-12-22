/**
 * A natural-deduction proof tree for hypothetical syllogism.
 *
 * The theorem is ((P implies Q) and (Q implies R)) implies (P implies R). Premises sit above
 * a horizontal bar and the conclusion below it, each bar is labelled with its
 * rule, and an assumption in brackets carries the number of the rule that
 * discharges it. The tree is stored as data; the script measures each formula,
 * lays the sub-proofs out left to right so that nothing overlaps, and centres each
 * conclusion under its premises.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { TextStyle, layout } from "../../src/text/rich.js";
import { runIfMain } from "../_run.js";

const SIZE = 15;
const RULE_SIZE = 12;
const GAP = 46.0; // between sibling premises
const STEP = 54.0; // vertical distance between a conclusion and its premises
const H = String.raw`(P \to Q) \land (Q \to R)`;

function width(text: string, size: number): number {
  return layout(text, new TextStyle({ size })).width;
}

/** A conclusion, the rule that yields it, and the sub-proofs of its premises. */
class Proof {
  conclusion: string;
  rule: string;
  premises: Proof[];
  // centre and extents, set by place()
  x = 0.0;
  lo = 0.0;
  hi = 0.0;
  textLo = 0.0;
  textHi = 0.0;
  barLo = 0.0;
  barHi = 0.0;

  constructor(conclusion: string, rule = "", premises: Proof[] | null = null) {
    this.conclusion = conclusion;
    this.rule = rule;
    this.premises = premises ?? [];
  }

  /** Lay this sub-proof out with its left edge at `left`. */
  place(left: number): void {
    const tw = width(this.conclusion, SIZE);
    if (!this.premises.length) {
      [this.x, this.lo, this.hi] = [left + tw / 2, left, left + tw];
      [this.textLo, this.textHi] = [this.lo, this.hi];
      return;
    }
    let cursor = left;
    for (const p of this.premises) {
      p.place(cursor);
      cursor = p.hi + GAP;
    }
    let [spanLo, spanHi] = [this.premises[0]!.textLo, this.premises[this.premises.length - 1]!.textHi];
    this.x = (spanLo + spanHi) / 2;
    if (this.x - tw / 2 < left) {
      // a wide conclusion pushes its premises right
      this.shift(left - (this.x - tw / 2));
      [spanLo, spanHi] = [this.premises[0]!.textLo, this.premises[this.premises.length - 1]!.textHi];
    }
    [this.textLo, this.textHi] = [this.x - tw / 2, this.x + tw / 2];
    [this.barLo, this.barHi] = [Math.min(spanLo, this.textLo), Math.max(spanHi, this.textHi)];
    this.hi = Math.max(this.premises[this.premises.length - 1]!.hi, this.barHi + 8 + width(this.rule, RULE_SIZE));
    this.lo = Math.min(left, this.barLo);
  }

  shift(dx: number): void {
    this.x += dx;
    this.lo += dx;
    this.hi += dx;
    this.textLo += dx;
    this.textHi += dx;
    this.barLo += dx;
    this.barHi += dx;
    for (const p of this.premises) p.shift(dx);
  }

  depth(): number {
    return this.premises.length ? 1 + Math.max(...this.premises.map((p) => p.depth())) : 0;
  }

  /** Draw with the conclusion's text centred on `y`. */
  draw(diag: Diagram, y: number): void {
    diag.text(this.conclusion, { size: SIZE }).at(this.x, y, "center");
    if (this.premises.length) {
      const bar = y - 17;
      diag.polyline([[this.barLo, bar], [this.barHi, bar]], { style: new Style({ stroke: "#111111", strokeWidth: 1.3 }), obstacle: false });
      diag.text(this.rule, { size: RULE_SIZE }).at(this.barHi + 8, bar, "left_center");
      for (const p of this.premises) p.draw(diag, y - STEP);
    }
  }
}

function tree(): Proof {
  const hyp = (): Proof => new Proof(String.raw`$[${H}]^{1}$`);
  const pToQ = new Proof(String.raw`$P \to Q$`, String.raw`$\land\mathrm{E}_1$`, [hyp()]);
  const qToR = new Proof(String.raw`$Q \to R$`, String.raw`$\land\mathrm{E}_2$`, [hyp()]);
  const q = new Proof("$Q$", String.raw`$\to\mathrm{E}$`, [pToQ, new Proof("$[P]^{2}$")]);
  const r = new Proof("$R$", String.raw`$\to\mathrm{E}$`, [q, qToR]);
  const pToR = new Proof(String.raw`$P \to R$`, String.raw`$\to\mathrm{I}^{2}$`, [r]);
  return new Proof(String.raw`$(${H}) \to (P \to R)$`, String.raw`$\to\mathrm{I}^{1}$`, [pToR]);
}

export function diagram(): Diagram {
  const root = tree();
  root.place(60.0);
  const levels = root.depth();
  const yRoot = 70 + levels * STEP;
  return Diagram.run("Natural deduction proof tree", { theme: "paper" }, (diag) => {
    root.draw(diag, yRoot);
    const ly = yRoot + 70;
    diag.text("**Rules used**", { size: 13 }).at(60, ly, "top_left");
    const notes = [
      String.raw`$\land\mathrm{E}_1,\ \land\mathrm{E}_2$: from $A \land B$ infer $A$, or infer $B$.`,
      String.raw`$\to\mathrm{E}$ (modus ponens): from $A \to B$ and $A$ infer $B$.`,
      String.raw`$\to\mathrm{I}^{n}$: from a proof of $B$ that assumes $[A]^{n}$, infer $A \to B$ and discharge the assumption.`,
    ];
    diag.text(notes.join("\n"), { size: 12, font: "serif" }).at(60, ly + 24, "top_left");
    diag.caption("**Figure 8:** A natural-deduction proof of hypothetical syllogism", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
