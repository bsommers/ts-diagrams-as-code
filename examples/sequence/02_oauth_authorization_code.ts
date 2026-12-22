/**
 * The OAuth 2.0 authorization-code flow with PKCE, as a UML sequence diagram.
 *
 * The client never sees the user's password. It sends the browser to the
 * authorization server with a code challenge $c = \mathrm{SHA256}(v)$, gets a
 * one-time code back through a redirect, and trades the code and the verifier
 * $v$ for tokens on a back channel. The ``alt`` frame shows the server rejecting
 * a verifier that does not hash to the challenge.
 */
import type { Diagram } from "../../src/diagram.js";
import { SequenceDiagram } from "../../src/sequence.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const seq = new SequenceDiagram("OAuth 2.0 authorization code flow with PKCE", { theme: "nord", autonumber: true });
  const user = seq.actor("User");
  const browser = seq.participant("Browser");
  const app = seq.participant("Client app");
  const auth = seq.participant("Authorization server");
  const api = seq.participant("Resource server");

  seq.message(user, browser, "click Sign in");
  seq.message(browser, app, "GET /login", { activate: true });
  seq.message(app, app, "make verifier $v$, challenge $c$");
  seq.reply(app, browser, "302 to /authorize?code_challenge=$c$");
  seq.message(browser, auth, "GET /authorize", { activate: true });
  seq.reply(auth, browser, "login and consent page");
  seq.message(user, browser, "credentials, approve");
  seq.message(browser, auth, "POST /authorize");
  seq.note(auth, "code is single use\nand expires in 60 s", { side: "right" });
  seq.reply(auth, browser, "302 to /callback?code=...");
  seq.message(browser, app, "GET /callback?code=...", { activate: true });
  seq.message(app, auth, "POST /token (code, $v$)", { activate: true });
  seq.alt("$\\mathrm{SHA256}(v) = c$", (check) => {
    seq.reply(auth, app, "access + refresh tokens", { deactivate: false });
    check.branch("verifier does not match");
    seq.reply(auth, app, "400 invalid_grant", { deactivate: false });
  });
  seq.deactivate(auth);
  seq.message(app, api, "GET /me, Bearer token", { activate: true });
  seq.reply(api, app, "200 profile");
  seq.reply(app, browser, "session cookie, home page");
  const diag = seq.build();
  diag.caption("**Figure 2:** authorization code grant with a proof key (RFC 7636)", { smallCaps: true });
  return diag;
}

runIfMain(import.meta.url, diagram);
