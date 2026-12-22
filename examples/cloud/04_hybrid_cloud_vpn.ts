/** Example architecture: Hybrid Cloud IPSec & Transit Gateway (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Hybrid Cloud IPSec & Transit Gateway", { theme: "solarized_light" }, (diag) => {
    let onprem_gw!: Shape, onprem_srv!: Shape;
    const g_1 = diag.group("Corporate On-Prem", () => {
      onprem_gw = diag.add(new Shape("onprem_gw", "Corporate VPN Gateway", { icon: "router", device: "Cisco ASA" })) as Shape;
      onprem_srv = diag.add(new Shape("onprem_srv", "Active Directory Server", { icon: "server", role: "Identity Provider" })) as Shape;
      onprem_srv.below(onprem_gw, { margin: 30 });

    });
    let ipsec!: Shape;
    const g_2 = diag.group("Secure Interconnect", () => {
      ipsec = diag.add(new Shape("ipsec", "Dual IPSec VPN Tunnels", { icon: "firewall", encryption: "AES-256" })) as Shape;

    });
    let tgw!: Shape;
    const g_3 = diag.group("AWS Cloud Network", () => {
      tgw = diag.add(new Shape("tgw", "AWS Transit Gateway", { icon: "vpc", asn: "64512" })) as Shape;

    });
    let prod_vpc!: Shape, stage_vpc!: Shape;
    const g_4 = diag.group("Spoke VPCs", () => {
      prod_vpc = diag.add(new Shape("prod_vpc", "Production VPC", { icon: "vpc", cidr: "10.100.0.0/16" })) as Shape;
      stage_vpc = diag.add(new Shape("stage_vpc", "Staging VPC", { icon: "vpc", cidr: "10.200.0.0/16" })) as Shape;
      stage_vpc.below(prod_vpc, { margin: 30 });

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("Local LAN", { style: "solid" }).connect(onprem_srv, onprem_gw);
    diag.edge("IPSec Tunnel", { style: "solid" }).connect(onprem_gw, ipsec);
    diag.edge("BGP Peering", { style: "solid" }).connect(ipsec, tgw);
    diag.edge("Attachment A", { style: "solid" }).connect(tgw, prod_vpc);
    diag.edge("Attachment B", { style: "solid" }).connect(tgw, stage_vpc);
  });
}

runIfMain(import.meta.url, diagram);
