/**
 * Example: Conway's law (ORGANISATION domain).
 *
 * "Any organisation that designs a system will produce a design whose structure is a
 * copy of the organisation's communication structure." Top panel: teams split by
 * technical layer produce a layered system in which every feature crosses every team.
 * Bottom panel: the inverse Conway manoeuvre, where teams are aligned to business
 * capabilities first and the architecture follows.
 */
import { Port } from "../../src/connections.js";
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const TEAM = new Style({ fill: "#D9E3F5", stroke: "#2F4B86" });
const SERVICE = new Style({ fill: "#E4F1E8", stroke: "#3C8D53" });
const COMM = "#B8860B";
const [W, H] = [190.0, 56.0];
const XS = [80.0, 400.0, 720.0]; // column spacing leaves room for edge labels
const X_LABEL = 1010.0;

function panel(
  diag: Diagram, y: number, title: string, teams: string[], services: string[], links: [number, number][], note: string,
): void {
  diag.text(`**${title}**`, { size: 15 }).at(XS[0]!, y - 40);
  const teamShapes = teams.map((t, i) => diag.shape(t, { width: W, height: H, style: TEAM }).at(XS[i]!, y));
  const serviceShapes = services.map((s, i) => diag.shape(s, { width: W, height: H, style: SERVICE }).at(XS[i]!, y + 130));
  teamShapes.forEach((t, k) => {
    diag.edge(k === 0 ? "owns" : "", { arrowHead: false }).connect(t, serviceShapes[k]);
  });
  for (const [a, b] of links) {
    const first = a === links[0]![0] && b === links[0]![1];
    diag
      .edge(first ? "handoffs" : "", { style: "dashed", color: COMM, twoWay: true, sourcePort: Port.EAST, targetPort: Port.WEST })
      .connect(teamShapes[a], teamShapes[b]);
    diag.edge(first ? "calls" : "", { sourcePort: Port.EAST, targetPort: Port.WEST }).connect(serviceShapes[a], serviceShapes[b]);
  }
  diag.text(note, { size: 12, maxWidth: 250 }).at(X_LABEL - 60, y + 4);
}

export function diagram(): Diagram {
  return Diagram.run("Conway's law", { theme: "paper" }, (diag) => {
    panel(
      diag, 100.0, "Teams by technical layer: the system mirrors the split",
      ["UI team", "API team", "Database team"],
      ["Web UI", "API tier", "Database tier"],
      [[0, 1], [1, 2]],
      "Every feature needs a ticket in all three queues, so every release crosses two handoffs.",
    );
    panel(
      diag, 400.0, "Inverse Conway manoeuvre: shape the teams, get the design",
      ["Catalogue team", "Checkout team", "Payments team"],
      ["Catalogue service", "Checkout service", "Payments service"],
      [[1, 2]],
      "Each team ships its own slice; the one dependency is a deliberate, versioned interface.",
    );
    diag.text("Dashed amber: team communication.  Solid arrow: service call.  Plain vertical line: ownership.", { size: 12 }).at(XS[0]!, 600);
  });
}

runIfMain(import.meta.url, diagram);
