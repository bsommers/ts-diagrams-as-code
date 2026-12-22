/**
 * Endpoint-native composition enforcement architecture (AI domain): a four-layer paper-style figure.
 *
 * A reproduction of a reference figure, laid out by hand. Its coordinates were
 * measured off the reference at 2000 px wide and are scaled by `U`. Where the
 * reference slipped (a label used twice, "Taint Tracking Tracker", an unbalanced
 * bracket, an unexplained frame behind one box), this figure is corrected.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { pyRound } from "../../src/py/format.js";
import { Solid, oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const U = 0.6; // the reference is 2000 px wide; this figure is 1200

const BODY = 14.0;
const PAD = 10.0;
// The titles sit beside the content, not above it, so the bands keep no header strip.
const BAND = { padding: PAD, headerHeight: 0.0 };
const PANEL = new Style({ fill: "#E9E9EC", stroke: "#14213D", strokeWidth: 1.6 });
const BOX = new Style({ fontSize: BODY });
const SPINE = { width: 3.0, arrowSize: 0.9 };
const GLASS = new Style({ fill: "#C9D3E6", fillOpacity: 0.5, stroke: "#1F2F57", strokeWidth: 1.2 });

function u(...values: number[]): number[] {
  return values.map((v) => pyRound(v * U, 1));
}

export function diagram(): Diagram {
  return Diagram.run("Composition enforcement architecture", { theme: "paper" }, (diag) => {
    const text = (body: string, x: number, y: number, anchor = "top_left", kw: Record<string, unknown> = {}) => {
      const [ux, uy] = u(x, y);
      return diag.text(body, { size: BODY, ...kw }).at(ux!, uy!, anchor);
    };

    const box = (label: string, x0: number, y0: number, x1: number, y1: number, kw: Record<string, unknown> = {}) => {
      const [w, h] = u(x1 - x0, y1 - y0);
      const [ux, uy] = u(x0, y0);
      return diag.shape(label, { width: w!, height: h!, style: BOX, ...kw }).at(ux!, uy!);
    };

    let panel!: Shape;
    const nested = <T extends Shape>(shape: T, panelXy: [number, number], x: number, y: number): T => {
      const [dx, dy] = u(x - panelXy[0], y - panelXy[1]);
      return shape.inside(panel, "top_left", dx!, dy!);
    };

    const frame = (y0: number, y1: number): void => {
      // Two empty texts at opposite corners: every band then spans the same
      // width and the height the reference gives it, whatever it holds.
      diag.text("").at(30 * U + PAD, y0 * U + PAD);
      diag.text("").at(1978 * U - PAD, y1 * U - PAD, "bottom_left");
    };

    // ── 1. Strategic governance ──────────────────────────────────────────
    const cGov = diag.band("1. Strategic Governance Layer", BAND);
    cGov.enter();
    frame(25, 325);
    text("**Intent Registry Specification**", 68, 118, "top_left", { size: 15 });
    text("Exact formal definition: $(I, C, D, T, E, P)$", 68, 170);
    const intent = box(
      "Registered Intent ($I$)\n[Objective, Requester, Delegation\nLimits, Scoped Tool Catalog,\n" +
        "Data Class Boundaries]",
      678, 130, 1215, 287,
    );
    const invariant = box(
      "Red Thread Invariant (Verification)\n$\\forall a_i,\\; a_i \\leadsto I$\n" +
        "*Verifiable Provenance Path:*\n" +
        "Valid$(a_i, I)$ = Provenance$(a_i, I) \\land$ Capability$(a_i, I)$\n" +
        "$\\land$ Trajectory$(a_i, T) \\land$ Constraint$(a_i, D)$",
      1247, 85, 1953, 307,
    );
    cGov.exit();

    // ── 2. Enabling substrate ────────────────────────────────────────────
    const cSub = diag.band("2. Enabling Substrate Layer", BAND);
    cSub.enter();
    frame(348, 660);
    text("Define the 6-tuple:", 72, 415);
    text("$X = (I, C, D, T, E, P)$", 68, 452, "top_left", { size: 20 });
    text("Super Permission Set\n(Allowed Region, $A \\subseteq X$)", 290, 530, "top_center", { align: "center" });
    let origin: [number, number] = [570, 367];
    panel = box("", 570, 367, 1573, 638, { style: PANEL });
    {
      const [dx, dy] = u(608 - origin[0], 392 - origin[1]);
      diag.text("Capabilities &\nTool Primitives ($C$)", { size: BODY, align: "center" }).inside(panel, "top_left", dx!, dy!);
    }
    const [tw, th] = u(303, 102);
    const trajectory = nested(diag.shape("Execution\nTrajectory ($T$)", { width: tw!, height: th!, style: BOX }), origin, 915, 385);
    const [pw, ph] = u(267, 102);
    const provenance = nested(diag.shape("Dynamic\nProvenance ($D$)", { width: pw!, height: ph!, style: BOX }), origin, 618, 517);
    const [ew, eh] = u(276, 102);
    const environment = nested(diag.shape("Task\nEnvironment ($E$)", { width: ew!, height: eh!, style: BOX }), origin, 908, 517);
    const [cw, ch, cd] = u(210, 135, 110);
    const topology = nested(
      diag.cuboid("", {
        width: cw!, height: ch!, depth: cd!, projection: oblique(47, 0.6),
        style: new Style({ fill: "#DADADD", stroke: "#555555" }), hidden: "none",
      }) as unknown as Shape,
      origin, 1290, 440,
    );
    // The cuboid's label sits on its front face.
    {
      const [dx, dy] = u(10, -14);
      diag.text("Allowed Task\nTopology\n($T_{\\mathrm{valid}}$)", { size: BODY, align: "center" }).inside(topology, "bottom_left", dx!, dy!);
    }
    text(
      "Allowed Task Topology\n($T_{\\mathrm{valid}}$)\n(positive Capability Space)",
      1765, 478, "top_center", { align: "center" },
    );
    cSub.exit();
    const substrate = cSub.group;

    // ── 3. Clipping engine ───────────────────────────────────────────────
    const cClip = diag.band("3. Trajectory & Lineage\nClipping Engine", BAND);
    cClip.enter();
    frame(682, 1022);
    text("(Enforces Constraints)", 59, 795);
    {
      const [rx, ry] = u(975, 850);
      diag.solid(
        Solid.hull([
          [-100, 20, -60], [100, 40, -60], [120, 10, 70], [-80, -10, 80],
          [-60, -120, -10], [60, -110, 20], [10, 130, 10],
        ]),
        {
          projection: oblique(35, 0.55), scale: 0.66, style: GLASS,
          cut: [[0, 5, 0], [0.25, 1, 0.1]], cutSize: 125, cutFill: "#3A4560",
        },
      ).at(rx!, ry!, "center");
    }
    const note = { size: BODY };
    diag.leader("Clipping Plane", u(838, 790), u(712, 705), { anchor: "top_right", ...note });
    diag.leader("Section through the\nallowed region", u(1000, 800), u(1236, 700), { ...note });
    diag.leader("Multi-dimensional\nboundary space", u(790, 822), u(712, 800), {
      anchor: "top_right", align: "right", ...note,
    });
    text("Sinks and sources flow\nacross boundary limits", 712, 932, "top_right", { align: "right" });
    const evaluated = box(
      "Evaluated Sequence vs. clipping planes:\nread(.env_secrets) → encode(interpreter) →\n" +
        "network(post_to_external_api)",
      1253, 845, 1948, 968, { style: new Style({ fill: "#DCDCDC", fontSize: BODY }) },
    );
    text("*Compositional Trajectory Evaluation*", 1600, 974, "top_center");
    text("Inequality Clipping Constraints\n$g_k(I, C, D, T) \\leq 0$", 1705, 722, "top_center", { align: "center" });
    cClip.exit();

    // ── 4. Endpoint runtime ──────────────────────────────────────────────
    const cRun = diag.band("4. Endpoint Runtime & Execution Control", BAND);
    cRun.enter();
    frame(1044, 1405);
    origin = [262, 1098];
    panel = box("", 262, 1098, 1578, 1383, { style: PANEL });
    nested(diag.text("**Local Agent Runtime**", { size: BODY }) as unknown as Shape, origin, 402, 1108);
    const [aw, ah] = u(560, 58);
    const agents = (
      [
        ["Agentic Runtime & Local Orchestrator", 1153],
        ["Dispatched AI Agents / Swarms", 1228],
        ["Provenance / Taint Tracker", 1303],
      ] as const
    ).map(([label, y]) => nested(diag.shape(label, { width: aw!, height: ah!, style: BOX }), origin, 285, y));
    nested(
      diag.text("Proposed\nTransition\n($E_t \\to E_{t+1}$)", { size: BODY, align: "center" }) as unknown as Shape,
      origin, 880, 1112,
    );
    nested(diag.text("2-way", { size: BODY }) as unknown as Shape, origin, 906, 1258);
    const [polW, polH] = u(522, 97);
    const policy = nested(
      diag.shape(
        "**Policy Decision Function**\n$\\Pi(E_t, E_{t+1}) \\to \\{\\mathrm{allow}, \\mathrm{deny}\\}$",
        { width: polW!, height: polH!, style: BOX },
      ),
      origin, 1033, 1153,
    );
    nested(
      diag.text(
        "Compute safe execution space\n" +
          "$\\Omega_{\\mathrm{safe}} = \\Omega_{\\mathrm{capability}} \\cap " +
          "(\\bigcap_{k} \\Omega_{\\mathrm{constraint},k}) \\cap \\Omega_{\\mathrm{intent}}$",
        { size: BODY, align: "center" },
      ) as unknown as Shape,
      origin, 1040, 1262,
    );
    const approved = text(
      "Approved Execution\n/ Side Effects\n(State $E_{t+1} \\in \\Omega_{\\mathrm{safe}}$)",
      1808, 1158, "top_center", { align: "center", padding: 4 },
    );
    const truncation = text("Deterministic\nTruncation", 1802, 1305, "top_center", { align: "center", padding: 4 });
    cRun.exit();

    // ── Lines ────────────────────────────────────────────────────────────
    // The heavy spine down the middle of the figure.
    const spine = 1000;
    const fx = (spine - 678) / (1215 - 678);
    diag.connect(intent.anchor("bottom", fx), substrateAnchor(diag, spine, 367), SPINE);
    diag.connect(u(spine, 638), u(spine, 706), { routing: "direct", ...SPINE });
    diag.connect(u(spine, 1000), u(spine, 1098), { routing: "direct", ...SPINE });

    // Verification loop between the intent and its invariant.
    diag.connect(
      intent.anchor("top", 0.45), invariant.anchor("left", 0.06),
      { routing: "direct", via: [u(920, 98)], width: 1.6 },
    );
    diag.connect(invariant.anchor("left", 0.5), intent.anchor("right", 0.42), { width: 1.6 });

    // The trajectory fans out to what it is built from.
    for (const target of [provenance.anchor("top", 1.0), environment.anchor("top", 0.5), topology.anchor("left", 0.37)]) {
      diag.connect(
        trajectory.anchor("bottom", target.element === provenance ? 0.0 : 0.6),
        target, { routing: "direct", arrowHead: false, width: 1.0 },
      );
    }
    diag.connect(environment, topology.anchor("left", 0.72), { ellipsis: true, width: 1.2 });

    // Trajectories through the allowed region; two leave it.
    const curve = { routing: "spline", width: 3.0, z: 5 };
    diag.connect(u(952, 925), u(740, 975), { via: [u(870, 958)], ...curve });
    diag.connect(u(1000, 910), u(1205, 825), { via: [u(1085, 885), u(1150, 858)], ...curve });
    diag.connect(u(1000, 910), u(1170, 985), { via: [u(1070, 950)], ...curve });

    diag.connect(u(1528, 772), u(1212, 818), { routing: "direct", width: 0.75, head: "open", arrowSize: 0.8 });
    diag.connect(u(1528, 772), u(1165, 858), { routing: "direct", width: 0.75, arrowHead: false });
    diag.connect(evaluated.anchor("left", 0.5), diag.point(...(u(1105, 912) as [number, number])), {
      routing: "direct", width: 0.75, arrowHead: false,
    });

    // Runtime to policy and out.
    diag.bracket("", { side: "right", shape: "square", depth: 6 }).spanning(agents[0]!, agents[2]!, 5);
    diag.connect(u(868, 1240), policy.anchor("left", 0.9), { routing: "direct", twoWay: true, width: 2.0, color: "#555555" });
    diag.connect(policy.anchor("right", 0.62), approved, { width: 2.2 });
    diag.connect(policy.anchor("right", 0.95), truncation, { width: 2.2, cornerRadius: 0 });

    diag.caption(
      "Figure 1: Endpoint-Native Composition Enforcement Architecture for Agentic Trajectories",
      { size: 22, gap: 18, smallCaps: true },
    );
    void substrate;
  });
}

/** The point on the substrate panel's top edge under the spine. */
function substrateAnchor(diag: Diagram, x: number, y: number) {
  const [ux, uy] = u(x, y);
  return diag.point(ux!, uy!);
}

runIfMain(import.meta.url, diagram);
