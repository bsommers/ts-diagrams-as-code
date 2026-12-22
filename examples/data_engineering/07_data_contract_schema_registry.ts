/**
 * A data contract enforced through a schema registry (DATA ENGINEERING domain).
 * The producing team owns a contract (schema, semantics, owner, SLA) in git.
 * CI checks every change against the registry's compatibility rule before the
 * schema is registered. At runtime the producer serializer embeds the schema
 * ID in each Kafka message (magic byte + 4-byte ID); the consumer looks the ID
 * up once, caches it, and sends records that fail validation to a dead-letter
 * topic instead of silently corrupting downstream tables.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const DEV = new Style({ fill: "#DCEBFA", fontSize: 12 });
const REG = new Style({ fill: "#FBEFCB", fontSize: 12 });
const RUN = new Style({ fill: "#FFFFFF", fontSize: 12 });
const BAD = new Style({ fill: "#F5C2C2", fontSize: 12 });
const ARROW = { routing: "orthogonal", width: 1.4 };
const [W, H] = [160.0, 56.0];

export function diagram(): Diagram {
  return Diagram.run("Data Contract and Schema Registry Flow", { theme: "paper" }, (diag) => {
    let regShape: unknown;
    diag.band("Design time (pull request)", { notes: ["Breaking changes", "fail before merge."], minWidth: 980 }, () => {
      const contract = diag.shape("**Contract in git**\norders.v3.yaml, owner, SLA", { width: 230, height: 76, icon: "document", style: DEV }).at(60, 90);
      const ci = diag.shape("**CI contract check**\nBACKWARD compatible?", { width: 190, height: H, kind: "diamond", style: DEV }).at(340, 90);
      const reg = diag.shape("**Schema Registry**\nsubject orders-value, v3 = ID 42", { width: 250, height: 76, icon: "vault", style: REG }).at(620, 90);
      diag.connect(contract, ci, { label: "PR", ...ARROW });
      diag.connect(ci, reg, { label: "register on merge", ...ARROW });
      regShape = reg;
    });
    let des: unknown;
    let ser: unknown;
    diag.band("Run time (Kafka)", { notes: ["Every record carries", "a schema ID."], minWidth: 980 }, () => {
      const prod = diag.shape("Producer\norders-service", { width: W, height: H, style: RUN }).at(60, 390);
      ser = diag.shape("Avro serializer\nwrites magic byte + ID 42", { width: W, height: H, style: RUN }).at(260, 390);
      const topic = diag.shape("Topic: orders", { width: 140, height: H, style: RUN }).at(490, 390);
      des = diag.shape("Avro deserializer\ncaches ID 42", { width: W, height: H, style: RUN }).at(700, 390);
      const cons = diag.shape("Consumer\nwarehouse sink", { width: W, height: H, style: RUN }).at(920, 390);
      const dlq = diag.shape("Dead-letter topic\nschema violations", { width: W, height: H, style: BAD }).at(700, 510);
      diag.connect(prod, ser, ARROW);
      diag.connect(ser, topic, { label: "ID + payload", ...ARROW });
      diag.connect(topic, des, ARROW);
      diag.connect(des, cons, ARROW);
      diag.connect(des, dlq, { label: "fails validation", style: "dashed", ...ARROW });
    });
    const reg = regShape as { anchor(side: string, f: number): unknown };
    const s = ser as { anchor(side: string, f: number): unknown };
    const d = des as { anchor(side: string, f: number): unknown };
    diag.connect(reg.anchor("bottom", 0.35), d.anchor("top", 0.5), { label: "get ID 42 (first use)", style: "dashed", routing: "orthogonal", width: 1.2 });
    diag.connect(s.anchor("top", 0.5), reg.anchor("bottom", 0.1), { label: "register / look up", style: "dashed", routing: "orthogonal", width: 1.2 });
  });
}

runIfMain(import.meta.url, diagram);
