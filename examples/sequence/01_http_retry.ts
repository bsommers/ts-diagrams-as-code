/**
 * An HTTP request with retries, as a UML sequence diagram.
 *
 * The client sends a request through a load balancer to an API server, which
 * reads from a cache and falls back to the database on a miss. A ``loop`` frame
 * holds the retry policy: each attempt that times out waits $2^k \cdot 100$ ms
 * before the next. An ``alt`` frame shows the two outcomes the client can see.
 */
import type { Diagram } from "../../src/diagram.js";
import { SequenceDiagram } from "../../src/sequence.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const seq = new SequenceDiagram("HTTP request with retry", { theme: "iiot_light" });
  const client = seq.participant("Client");
  const lb = seq.participant("Load balancer");
  const api = seq.participant("API server");
  const cache = seq.participant("Cache");
  const db = seq.participant("Database", { kind: "database" });

  seq.loop("attempt $k$ = 0 .. 2, while timed out", () => {
    seq.message(client, lb, "GET /orders/42", { activate: true });
    seq.message(lb, api, "forward", { activate: true });
    seq.message(api, cache, "get order:42");
    seq.reply(cache, api, "miss");
    seq.message(api, db, "SELECT * FROM orders WHERE id = 42", { activate: true });
    seq.reply(db, api, "row");
    seq.message(api, api, "serialize");
    seq.message(api, cache, "set order:42, ttl 60 s", { style: "async" });
    seq.reply(api, lb, "200 OK");
    seq.note(client, "on timeout: sleep $2^k \\cdot 100$ ms", { side: "right" });
  });
  seq.alt("response arrived", (outcome) => {
    seq.reply(lb, client, "200 OK, JSON body", { deactivate: false });
    outcome.branch("all attempts timed out");
    seq.reply(lb, client, "504 Gateway Timeout", { deactivate: false });
  });
  seq.deactivate(lb);
  const diag = seq.build();
  diag.caption("**Figure 1:** a cache-aside read behind a load balancer, retried with exponential backoff", { smallCaps: true });
  return diag;
}

runIfMain(import.meta.url, diagram);
