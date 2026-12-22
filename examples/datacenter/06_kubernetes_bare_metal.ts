/** Example architecture: Bare-Metal Kubernetes High Availability (DATACENTER domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Bare-Metal Kubernetes High Availability", { theme: "nord" }, (diag) => {
    let vip_lb!: Shape, master1!: Shape, master2!: Shape, master3!: Shape, worker1!: Shape, worker2!: Shape, ceph!: Shape;
    const g_1 = diag.group("Load Balancers", (_g) => {
      vip_lb = diag.add(new Shape("vip_lb", "Keepalived / HAProxy VIP", { icon: "api_gateway", virtual_ip: "10.0.0.10:6443" })) as Shape;
    });
    const g_2 = diag.group("Control Plane", (_g) => {
      master1 = diag.add(new Shape("master1", "Control Plane 01 (etcd)", { icon: "server", quorum: "Member 1/3" })) as Shape;
      master2 = diag.add(new Shape("master2", "Control Plane 02 (etcd)", { icon: "server", quorum: "Member 2/3" })) as Shape;
      master2.below(master1, { margin: 30 });
      master3 = diag.add(new Shape("master3", "Control Plane 03 (etcd)", { icon: "server", quorum: "Member 3/3" })) as Shape;
      master3.below(master2, { margin: 30 });
    });
    const g_3 = diag.group("Worker Nodes", (_g) => {
      worker1 = diag.add(new Shape("worker1", "Worker Node 01", { icon: "container", cni: "Calico BGP" })) as Shape;
      worker2 = diag.add(new Shape("worker2", "Worker Node 02", { icon: "container", cni: "Calico BGP" })) as Shape;
      worker2.below(worker1, { margin: 30 });
    });
    const g_4 = diag.group("Persistent Storage", (_g) => {
      ceph = diag.add(new Shape("ceph", "Ceph Rook Distributed CSI", { icon: "storage_array", type: "NVMe Block Pool" })) as Shape;
    });

    // Position starting group
    g_1.at(60.0, 80.0);

    // Arrange groups in horizontal sequence
    g_2.rightOf(g_1, { margin: 80 });
    g_3.rightOf(g_2, { margin: 80 });
    g_4.rightOf(g_3, { margin: 80 });

    // Establish inter-element connections with protocol annotations
    diag.connect(vip_lb, master1, { label: "API Request", style: "solid" });
    diag.connect(vip_lb, master2, { label: "API Request", style: "solid" });
    diag.connect(master1, master2, { label: "etcd Raft Consensus", style: "dashed" });
    diag.connect(master2, master3, { label: "etcd Raft Consensus", style: "dashed" });
    diag.connect(master1, worker1, { label: "Kubelet Instruction", style: "solid" });
    diag.connect(master1, worker2, { label: "Kubelet Instruction", style: "solid" });
    diag.connect(worker1, ceph, { label: "RBD Mount", style: "dashed" });
  });
}

runIfMain(import.meta.url, diagram);
