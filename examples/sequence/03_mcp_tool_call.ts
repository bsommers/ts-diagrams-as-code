/**
 * A Model Context Protocol tool call, as a UML sequence diagram.
 *
 * The host application owns the model and one MCP client per server. The client
 * opens the session with ``initialize``, learns the server's tools with
 * ``tools/list``, and later relays the model's tool call as ``tools/call``. The
 * server runs the tool and returns its result as content blocks; the host asks
 * the user first when a tool needs consent. Every request is JSON-RPC 2.0, so
 * each reply carries the id of its request.
 */
import type { Diagram } from "../../src/diagram.js";
import { SequenceDiagram } from "../../src/sequence.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const seq = new SequenceDiagram("MCP tool call", { theme: "iiot_light" });
  const user = seq.actor("User");
  const host = seq.participant("Host (LLM app)");
  const client = seq.participant("MCP client");
  const server = seq.participant("MCP server");
  const tool = seq.participant("Tool backend", { kind: "database" });

  seq.note([client, server], "session setup, once per connection", { side: "over" });
  seq.message(client, server, "initialize (protocolVersion, capabilities)", { activate: true });
  seq.reply(server, client, "result: serverInfo, capabilities");
  seq.message(client, server, "notifications/initialized", { style: "async" });
  seq.message(client, server, "tools/list", { activate: true });
  seq.reply(server, client, "tools: name, description, inputSchema");
  seq.reply(client, host, "tool catalogue");

  seq.message(user, host, "“What is the weather in Oslo?”", { activate: true });
  seq.message(host, host, "model picks get_weather");
  seq.opt("tool needs consent", () => {
    seq.message(host, user, "allow get_weather?");
    seq.reply(user, host, "allow");
  });
  seq.message(host, client, "call get_weather {city: Oslo}", { activate: true });
  seq.message(client, server, "tools/call (id 7)", { activate: true });
  seq.message(server, tool, "GET /forecast?q=Oslo", { activate: true });
  seq.reply(tool, server, "200 forecast");
  seq.alt("tool succeeded", (outcome) => {
    seq.reply(server, client, "result (id 7): content, isError false", { deactivate: false });
    outcome.branch("tool failed");
    seq.reply(server, client, "result (id 7): content, isError true", { deactivate: false });
  });
  seq.deactivate(server);
  seq.reply(client, host, "tool result");
  seq.message(host, host, "model writes the answer");
  seq.reply(host, user, "“4 °C and light rain”");
  const diag = seq.build();
  diag.caption("**Figure 3:** capability negotiation, tool discovery and one tools/call round trip", { smallCaps: true });
  return diag;
}

runIfMain(import.meta.url, diagram);
