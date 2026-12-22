/**
 * Example architecture: observability stack around an OpenTelemetry Collector (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Observability Stack: Metrics, Logs and Traces via the OpenTelemetry Collector", { theme: "paper" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let app!: Shape, infra!: Shape, files!: Shape, rcv!: Shape, proc!: Shape, exp!: Shape;
    let logs!: Shape, traces!: Shape, metrics!: Shape, grafana!: Shape;

    const sources = diag.group("Telemetry sources", () => {
      app = add(new Shape("app", "Services with OTel SDK", { width: 190, icon: "server", signals: "traces, metrics, logs" }));
      infra = add(new Shape("infra", "Nodes and Kubelet", { width: 190, icon: "cluster", signals: "host and pod metrics" }));
      files = add(new Shape("files", "Container Log Files", { width: 190, icon: "document", signals: "stdout / stderr" }));
      app.at(30, 60);
      infra.at(30, 165);
      files.at(30, 270);
    });

    const collector = diag.group("OpenTelemetry Collector (agent + gateway)", () => {
      rcv = add(new Shape("rcv", "Receivers\nOTLP, prometheus, filelog", { width: 160, height: 300, icon: "api_gateway" }));
      proc = add(new Shape("proc", "Processors\nmemory_limiter, k8sattributes,\nresource, batch", { width: 160, height: 300, icon: "analytics" }));
      exp = add(new Shape("exp", "Exporters\nOTLP, remote_write, loki", { width: 160, height: 300, icon: "gateway" }));
      rcv.at(30, 60);
      proc.rightOf(rcv, { margin: 90 });
      exp.rightOf(proc, { margin: 90 });
    });

    const backends = diag.group("Storage backends", () => {
      logs = add(new Shape("logs", "Loki", { width: 170, icon: "storage", signal: "logs" }));
      traces = add(new Shape("traces", "Tempo", { width: 170, icon: "storage", signal: "traces" }));
      metrics = add(new Shape("metrics", "Prometheus / Mimir", { width: 170, icon: "database", signal: "metrics" }));
      logs.at(30, 60);
      traces.at(30, 165);
      metrics.at(30, 270);
    });

    const viz = diag.group("Visualise", () => {
      grafana = add(new Shape("grafana", "Grafana", { width: 150, height: 300, icon: "dashboard", role: "dashboards, explore, trace-to-logs" }));
      grafana.at(30, 60);
    });
    const alert = add(new Shape("alert", "Alertmanager", { width: 170, icon: "message", routes: "group, silence, route" }));
    const pager = add(new Shape("pager", "On-call Pager", { width: 150, icon: "mobile", duty: "primary / secondary" }));

    sources.at(40, 60);
    collector.rightOf(sources, { margin: 80, align: "top" });
    backends.rightOf(collector, { margin: 80, align: "top" });
    viz.rightOf(backends, { margin: 70, align: "top" });
    alert.below(backends, { margin: 50 });
    pager.rightOf(alert, { margin: 70 });

    diag.connect(app, rcv.anchor("left", 0.1), { label: "OTLP", routing: "direct" });
    diag.connect(infra, rcv.anchor("left", 0.45), { label: "scrape", routing: "direct" });
    diag.connect(files, rcv.anchor("left", 0.8), { label: "tail", routing: "direct" });
    diag.edge("pipeline", { style: "solid" }).connect(rcv, proc);
    diag.edge("batched", { style: "solid" }).connect(proc, exp);
    diag.connect(exp.anchor("right", 0.1), logs, { label: "push", routing: "direct" });
    diag.connect(exp.anchor("right", 0.45), traces, { label: "OTLP", routing: "direct" });
    diag.connect(exp.anchor("right", 0.8), metrics, { label: "remote write", routing: "direct" });
    diag.connect(logs, grafana.anchor("left", 0.1), { label: "LogQL", routing: "direct" });
    diag.connect(traces, grafana.anchor("left", 0.45), { label: "TraceQL", routing: "direct" });
    diag.connect(metrics, grafana.anchor("left", 0.8), { label: "PromQL", routing: "direct" });
    diag.edge("alert rules fire", { style: "dashed", color: "#B03A2E", sourcePort: "south" }).connect(metrics, alert);
    diag.edge("page", { style: "dashed", color: "#B03A2E" }).connect(alert, pager);
  });
}

runIfMain(import.meta.url, diagram);
