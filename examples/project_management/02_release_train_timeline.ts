/**
 * A year of release trains on one timeline.
 *
 * Each train is a shaded span from branch cut to release, labelled in a lane under
 * the ruler; overlapping trains take separate lanes. Releases are flagged above
 * the ruler and code freezes below it. Labels stack automatically so that none
 * overlap and no stem crosses another label, however close the dates fall.
 */
import { Diagram } from "../../src/diagram.js";
import { type PyDate, Timeline, date } from "../../src/gantt.js";
import { runIfMain } from "../_run.js";

/** (train, branch cut, release). Each train stabilises for two weeks after its freeze. */
const TRAINS: [string, PyDate, PyDate][] = [
  ["26.1", date(2026, 1, 5), date(2026, 2, 23)],
  ["26.2", date(2026, 2, 16), date(2026, 4, 6)],
  ["26.3", date(2026, 3, 30), date(2026, 5, 18)],
  ["26.4", date(2026, 5, 11), date(2026, 6, 29)],
  ["26.5", date(2026, 6, 22), date(2026, 8, 10)],
  ["26.6", date(2026, 8, 3), date(2026, 9, 21)],
  ["26.7", date(2026, 9, 14), date(2026, 11, 2)],
  ["26.8", date(2026, 10, 26), date(2026, 12, 14)],
];
const HOTFIXES: [PyDate, string][] = [[date(2026, 3, 3), "26.1.1 hotfix"], [date(2026, 7, 21), "26.4.2 security fix"]];

export function diagram(): Diagram {
  return Diagram.run("Release trains 2026", { theme: "pastel_light" }, (diag) => {
    const t = new Timeline(diag, { width: 1100, origin: [40, 40], labelWidth: 150 });
    for (const [name, cut, release] of TRAINS) {
      t.span(cut, release, `Train ${name}`);
      t.event(release, `**${name}** release`, { marker: "diamond" });
      t.event(release.addDays(-14), `${name} code freeze`, { side: "below" });
    }
    for (const [when, label] of HOTFIXES) {
      t.event(when, label, { color: "#B03A2E" });
    }
    t.draw();
    diag.caption(
      "**Figure 2:** Release trains in 2026: releases above the ruler, code freezes " +
        "below, each train's span in its own lane",
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
