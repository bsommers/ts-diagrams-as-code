/** Example architecture: Home Lab Self-Hosted Infrastructure (COMPUTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Home Lab Self-Hosted Infrastructure", { theme: "iiot_light" }, (diag) => {
    let g1!: Group, g2!: Group, g3!: Group, g4!: Group;
    let ont!: Shape, opnsense!: Shape, poeSwitch!: Shape, apWifi!: Shape, truenas!: Shape, proxmox!: Shape;
    g1 = diag.group("WAN Demarcation", () => {
      ont = diag.add(new Shape("ont", "Fiber ONT Internet", { icon: "router", speed: "1 Gbps Symmetrical" })) as Shape;
    });
    g2 = diag.group("Network Core", () => {
      opnsense = diag.add(new Shape("opnsense", "OPNsense Firewall Router", { icon: "firewall", hardware: "Intel N100 4x2.5GbE" })) as Shape;
      poeSwitch = diag.add(new Shape("poe_switch", "2.5GbE Managed PoE Switch", { icon: "router", ports: "8-Port PoE+ 2.5G" })) as Shape;
      poeSwitch.below(opnsense, { margin: 30 });
    });
    g3 = diag.group("Wireless Mesh", () => {
      apWifi = diag.add(new Shape("ap_wifi", "Wi-Fi 7 Access Point", { icon: "router", ssids: "Trusted, IoT, Guest" })) as Shape;
    });
    g4 = diag.group("Compute & Storage", () => {
      truenas = diag.add(new Shape("truenas", "TrueNAS SCALE Storage", { icon: "storage", zpool: "4x 16TB ZFS RAIDZ2" })) as Shape;
      proxmox = diag.add(new Shape("proxmox", "Proxmox VE Hypervisor", { icon: "server", vms: "Home Assistant, AdGuard, Plex" })) as Shape;
      proxmox.below(truenas, { margin: 30 });
    });

    // Position starting group
    g1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g2.rightOf(g1, { margin: 80 });
    g3.rightOf(g2, { margin: 80 });
    g4.rightOf(g3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.edge("PPPoE 1Gbps", { style: "solid" }).connect(ont, opnsense);
    diag.edge("Trunk VLAN (802.1q)", { style: "solid" }).connect(opnsense, poeSwitch);
    diag.edge("PoE+ Ethernet", { style: "solid" }).connect(poeSwitch, apWifi);
    diag.edge("2.5GbE LAN", { style: "solid" }).connect(poeSwitch, truenas);
    diag.edge("2.5GbE LAN", { style: "solid" }).connect(poeSwitch, proxmox);
  });
}

runIfMain(import.meta.url, diagram);
