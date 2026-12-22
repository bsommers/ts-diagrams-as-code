/**
 * An Airflow DAG with task states and retries (DATA ENGINEERING domain).
 * One daily run of an orders_daily DAG. Each task instance carries a state:
 * success, running, up_for_retry, failed, upstream_failed, skipped or queued.
 * A failed extract is retried with a delay before the downstream tasks give up
 * (upstream_failed); a branch operator skips the full-refresh path.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const SUCCESS = new Style({ fill: "#BFE5C8", stroke: "#2E7D4F", strokeWidth: 2.0 });
const RUNNING = new Style({ fill: "#C9E7F5", stroke: "#1E88C7", strokeWidth: 2.0 });
const RETRY = new Style({ fill: "#FDE9B5", stroke: "#C98A00", strokeWidth: 2.0 });
const FAILED = new Style({ fill: "#F5C2C2", stroke: "#C0392B", strokeWidth: 2.0 });
const UPSTREAM = new Style({ fill: "#F3D9A8", stroke: "#B8860B", strokeWidth: 2.0, dash: "5,3" });
const SKIPPED = new Style({ fill: "#EDE3F3", stroke: "#8E6BAA", strokeWidth: 2.0, dash: "3,3" });
const QUEUED = new Style({ fill: "#E5E5E5", stroke: "#7A7A7A", strokeWidth: 2.0 });
const KEY: Array<[string, Style]> = [
  ["success", SUCCESS], ["running", RUNNING], ["up_for_retry", RETRY], ["failed", FAILED],
  ["upstream_failed", UPSTREAM], ["skipped", SKIPPED], ["queued", QUEUED],
];

export function diagram(): Diagram {
  return Diagram.run("Airflow DAG with Task States and Retries", { theme: "paper", layout: "auto", direction: "LR", rankGap: 70, nodeGap: 30 }, (diag) => {
    const sensor = diag.shape("wait_for_file\nS3KeySensor", { width: 160, height: 54, style: SUCCESS });
    const extractA = diag.shape("extract_orders\nretry 2 of 3", { width: 160, height: 54, style: RETRY });
    const extractB = diag.shape("extract_customers", { width: 160, height: 54, style: SUCCESS });
    const branch = diag.shape("is_full_refresh?", { width: 160, height: 54, kind: "diamond", style: SUCCESS });
    const incr = diag.shape("load_incremental", { width: 160, height: 54, style: RUNNING });
    const full = diag.shape("load_full_refresh", { width: 160, height: 54, style: SKIPPED });
    const dbtRun = diag.shape("dbt_run", { width: 160, height: 54, style: QUEUED });
    const dq = diag.shape("quality_checks", { width: 160, height: 54, style: UPSTREAM });
    const publish = diag.shape("publish_marts", { width: 160, height: 54, style: UPSTREAM });
    const notify = diag.shape("slack_alert\ntrigger_rule=one_failed", { width: 190, height: 54, style: FAILED });
    diag.connect(sensor, extractA);
    diag.connect(sensor, extractB);
    diag.connect(extractA, branch);
    diag.connect(extractB, branch);
    diag.connect(branch, full, { label: "yes" });
    diag.connect(branch, incr, { label: "no" });
    diag.connect(incr, dbtRun);
    diag.connect(full, dbtRun);
    diag.connect(dbtRun, dq);
    diag.connect(dq, publish);
    diag.connect(extractA, notify, { label: "on failure", style: "dashed" });
    diag.caption(
      "Task-instance colours for run 2026-11-22: " + KEY.map(([k]) => k).join(", ") + ".\n" +
        "extract_orders is up_for_retry (retries=3, retry_delay=5 min); tasks below the " +
        "running load stay queued or upstream_failed until it finishes.",
      { smallCaps: false },
    );
  });
}

runIfMain(import.meta.url, diagram);
