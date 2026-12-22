/**
 * Example architecture: Backup and Point-in-Time Recovery Strategy (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [AXIS_Y, AXIS_X0, AXIS_X1] = [660.0, 120.0, 1180.0];
const MARK = new Style({ fill: "#38BDF8", radius: 6, stroke: "#38BDF8" });
const INCIDENT = new Style({ fill: "#F87171", radius: 6, stroke: "#F87171" });

export function diagram(): Diagram {
  return Diagram.run("Backup and Point-in-Time Recovery Strategy", { theme: "cyber_slate" }, (diag) => {
    const add = (id: string, label: string, options: Record<string, unknown>): Shape => {
      const s = new Shape(id, label, options);
      diag.add(s);
      return s;
    };

    const cProd = diag.group("Production  us-east-1");
    const gProd = cProd.enter();
    const primary = add("primary", "Primary Database", { icon: "database", width: 170, size: "2.4 TB" });
    const agent = add("agent", "Backup Agent", { icon: "server", width: 170, tool: "pgBackRest" });
    agent.below(primary, { margin: 80 });
    cProd.exit();

    const cRepo = diag.group("Backup Repository  (object storage)");
    const gRepo = cRepo.enter();
    const wal = add("wal", "WAL Archive", { icon: "storage", width: 170, segment: "16 MB" });
    const base = add("base", "Base Backups", { icon: "storage_array", width: 170, schedule: "full Sun, diff daily" });
    base.below(wal, { margin: 80 });
    cRepo.exit();

    const cDr = diag.group("DR Region  us-west-2");
    const gDr = cDr.enter();
    const copy = add("copy", "Replicated Repository", { icon: "storage", width: 190, lag: "< 15 min" });
    cDr.exit();

    const cSec = diag.group("Protection");
    const gSec = cSec.enter();
    const kms = add("kms", "KMS Key", { icon: "key", width: 140, rotation: "yearly" });
    const lock = add("lock", "Object Lock", { icon: "lock", width: 140, retention: "35 days" });
    lock.rightOf(kms, { margin: 40 });
    cSec.exit();

    const cRec = diag.group("Recovery");
    const gRec = cRec.enter();
    const restore = add("restore", "Restore Host", { icon: "server", width: 170, target: "recovery_target_time" });
    const recovered = add("recovered", "Recovered Database", { icon: "database", width: 170 });
    const verify = add("verify", "Weekly Restore Test", { icon: "shield_check", width: 170 });
    recovered.rightOf(restore, { margin: 60 });
    verify.below(restore, { margin: 50 });
    cRec.exit();

    const cObs = diag.group("Observability");
    const gObs = cObs.enter();
    const monitor = add("monitor", "Archive Lag Alerts", { icon: "dashboard", width: 170, alert: "WAL lag > 5 min" });
    cObs.exit();

    gProd.at(60.0, 80.0);
    gRepo.at(420.0, 80.0);
    gDr.at(800.0, 80.0);
    gObs.at(60.0, 400.0);
    gSec.at(390.0, 400.0);
    gRec.at(800.0, 260.0);

    diag.connect(primary, wal, { label: "archive_command" });
    diag.connect(primary, agent, { label: "backup stream" });
    diag.connect(agent, base, { label: "zstd + AES-256" });
    diag.connect(wal, copy, { label: "replicate", style: "dashed" });
    diag.connect(base.anchor("right", 0.25), copy.anchor("bottom", 0.5), { label: "replicate", style: "dashed" });
    diag.connect(kms.anchor("top", 0.5), base.anchor("bottom", 0.25), { label: "data keys", style: "dotted" });
    diag.connect(lock.anchor("top", 0.5), base.anchor("bottom", 0.75), { label: "WORM", style: "dotted" });
    diag.connect(base.anchor("right", 0.75), restore.anchor("left", 0.5), { label: "base + WAL" });
    diag.connect(restore, recovered, { label: "promote" });
    diag.connect(verify, restore, { label: "restore + checksums", style: "dotted" });
    diag.connect(agent, monitor, { label: "backup + WAL lag", style: "dotted" });

    // Timeline strip: what a recovery to 14:31:59 on Thursday is assembled from.
    const axis = new Style({ stroke: "#94A3B8", strokeWidth: 1.5 });
    diag.polyline([[AXIS_X0, AXIS_Y], [AXIS_X1, AXIS_Y]], { style: axis });
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu"];
    const step = 220.0;
    days.forEach((day, i) => {
      const x = AXIS_X0 + i * step;
      diag.shape("", { width: 12, height: 12, style: MARK, fitLabel: false }).at(x, AXIS_Y, "center");
      const kind = i === 0 ? "full" : "diff";
      diag.text(`**${day}** 01:00\n${kind} backup`, { size: 11, align: "center" }).at(x, AXIS_Y + 14, "top_center");
    });
    const xThu = AXIS_X0 + 4 * step;
    const xInc = xThu + (step * 13.5) / 24; // 14:32 is 13.5 h after the Thursday backup
    diag.shape("", { width: 12, height: 12, style: INCIDENT, fitLabel: false }).at(xInc, AXIS_Y, "center");
    diag.text("**14:32** bad\nmigration", { size: 11, align: "center", color: "#F87171" }).at(xInc, AXIS_Y + 14, "top_center");
    const walLine = new Style({ stroke: "#38BDF8", strokeWidth: 4 });
    diag.polyline([[xThu + 8, AXIS_Y - 14], [xInc - 8, AXIS_Y - 14]], { style: walLine });
    diag.text("replay WAL\nto **14:31:59**", { size: 11, align: "center" }).at((xThu + xInc) / 2, AXIS_Y - 22, "bottom_center");
    diag
      .text(
        "**Recovering from Thursday's incident:** restore Sunday's full backup and Thursday's " +
          "differential, then replay archived WAL up to the target time.",
        { size: 12 },
      )
      .at(AXIS_X0, AXIS_Y - 76);
    diag
      .text(
        "**RPO** $\\leq$ one WAL segment or 60 s (archive_timeout)    " +
          "**RTO** $\\approx$ restore 2.4 TB + replay up to 1 day of WAL",
        { size: 12, color: "#94A3B8" },
      )
      .at(AXIS_X0, AXIS_Y + 64);
  });
}

runIfMain(import.meta.url, diagram);
