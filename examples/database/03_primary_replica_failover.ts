/**
 * Example architecture: PostgreSQL Primary/Replica Replication with Automatic Failover (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("PostgreSQL Primary/Replica Replication with Automatic Failover", { theme: "nord" }, (diag) => {
    const add = (id: string, label: string, options: Record<string, unknown>): Shape => {
      const s = new Shape(id, label, options);
      diag.add(s);
      return s;
    };

    const cApp = diag.group("Application Tier");
    const gApp = cApp.enter();
    const app = add("app", "Order Service", { icon: "server", width: 150, pool: "20 conns / pod" });
    const reports = add("reports", "Reporting API", { icon: "container", width: 150, mode: "read-only" });
    reports.below(app, { margin: 40 });
    cApp.exit();

    const cProxy = diag.group("Routing");
    const gProxy = cProxy.enter();
    const proxy = add("proxy", "HAProxy + PgBouncer", { icon: "load_balancer", width: 170, ports: ":5432 rw / :5433 ro" });
    cProxy.exit();

    const cA = diag.group("Zone A");
    const gA = cA.enter();
    const primary = add("primary", "Primary (leader)", { icon: "database", width: 160, role: "read-write" });
    cA.exit();
    const cB = diag.group("Zone B");
    const gB = cB.enter();
    const standby = add("standby", "Sync Standby", { icon: "database", width: 160, synchronous_commit: "remote_apply" });
    cB.exit();
    const cC = diag.group("Zone C");
    const gC = cC.enter();
    const replica = add("replica", "Async Read Replica", { icon: "database", width: 160, hot_standby: "on" });
    cC.exit();

    const cCtl = diag.group("Failover Control");
    const gCtl = cCtl.enter();
    const dcs = add("dcs", "Patroni + etcd Quorum", { icon: "cluster", width: 170, ttl: "30 s leader lock" });
    cCtl.exit();
    const cDr = diag.group("DR Region");
    const gDr = cDr.enter();
    const dr = add("dr", "DR Cascading Replica", { icon: "database", width: 170, lag_target: "< 60 s" });
    cDr.exit();

    gCtl.at(745.0, 80.0);
    gApp.at(60.0, 300.0);
    gProxy.at(330.0, 350.0);
    gA.at(620.0, 300.0);
    gB.at(920.0, 300.0);
    gC.at(620.0, 540.0);
    gDr.at(920.0, 540.0);

    diag.connect(app, proxy, { label: "SQL" });
    diag.connect(reports, proxy, { label: "SQL" });
    diag.connect(proxy, primary, { label: "writes :5432" });
    diag.connect(proxy, replica, { label: "reads :5433" });
    diag.connect(primary, standby, { label: "WAL sync" });
    diag.connect(primary, replica, { label: "WAL async", style: "dashed" });
    diag.connect(standby, dr, { label: "cascade WAL", style: "dashed" });
    diag.connect(dcs.anchor("bottom", 0.25), primary.anchor("top", 0.5), { label: "leader lock", style: "dotted" });
    diag.connect(dcs.anchor("bottom", 0.75), standby.anchor("top", 0.5), { label: "promote on lock loss", style: "dotted" });
  });
}

runIfMain(import.meta.url, diagram);
