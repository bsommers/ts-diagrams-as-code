/** RTL to GDSII digital implementation flow, with open-source tool names and iteration loops. */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("RTL-to-GDSII Flow (open-source tool names)", { theme: "paper" }, (diag) => {
    const X = [0, 1, 2, 3, 4, 5].map((i) => 50.0 + 235.0 * i);
    const [Y0, Y1, Y2, Y3] = [60.0, 200.0, 360.0, 480.0];
    const W = 165.0;
    const sdc = diag.shape("Constraints\nSDC (clocks, I/O)", { width: W, icon: "document" }).at(X[1]!, Y0);
    const pdk = diag.shape("PDK / Libraries\nLiberty, LEF, tech", { width: W, icon: "database" }).at(X[2]!, Y0);
    const rtl = diag.shape("RTL\nVerilog / SystemVerilog", { width: W, icon: "document" }).at(X[0]!, Y1);
    const synth = diag.shape("Logic synthesis\nYosys + ABC", { width: W, icon: "chip" }).at(X[1]!, Y1);
    const netlist = diag.shape("Gate-level\nnetlist", { width: W, icon: "document" }).at(X[2]!, Y1);
    const floor = diag.shape("Floorplan\n+ power grid", { width: W, icon: "chip" }).at(X[3]!, Y1);
    const place = diag.shape("Placement\nglobal + detail", { width: W, icon: "chip" }).at(X[4]!, Y1);
    const cts = diag.shape("Clock tree synthesis\nTritonCTS", { width: W, icon: "chip" }).at(X[5]!, Y1);
    const route = diag.shape("Routing\nglobal + detail", { width: W, icon: "chip" }).at(X[5]!, Y2);
    const sta = diag.shape("Timing + power signoff\nOpenSTA, OpenRCX", { width: W, icon: "analytics" }).at(X[3]!, Y2);
    const drc = diag.shape("DRC / LVS\nKLayout, Netgen", { width: W, icon: "analytics" }).at(X[3]!, Y3);
    const gds = diag.shape("GDSII\nto foundry", { width: W, icon: "storage" }).at(X[1]!, Y2 + 50);

    diag.edge().connect(sdc.anchor("bottom", 0.5), synth.anchor("top", 0.5));
    diag.edge().connect(pdk.anchor("bottom", 0.3), synth.anchor("top", 0.9));
    diag.edge().connect(rtl, synth);
    diag.edge("timing miss", { style: "dashed" }).connect(synth.anchor("top", 0.08), rtl.anchor("top", 0.5));
    diag.edge().connect(synth, netlist);
    diag.edge().connect(netlist, floor);
    diag.edge().connect(floor, place);
    diag.edge().connect(place, cts);
    diag.edge().connect(cts, route);
    diag.edge("parasitics").connect(route.anchor("left", 0.3), sta.anchor("right", 0.3));
    diag.edge("layout").connect(route.anchor("left", 0.8), drc.anchor("right", 0.75));
    diag.edge("violations", { style: "dashed" }).connect(drc.anchor("right", 0.25), route.anchor("bottom", 0.5));
    diag.edge("setup/hold ECO", { style: "dashed" }).connect(sta.anchor("top", 0.5), place.anchor("bottom", 0.5));
    diag.edge("closed").connect(sta.anchor("left", 0.5), gds.anchor("right", 0.3));
    diag.edge("clean").connect(drc.anchor("left", 0.5), gds.anchor("right", 0.8));
    diag.caption("**Figure 1:** RTL to GDSII. Dashed arrows are iteration loops; schematic flow, not a tool-specific script.", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
