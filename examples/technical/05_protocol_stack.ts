/**
 * Two hosts' protocol stacks with a router between them.
 *
 * Each layer talks to its peer (dashed), but the data actually travels down the
 * sender's stack, across each link, and up the receiver's (solid). The router
 * implements only the lower three layers, so the upper two are end-to-end. The
 * notes on the left name the protocol data unit at each layer.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const LAYERS = ["Application", "Transport", "Network", "Link", "Physical"];
const PDUS = ["message", "segment", "packet", "frame", "bits"];
const PEERS = ["HTTP", "TCP", "IP", "Ethernet"];
const [W, H, PITCH, TOP] = [150.0, 40.0, 66.0, 100.0];
const COLUMNS: Record<string, number> = { "Host A": 170.0, Router: 440.0, "Host B": 710.0 };
const SHADES = ["#FFFFFF", "#F4F4F4", "#E9E9E9", "#DEDEDE", "#D3D3D3"];
const PATH = { width: 2.0 };
const PEER = { style: "dashed", twoWay: true, width: 0.9, head: "open", tail: "open" };

export function diagram(): Diagram {
  return Diagram.run("Protocol stacks", { theme: "paper" }, (diag) => {
    const stacks: Record<string, Record<string, Shape>> = {};
    for (const [name, x] of Object.entries(COLUMNS)) {
      const names = name !== "Router" ? LAYERS : LAYERS.slice(2);
      diag.text(`**${name}**`, { size: 14 }).at(
        x + W / 2, TOP + PITCH * LAYERS.indexOf(names[0]!) - 12, "bottom_center",
      );
      stacks[name] = Object.fromEntries(
        names.map((layer) => [
          layer,
          diag.shape(layer, {
            width: W, height: H, style: new Style({ fill: SHADES[LAYERS.indexOf(layer)]!, fontSize: 13 }),
          }).at(x, TOP + PITCH * LAYERS.indexOf(layer)),
        ]),
      );
    }
    const [a, router, b] = [stacks["Host A"]!, stacks["Router"]!, stacks["Host B"]!];

    // Peer-to-peer protocols: end to end above the router, hop by hop below.
    LAYERS.slice(0, PEERS.length).forEach((layer, i) => {
      const protocol = PEERS[i]!;
      const via = layer in router ? ["Host A", "Router", "Host B"] : ["Host A", "Host B"];
      for (let k = 0; k < via.length - 1; k++) {
        const [left, right] = [via[k]!, via[k + 1]!];
        const [source, target] = [stacks[left]![layer]!, stacks[right]![layer]!];
        diag.edge({ ...PEER }).connect(source.anchor("right", 0.5), target.anchor("left", 0.5));
        diag.text(protocol, { size: 12, padding: 2 }).at(
          (COLUMNS[left]! + W + COLUMNS[right]!) / 2,
          TOP + PITCH * LAYERS.indexOf(layer) + H / 2 - 5, "bottom_center",
        );
      }
    });

    // The path the data takes: down, across, up and down in the router, across, up.
    for (let i = 0; i < LAYERS.length - 1; i++) {
      const [upper, lower] = [LAYERS[i]!, LAYERS[i + 1]!];
      diag.edge({ ...PATH }).connect(a[upper]!.anchor("bottom", 0.5), a[lower]!.anchor("top", 0.5));
      diag.edge({ ...PATH }).connect(b[lower]!.anchor("top", 0.5), b[upper]!.anchor("bottom", 0.5));
      if (upper in router) {
        diag.edge({ ...PATH }).connect(router[lower]!.anchor("top", 0.3), router[upper]!.anchor("bottom", 0.3));
        diag.edge({ ...PATH }).connect(router[upper]!.anchor("bottom", 0.7), router[lower]!.anchor("top", 0.7));
      }
    }
    diag.edge({ ...PATH }).connect(a["Physical"]!.anchor("right", 0.5), router["Physical"]!.anchor("left", 0.5));
    diag.edge({ ...PATH }).connect(router["Physical"]!.anchor("right", 0.5), b["Physical"]!.anchor("left", 0.5));

    // Protocol data units, beside the sender's stack.
    diag.text("**PDU**", { size: 12 }).at(COLUMNS["Host A"]! - 20, TOP - 12, "bottom_right");
    LAYERS.forEach((layer, i) => {
      diag.text(PDUS[i]!, { size: 12, italic: true, font: "serif" }).at(
        COLUMNS["Host A"]! - 20, TOP + PITCH * LAYERS.indexOf(layer) + H / 2, "right_center",
      );
    });

    diag.bracket("end to end", { side: "right" }).spanning(b["Application"]!, b["Transport"]!, 12);
    diag.bracket("hop by hop", { side: "right" }).spanning(b["Network"]!, b["Physical"]!, 12);
    diag.caption(
      "**Figure 5:** Layered communication through a router; dashed lines join peer layers",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
