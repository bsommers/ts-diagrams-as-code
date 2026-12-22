/**
 * Example: Decision rights (RACI by role) (ORGANISATION domain).
 *
 * A RACI matrix for six recurring engineering decisions. Every row has exactly one
 * Accountable role (checked when the diagram is built) and at least one Responsible.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const ROLES = ["Product\nOwner", "Eng\nManager", "Tech\nLead", "Architect", "Security"];
/** decision -> one letter per role: R responsible, A accountable, C consulted, I informed, - none. */
const DECISIONS: [string, string][] = [
  ["Prioritise the quarterly roadmap", "ACCCI"],
  ["Approve a new third-party dependency", "-ARCC"],
  ["Choose the service architecture", "ICRAC"],
  ["Hire into the team", "CARII"],
  ["Release to production", "ICAIC"],
  ["Accept a security exception", "IIC-A"],
];
const LOOK: Record<string, [string, Style]> = {
  R: ["Responsible", new Style({ fill: "#D9E3F5", stroke: "#2F4B86" })],
  A: ["Accountable", new Style({ fill: "#F6D9CC", stroke: "#B0502E", strokeWidth: 2.5 })],
  C: ["Consulted", new Style({ fill: "#FBF0C8", stroke: "#B8860B" })],
  I: ["Informed", new Style({ fill: "#EEF0F3", stroke: "#6B7280" })],
  "-": ["", new Style({ fill: "#FFFFFF", stroke: "#D5D9DE" })],
};
const [LABEL_W, CW, CH, GAP] = [300.0, 82.0, 48.0, 8.0];
const [X0, Y0] = [60.0, 130.0];

function check(): void {
  for (const [name, row] of DECISIONS) {
    if (row.length !== ROLES.length) throw new Error(name);
    if ([...row].filter((c) => c === "A").length !== 1) throw new Error(`${name}: needs exactly one Accountable`);
    if (!(row.includes("R") || row.includes("A"))) throw new Error(name);
  }
}

export function diagram(): Diagram {
  check();
  return Diagram.run("Decision rights: RACI by role", { theme: "paper" }, (diag) => {
    ROLES.forEach((role, j) => {
      diag
        .shape(role, { width: CW, height: 50, style: new Style({ fill: "#2F4B86", stroke: "#2F4B86", textColor: "#FFFFFF" }) })
        .at(X0 + LABEL_W + GAP + j * (CW + GAP), Y0 - 62);
    });
    DECISIONS.forEach(([name, row], i) => {
      const y = Y0 + i * (CH + GAP);
      diag.shape(name, { width: LABEL_W, height: CH, style: new Style({ fill: "#F4F6F9", stroke: "#6B7280" }) }).at(X0, y);
      [...row].forEach((letter, j) => {
        diag
          .shape(letter === "-" ? "" : letter, { width: CW, height: CH, style: LOOK[letter]![1] })
          .at(X0 + LABEL_W + GAP + j * (CW + GAP), y);
      });
    });
    // Legend row.
    const ly = Y0 + DECISIONS.length * (CH + GAP) + 24;
    [..."RACI"].forEach((letter, k) => {
      const [word, style] = LOOK[letter]!;
      diag.shape(`${letter}  ${word}`, { width: 150, height: 36, style }).at(X0 + k * 164, ly);
    });
    diag.text("Rule: exactly one A per decision; the A may also do the work (shown as A).", { size: 12 }).at(X0, ly + 54);
  });
}

runIfMain(import.meta.url, diagram);
