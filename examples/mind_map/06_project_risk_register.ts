/**
 * Example architecture: Data Platform Migration Risk Register (mind_map domain).
 */
import { Diagram } from "../../src/diagram.js";
import { pyCos, pySin, pyRadians } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CX, CY] = [660.0, 400.0];
const SEVERITY: [string, string][] = [["High", "#7F1D1D"], ["Medium", "#78350F"], ["Low", "#14532D"]];
const SEVERITY_FILL = new Map(SEVERITY);
const CATEGORIES: [string, string, number, [string, string][]][] = [
  // (category, colour, bearing in degrees, [(risk, severity), ...])
  ["Schedule", "#38BDF8", -60, [["Data freeze slips", "High"], ["Holiday code freeze", "Medium"]]],
  ["Technical", "#A78BFA", 0, [["Schema drift in\nlegacy tables", "High"], ["Throughput below\n50k rows/s", "Medium"], ["Index rebuild time", "Low"]]],
  ["Vendor", "#F472B6", 60, [["Licence renewal\nunsigned", "Medium"], ["Support SLA 48h", "Low"]]],
  ["Compliance", "#FBBF24", 120, [["GDPR data residency", "High"], ["Audit trail gaps", "Medium"]]],
  ["People", "#34D399", 180, [["DBA on leave in Q2", "Medium"], ["Single owner of\nETL jobs", "High"], ["Onboarding contractors", "Low"]]],
  ["Budget", "#FB923C", 240, [["Cloud egress costs", "Medium"], ["Dual-running licences", "Low"]]],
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
  return Diagram.run("Data Platform Migration Risk Register", { theme: "cyber_slate" }, (diag) => {
    const root = diag
      .shape("**Project Atlas**\nRisk Register", {
        width: 200, height: 74,
        style: new Style({ radius: 37, fill: "#F8FAFC", stroke: "#38BDF8", strokeWidth: 3, textColor: "#0F172A", fontSize: 17 }),
      })
      .at(CX, CY, "center");

    for (const [label, colour, bearing, risks] of CATEGORIES) {
      const [bx, by] = polar(255, 180, bearing);
      const branch = diag
        .shape(`**${label}**`, {
          width: 136, height: 44,
          style: new Style({ radius: 22, fill: colour, stroke: colour, textColor: "#0F172A", fontSize: 15 }),
        })
        .at(bx, by, "center");
      const out = side(bx - CX, by - CY);
      const frac = out === "left" || out === "right" ? 0.5 : bx > CX ? 0.72 : 0.28;
      diag.connect(root.anchor(out, frac), branch.anchor(opposite(out), 0.5), {
        routing: "curve", color: colour, width: 4, head: "none",
      });
      const n = risks.length;
      risks.forEach(([risk, severity], i) => {
        const [lx, ly] = polar(480, 330, bearing + (i - (n - 1) / 2) * (n === 3 ? 25 : 30));
        const lines = risk.split("\n").length;
        const leaf = diag
          .shape(risk, {
            width: 170, height: 22 + 18 * lines,
            style: new Style({
              radius: 16, fill: SEVERITY_FILL.get(severity)!, stroke: colour, strokeWidth: 1.8,
              textColor: "#F8FAFC", fontSize: 13,
            }),
          })
          .at(lx, ly, "center");
        const leg = side(lx - bx, ly - by);
        diag.connect(branch.anchor(leg, 0.5), leaf.anchor(opposite(leg), 0.5), {
          routing: "curve", color: colour, width: 2, head: "none",
        });
      });
    }

    // Legend in the empty top-left corner.
    diag.text("**Severity**", { size: 14, align: "left" }).at(40, 40);
    SEVERITY.forEach(([name, fill], i) => {
      diag
        .shape(name, {
          width: 90, height: 26,
          style: new Style({ radius: 13, fill, stroke: "#94A3B8", strokeWidth: 1, textColor: "#F8FAFC", fontSize: 12 }),
        })
        .at(40, 70 + i * 34);
    });
  });
}

runIfMain(import.meta.url, diagram);
