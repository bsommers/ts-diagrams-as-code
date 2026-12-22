/**
 * Example architecture: Startup Idea Brainstorm Radial Mind Map (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pyCos, pySin, pyRadians } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [640.0, 400.0];
const BRANCHES: [string, string, number, string[]][] = [
  // (label, colour, bearing in degrees (0 = east, clockwise), sub-topics)
  ["Problem", "#F28B82", -60, ["Freelancers chase\nlate invoices", "Cash-flow gaps"]],
  ["Solution", "#FBBC04", 0, ["Auto-reminder\nworkflows", "Instant payout\nadvance", "Bank sync"]],
  ["Customers", "#81C995", 60, ["Designers", "Developers"]],
  ["Revenue", "#78D9EC", 120, ["Freemium SaaS", "1% payout fee"]],
  ["Competition", "#AECBFA", 180, ["Spreadsheets", "Big accounting\nsuites", "Factoring firms"]],
  ["Risks", "#D7AEFB", 240, ["Credit default", "Bank APIs"]],
];

/** The side of a box facing direction (dx, dy). */
function side(dx: number, dy: number): string {
  if (Math.abs(dx) * 0.55 >= Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "bottom" : "top";
}

function opposite(s: string): string {
  return ({ left: "right", right: "left", top: "bottom", bottom: "top" } as Record<string, string>)[s]!;
}

function polar(rx: number, ry: number, deg: number): [number, number] {
  const rad = pyRadians(deg);
  return [CX + rx * pyCos(rad), CY + ry * pySin(rad)];
}

export function diagram(): Diagram {
  return Diagram.run("Startup Idea Brainstorm Radial Mind Map", { theme: "nord" }, (diag) => {
    const root = diag
      .shape("**InvoicePilot**\nGet paid on time", {
        width: 200, height: 74,
        style: new Style({ radius: 37, fill: "#ECEFF4", stroke: "#88C0D0", strokeWidth: 3, textColor: "#2E3440", fontSize: 17 }),
      })
      .at(CX, CY, "center");
    for (const [label, colour, bearing, children] of BRANCHES) {
      const [bx, by] = polar(250, 175, bearing);
      const branch = diag
        .shape(`**${label}**`, {
          width: 130, height: 44,
          style: new Style({ radius: 22, fill: colour, stroke: colour, textColor: "#2E3440", fontSize: 15 }),
        })
        .at(bx, by, "center");
      const out = side(bx - CX, by - CY);
      // Diagonal branches leave the top or bottom of the root off-centre.
      const frac = out === "left" || out === "right" ? 0.5 : bx > CX ? 0.72 : 0.28;
      diag.connect(root.anchor(out, frac), branch.anchor(opposite(out), 0.5), {
        routing: "curve", color: colour, width: 4, head: "none",
      });
      const n = children.length;
      children.forEach((child, i) => {
        const spread = n === 3 ? 26 : 30;
        const [cx, cy] = polar(460, 330, bearing + (i - (n - 1) / 2) * spread);
        const lines = child.split("\n").length - 1 + 1;
        const leaf = diag
          .shape(child, {
            width: 160, height: 22 + 18 * lines,
            style: new Style({ radius: 16, fill: "#3B4252", stroke: colour, strokeWidth: 1.6, textColor: "#ECEFF4", fontSize: 13 }),
          })
          .at(cx, cy, "center");
        const leg = side(cx - bx, cy - by);
        diag.connect(branch.anchor(leg, 0.5), leaf.anchor(opposite(leg), 0.5), {
          routing: "curve", color: colour, width: 2, head: "none",
        });
      });
    }
  });
}

runIfMain(import.meta.url, diagram);
