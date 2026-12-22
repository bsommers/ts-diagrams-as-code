/**
 * A post-incident timeline: a database failover that went wrong, minute by minute.
 *
 * Events are naive `datetime` values on one day; the ruler picks a minute step
 * whose labels fit. Detection and response events are flagged above the ruler,
 * customer-facing communication below it. The shaded spans mark the customer
 * impact and the degraded window. Labels stack so they never overlap, even where
 * five events land within ten minutes.
 */
import { Diagram } from "../../src/diagram.js";
import { type PyDateTime, Timeline, datetime } from "../../src/gantt.js";
import { runIfMain } from "../_run.js";

function at(hhmm: string): PyDateTime {
  const [h, m] = hhmm.split(":").map((v) => parseInt(v, 10)) as [number, number];
  return datetime(2026, 4, 14, h, m);
}

const RESPONSE: [string, string][] = [
  ["13:58", "Primary DB disk latency climbs"],
  ["14:02", "**Alert:** p99 latency > 2 s"],
  ["14:04", "On-call engineer paged"],
  ["14:07", "Incident declared, SEV-2"],
  ["14:09", "Automatic failover starts"],
  ["14:12", "Failover stalls: replica lag 40 s"],
  ["14:21", "Writes paused; manual promotion"],
  ["14:34", "Replica promoted to primary"],
  ["14:52", "Error rate back to baseline"],
  ["15:30", "Incident resolved"],
];
const COMMS: [string, string][] = [
  ["14:10", "Status page: investigating"],
  ["14:25", "Status page: writes paused"],
  ["14:40", "Status page: monitoring"],
  ["15:32", "Status page: resolved"],
];

export function diagram(): Diagram {
  return Diagram.run("Incident timeline", { theme: "nord" }, (diag) => {
    const t = new Timeline(diag, { width: 1000, origin: [40, 40], labelWidth: 160 });
    t.span(at("14:02"), at("14:52"), "Customer impact: failed writes", { color: "#BF616A" });
    t.span(at("14:52"), at("15:30"), "Degraded: elevated latency", { color: "#EBCB8B" });
    for (const [hhmm, label] of RESPONSE) {
      t.event(at(hhmm), `${hhmm} ${label}`);
    }
    for (const [hhmm, label] of COMMS) {
      t.event(at(hhmm), `${hhmm} ${label}`, { side: "below", marker: "diamond", color: "#A3BE8C" });
    }
    t.draw();
    diag.caption(
      "**Figure 3:** Database failover incident, 14 April 2026: time to detect " + "$t_d = 4$ min, time to mitigate $t_m = 50$ min",
      { smallCaps: true, maxWidth: 900 },
    );
  });
}

runIfMain(import.meta.url, diagram);
