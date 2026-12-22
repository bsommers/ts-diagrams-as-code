/** Example architecture: Global Anycast Authoritative DNS Network (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Global Anycast Authoritative DNS Network", { theme: "cyber_slate" }, (diag) => {
    let client_query!: Shape, rtr_us!: Shape, dns_us!: Shape, rtr_eu!: Shape, dns_eu!: Shape, master_db!: Shape;
    const g_1 = diag.group("Global Client Query Ingress", (_g) => {
      client_query = diag.add(new Shape("client_query", "Global DNS Clients", { icon: "user", ip: "Query 192.0.2.1" })) as Shape;
    });
    const g_2 = diag.group("US-East PoP", (_g) => {
      rtr_us = diag.add(new Shape("rtr_us", "BGP Router US-East", { icon: "core_router", asn: "AS 64512 Anycast" })) as Shape;
      dns_us = diag.add(new Shape("dns_us", "Authoritative BIND US", { icon: "server", engine: "Knot / BIND9" })) as Shape;
      dns_us.below(rtr_us, { margin: 30 });
    });
    const g_3 = diag.group("EU-Central PoP", (_g) => {
      rtr_eu = diag.add(new Shape("rtr_eu", "BGP Router EU-Central", { icon: "core_router", asn: "AS 64512 Anycast" })) as Shape;
      dns_eu = diag.add(new Shape("dns_eu", "Authoritative BIND EU", { icon: "server", engine: "Knot / BIND9" })) as Shape;
      dns_eu.below(rtr_eu, { margin: 30 });
    });
    const g_4 = diag.group("Control Plane", (_g) => {
      master_db = diag.add(new Shape("master_db", "Hidden Master Database", { icon: "database", sync: "TSIG AXFR / IXFR" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(client_query, rtr_us, { label: "Lowest Latency Route", style: "solid" });
    diag.connect(client_query, rtr_eu, { label: "Lowest Latency Route", style: "solid" });
    diag.connect(rtr_us, dns_us, { label: "Local Forward", style: "solid" });
    diag.connect(rtr_eu, dns_eu, { label: "Local Forward", style: "solid" });
    diag.connect(master_db, dns_us, { label: "Zone Replication", style: "solid" });
    diag.connect(master_db, dns_eu, { label: "Zone Replication", style: "solid" });
  });
}

runIfMain(import.meta.url, diagram);
