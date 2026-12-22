/** Example architecture: OSPF Multi-Area Enterprise Routing (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("OSPF Multi-Area Enterprise Routing", { theme: "iiot_light" }, (diag) => {
    let bb_rtr1!: Shape, bb_rtr2!: Shape, abr_campus!: Shape, campus_sw!: Shape, asbr_dc!: Shape, bgp_peer!: Shape;
    const g_1 = diag.group("Area 0 Backbone", (_g) => {
      bb_rtr1 = diag.add(new Shape("bb_rtr1", "Backbone Router A", { icon: "core_router", role: "Backbone Router" })) as Shape;
      bb_rtr2 = diag.add(new Shape("bb_rtr2", "Backbone Router B", { icon: "core_router", role: "Backbone Router" })) as Shape;
      bb_rtr2.below(bb_rtr1, { margin: 30 });
    });
    const g_2 = diag.group("Area 10 Campus Spoke", (_g) => {
      abr_campus = diag.add(new Shape("abr_campus", "Area 10 ABR", { icon: "core_router", lsa: "Type 3 Summary LSA" })) as Shape;
      campus_sw = diag.add(new Shape("campus_sw", "Campus Distribution", { icon: "switch", area: "Totally Stubby" })) as Shape;
      campus_sw.below(abr_campus, { margin: 30 });
    });
    const g_3 = diag.group("Area 20 Datacenter", (_g) => {
      asbr_dc = diag.add(new Shape("asbr_dc", "Datacenter ASBR", { icon: "core_router", redist: "BGP External -> Type 5 LSA" })) as Shape;
    });
    const g_4 = diag.group("External Autonomous System", (_g) => {
      bgp_peer = diag.add(new Shape("bgp_peer", "External BGP Peer", { icon: "bgp", asn: "AS 65100" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(bb_rtr1, bb_rtr2, { label: "Area 0 Mesh", style: "solid" });
    diag.connect(bb_rtr1, abr_campus, { label: "Area 0 Trunk", style: "solid" });
    diag.connect(abr_campus, campus_sw, { label: "Area 10 Internal", style: "solid" });
    diag.connect(bb_rtr2, asbr_dc, { label: "Area 0 Trunk", style: "solid" });
    diag.connect(asbr_dc, bgp_peer, { label: "eBGP Redistribution", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
