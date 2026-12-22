/**
 * A Kafka topic with partitions and two consumer groups (DATA ENGINEERING domain).
 * Producers pick a partition from the record key (hash mod partition count),
 * so all records for one key stay in order. Each partition is an append-only
 * log of offsets. Inside a consumer group every partition is owned by exactly
 * one consumer; separate groups read the same partitions independently with
 * their own committed offsets.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const CELL = new Style({ fill: "#FFFFFF", fontSize: 11 });
const HEAD = new Style({ fill: "#FBE3A6", fontSize: 11 });
const LABEL = new Style({ fill: "#B9C6DC", fontSize: 12 });
const A_STYLE = new Style({ fill: "#D5EFD9", fontSize: 12 });
const B_STYLE = new Style({ fill: "#DCEBFA", fontSize: 12 });
const [GREEN, BLUE] = ["#2E7D4F", "#1E6FB5"];
const [X0, PITCH, CW] = [392.0, 40.0, 36.0];
const ROWS: Array<[number, number, number]> = [[0, 120.0, 8], [1, 210.0, 7], [2, 300.0, 8]]; // partition, y, record count
const ARROW = { routing: "direct", width: 1.4 };

export function diagram(): Diagram {
  return Diagram.run("Kafka Topic, Partitions and Consumer Groups", { theme: "paper" }, (diag) => {
    const producer = diag.shape("**Producer**\norders-service", { width: 120, height: 54, icon: "server" }).at(40, 193);
    const part = diag
      .shape("partitioner\nhash(key) mod 3", { width: 120, height: 54, style: new Style({ fill: "#E9E9EC", fontSize: 11 }) })
      .at(200, 193);
    diag.connect(producer.anchor("right", 0.5), part.anchor("left", 0.5), ARROW);
    const cells: Record<number, Shape[]> = {};
    const labels: Record<number, Shape> = {};
    diag.group("Topic: orders (3 partitions, replication factor 3)", { padding: 18 }, () => {
      for (const [p, y, count] of ROWS) {
        labels[p] = diag.shape(`**P${p}**`, { width: 40, height: 34, style: LABEL }).at(X0 - 50, y);
        cells[p] = [];
        for (let i = 0; i < count; i++) {
          const style = i === count - 1 ? HEAD : CELL;
          cells[p]!.push(diag.shape(String(i), { width: CW, height: 34, style, fitLabel: false }).at(X0 + i * PITCH, y));
        }
      }
    });
    for (const [p] of ROWS) {
      diag.connect(part.anchor("right", 0.5), labels[p]!.anchor("left", 0.5), { routing: "orthogonal", width: 1.4 });
    }
    diag.text("**Group analytics**\n2 consumers", { size: 12 }).at(880, 28, "left_center");
    diag.text("**Group billing**\n3 consumers", { size: 12 }).at(1090, 28, "left_center");
    const a1 = diag.shape("A1\nowns P0, P1", { width: 130, height: 50, style: A_STYLE }).at(880, 48);
    const a2 = diag.shape("A2\nowns P2", { width: 130, height: 50, style: A_STYLE }).at(880, 360);
    const b = ([[0, 112], [1, 202], [2, 292]] as const).map(([p, y]) =>
      diag.shape(`B${p}\nowns P${p}`, { width: 110, height: 50, style: B_STYLE }).at(1090, y));
    for (const [p] of ROWS) {
      const last = cells[p]![cells[p]!.length - 1]!;
      diag.connect(last.anchor("right", 0.5), b[p]!.anchor("left", 0.5), { color: BLUE, ...ARROW });
    }
    const end = (p: number): Shape => cells[p]![cells[p]!.length - 1]!;
    diag.connect(end(0).anchor("right", 0.5), a1.anchor("left", 0.3), { color: GREEN, ...ARROW });
    diag.connect(end(1).anchor("right", 0.5), a1.anchor("left", 0.7), { color: GREEN, ...ARROW });
    diag.connect(end(2).anchor("right", 0.5), a2.anchor("left", 0.5), { color: GREEN, ...ARROW });
    diag
      .text(
        "Yellow cell = log end offset. Each group stores its own committed offset per partition\n" +
          "in __consumer_offsets, so analytics and billing never affect each other.\n" +
          "A consumer joining or leaving triggers a rebalance; the member count caps the parallelism at 3.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(40, 440);
  });
}

runIfMain(import.meta.url, diagram);
