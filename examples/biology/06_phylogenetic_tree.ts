/** A time-scaled phylogeny of eight primates, laid out from nested tuples (name, branch length). */
import { Diagram } from "../../src/diagram.js";
import { pySum } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";
const RED = "#B03A3A";
const PX_PER_MY = 14.0;
const [X_ROOT, Y0, DY] = [110.0, 110.0, 46.0];

type Pt = [number, number];
type Tree = ["leaf", string, string, number] | ["node", string, number, Tree[]];

const leaf = (name: string, common: string, length: number): Tree => ["leaf", name, common, length];
const node = (key: string, length: number, ...children: Tree[]): Tree => ["node", key, length, children];

const TREE = node("A", 0.0,
  leaf("Callithrix jacchus", "marmoset", 43.0),
  node("B", 14.0,
    leaf("Macaca mulatta", "rhesus macaque", 29.0),
    node("C", 9.0,
      leaf("Hylobates lar", "lar gibbon", 20.0),
      node("D", 4.3,
        leaf("Pongo pygmaeus", "orangutan", 15.7),
        node("E", 6.7,
          leaf("Gorilla gorilla", "gorilla", 9.0),
          node("F", 2.5,
            leaf("Homo sapiens", "human", 6.5),
            node("G", 4.6,
              leaf("Pan troglodytes", "chimpanzee", 1.9),
              leaf("Pan paniscus", "bonobo", 1.9))))))));
const CLADES: [string, [string, number]][] = [
  ["A", ["Anthropoidea", 43.0]],
  ["B", ["Catarrhini", 29.0]],
  ["C", ["Hominoidea (apes)", 20.0]],
  ["D", ["Hominidae (great apes)", 15.7]],
  ["E", ["Homininae", 9.0]],
  ["F", ["Hominini", 6.5]],
  ["G", ["Pan", 1.9]],
];

type Seg = [Pt, Pt, boolean];
type Tip = [number, number, string, string, boolean];

/** Return (segments, nodes, tips): drawing data from the nested tuples. */
function layout(tree: Tree): [Seg[], [number, number, string][], Tip[]] {
  const rows = [0];
  const segs: Seg[] = [];
  const nodes: [number, number, string][] = [];
  const tips: Tip[] = [];

  const walk = (t: Tree, xParent: number, _onHuman: boolean): [number, boolean] => {
    const kind = t[0];
    const length = t[0] === "leaf" ? t[3] : t[2];
    const x = xParent + length * PX_PER_MY;
    if (t[0] === "leaf") {
      const y = Y0 + rows[0]! * DY;
      rows[0]!++;
      const human = t[1] === "Homo sapiens";
      segs.push([[xParent, y], [x, y], human]);
      tips.push([x, y, t[1], t[2], human]);
      return [y, human];
    }
    void kind;
    const ys: number[] = [];
    const flags: boolean[] = [];
    for (const ch of t[3]) {
      const [yCh, h] = walk(ch, x, false);
      ys.push(yCh);
      flags.push(h);
    }
    const y = pySum(ys) / ys.length;
    const hasHuman = flags.some((b) => b);
    segs.push([[x, Math.min(...ys)], [x, Math.max(...ys)], hasHuman && false]);
    // Highlight the vertical stretch that leads to the human branch.
    ys.forEach((yCh, i) => {
      if (flags[i]) segs.push([[x, y], [x, yCh], true]);
    });
    segs.push([[xParent, y], [x, y], hasHuman]);
    nodes.push([x, y, t[1]]);
    return [y, hasHuman];
  };

  walk(tree, X_ROOT, false);
  return [segs, nodes, tips];
}

export function diagram(): Diagram {
  const [segs, nodes, tips] = layout(TREE);
  const xTip = X_ROOT + 43.0 * PX_PER_MY;
  const yLast = tips[tips.length - 1]![1];
  const axisY = yLast + 48;
  return Diagram.run("Primate phylogenetic tree", { theme: "paper" }, (diag) => {
    // Faint time gridlines and the time axis (Mya), 0 at the tips.
    for (let t = 0; t < 44; t += 10) {
      const x = xTip - t * PX_PER_MY;
      diag.polyline([[x, Y0 - 22], [x, axisY]], { style: new Style({ stroke: "#E1E5EE", strokeWidth: 1.0 }), z: -3 });
      diag.polyline([[x, axisY], [x, axisY + 6]], { style: new Style({ stroke: INK, strokeWidth: 1.2 }) });
      diag.text(String(t), { size: 11 }).at(x, axisY + 9, "top_center");
    }
    diag.polyline([[X_ROOT, axisY], [xTip, axisY]], { style: new Style({ stroke: INK, strokeWidth: 1.2 }) });
    diag.text("Mya (million years ago)", { size: 12 }).at((X_ROOT + xTip) / 2 + 60, axisY + 28, "top_center");

    // Branches.
    const rootY = nodes[nodes.length - 1]![1];
    diag.polyline([[X_ROOT - 28, rootY], [X_ROOT, rootY]], { style: new Style({ stroke: INK, strokeWidth: 2.0 }) });
    for (const [a, b, human] of segs) {
      if (a[0] !== b[0] || a[1] !== b[1]) {
        diag.polyline([a, b], { style: new Style({ stroke: human ? RED : INK, strokeWidth: human ? 3.0 : 2.0 }), z: human ? 1 : 0 });
      }
    }
    for (const [x, y, key] of nodes) {
      diag.point(x, y, { dot: true, radius: 3.2 });
      diag.text(`**${key}**`, { size: 12, color: INK }).at(x - 10, y - 11, "center");
    }
    for (const [x, y, name, common, human] of tips) {
      diag.point(x, y, { dot: true, radius: 3.0 });
      diag.text(`*${name}*  (${common})`, { size: 13, color: human ? RED : INK }).at(x + 12, y, "left_center");
    }

    // Scale bar: 10 My.
    const sy = axisY + 70;
    diag.polyline([[X_ROOT, sy], [X_ROOT + 10 * PX_PER_MY, sy]], { style: new Style({ stroke: INK, strokeWidth: 2.4 }) });
    diag.polyline([[X_ROOT, sy - 5], [X_ROOT, sy + 5]], { style: new Style({ stroke: INK, strokeWidth: 1.6 }) });
    diag.polyline([[X_ROOT + 10 * PX_PER_MY, sy - 5], [X_ROOT + 10 * PX_PER_MY, sy + 5]], { style: new Style({ stroke: INK, strokeWidth: 1.6 }) });
    diag.text("10 million years", { size: 12 }).at(X_ROOT + 10 * PX_PER_MY + 12, sy, "left_center");

    // Key to the lettered clades, in the empty lower-left of the tree.
    const ky = Y0 + 5 * DY + 10;
    diag.text("**Clades** (approx. divergence, Mya)", { size: 12 }).at(X_ROOT, ky, "top_left");
    CLADES.forEach(([key, [name, age]], i) => {
      const [col, row] = [Math.floor(i / 4), i % 4];
      // `:g` of these values prints the shortest decimal form, as String does.
      diag.text(`**${key}**   ${name}   ~${String(age)}`, { size: 12 }).at(X_ROOT + 6 + col * 215, ky + 20 + row * 17, "top_left");
    });
    diag.caption(
      "**Figure 6:** Time-scaled phylogeny of eight primates built from nested (name, branch length) data. Node x-position is divergence time;\n" +
        "the lineage to humans is red, and the chimpanzee and bonobo are our closest living relatives",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
