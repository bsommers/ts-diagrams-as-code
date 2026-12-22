/** Example architecture: 802.1X Network Access Control (NAC) & RADIUS (NETWORK_ENGINEERING domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("802.1X Network Access Control (NAC) & RADIUS", { theme: "cyber_slate" }, (diag) => {
    let supplicant!: Shape, auth_sw!: Shape, radius_srv!: Shape, ca_ad!: Shape, vlan_corp!: Shape, vlan_iso!: Shape;
    const g_1 = diag.group("Supplicant Endpoint", (_g) => {
      supplicant = diag.add(new Shape("supplicant", "Corporate Laptop", { icon: "laptop", auth: "EAP-TLS Certificate" })) as Shape;
    });
    const g_2 = diag.group("Network Authenticator", (_g) => {
      auth_sw = diag.add(new Shape("auth_sw", "802.1X Access Switch", { icon: "switch", feature: "Dynamic VLAN & ACLs" })) as Shape;
    });
    const g_3 = diag.group("Authentication Server", (_g) => {
      radius_srv = diag.add(new Shape("radius_srv", "FreeRADIUS / ISE Server", { icon: "server", protocol: "RADIUS UDP 1812" })) as Shape;
      ca_ad = diag.add(new Shape("ca_ad", "Active Directory & PKI", { icon: "database", check: "LDAP / CRL Verification" })) as Shape;
      ca_ad.below(radius_srv, { margin: 30 });
    });
    const g_4 = diag.group("Enforced Segments", (_g) => {
      vlan_corp = diag.add(new Shape("vlan_corp", "Corporate VLAN 100", { icon: "switch", subnet: "10.100.0.0/24" })) as Shape;
      vlan_iso = diag.add(new Shape("vlan_iso", "Quarantine VLAN 666", { icon: "switch", policy: "Remediation Only" })) as Shape;
      vlan_iso.below(vlan_corp, { margin: 30 });
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 200 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(supplicant, auth_sw, { label: "EAPoL-Start", style: "solid" });
    diag.connect(auth_sw, radius_srv, { label: "Access-Request", style: "solid" });
    diag.connect(radius_srv, ca_ad, { label: "Validate Cert", style: "solid" });
    diag.connect(radius_srv, auth_sw, { label: "Access-Accept", style: "solid" });
    diag.connect(auth_sw, vlan_corp, { label: "Assign VLAN 100", style: "solid" });
    diag.connect(auth_sw, vlan_iso, { label: "Assign Quarantine", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
