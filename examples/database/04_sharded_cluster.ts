/**
 * Example architecture: Range-Sharded Document Database Cluster (database domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import type { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

const RANGES = ["[MinKey, 3M)", "[3M, 7M)", "[7M, MaxKey)"];

export function diagram(): Diagram {
  return Diagram.run("Range-Sharded Document Database Cluster", { theme: "blueprint" }, (diag) => {
    const cApp = diag.group("Applications");
    const gApp = cApp.enter();
    const web = new Shape("web", "Web API Pods", { icon: "kubernetes", width: 150, driver: "v6 driver" });
    diag.add(web);
    const batch = new Shape("batch", "Analytics Jobs", { icon: "workflow", width: 150, read_pref: "secondary" });
    diag.add(batch);
    batch.below(web, { margin: 60 });
    cApp.exit();

    const cRouter = diag.group("Query Routers");
    const gRouter = cRouter.enter();
    const mongosA = new Shape("mongos_a", "mongos A", { icon: "router", width: 140, state: "stateless" });
    diag.add(mongosA);
    const mongosB = new Shape("mongos_b", "mongos B", { icon: "router", width: 140, state: "stateless" });
    diag.add(mongosB);
    mongosB.below(mongosA, { margin: 60 });
    cRouter.exit();

    const cCfg = diag.group("Config Server Replica Set");
    const gCfg = cCfg.enter();
    const cfg = ["primary", "secondary", "secondary"].map((role, k) => {
      const i = k + 1;
      const s = new Shape(`cfg${i}`, `cfg-${i}`, { kind: "cylinder", width: 90, height: 64, role });
      diag.add(s);
      return s;
    });
    cfg[1]!.rightOf(cfg[0]!, { margin: 30 });
    cfg[2]!.rightOf(cfg[1]!, { margin: 30 });
    cCfg.exit();

    const shards: Shape[][] = [];
    const groups: Group[] = [];
    for (let n = 1; n < 4; n++) {
      const c = diag.group(`Shard ${n}   user_id ${RANGES[n - 1]}`);
      const gShard = c.enter();
      const primary = new Shape(`s${n}p`, "Primary", { icon: "database", width: 120, shard: `rs${n}` });
      diag.add(primary);
      const sec1 = new Shape(`s${n}s1`, "Secondary", { icon: "database", width: 120, shard: `rs${n}` });
      diag.add(sec1);
      const sec2 = new Shape(`s${n}s2`, "Secondary", { icon: "database", width: 120, shard: `rs${n}` });
      diag.add(sec2);
      sec1.rightOf(primary, { margin: 60 });
      sec2.rightOf(sec1, { margin: 60 });
      c.exit();
      shards.push([primary, sec1, sec2]);
      groups.push(gShard);
    }

    gApp.at(60.0, 120.0);
    gRouter.at(330.0, 120.0);
    gCfg.at(330.0, 470.0);
    groups.forEach((g, n) => {
      g.at(720.0, 60.0 + n * 175.0);
    });

    diag.connect(web, mongosA, { label: "queries" });
    diag.connect(batch, mongosB, { label: "queries" });

    // Both routers feed one bus that splits to the three shard primaries.
    const bus = diag.point(610.0, 335.0, { dot: true });
    diag.connect(mongosA, bus, { arrowHead: false });
    diag.connect(mongosB, bus, { arrowHead: false });
    shards.forEach(([primary, sec1, sec2], n) => {
      diag.connect(bus, primary!.anchor("left", 0.5), { label: n === 0 ? "targeted" : "" });
      diag.connect(primary!, sec1!, { label: "oplog", style: "dashed" });
      diag.connect(sec1!, sec2!, { label: "oplog", style: "dashed" });
    });

    diag.connect(mongosB.anchor("bottom", 0.5), cfg[2]!.anchor("top", 0.5), { label: "chunk map", style: "dotted" });
    diag.connect(cfg[0]!, cfg[1]!, { style: "dashed" });
    diag.connect(cfg[1]!, cfg[2]!, { style: "dashed" });

    diag
      .text(
        "**Balancer** (on the config primary) moves chunks of\n" +
          "~128 MB between shards when their counts differ;\n" +
          "routers refresh the chunk map after each migration.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(720.0, 600.0);
  });
}

runIfMain(import.meta.url, diagram);
