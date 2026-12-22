/**
 * Example architecture: Lithography Cell with Overlay & CD Feedback (MANUFACTURING domain).
 *
 * A coater/developer track is linked in-line to an exposure scanner. Wafers
 * arrive in a FOUP, are primed, coated and soft-baked on the track, exposed in
 * the scanner, then post-exposure baked and developed. Reticles come from a
 * stocker after a particle check. After develop, overlay and CD metrology feed a
 * run-to-run controller that sends per-lot dose, focus and alignment
 * corrections back to the scanner.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

const ROW = 130.0; // vertical gap between the rows of the cell

export function diagram(): Diagram {
  return Diagram.run("Lithography Cell with Overlay & CD Feedback", { theme: "blueprint" }, (diag) => {
    let loadPort!: Shape, coat!: Shape, develop!: Shape;
    const gTrack = diag.group("Coater / Developer Track", () => {
      loadPort = diag.shape("FOUP Load Port", { icon: "queue", metadata: { carrier: "25-wafer FOUP" } });
      coat = diag.shape("Prime, Spin Coat\n& Soft Bake", { icon: "robot", metadata: { modules: "HMDS / coat / bake" } });
      develop = diag.shape("PEB & Develop", { icon: "robot", metadata: { modules: "PEB / develop / hard bake" } });
      coat.below(loadPort, { margin: ROW });
      develop.below(coat, { margin: ROW });
    });

    let reticleStage!: Shape, waferStage!: Shape;
    const gScan = diag.group("Exposure Scanner", () => {
      reticleStage = diag.shape("Reticle Stage", { icon: "chip", metadata: { motion: "synchronous scan" } });
      waferStage = diag.shape("Wafer Stage\nAlign, Level, Expose", { icon: "chip", metadata: { source: "ArF immersion or EUV" } });
      waferStage.below(reticleStage, { margin: ROW });
    });

    let retInspect!: Shape, stocker!: Shape;
    const gRet = diag.group("Reticle Handling", () => {
      retInspect = diag.shape("Reticle Particle\nInspection", { icon: "vision", metadata: { check: "before load" } });
      stocker = diag.shape("Reticle Stocker", { icon: "storage", metadata: { carrier: "reticle pod" } });
      stocker.rightOf(retInspect, { margin: 70 });
    });

    let r2r!: Shape, mes!: Shape;
    const gApc = diag.group("Litho APC", () => {
      r2r = diag.shape("Run-to-Run\nController", { width: 170, icon: "workflow", metadata: { model: "EWMA per context" } });
      mes = diag.shape("MES / Recipe\nManagement", { icon: "server", metadata: { role: "lot dispatch" } });
      mes.rightOf(r2r, { margin: 70 });
    });

    let cdSem!: Shape, overlay!: Shape;
    const gMetro = diag.group("Litho Metrology", () => {
      cdSem = diag.shape("CD-SEM", { icon: "vision", metadata: { measures: "critical dimension" } });
      overlay = diag.shape("Overlay Metrology", { icon: "vision", metadata: { method: "image or diffraction based" } });
      overlay.rightOf(cdSem, { margin: 70 });
    });

    gTrack.at(60.0, 80.0);
    gScan.at(370.0, 80.0);
    gRet.at(680.0, 80.0);
    gApc.at(680.0, 80.0 + ROW + 60);
    gMetro.at(680.0, 80.0 + 2 * (ROW + 60));

    diag.edge().connect(loadPort, coat);
    diag.edge("interface").connect(coat, waferStage);
    diag.edge("exposed").connect(waferStage.anchor("bottom", 0.5), develop.anchor("right", 0.25));
    diag.edge("pod").connect(stocker, retInspect);
    diag.edge("load").connect(retInspect, reticleStage);
    diag.edge("developed lot").connect(develop.anchor("right", 0.75), cdSem.anchor("left", 0.75));
    diag.edge("sampled wafers").connect(cdSem, overlay);
    diag.edge("CD").connect(cdSem.anchor("top", 0.78), r2r.anchor("bottom", 0.6));
    diag.edge("overlay").connect(overlay.anchor("top", 0.2), r2r.anchor("bottom", 0.9));
    diag.edge("dose, focus, alignment", { style: "dashed" }).connect(r2r, waferStage);
    diag.edge("lot context").connect(mes, r2r);
  });
}

runIfMain(import.meta.url, diagram);
