/** Example architecture: Auto-Laid-Out Cache-Aside Read and Write Path (database domain). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run(
    "Auto-Laid-Out Cache-Aside Read and Write Path",
    { theme: "pastel_light", layout: "auto", direction: "TB" },
    (diag) => {
      const client = diag.shape("Client");
      const api = diag.shape("Product API", { icon: "api_gateway" });
      const cacheHit = diag.shape("In Redis?", { kind: "diamond" });
      const serve = diag.shape("Serve Cached Row", { icon: "queue" });
      const replica = diag.shape("Read Replica", { kind: "cylinder" });
      const populate = diag.shape("SET key, TTL 5 min", { icon: "queue" });
      const writer = diag.shape("Admin Service", { icon: "server" });
      const primary = diag.shape("Primary DB", { kind: "cylinder" });
      const cdc = diag.shape("CDC Invalidator", { icon: "serverless" });
      const evict = diag.shape("DEL key");

      diag.connect(client, api, { label: "GET /product" });
      diag.connect(api, cacheHit);
      diag.connect(cacheHit, serve, { label: "hit" });
      diag.connect(cacheHit, replica, { label: "miss" });
      diag.connect(replica, populate, { label: "row" });
      diag.connect(writer, primary, { label: "UPDATE" });
      diag.connect(primary, replica, { label: "WAL stream" });
      diag.connect(primary, cdc, { label: "change events" });
      diag.connect(cdc, evict);
    },
  );
}

runIfMain(import.meta.url, diagram);
