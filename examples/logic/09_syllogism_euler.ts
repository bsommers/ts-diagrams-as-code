/**
 * Three valid syllogisms shown as Euler diagrams.
 *
 * Each panel states two premises and a conclusion about the terms $S$ (subject),
 * $P$ (predicate) and $M$ (middle). Circles show how the classes must be nested,
 * separate or overlapping for the premises to hold; the conclusion can then be
 * read straight off the picture. A cross marks a region known to be non-empty,
 * which is what "some" asserts. The circle geometry is checked by the script
 * against each premise before anything is drawn.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { pyHypot } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const RING = new Style({ fill: "none", stroke: "#111111", strokeWidth: 1.6 });
void RING;
const FILLS = ["#F1F1F1", "#DCE6F2", "#BFD3EC"];
const PANEL_W = 310.0;
const TOP = 110.0;

type Circle = [number, number, number]; // cx, cy, r

/** Circle `a` lies wholly inside `b`. */
function inside(a: Circle, b: Circle): boolean {
  return pyHypot(a[0] - b[0], a[1] - b[1]) + a[2] <= b[2];
}

function apart(a: Circle, b: Circle): boolean {
  return pyHypot(a[0] - b[0], a[1] - b[1]) >= a[2] + b[2];
}

function overlap(a: Circle, b: Circle): boolean {
  return !apart(a, b) && !inside(a, b) && !inside(b, a);
}

function circle(diag: Diagram, c: Circle, fill: string, fillOpacity = 1.0): void {
  const [cx, cy, r] = c;
  diag.path(
    `M ${pyFormatFixed(cx - r, 2)} ${pyFormatFixed(cy, 2)} A ${pyRepr(r)} ${pyRepr(r)} 0 1 0 ${pyFormatFixed(cx + r, 2)} ${pyFormatFixed(cy, 2)} A ${pyRepr(r)} ${pyRepr(r)} 0 1 0 ${pyFormatFixed(cx - r, 2)} ${pyFormatFixed(cy, 2)} Z`,
    { style: new Style({ fill, fillOpacity, stroke: "#111111", strokeWidth: 1.6 }), obstacle: false },
  );
}

function label(diag: Diagram, name: string, x: number, y: number): void {
  diag.text("$" + name + "$", { size: 16 }).at(x, y, "center");
}

function argument(diag: Diagram, cx: number, title: string, premises: string[], conclusion: string): void {
  diag.text(title, { size: 14, align: "center" }).at(cx, 44, "center");
  const y = TOP + 215;
  const lines = premises;
  lines.forEach((text, k) => {
    diag.text(text, { size: 14 }).at(cx - 100, y + k * 24, "left_center");
  });
  const bar = y + lines.length * 24 - 8;
  diag.polyline([[cx - 110, bar], [cx + 110, bar]], { style: new Style({ stroke: "#111111", strokeWidth: 1.2 }), obstacle: false });
  diag.text(conclusion, { size: 14 }).at(cx - 100, bar + 18, "left_center");
}

const check = (ok: boolean): void => {
  if (!ok) throw new Error("assertion failed");
};

export function diagram(): Diagram {
  return Diagram.run("Syllogisms as Euler diagrams", { theme: "paper" }, (diag) => {
    const cy = TOP + 90;

    // 1. Barbara: all M are P, all S are M, so all S are P -- nested circles.
    let cx = 170.0;
    let P: Circle = [cx, cy, 84.0];
    let M: Circle = [cx, cy + 14, 56.0];
    let S: Circle = [cx, cy + 26, 28.0];
    check(inside(M, P) && inside(S, M));
    for (const [c, f] of [[P, FILLS[0]!], [M, FILLS[1]!], [S, FILLS[2]!]] as const) circle(diag, c, f);
    label(diag, "P", cx, cy - 66);
    label(diag, "M", cx, cy - 30);
    label(diag, "S", cx, cy + 26);
    argument(diag, cx, "**Barbara** (AAA-1)", ["All $M$ are $P$.", "All $S$ are $M$."], "So all $S$ are $P$.");

    // 2. Celarent: no M is P, all S are M, so no S is P -- P apart from M, S inside M.
    cx = 170.0 + PANEL_W;
    P = [cx - 62, cy, 52.0];
    M = [cx + 58, cy, 56.0];
    S = [cx + 58, cy + 12, 26.0];
    check(apart(P, M) && inside(S, M));
    circle(diag, P, FILLS[0]!);
    circle(diag, M, FILLS[1]!);
    circle(diag, S, FILLS[2]!);
    label(diag, "P", cx - 62, cy);
    label(diag, "M", cx + 58, cy - 38);
    label(diag, "S", cx + 58, cy + 12);
    argument(diag, cx, "**Celarent** (EAE-1)", ["No $M$ is $P$.", "All $S$ are $M$."], "So no $S$ is $P$.");

    // 3. Darii: all M are P, some S are M, so some S are P -- M inside P, S overlapping M; the
    //    cross marks a member of S that is also in M and so, by the first premise, in P.
    cx = 170.0 + 2 * PANEL_W;
    P = [cx - 6, cy, 86.0];
    M = [cx - 26, cy, 50.0];
    S = [cx + 46, cy, 48.0];
    check(inside(M, P) && overlap(S, M) && overlap(S, P));
    circle(diag, P, FILLS[0]!);
    circle(diag, M, FILLS[1]!);
    circle(diag, S, "#8FB0DC", 0.5);
    const lensX = (S[0] - S[2] + M[0] + M[2]) / 2;
    label(diag, "P", cx - 6, cy - 70);
    label(diag, "M", cx - 54, cy);
    label(diag, "S", cx + 90, cy - 56);
    diag.text(String.raw`$\times$`, { size: 28 }).at(lensX, cy, "center");
    argument(diag, cx, "**Darii** (AII-1)", ["All $M$ are $P$.", "Some $S$ are $M$."], "So some $S$ are $P$.");

    diag
      .text("Nested circles read as *all*, separate circles as *no*, and a cross in an overlap as *some*.", {
        size: 12, font: "serif", italic: true,
      })
      .at(60, TOP + 340);
    diag.caption(
      "**Figure 9:** Three valid syllogisms as Euler diagrams, with the conclusion read from the picture",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
