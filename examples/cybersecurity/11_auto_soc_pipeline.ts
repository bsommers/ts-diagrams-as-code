/** Example architecture: Auto-Laid-Out SOC Detection Pipeline (CYBERSECURITY domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out SOC Detection Pipeline", { theme: "cyber_slate", layout: "auto" }, (diag) => {
    let endpoints!: Shape, firewalls!: Shape;
    const sources = diag.group("Sources", () => {
      endpoints = diag.shape("Endpoints", { icon: "laptop" });
      firewalls = diag.shape("Firewalls", { icon: "firewall" });
    });
    let log_collector!: Shape, correlation_engine!: Shape;
    const siem = diag.group("SIEM", () => {
      log_collector = diag.shape("Log Collector", { icon: "server" });
      correlation_engine = diag.shape("Correlation Engine", { icon: "shield" });
    });
    let soar!: Shape, analyst_console!: Shape;
    const response = diag.group("Response", () => {
      soar = diag.shape("SOAR", { icon: "server" });
      analyst_console = diag.shape("Analyst Console", { icon: "dashboard" });

    });
    diag.edge("EDR").connect(endpoints, log_collector);
    diag.edge("syslog").connect(firewalls, log_collector);
    diag.edge("normalize").connect(log_collector, correlation_engine);
    diag.edge("alert").connect(correlation_engine, soar);
    diag.edge("case").connect(soar, analyst_console);
  });
}

runIfMain(import.meta.url, diagram);
