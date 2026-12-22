/**
 * Reference sheet for the thirteen `project_management` icons.
 *
 * Every cell shows one icon from `ShapeLibrary` at presentation size, with its
 * name underneath (the string you pass as `new Shape(..., { icon: "name" })`) and a
 * 24 px copy beside it, the size the glyphs are drawn for. The names and the
 * descriptions come from `ShapeLibrary.ICON_CATALOG`, so adding an icon to the
 * domain adds it to this sheet and a renamed icon cannot leave a stale label.
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { ShapeLibrary } from "../../src/shapes.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DOMAIN = "project_management";
const COLS = 5;
const [CELL_W, CELL_H, GAP] = [204, 150, 12];
const [X0, Y0] = [40, 40];
const [BIG, SMALL] = [56, 24];
const [INK, GREY] = ["#2F3B52", "#6B7280"];

function rect(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** (name, description) for every icon in the domain, sorted by name. */
function icons(): [string, string][] {
  const items: [string, string][] = [];
  for (const [n, [dom, d]] of ShapeLibrary.ICON_CATALOG) if (dom === DOMAIN) items.push([n, d]);
  return items.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
}

export function diagram(): Diagram {
  const items = icons();
  return Diagram.run("Project management icon set", { theme: "pastel_light" }, (diag) => {
    items.forEach(([name, description], i) => {
      const [col, row] = [i % COLS, Math.floor(i / COLS)];
      const x = X0 + col * (CELL_W + GAP);
      const y = Y0 + row * (CELL_H + GAP);
      diag.polygon(rect(x, y, x + CELL_W, y + CELL_H), {
        style: new Style({ fill: "#FFFFFF", stroke: "#C9CED6", strokeWidth: 1.0 }),
        z: -1,
      });
      const big = new Shape(`big_${name}`, name, {
        icon: name,
        kind: "icon",
        width: BIG + 24,
        height: BIG + 24,
        metadata: { icon_size: BIG, icon_color: INK },
      });
      diag.add(big);
      big.at(x + CELL_W / 2, y + 14, "top_center");
      const small = new Shape(`small_${name}`, "", {
        icon: name,
        kind: "icon",
        width: SMALL,
        height: SMALL,
        metadata: { icon_size: SMALL, icon_color: GREY },
      });
      diag.add(small);
      small.at(x + CELL_W - 10, y + 10, "top_right");
      diag.text(description, { size: 9.5, color: GREY }).at(x + CELL_W / 2, y + CELL_H - 18, "center");
    });
    diag.caption(
      `**Figure 12:** the ${items.length} icons of the ${DOMAIN} domain, 24x24 grid, 2 px stroke, ` + "shown at 56 px and at their native 24 px",
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
