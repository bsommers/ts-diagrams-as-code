/**
 * From the regular expression $(a|b)^*abb$ to an NFA, and from the NFA to a DFA.
 *
 * The NFA guesses where the final $abb$ starts: state 0 loops on both letters,
 * then reads $a$, $b$, $b$. The subset construction turns it into a DFA whose
 * states are sets of NFA states; the table on the right is that construction,
 * computed in the script, and the lower automaton draws it. A double border
 * marks an accepting state.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Pt = [number, number];

// NFA: (state, letter) -> set of next states.
const NFA = new Map<string, number[]>([["0,a", [0, 1]], ["0,b", [0]], ["1,b", [2]], ["2,b", [3]]]);
const NFA_FINAL = new Set([3]);
const ALPHABET = ["a", "b"];
const D = 52.0;
const STATE = new Style({ radius: D / 2, fontSize: 14 });
const FINAL = new Style({ radius: D / 2, fontSize: 14, double: 4 });
const LINE = { width: 1.2 };
const LABEL = { size: 13, padding: 2 };
const CELL_H = 30.0;
const HEAD = new Style({ radius: 0, shadow: false, fill: "#E4E4E8", fontSize: 12 });
const PLAIN = new Style({ radius: 0, shadow: false, fill: "#FFFFFF", fontSize: 13 });

const setKey = (s: Set<number>): string => [...s].sort((a, b) => a - b).join(",");

/** DFA states as sets in discovery order, and the DFA transition table. */
function subsetConstruction(): [Set<number>[], Map<string, Set<number>>] {
  const start = new Set([0]);
  const order: Set<number>[] = [start];
  const table = new Map<string, Set<number>>();
  const todo: Set<number>[] = [start];
  while (todo.length) {
    const current = todo.shift()!;
    for (const letter of ALPHABET) {
      const nxt = new Set<number>();
      for (const s of current) for (const t of NFA.get(`${s},${letter}`) ?? []) nxt.add(t);
      table.set(`${setKey(current)}|${letter}`, nxt);
      if (!order.some((o) => setKey(o) === setKey(nxt))) {
        order.push(nxt);
        todo.push(nxt);
      }
    }
  }
  return [order, table];
}

