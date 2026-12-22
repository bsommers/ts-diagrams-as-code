/** Example: ArchiMate Layered View: Insurance Claims Handling (ENTERPRISE_ARCHITECTURE domain). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [W, H] = [150.0, 56.0];
const X = [0, 1, 2, 3, 4].map((i) => 80.0 + 180.0 * i);
const [Y_BUS, Y_APP, Y_TECH] = [100.0, 270.0, 440.0];
const BAND_W = X[X.length - 1]! + W - X[0]! + 40.0;

const BUSINESS = new Style({ fill: "#FFFFB5" });
const APPLICATION = new Style({ fill: "#B5FFFF" });
const TECHNOLOGY = new Style({ fill: "#C9E7B7" });
const SERVES = { head: "open", width: 1.0 };
const REALISES = { head: "triangle", style: "dashed", width: 1.0 };

export function diagram(): Diagram {
  return Diagram.run("ArchiMate Layered View: Insurance Claims Handling", { theme: "paper" }, (diag) => {
    const sh = (label: string, w: number, kind: string, x: number, y: number): Shape =>
      diag.shape(label, { width: w, height: H, metadata: { archimate: kind } }).at(x, y) as Shape;
    let customer!: Shape, service!: Shape, register!: Shape, assess!: Shape, pay!: Shape;
    diag.band("Business layer", { notes: ["Who acts and what", "the customer is offered."], minWidth: BAND_W, childStyle: BUSINESS }, () => {
      customer = sh("*Business actor*\n**Customer**", W, "Business Actor", X[0]!, Y_BUS);
      service = sh("*Business service*\n**Claim Settlement**", W, "Business Service", X[1]!, Y_BUS);
      register = sh("*Process step*\n**Register**", W, "Business Process", X[2]!, Y_BUS);
      assess = sh("*Process step*\n**Assess**", W, "Business Process", X[3]!, Y_BUS);
      pay = sh("*Process step*\n**Pay**", W, "Business Process", X[4]!, Y_BUS);
    });

    let claimFile!: Shape, portal!: Shape, claims!: Shape, payments!: Shape;
    diag.band("Application layer", { notes: ["Software that automates", "each process step."], minWidth: BAND_W, childStyle: APPLICATION }, () => {
      claimFile = sh("*Data object*\n**Claim File**", W, "Data Object", X[0]!, Y_APP);
      portal = sh("*App component*\n**Customer Portal**", W, "Application Component", X[1]!, Y_APP);
      claims = sh("*App component*\n**Claims Admin System**", W + 180.0, "Application Component", X[2]!, Y_APP);
      payments = sh("*App component*\n**Payment Engine**", W, "Application Component", X[4]!, Y_APP);
    });

    let internet!: Shape, k8s!: Shape, oracle!: Shape, swift!: Shape;
    diag.band("Technology layer", { notes: ["Platforms the", "applications run on."], minWidth: BAND_W, childStyle: TECHNOLOGY }, () => {
      internet = sh("*Network*\n**Internet / CDN**", W, "Communication Network", X[0]!, Y_TECH);
      k8s = sh("*Node*\n**Kubernetes Cluster**", W, "Node", X[1]!, Y_TECH);
      oracle = sh("*System software*\n**Oracle 19c RAC**", W + 180.0, "System Software", X[2]!, Y_TECH);
      swift = sh("*Node*\n**SWIFT Gateway**", W, "Node", X[4]!, Y_TECH);
    });

    // Business layer: the actor uses the service, the process realises it.
    diag.edge(SERVES).connect(customer, service);
    diag.edge(REALISES).connect(register, service);
    diag.edge({ ...SERVES, arrowSize: 0.8 }).connect(register, assess);
    diag.edge({ ...SERVES, arrowSize: 0.8 }).connect(assess, pay);

    // Application layer serves the process steps above it.
    // Columns under a band title attach right of centre to stay clear of it.
    diag.edge(SERVES).connect(portal.anchor("top", 0.85), service.anchor("bottom", 0.85));
    diag.edge({ head: "open", style: "dashed", width: 1.0, arrowSize: 0.8 }).connect(portal, claimFile);
    diag.edge(SERVES).connect(claims.anchor("top", 75.0 / 330.0), register.anchor("bottom", 0.5));
    diag.edge(SERVES).connect(claims.anchor("top", 255.0 / 330.0), assess.anchor("bottom", 0.5));
    diag.edge(SERVES).connect(payments, pay);

    // Technology layer serves the applications.
    diag.edge(SERVES).connect(k8s.anchor("top", 0.85), portal.anchor("bottom", 0.85));
    diag.edge(SERVES).connect(internet, k8s);
    diag.edge(SERVES).connect(oracle, claims);
    diag.edge(SERVES).connect(swift, payments);

    diag.caption("**Figure 1:** ArchiMate layered view; open heads serve, dashed lines realise or access", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
