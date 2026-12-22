/** Example architecture: Datacenter Power Distribution & 2N UPS (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Datacenter Power Distribution & 2N UPS", { theme: "cyber_slate" }, (diag) => {
    let utility!: Shape, gen_ats!: Shape, ups_a!: Shape, ups_b!: Shape, pdu_a!: Shape, pdu_b!: Shape, rack_feed!: Shape;
    const g_1 = diag.group("Utility Ingress", (_g) => {
      utility = diag.add(new Shape("utility", "Utility Grid Feeder (13.8kV)", { icon: "ups", capacity: "2.5 MVA" })) as Shape;
    });
    const g_2 = diag.group("Backup Power", (_g) => {
      gen_ats = diag.add(new Shape("gen_ats", "Diesel Generator + ATS", { icon: "ups", rating: "2000 kW Standby" })) as Shape;
    });
    const g_3 = diag.group("UPS Train A", (_g) => {
      ups_a = diag.add(new Shape("ups_a", "Static Online UPS System A", { icon: "ups", runtime: "15 min Lithium-Ion" })) as Shape;
    });
    const g_4 = diag.group("UPS Train B", (_g) => {
      ups_b = diag.add(new Shape("ups_b", "Static Online UPS System B", { icon: "ups", runtime: "15 min Lithium-Ion" })) as Shape;
    });
    const g_5 = diag.group("Distribution A", (_g) => {
      pdu_a = diag.add(new Shape("pdu_a", "Floor PDU A (480V to 208V)", { icon: "ups", breakers: "42 Circuits" })) as Shape;
    });
    const g_6 = diag.group("Distribution B", (_g) => {
      pdu_b = diag.add(new Shape("pdu_b", "Floor PDU B (480V to 208V)", { icon: "ups", breakers: "42 Circuits" })) as Shape;
    });
    const g_7 = diag.group("Server Floor", (_g) => {
      rack_feed = diag.add(new Shape("rack_feed", "Dual-Corded Server Racks", { icon: "server_rack", power: "2x 30A 208V Feeds" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });
    g_6.rightOf(g_5, { margin: 80 });
    g_7.rightOf(g_6, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(utility, gen_ats, { label: "Normal Power Feed", style: "solid" });
    diag.connect(gen_ats, ups_a, { label: "Conditioned Power", style: "solid" });
    diag.connect(gen_ats, ups_b, { label: "Conditioned Power", style: "solid" });
    diag.connect(ups_a, pdu_a, { label: "Isolated Feed A", style: "solid" });
    diag.connect(ups_b, pdu_b, { label: "Isolated Feed B", style: "solid" });
    diag.connect(pdu_a, rack_feed, { label: "PDU Whip A", style: "solid" });
    diag.connect(pdu_b, rack_feed, { label: "PDU Whip B", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
