/**
 * Example architecture: Kubernetes control plane and worker node anatomy (DEVOPS domain).
 */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import type { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Kubernetes Control Plane and Worker Node Anatomy", { theme: "blueprint" }, (diag) => {
    const add = (s: Shape): Shape => diag.add(s) as Shape;
    let sched!: Shape, ctrl!: Shape, cloud!: Shape, api!: Shape, etcd!: Shape;
    let podsGroup!: Group;
    let kubelet!: Shape, proxy!: Shape, runtime!: Shape, pod_a!: Shape, pod_b!: Shape;

    const user = add(new Shape("user", "Engineer / CI", { icon: "laptop", client: "kubectl, Helm, Argo CD" }));

    const cp = diag.group("Control plane", () => {
      sched = add(new Shape("sched", "kube-scheduler", { width: 190, icon: "cluster", job: "bind pods to nodes" }));
      ctrl = add(new Shape("ctrl", "kube-controller-manager", { width: 190, icon: "cluster", job: "reconcile desired state" }));
      cloud = add(new Shape("cloud", "cloud-controller-manager", { width: 190, icon: "cloud", job: "LBs, volumes, nodes" }));
      api = add(new Shape("api", "kube-apiserver", { width: 170, height: 300, icon: "api_gateway", job: "REST front door, authN/Z, admission" }));
      etcd = add(new Shape("etcd", "etcd", { width: 170, icon: "database", job: "consistent key-value store" }));
      sched.at(30, 75);
      ctrl.at(30, 180);
      cloud.at(30, 285);
      api.at(320, 60);
      etcd.at(320, 420);
    });

    const node = diag.group("Worker node", () => {
      kubelet = add(new Shape("kubelet", "kubelet", { icon: "server", job: "run pods, report status" }));
      proxy = add(new Shape("proxy", "kube-proxy", { icon: "router", job: "Service rules (iptables / IPVS)" }));
      runtime = add(new Shape("runtime", "containerd (CRI)", { width: 170, icon: "container", job: "pull images, start containers" }));
      const pods = diag.group("Pods", () => {
        pod_a = add(new Shape("pod_a", "Pod A\napp + sidecar", { width: 130, icon: "container" }));
        pod_b = add(new Shape("pod_b", "Pod B\napp", { width: 130, icon: "container" }));
        pod_a.at(0, 0);
        pod_b.rightOf(pod_a, { margin: 30 });
      });
      kubelet.at(30, 105);
      proxy.at(30, 255);
      runtime.at(320, 95);
      pods.at(300, 300);
      podsGroup = pods;
    });

    cp.at(40, 160);
    node.at(900, 160);
    user.at(400, 30);

    diag.edge("HTTPS API calls", { style: "solid", targetPort: "north" }).connect(user, api);
    diag.edge("gRPC read / write", { style: "solid", sourcePort: "south", targetPort: "north" }).connect(api, etcd);
    diag.connect(sched, api.anchor("left", 0.15), { label: "watch, bind", routing: "direct" });
    diag.connect(ctrl, api.anchor("left", 0.5), { label: "watch, update", routing: "direct" });
    diag.connect(cloud, api.anchor("left", 0.85), { label: "sync cloud", routing: "direct" });
    diag.connect(kubelet, api.anchor("right", 0.25), { label: "watch pods, post status" });
    diag.connect(proxy, api.anchor("right", 0.75), { label: "watch Services", style: "dashed" });
    diag.edge("CRI gRPC", { style: "solid" }).connect(kubelet, runtime);
    diag.edge("OCI runtime (runc)", { style: "solid" }).connect(runtime, pod_a);
    diag.edge("", { style: "solid" }).connect(runtime, pod_b);
    diag.edge("route Service traffic", { style: "dashed" }).connect(proxy, podsGroup);
  });
}

runIfMain(import.meta.url, diagram);
