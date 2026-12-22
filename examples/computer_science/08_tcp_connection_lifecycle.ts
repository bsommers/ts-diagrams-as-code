/**
 * A TCP connection from handshake to teardown, as a message sequence chart.
 *
 * Time runs downwards. Each segment is a slanted arrow, because it takes half a
 * round trip to arrive. The three-way handshake synchronises the initial
 * sequence numbers $x$ and $y$; one request and one response follow; then each
 * side closes its half of the connection with FIN. Every acknowledgement number
 * is the next byte expected, so a SYN or FIN counts as one byte. The connection
 * state of each end is written beside its lifeline where it changes.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [CLIENT_X, SERVER_X] = [330.0, 830.0];
const [TOP, BOTTOM] = [130.0, 770.0];
const FLIGHT = 40.0; // one-way delay, in px of the time axis
// (time sent, from client?, label)
const SEGMENTS: [number, boolean, string][] = [
  [150, true, "**SYN**  $seq = x$"],
  [190, false, "**SYN, ACK**  $seq = y,\\ ack = x + 1$"],
  [230, true, "**ACK**  $ack = y + 1$"],
  [290, true, "**PSH, ACK**  $seq = x + 1,\\ len = 100$  (GET /)"],
  [330, false, "**PSH, ACK**  $seq = y + 1,\\ ack = x + 101,\\ len = 500$"],
  [370, true, "**ACK**  $ack = y + 501$"],
  [450, true, "**FIN, ACK**  $seq = x + 101$"],
  [490, false, "**ACK**  $ack = x + 102$"],
  [560, false, "**FIN, ACK**  $seq = y + 501$"],
  [600, true, "**ACK**  $ack = y + 502$"],
];
const CLIENT_STATES: [number, string][] = [
  [112, "CLOSED"], [150, "SYN-SENT"], [230, "ESTABLISHED"], [450, "FIN-WAIT-1"], [530, "FIN-WAIT-2"], [600, "TIME-WAIT"], [740, "CLOSED"],
];
const SERVER_STATES: [number, string][] = [
  [112, "LISTEN"], [190, "SYN-RCVD"], [270, "ESTABLISHED"], [490, "CLOSE-WAIT"], [560, "LAST-ACK"], [640, "CLOSED"],
];
const LIFELINE = new Style({ stroke: "#8A94A6", strokeWidth: 1.0, dash: "6,4" });
const MSG = { routing: "direct", width: 1.4, arrowSize: 0.9 };
const STATE = new Style({ fill: "#EEF2F7", stroke: "#5B6B82", fontSize: 11, radius: 4, shadow: false });

export function diagram(): Diagram {
  return Diagram.run("TCP connection lifecycle sequence chart", { theme: "iiot_light" }, (diag) => {
    diag.shape("**Client**\n10.0.0.2:51514", { width: 170, height: 60, icon: "laptop" }).at(CLIENT_X, 40, "top_center");
    diag.shape("**Server**\n192.0.2.10:443", { width: 170, height: 60, icon: "server" }).at(SERVER_X, 40, "top_center");
    for (const x of [CLIENT_X, SERVER_X]) {
      diag.polyline([[x, TOP - 30], [x, BOTTOM]], { style: LIFELINE, obstacle: false });
    }

    for (const [sent, fromClient, label] of SEGMENTS) {
      const [x1, x2] = fromClient ? [CLIENT_X, SERVER_X] : [SERVER_X, CLIENT_X];
      diag.connect([x1, sent], [x2, sent + FLIGHT], MSG);
      const [midX, midY] = [(x1 + x2) / 2, sent + FLIGHT / 2];
      diag.text(label, { size: 12 }).at(midX, midY - 13, "bottom_center");
    }

    for (const [when, name] of CLIENT_STATES) {
      diag.shape(name, { width: 108, height: 24, style: STATE }).at(CLIENT_X - 16, when, "right_center");
    }
    for (const [when, name] of SERVER_STATES) {
      diag.shape(name, { width: 108, height: 24, style: STATE }).at(SERVER_X + 16, when, "left_center");
    }

    // Phases on the far left, timers on the far right.
    const phaseX = 40.0;
    const phases: [string, number, number][] = [["**three-way**\n**handshake**", 150, 270], ["**data**\n**transfer**", 290, 410], ["**teardown**", 450, 640]];
    for (const [label, start, end] of phases) {
      diag.bracket(label, { side: "left", length: end - start }).at(phaseX, start);
    }
    diag
      .bracket("TIME-WAIT lasts $2 \\cdot \\mathrm{MSL}$, so late\nsegments die before the port is reused", { side: "right", length: 116 })
      .at(CLIENT_X + 12, 618);
    diag.bracket("1 RTT", { side: "right", length: 80 }).at(SERVER_X + 140, 190);
    diag
      .text("*ISNs* $x$, $y$ are random 32-bit numbers.\n" + "The handshake costs one RTT before\nthe first request can be sent.", {
        size: 12, font: "serif", italic: true,
      })
      .at(SERVER_X + 16, 680);
    diag.text("time", { size: 11, italic: true, color: "#5B6B82" }).at(SERVER_X + 160, 330, "bottom_center");
    diag.connect([SERVER_X + 160, 334], [SERVER_X + 160, 440], { routing: "direct", width: 1.0, color: "#5B6B82" });
    diag.caption("**Figure 8:** TCP three-way handshake, one request and response, and the four-segment close", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
