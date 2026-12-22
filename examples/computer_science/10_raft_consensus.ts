/**
 * Raft consensus: leader election as a state machine, and log replication on five servers.
 *
 * The upper panel is the role each server plays. A follower that hears nothing
 * for an election timeout becomes a candidate, increments its term and asks for
 * votes; a majority makes it leader, and any message with a higher term sends it
 * back to follower. The lower panel is the replicated log after the leader of
 * term 3 has sent some entries: each cell is one entry, labelled with the term in
 * which it was created. The commit index is computed in the script as the
 * highest index that a majority stores and whose entry is from the current term.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const LOGS: Record<string, number[]> = {
  S1: [1, 1, 1, 2, 3, 3, 3],
  S2: [1, 1, 1, 2, 3, 3, 3],
  S3: [1, 1, 1, 2, 3],
  S4: [1, 1, 1, 2, 3, 3],
  S5: [1, 1, 1, 2],
};
const [LEADER, TERM] = ["S1", 3];
const TERM_FILL: Record<number, string> = { 1: "#81A1C1", 2: "#A3BE8C", 3: "#EBCB8B" };
const ACCENT = "#88C0D0";
const [W, H] = [150.0, 54.0];
const ROLE = new Style({ radius: H / 2, fontSize: 14 });
const LEAD = new Style({ radius: H / 2, fontSize: 14, double: 4 });
const LINE = { width: 1.3 };
const LABEL = { size: 12, padding: 2 };
const [CELL_W, CELL_H, LOG_X, LOG_Y, LOG_PITCH] = [52.0, 32.0, 290.0, 420.0, 44.0];
const maxLen = (): number => Math.max(...Object.values(LOGS).map((l) => l.length));

/** Highest N stored by a majority whose entry was written in the current term. */
function commitIndex(): number {
  const majority = Math.floor(Object.keys(LOGS).length / 2) + 1;
  let best = 0;
  for (let n = 1; n < maxLen() + 1; n++) {
    const holders = Object.values(LOGS).filter((log) => log.length >= n).length;
    if (holders >= majority && LOGS[LEADER]![n - 1] === TERM) best = n;
  }
  return best;
}

