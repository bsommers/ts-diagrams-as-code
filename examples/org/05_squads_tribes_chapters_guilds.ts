/**
 * Example: Squads, tribes, chapters and guilds (ORGANISATION domain).
 *
 * The Spotify-model vocabulary on one page. Squads are the columns (cross-functional
 * teams), tribes group related squads, chapters are the colour-coded rows (people of
 * one craft across squads) and a guild is a voluntary community of interest cutting
 * across every tribe.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

/** tribe -> squads */
const TRIBES: [string, string[]][] = [
  ["Payments tribe", ["Checkout", "Billing", "Fraud"]],
  ["Growth tribe", ["Onboarding", "Referrals"]],
];
/** chapter (row) -> style */
const CHAPTERS: [string, Style][] = [
  ["Backend chapter", new Style({ fill: "#D9E3F5", stroke: "#2F4B86" })],
  ["Frontend chapter", new Style({ fill: "#E4F1E8", stroke: "#3C8D53" })],
  ["QA chapter", new Style({ fill: "#FBF0C8", stroke: "#B8860B" })],
];
const WORD: Record<string, string> = { "Backend chapter": "backend", "Frontend chapter": "frontend", "QA chapter": "QA" };
const HEADCOUNT: Record<string, number[]> = {
  Checkout: [3, 2, 1], Billing: [2, 1, 1], Fraud: [3, 0, 1], Onboarding: [1, 3, 1], Referrals: [1, 2, 1],
};
const [CW, CH, ROW_GAP] = [112.0, 44.0, 14.0];
const [SQUAD_PAD, TRIBE_PAD, SQUAD_GAP, TRIBE_GAP] = [14.0, 18.0, 20.0, 40.0];
const [LABEL_X, LABEL_W] = [60.0, 150.0];
const [X0, Y0] = [LABEL_X + LABEL_W + 40.0, 90.0];
const ROW_Y = Y0 + 34.0 + TRIBE_PAD + 35.0 + SQUAD_PAD; // below tribe and squad headers

export function diagram(): Diagram {
  return Diagram.run("Squads, tribes, chapters and guilds", { theme: "paper" }, (diag) => {
    let x = X0;
    const qaCells: Shape[] = [];
    for (const [tribe, squads] of TRIBES) {
      diag.group(tribe, { padding: TRIBE_PAD, headerHeight: 34, style: new Style({ fill: "#F7F8FA", stroke: "#6B7280" }) }, () => {
        for (const squad of squads) {
          const sx = x + TRIBE_PAD + SQUAD_PAD;
          diag.group(`${squad} squad`, { padding: SQUAD_PAD, headerHeight: 35 }, () => {
            CHAPTERS.forEach(([chapter, style], r) => {
              const n = HEADCOUNT[squad]![r]!;
              const cell = diag
                .shape(n ? `${n} ${WORD[chapter]}` : "none yet", {
                  width: CW, height: CH,
                  style: n ? style : new Style({ fill: "#FFFFFF", stroke: "#D5D9DE", dash: "4,3" }),
                })
                .at(sx, ROW_Y + r * (CH + ROW_GAP));
              if (chapter.startsWith("QA")) qaCells.push(cell);
            });
          });
          x += CW + 2 * SQUAD_PAD + SQUAD_GAP;
        }
        x += 2 * TRIBE_PAD - SQUAD_GAP + TRIBE_GAP;
      });
    }

    CHAPTERS.forEach(([chapter, style], r) => {
      diag.shape(chapter, { width: LABEL_W, height: CH, style }).at(LABEL_X, ROW_Y + r * (CH + ROW_GAP));
    });

    const guildY = ROW_Y + 3 * (CH + ROW_GAP) + 70.0;
    const guildX = qaCells[0]!.bounds.left;
    const guildRight = qaCells[qaCells.length - 1]!.bounds.right;
    const guild = diag
      .shape("Test Automation guild: open to anyone, any squad, any tribe", {
        width: guildRight - guildX, height: 46,
        style: new Style({ fill: "#EFE6F7", stroke: "#6B3F95", dash: "6,4" }),
      })
      .at(guildX, guildY);
    for (const cell of qaCells) {
      const frac = (cell.bounds.left + CW / 2 - guildX) / (guildRight - guildX);
      diag.edge({ style: "dashed", color: "#6B3F95", arrowHead: false }).connect(guild.anchor("top", frac), cell.anchor("bottom", 0.5));
    }
    diag.text("Squads own delivery, chapters own craft standards, guilds share knowledge by interest.", { size: 12 }).at(LABEL_X, guildY + 80);
  });
}

runIfMain(import.meta.url, diagram);
