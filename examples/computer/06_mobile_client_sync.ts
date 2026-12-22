/** Example architecture: Mobile Offline-First Database Sync (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Mobile Offline-First Database Sync", { theme: "nord" }, (diag) => {
    let g1!: Group, g2!: Group;
    let mobileApp!: Shape, sqlite!: Shape, syncMgr!: Shape, wsGateway!: Shape, cloudDb!: Shape;
    g1 = diag.group("Mobile Client", () => {
      mobileApp = diag.add(new Shape("mobile_app", "Field Technician App", { icon: "mobile", os: "iOS / Android React Native" })) as Shape;
      sqlite = diag.add(new Shape("sqlite", "Encrypted SQLite DB (SQLCipher)", { icon: "database", encryption: "256-bit AES" })) as Shape;
      sqlite.below(mobileApp, { margin: 30 });
      syncMgr = diag.add(new Shape("sync_mgr", "Background Sync Engine", { icon: "workflow", strategy: "CRDT / Delta Sync" })) as Shape;
      syncMgr.below(sqlite, { margin: 30 });
    });
    g2 = diag.group("Cloud Endpoint", () => {
      wsGateway = diag.add(new Shape("ws_gateway", "WebSocket Sync Gateway", { icon: "api_gateway", protocol: "WSS Secure Sockets" })) as Shape;
      cloudDb = diag.add(new Shape("cloud_db", "Master PostgreSQL DB", { icon: "storage", ha: "Multi-Region Read-Write" })) as Shape;
      cloudDb.below(wsGateway, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Local CRUD Queries", { style: "solid" }).connect(mobileApp, sqlite);
    diag.edge("Queued Mutations", { style: "dashed" }).connect(sqlite, syncMgr);
    diag.edge("TLS WebSocket Sync", { style: "solid" }).connect(syncMgr, wsGateway);
    diag.edge("Commit Resolved Transactions", { style: "solid" }).connect(wsGateway, cloudDb);
  });
}

runIfMain(import.meta.url, diagram);
