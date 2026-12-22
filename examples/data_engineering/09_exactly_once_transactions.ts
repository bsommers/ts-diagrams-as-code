/**
 * Exactly-once read-process-write with Kafka transactions (DATA ENGINEERING domain).
 * A stream task reads a batch from the input topic, writes results to the
 * output topic and its new consumer offset to __consumer_offsets inside one
 * transaction. The transaction coordinator logs the decision in
 * __transaction_state and then writes commit markers to every partition
 * involved. Consumers using isolation.level=read_committed skip records that
 * belong to open or aborted transactions, and the producer epoch fences out a
 * zombie instance with the same transactional.id.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const IN = new Style({ fill: "#DCEBFA", fontSize: 12 });
const TASK = new Style({ fill: "#FBEFCB", fontSize: 12 });
const OUT = new Style({ fill: "#D5EFD9", fontSize: 12 });
const COORD = new Style({ fill: "#EDE3F3", fontSize: 12 });
const ARROW = { routing: "orthogonal", width: 1.4 };

export function diagram(): Diagram {
  return Diagram.run("Exactly-Once Semantics with Transactions and Offsets", { theme: "paper" }, (diag) => {
    const inp = diag.shape("**Input topic**\norders, P0\noffsets 100 to 109", { width: 150, height: 80, icon: "queue", style: IN }).at(40, 245);
    const task = diag.shape("**Stream task**\ntransactional.id = app-1\nproducer epoch 7", { width: 190, height: 100, icon: "workflow", style: TASK }).at(280, 235);
    const out = diag.shape("**Output topic**\nenriched-orders, P0\nrecords + commit marker", { width: 190, height: 80, icon: "queue", style: OUT }).at(620, 60);
    const coord = diag.shape("**Transaction coordinator**\nbroker", { width: 190, height: 70, icon: "gateway", style: COORD }).at(620, 250);
    const state = diag.shape("**__transaction_state**\nPREPARE_COMMIT, COMPLETE", { width: 200, height: 70, kind: "cylinder", style: COORD }).at(910, 250);
    const offs = diag.shape("**__consumer_offsets**\ngroup g: input P0 = 110", { width: 190, height: 80, kind: "cylinder", style: OUT }).at(620, 430);
    const down = diag.shape("**Downstream consumer**\nisolation.level = read_committed", { width: 210, height: 70, icon: "server", style: IN }).at(910, 65);
    diag.connect(inp, task, { label: "1  poll", ...ARROW });
    diag.connect(task.anchor("top", 0.75), out.anchor("left", 0.5), { label: "2  produce (in txn)", ...ARROW });
    diag.connect(task.anchor("bottom", 0.75), offs.anchor("left", 0.5), { label: "3  sendOffsetsToTransaction", ...ARROW });
    diag.connect(task.anchor("right", 0.5), coord.anchor("left", 0.5), { label: "4  commitTransaction", ...ARROW });
    diag.connect(coord, state, { label: "5  log decision", ...ARROW });
    diag.connect(coord.anchor("top", 0.5), out.anchor("bottom", 0.5), { label: "6  commit marker", style: "dashed", ...ARROW });
    diag.connect(coord.anchor("bottom", 0.5), offs.anchor("top", 0.5), { label: "6  commit marker", style: "dashed", ...ARROW });
    diag.connect(out, down, { label: "7  only committed records", ...ARROW });
    diag
      .text(
        "If the task crashes before step 4, the coordinator aborts the transaction: the output records stay invisible\n" +
          "and the offset is not advanced, so the restarted task re-reads 100 to 109 and produces them once.\n" +
          "Exactly-once here covers Kafka to Kafka; a side effect outside Kafka needs an idempotent or transactional sink.",
        { size: 12, lineHeight: 1.4 },
      )
      .at(40, 560);
  });
}

runIfMain(import.meta.url, diagram);
