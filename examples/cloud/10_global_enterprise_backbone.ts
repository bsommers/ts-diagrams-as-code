/** Example architecture: Global Enterprise Multi-Region Network Backbone (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Global Enterprise Multi-Region Network Backbone", { theme: "iiot_dark_gold" }, (diag) => {
    let us_dc!: Shape, us_vpc!: Shape;
    const g_1 = diag.group("Americas Region", () => {
      us_dc = diag.add(new Shape("us_dc", "Americas On-Prem DC", { icon: "router", location: "Chicago, IL" })) as Shape;
      us_vpc = diag.add(new Shape("us_vpc", "AWS US-East VPC", { icon: "vpc", cidr: "10.10.0.0/16" })) as Shape;
      us_vpc.below(us_dc, { margin: 30 });

    });
    let eu_dc!: Shape, eu_vpc!: Shape;
    const g_2 = diag.group("Europe Region", () => {
      eu_dc = diag.add(new Shape("eu_dc", "Europe On-Prem DC", { icon: "router", location: "Frankfurt, DE" })) as Shape;
      eu_vpc = diag.add(new Shape("eu_vpc", "AWS EU-Central VPC", { icon: "vpc", cidr: "10.20.0.0/16" })) as Shape;
      eu_vpc.below(eu_dc, { margin: 30 });

    });
    let ap_vpc!: Shape;
    const g_3 = diag.group("Asia-Pacific Region", () => {
      ap_vpc = diag.add(new Shape("ap_vpc", "AWS AP-East VPC", { icon: "vpc", cidr: "10.30.0.0/16" })) as Shape;

    });
    let cloud_wan!: Shape;
    const g_4 = diag.group("Global Core", () => {
      cloud_wan = diag.add(new Shape("cloud_wan", "AWS Cloud WAN Backbone", { icon: "cloud", bgp: "ASN 64512" })) as Shape;

    });
    let sec_hub!: Shape;
    const g_5 = diag.group("Governance", () => {
      sec_hub = diag.add(new Shape("sec_hub", "Security Hub & Audit", { icon: "shield", audit: "Real-Time CIS" })) as Shape;

    });
    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });
    g_5.rightOf(g_4, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("DirectConnect 10G", { style: "solid" }).connect(us_dc, us_vpc);
    diag.edge("DirectConnect 10G", { style: "solid" }).connect(eu_dc, eu_vpc);
    diag.edge("Core Route", { style: "solid" }).connect(us_vpc, cloud_wan);
    diag.edge("Core Route", { style: "solid" }).connect(eu_vpc, cloud_wan);
    diag.edge("Core Route", { style: "solid" }).connect(ap_vpc, cloud_wan);
    diag.edge("VPC Flow Logs", { style: "dashed" }).connect(cloud_wan, sec_hub);
  });
}

runIfMain(import.meta.url, diagram);