export function diagram(): Diagram {
  const committed = commitIndex();
  return Diagram.run("Raft leader election and log replication", { theme: "nord" }, (diag) => {
    const label = (body: string, x: number, y: number, anchor = "bottom_center", align = "center"): void => {
      diag.text(body, { align, ...LABEL }).at(x, y, anchor);
    };

    // ---- (a) roles
    const y = 170.0;
    let follower!: Shape, candidate!: Shape, leader!: Shape;
    diag.band("(a) Leader election: the role of one server", { minWidth: 900 }, () => {
      follower = diag.shape("**Follower**", { width: W, height: H, style: ROLE }).at(190, y, "center") as Shape;
      candidate = diag.shape("**Candidate**", { width: W, height: H, style: ROLE }).at(500, y, "center") as Shape;
      leader = diag.shape("**Leader**", { width: W, height: H, style: LEAD }).at(810, y, "center") as Shape;
      label("*election timeout*\n$term \\gets term + 1$, vote for self", 345, y - 6);
      label("*votes from a majority*\n$\\geq \\lfloor n/2 \\rfloor + 1 = 3$", 655, y - 6);
      label("*split vote: timeout*\nnew election", 500, y - 80);
      label("*sees current leader or a higher term*", 345, y + 64, "top_center");
      label("*sees a higher term*: step down", 500, y + 104, "top_center");
      label("start", 60, y - 4);
    });
    diag.connect([40, y], follower.anchor("left", 0.5), { routing: "direct", ...LINE });
    diag.edge(LINE).connect(follower.anchor("right", 0.5), candidate.anchor("left", 0.5));
    diag.edge(LINE).connect(candidate.anchor("right", 0.5), leader.anchor("left", 0.5));
    diag.connect(candidate.anchor("top", 0.3), candidate.anchor("top", 0.7), {
      routing: "spline", via: [[475, y - 58], [500, y - 72], [525, y - 58]], ...LINE,
    });
    diag.connect(candidate.anchor("bottom", 0.3), follower.anchor("bottom", 0.7), {
      routing: "spline", via: [[420, y + 58], [300, y + 58]], ...LINE,
    });
    diag.connect(leader.anchor("bottom", 0.5), follower.anchor("bottom", 0.3), {
      routing: "spline", via: [[760, y + 98], [500, y + 100], [230, y + 98]], ...LINE,
    });

    // ---- (b) logs
    const boxes: Record<string, Shape> = {};
    diag.band("(b) Log replication in term 3", { minWidth: 900 }, () => {
      Object.entries(LOGS).forEach(([name, log], row) => {
        const ry = LOG_Y + row * LOG_PITCH;
        const tag = name === LEADER ? `**${name}** leader` : name;
        boxes[name] = diag
          .shape(tag, { width: 100, height: CELL_H, style: new Style({ fontSize: 12, double: name === LEADER ? 3 : 0 }) })
          .at(LOG_X - 130, ry) as Shape;
        log.forEach((term, i) => {
          diag
            .shape(String(term), {
              width: CELL_W, height: CELL_H, fitLabel: false,
              style: new Style({ fill: TERM_FILL[term]!, textColor: "#2E3440", radius: 0, shadow: false, stroke: "#2E3440", fontSize: 13 }),
            })
            .at(LOG_X + i * CELL_W, ry);
        });
      });
      for (let i = 0; i < maxLen(); i++) {
        diag.text(String(i + 1), { size: 11, color: "#D8DEE9" }).at(LOG_X + (i + 0.5) * CELL_W, LOG_Y - 6, "bottom_center");
      }
      diag.text("log index", { size: 11, italic: true, color: "#D8DEE9" }).at(LOG_X - 30, LOG_Y - 6, "bottom_right");
      // Commit index: a dashed rule after the last committed entry.
      const cx = LOG_X + committed * CELL_W;
      const bottom = LOG_Y + (Object.keys(LOGS).length - 1) * LOG_PITCH + CELL_H + 12;
      diag.polyline([[cx, LOG_Y - 4], [cx, bottom]], { style: new Style({ stroke: ACCENT, strokeWidth: 1.6, dash: "5,4" }), obstacle: false });
      diag.text(`$\\mathit{commitIndex} = ${committed}$`, { size: 12, color: ACCENT }).at(cx, bottom + 4, "top_center");
      const notesX = LOG_X + 7 * CELL_W + 36;
      diag
        .text(
          "Entry 6 is on S1, S2 and S4: a majority,\nand from term 3, so it is committed and\n" +
            "entries 1-5 with it. Entry 7 is on two\nservers only. S5 lags; the leader retries\n" +
            "with a lower *nextIndex* until the logs\nmatch, then sends the missing entries.",
          { size: 12, font: "serif", italic: true },
        )
        .at(notesX, LOG_Y);
      const legendY = LOG_Y + 4 * LOG_PITCH - 6;
      Object.entries(TERM_FILL).forEach(([term, fill], k) => {
        diag
          .shape(`term ${term}`, {
            width: 64, height: 24, fitLabel: false,
            style: new Style({ fill, textColor: "#2E3440", radius: 0, shadow: false, fontSize: 11 }),
          })
          .at(notesX + k * 74, legendY);
      });
      label("AppendEntries", LOG_X - 130 - 34, LOG_Y + 2 * LOG_PITCH + CELL_H / 2, "right_center", "right");
    });
    const followers = Object.keys(LOGS).filter((n) => n !== LEADER).map((n) => boxes[n]!);
    diag.fanOut(boxes[LEADER]!.anchor("left", 0.5), followers.map((f) => f.anchor("left", 0.5)), { trunk: 24, width: 1.2, color: ACCENT });

    diag.caption("**Figure 10:** Raft roles and transitions, and a replicated log with its commit index", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
