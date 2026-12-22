/**
 * An MCP session between a client and a server, as a UML sequence diagram.
 *
 * The client opens with ``initialize`` and confirms with the
 * ``notifications/initialized`` notification (no id, no reply). It lists the
 * server's tools, then calls one; while the tool runs the server streams
 * ``notifications/progress`` messages tied to the call's progress token. Later
 * the server's tool set changes and it sends ``notifications/tools/list_changed``,
 * which makes the client list the tools again. Requests carry an id and get a
 * reply with the same id; notifications do not.
 */
import type { Diagram } from "../../src/diagram.js";
import { SequenceDiagram } from "../../src/sequence.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const seq = new SequenceDiagram("MCP client and server session", { theme: "iiot_light" });
  const client = seq.participant("MCP client");
  const server = seq.participant("MCP server");
  const tool = seq.participant("Tool implementation");

  seq.note([client, server], "1. Initialize", { side: "over" });
  seq.message(client, server, "initialize (id 1): protocolVersion, capabilities, clientInfo", { activate: true });
  seq.reply(server, client, "result (id 1): protocolVersion, capabilities, serverInfo");
  seq.message(client, server, "notifications/initialized", { style: "async" });
  seq.note([client, server], "2. Discover", { side: "over" });
  seq.message(client, server, "tools/list (id 2)", { activate: true });
  seq.reply(server, client, "result (id 2): tools with name, description, inputSchema");
  seq.note([client, server], "3. Call a tool", { side: "over" });
  seq.message(client, server, "tools/call (id 3): name, arguments, progressToken", { activate: true });
  seq.message(server, tool, "validate arguments, run", { activate: true });
  seq.loop("while the tool runs", () => {
    seq.message(tool, server, "report progress");
    seq.message(server, client, "notifications/progress (token, progress, total)", { style: "async" });
  });
  seq.reply(tool, server, "output");
  seq.alt("tool succeeded", (outcome) => {
    seq.reply(server, client, "result (id 3): content blocks, isError false", { deactivate: false });
    outcome.branch("tool failed");
    seq.reply(server, client, "result (id 3): content blocks, isError true", { deactivate: false });
  });
  seq.deactivate(server);
  seq.note([client, server], "4. The tool set changes", { side: "over" });
  seq.message(server, client, "notifications/tools/list_changed", { style: "async" });
  seq.message(client, server, "tools/list (id 4)", { activate: true });
  seq.reply(server, client, "result (id 4): updated tools");
  const diag = seq.build();
  diag.caption(
    "**Figure 11:** MCP lifecycle: initialize, discover, call with progress notifications, " +
      "and a list-changed refresh",
    { smallCaps: true },
  );
  return diag;
}

runIfMain(import.meta.url, diagram);
