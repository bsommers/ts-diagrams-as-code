/** A grassland food web (arrows run from food to eater) next to its energy pyramid. */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { pyLog10 } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";
import { pyFormatThousandsInt } from "../../src/py/format.js";

const INK = "#1F2F57";
const LEVELS: [string, string, number, number][] = [
  // name, fill, energy kJ/m2/yr, y
  ["Tertiary consumers", "#F0C4C4", 10, 140.0],
  ["Secondary consumers", "#F4D9A8", 100, 250.0],
  ["Primary consumers", "#FBF1B8", 1000, 360.0],
  ["Producers", "#CFE6C4", 10000, 470.0],
];
const FILL = new Map(LEVELS.map(([name, fill]) => [name, fill]));
const ROW = new Map(LEVELS.map(([name, , , y]) => [name, y]));
// (label, level, x)
const ORGANISMS: [string, string, number][] = [
  ["Hawk", "Tertiary consumers", 175],
  ["Frog", "Secondary consumers", 100], ["Snake", "Secondary consumers", 250], ["Fox", "Secondary consumers", 400],
  ["Grasshopper", "Primary consumers", 100], ["Field mouse", "Primary consumers", 250], ["Rabbit", "Primary consumers", 400],
  ["Clover", "Producers", 100], ["Grass", "Producers", 250], ["Shrubs", "Producers", 400],
];
const EATEN_BY: [string, string][] = [
  // (food, eater): energy flows food -> eater
  ["Clover", "Grasshopper"], ["Clover", "Field mouse"], ["Grass", "Grasshopper"], ["Grass", "Field mouse"],
  ["Grass", "Rabbit"], ["Shrubs", "Rabbit"],
  ["Grasshopper", "Frog"], ["Field mouse", "Snake"], ["Field mouse", "Fox"], ["Rabbit", "Fox"],
  ["Frog", "Hawk"], ["Snake", "Hawk"],
];
const [PX, PW] = [800.0, 110.0]; // pyramid centre x and width per log10 unit
const H = 34.0;

export function diagram(): Diagram {
  return Diagram.run("Food web and energy pyramid", { theme: "paper" }, (diag) => {
    diag.text("**Grassland food web**", { size: 15 }).at(250, 74, "bottom_center");
    const nodes = new Map<string, Shape>();
    for (const [name, level, x] of ORGANISMS) {
      nodes.set(
        name,
        diag
          .shape(name, { width: 112, height: H, style: new Style({ fill: FILL.get(level)!, stroke: INK, strokeWidth: 1.5, radius: 17 }), fitLabel: false })
          .at(x, ROW.get(level)!, "center"),
      );
    }
    for (const [food, eater] of EATEN_BY) {
      diag.connect(nodes.get(food), nodes.get(eater), { routing: "direct", width: 1.6, color: "#44506E", head: "stealth" });
    }
    // Row labels between the web and the pyramid.
    for (const [name, , , y] of LEVELS) {
      diag.text(name.length > 12 ? name.replace(" ", "\n") : name, { size: 11, color: "#555555" }).at(480, y, "left_center");
    }
    // Decomposers.
    diag
      .shape("Decomposers (fungi, bacteria) recycle the dead matter of every level", {
        width: 440, height: 30,
        style: new Style({ fill: "#E6DCCB", stroke: "#6B5A1E", strokeWidth: 1.4, radius: 6, dash: "5,3" }),
        fitLabel: false,
      })
      .at(250, 548, "center");

    // Energy pyramid.
    diag.text("**Energy pyramid** (kJ per m$^2$ per year)", { size: 15 }).at(PX, 74, "bottom_center");
    for (const [name, fill, energy, y] of LEVELS) {
      const w = PW * pyLog10(energy);
      diag
        .shape(`**${name}**\n${pyFormatThousandsInt(energy)} kJ`, { width: w, height: 84, style: new Style({ fill, stroke: INK, strokeWidth: 1.6 }), fitLabel: false })
        .at(PX, y, "center");
    }
    // The 10% transfer between tiers.
    LEVELS.slice(1).forEach(([, , e1, y1], i) => {
      const y2 = LEVELS[i]![3];
      const xr = PX + (PW * pyLog10(e1)) / 2 + 40;
      diag.connect([xr, y1 - 18], [xr, y2 + 24], { routing: "direct", width: 1.8, color: INK, head: "stealth" });
      diag.text("~10% passed on", { size: 11 }).at(xr + 10, (y1 + y2) / 2 + 3, "left_center");
    });
    diag
      .text(
        "The other ~90% of each level's energy is lost as heat from respiration, as waste, or stays uneaten,\n" +
          "so food chains rarely exceed four or five trophic levels.",
        { size: 12, color: "#333333" },
      )
      .at(PX - 220, 536, "top_left");
    diag.caption(
      "**Figure 7:** A grassland food web (arrows run from food to eater) and its energy pyramid. Each tier holds about a tenth of the\n" +
        "energy of the one below, so top predators are few; the numbers are illustrative",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