export function diagram(): Diagram {
  const [order, table] = subsetConstruction();
  const names = new Map<string, string>(order.map((subset, i) => [setKey(subset), "ABCD"[i]!]));
  const nameOf = (s: Set<number>): string => names.get(setKey(s))!;
  const accepting = (s: Set<number>): boolean => [...s].some((x) => NFA_FINAL.has(x));
  return Diagram.run("Regular expression to NFA and DFA", { theme: "monochrome" }, (diag) => {
    const state = (name: string, x: number, y: number, final = false): Shape =>
      diag.shape(name, { width: D, height: D, style: final ? FINAL : STATE }).at(x, y, "center") as Shape;

    const label = (body: string, x: number, y: number, anchor = "bottom_center"): void => {
      diag.text(body, LABEL).at(x, y, anchor);
    };

    const loop = (node: Shape, x: number, y: number, up = true): void => {
      const [side, dy] = up ? ["top", -1] : ["bottom", 1];
      diag.connect(node.anchor(side as string, 0.25), node.anchor(side as string, 0.75), {
        routing: "spline", via: [[x - 22, y + (dy as number) * 52], [x, y + (dy as number) * 64], [x + 22, y + (dy as number) * 52]], ...LINE,
      });
    };

    const straight = (a: Shape, b: Shape): void => {
      diag.edge(LINE).connect(a.anchor("right", 0.5), b.anchor("left", 0.5));
    };

    // (a) The NFA.
    const ny = 170.0;
    const nx = [150.0, 310.0, 470.0, 630.0];
    diag.text("**(a)** NFA for $(a \\mid b)^* a b b$", { size: 14 }).at(60, 50);
    const nfa = nx.map((x, i) => state(String(i), x, ny, NFA_FINAL.has(i)));
    diag.connect([70, ny], nfa[0]!.anchor("left", 0.5), { routing: "direct", ...LINE });
    loop(nfa[0]!, nx[0]!, ny);
    label("$a, b$", nx[0]!, ny - 66);
    [..."abb"].forEach((letter, i) => {
      straight(nfa[i]!, nfa[i + 1]!);
      label(`$${letter}$`, (nx[i]! + nx[i + 1]!) / 2, ny - 6);
    });

    // (b) The DFA from the subset construction.
    const dy = 440.0;
    const dx = [150.0, 330.0, 510.0, 690.0];
    diag.text("**(b)** DFA by subset construction", { size: 14 }).at(60, 270);
    const dfa = new Map<string, Shape>();
    order.forEach((subset, i) => {
      dfa.set(setKey(subset), state(nameOf(subset), dx[i]!, dy, accepting(subset)));
    });
    diag.connect([70, dy], dfa.get(setKey(order[0]!))!.anchor("left", 0.5), { routing: "direct", ...LINE });
    const [A, B, C, Dd] = order.map((s) => dfa.get(setKey(s))!) as [Shape, Shape, Shape, Shape];
    straight(A, B);
    straight(B, C);
    straight(C, Dd);
    label("$a$", (dx[0]! + dx[1]!) / 2, dy - 6);
    label("$b$", (dx[1]! + dx[2]!) / 2, dy - 6);
    label("$b$", (dx[2]! + dx[3]!) / 2, dy - 6);
    loop(A, dx[0]!, dy);
    label("$b$", dx[0]!, dy - 66);
    loop(B, dx[1]!, dy, false);
    label("$a$", dx[1]!, dy + 66, "top_center");
    // Back arcs: C -a-> B and D -a-> B above, D -b-> A below.
    diag.connect(C.anchor("top", 0.3), B.anchor("top", 0.7), {
      routing: "spline", via: [[dx[2]! - 24, dy - 58], [dx[1]! + 24, dy - 58]], ...LINE,
    });
    label("$a$", (dx[1]! + dx[2]!) / 2, dy - 66);
    diag.connect(Dd.anchor("top", 0.5), B.anchor("top", 0.4), {
      routing: "spline", via: [[dx[3]! - 14, dy - 96], [dx[2]!, dy - 116], [dx[1]! + 14, dy - 96]], ...LINE,
    });
    label("$a$", dx[2]!, dy - 124);
    diag.connect(Dd.anchor("bottom", 0.5), A.anchor("bottom", 0.5), {
      routing: "spline", via: [[dx[3]! - 24, dy + 96], [dx[2]!, dy + 116], [dx[1]!, dy + 116], [dx[0]! + 24, dy + 96]] as Pt[], ...LINE,
    });
    label("$b$", (dx[1]! + dx[2]!) / 2, dy + 124, "top_center");

    // The construction itself.
    const [x0, y0] = [840.0, 120.0];
    const widths = [70.0, 100.0, 70.0, 70.0];
    diag.text("**Subset construction**", { size: 13 }).at(x0, y0 - 10, "bottom_left");

    const row = (cells: string[], y: number, style: Style): void => {
      let x = x0;
      cells.forEach((text, i) => {
        const w = widths[i]!;
        diag.shape(text, { width: w, height: CELL_H, style, fitLabel: false }).at(x, y);
        x += w;
      });
    };

    const nameSet = (subset: Set<number>): string => "$\\{" + [...subset].sort((a, b) => a - b).map(String).join(", ") + "\\}$";

    row(["DFA", "NFA states", "on $a$", "on $b$"], y0, HEAD);
    order.forEach((subset, i0) => {
      const i = i0 + 1;
      const mark = nameOf(subset) + (accepting(subset) ? " *(acc.)*" : "");
      row(
        [mark, nameSet(subset), nameOf(table.get(`${setKey(subset)}|a`)!), nameOf(table.get(`${setKey(subset)}|b`)!)],
        y0 + i * CELL_H,
        PLAIN,
      );
    });
    diag
      .text(
        "A DFA state accepts when its set\ncontains an accepting NFA state.\n" +
          "$D$ = $\\{0, 3\\}$ means the input\nso far ends in $abb$.\n\n" +
          "In the worst case an $n$-state NFA\nneeds $2^n$ DFA states; here 4 suffice.",
        { size: 12, font: "serif", italic: true },
      )
      .at(x0, y0 + 5 * CELL_H + 24);
    diag.caption("**Figure 5:** A four-state NFA for $(a \\mid b)^* abb$ and the equivalent DFA " + "from the subset construction", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
