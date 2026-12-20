"""Unit records for solids_mesh, solids_view and solids: construction, mesh cuts, projections, errors."""
from __future__ import annotations

import sys


def export(ctx) -> dict:
    from diagrams_as_code import solids_mesh as sm
    from diagrams_as_code import solids_view as sv
    from diagrams_as_code.geometry import Point
    from diagrams_as_code.solids import (
        Cut, ProjectedEdge, ProjectedFace, Projection, Solid, corner_planes, isometric, oblique, plane_points, section_points,
    )

    # ---- encoding: floats become repr strings so -0.0, 1e-05 etc. compare exactly ----
    def enc(v):
        if isinstance(v, bool) or v is None or isinstance(v, (int, str)):
            return v
        if isinstance(v, float):
            return repr(v)
        if isinstance(v, Point):
            return {"Point": [repr(v.x), repr(v.y)]}
        if isinstance(v, Solid):
            return {"Solid": [enc(list(v.vertices)), enc(list(v.faces))]}
        if isinstance(v, ProjectedFace):
            return {"PF": [enc(list(v.points)), v.front, enc(v.depth), v.index]}
        if isinstance(v, ProjectedEdge):
            return {"PE": [enc(v.a), enc(v.b), v.visible]}
        if isinstance(v, Cut):
            return {"Cut": [enc(v.solid), enc(list(v.caps))]}
        if isinstance(v, (list, tuple)):
            return [enc(x) for x in v]
        raise TypeError(type(v))

    def call(fn):
        try:
            return {"out": enc(fn())}
        except Exception as e:  # noqa: BLE001
            return {"error": type(e).__name__, "message": str(e)}

    def tup(x):
        return tuple(tup(i) for i in x) if isinstance(x, list) else x

    # ---- solids by spec (JSON-friendly) ----
    def build(spec):
        (kind, args), = spec.items()
        if kind == "box":
            return Solid.box(*args)
        if kind == "prism":
            return Solid.prism([tuple(p) for p in args[0]], args[1])
        if kind == "pyramid":
            return Solid.pyramid([tuple(p) for p in args[0]], tuple(args[1]))
        if kind == "stepped":
            return Solid.stepped([tuple(p) for p in args[0]], args[1])
        if kind == "hull":
            return Solid.hull([tuple(p) for p in args[0]])
        if kind == "polyhedron":
            return Solid.polyhedron([tuple(p) for p in args[0]], [tuple(f) for f in args[1]])
        if kind == "raw":
            return Solid([tuple(p) for p in args[0]], [tuple(f) for f in args[1]])
        raise KeyError(kind)

    def proj(spec):
        if spec[0] == "oblique":
            return oblique(*spec[1:])
        if spec[0] == "isometric":
            return isometric()
        raise KeyError(spec[0])

    W, H, D, DIP = 110.0, 70.0, 110.0, 30.0
    DENTED = {"polyhedron": [
        [[0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0], [0, 0, D], [W, 0, D], [W, H, D], [0, H, D], [W / 2, H - DIP, D / 2]],
        [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [0, 3, 7, 4], [1, 2, 6, 5], [3, 2, 8], [2, 6, 8], [6, 7, 8], [7, 3, 8]],
    ]}
    U120 = [[0, 0], [120, 0], [120, 80], [90, 80], [90, 25], [30, 25], [30, 80], [0, 80]]
    solids = {
        "box_small": {"box": [4, 3, 2]},
        "box_cuboid": {"box": [120, 80, 100]},
        "box_flat": {"box": [10.5, 0.25, 7.125]},
        "prism_triangle": {"prism": [[[0, 0], [90, 0], [45, 70]], 110]},
        "prism_u": {"prism": [U120, 90]},
        "prism_u_small": {"prism": [[[0, 0], [5, 0], [5, 3], [4, 3], [4, 1], [1, 1], [1, 3], [0, 3]], 2]},
        "prism_cw": {"prism": [[[0, 0], [0, 10], [10, 10], [10, 0]], 5]},
        "pyramid_square": {"pyramid": [[[0, 0], [10, 0], [10, 10], [0, 10]], [5, 8, 5]]},
        "pyramid_tri": {"pyramid": [[[0, 0], [12, 0], [6, 9]], [6, 14, 3]]},
        "stepped_l": {"stepped": [[[90, 30], [35, 100]], 70]},
        "stepped_l_small": {"stepped": [[[4, 1], [1, 3]], 2]},
        "stepped_stair": {"stepped": [[[40, 90], [40, 60], [40, 30]], 80]},
        "stepped_bearing": {"stepped": [[[50, 40], [70, 110], [50, 40]], 90]},
        "stepped_single": {"stepped": [[[10, 5]], 3]},
        "hull_octahedron": {"hull": [[[60, 0, 0], [-60, 0, 0], [0, 70, 0], [0, -70, 0], [0, 0, 60], [0, 0, -60]]]},
        "hull_region": {"hull": [[[-100, 20, -60], [100, 40, -60], [120, 10, 70], [-80, -10, 80],
                                  [-60, -120, -10], [60, -110, 20], [10, 130, 10]]]},
        "hull_tetra": {"hull": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.2, 0.2]]]},
        "hull_cube": {"hull": [[[x, y, z] for x in (0, 2) for y in (0, 3) for z in (0, 4)]]},
        "poly_dented": DENTED,
        "poly_cube_loose": {"polyhedron": [
            [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
            [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]]},
        "poly_tetra": {"polyhedron": [[[0, 0, 0], [3, 0, 0], [0, 3, 0], [0, 0, 3]],
                                      [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]]},
    }
    # centre and extent of each solid, to place planes
    def centre(s):
        n = len(s.vertices)
        return [sum(v[i] for v in s.vertices) / n for i in range(3)]

    out: dict = {"python": sys.version.split()[0]}

    # ---- construction and properties ----
    ctor = []
    for name, spec in solids.items():
        s = build(spec)
        ctor.append({
            "name": name, "spec": spec, "solid": enc(s), "centroid": enc(s.centroid), "convex": s.convex,
            "normals": [enc(s.normal(i)) for i in range(len(s.faces))],
            "edges": [[a, b, m] for (a, b), m in s.edges().items()],
            "volume": call(s.volume), "area": enc(s.area()), "translated": enc(s.translated(1.5, -2.0, 0.25)),
        })
    out["construct"] = ctor

    # ---- construction errors ----
    errs = [
        {"prism": [[[0, 0], [1, 1]], 3]},
        {"prism": [[[0, 0], [1, 1], [2, 2]], 3]},
        {"prism": [[[0, 0], [10, 10], [10, 0], [0, 10]], 3]},
        {"prism": [[[0, 0], [4, 0], [4, 4], [2, -2], [0, 4]], 3]},
        {"pyramid": [[[0, 0], [1, 1]], [0, 1, 0]]},
        {"stepped": [[], 3]},
        {"stepped": [[[10, 0]], 3]},
        {"stepped": [[[-1, 5]], 3]},
        {"hull": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]]]},
        {"hull": [[[0, 0, 0]]]},
        {"hull": [[]]},
        {"raw": [[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1]]]},
        {"raw": [[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, 7]]]},
        {"raw": [[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, -1]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, 2]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 2]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 9]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]],
                        ]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 0, 0], [0, 1, 3], [0, 2, 3], [1, 2, 3]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [0, 0.0, 0]]]},
        # non-planar quad
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [1, 1, 0.5], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
                        [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]]},
        # an open box (one face missing)
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
                        [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4]]]},
        # a degenerate face
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]]},
        # two solids sharing an edge (shared by four faces)
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1], [1, 1, 0], [0, 1, 1]],
                        [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3], [0, 1, 4], [0, 1, 5], [0, 4, 5], [1, 4, 5]]]},
        {"polyhedron": [[[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0.0]], [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]]},
    ]
    out["construct_errors"] = [{"spec": s, "result": call(lambda s=s: build(s))} for s in errs]

    # ---- per-solid operations ----
    projections = [["oblique"], ["oblique", 30, 0.6], ["oblique", 35, 0.55], ["oblique", 40, 0.5], ["oblique", 0.0, 1.0],
                   ["oblique", 90, 0.5], ["isometric"]]
    cases = []
    for name, spec in solids.items():
        s = build(spec)
        c = centre(s)
        lo = [min(v[i] for v in s.vertices) for i in range(3)]
        hi = [max(v[i] for v in s.vertices) for i in range(3)]
        planes = [
            [c, [1.0, 0.0, 0.0]], [c, [0.0, 1.0, 0.0]], [c, [0.0, 0.0, 1.0]], [c, [1.0, 1.0, 0.5]],
            [c, [0.0, 1.0, -0.4]], [c, [-1.0, 0.3, 0.2]],
            [[lo[0] + 0.3 * (hi[0] - lo[0]), lo[1] + 0.6 * (hi[1] - lo[1]), lo[2] + 0.5 * (hi[2] - lo[2])], [0.0, 1.0, -0.4]],
            [[lo[0] + 0.3 * (hi[0] - lo[0]), c[1], c[2]], [1.0, 0.0, 0.0]],
            [[lo[0], lo[1], lo[2]], [1.0, 1.0, 1.0]],  # touches a corner
            [[hi[0] + 5.0, hi[1], hi[2]], [1.0, 0.0, 0.0]],  # misses entirely, solid behind
            [[lo[0] - 5.0, lo[1], lo[2]], [1.0, 0.0, 0.0]],  # misses entirely, solid in front
            [[hi[0], c[1], c[2]], [1.0, 0.0, 0.0]],  # on a face
            [c, [0.0, 0.0, 0.0]],
        ]
        sec = []
        for p, n in planes:
            sec.append({
                "plane": [p, n],
                "section": call(lambda: s.section(tup(p), tup(n))),
                "sections": call(lambda: s.sections(tup(p), tup(n))),
                "clipped": call(lambda: s.clipped(tup(p), tup(n))),
                "clip": call(lambda: s.clip(tup(p), tup(n))),
                "cut_caps": call(lambda: s.clip(tup(p), tup(n)).cap_polygons()),
                "cutaway1": call(lambda: s.cutaway([(tup(p), tup(n))])),
            })
        corners = []
        for toward in ([1, 1, 1], [1, 1, -1], [-1, 1, 1], [1, -1, -1], [1, 1, 0], [0, 1, 1], [-1, 0, 0], [0, 0, 0]):
            for frac in (0.5, 0.35):
                p = [lo[i] + frac * (hi[i] - lo[i]) for i in range(3)]
                corners.append({
                    "point": p, "toward": toward,
                    "planes": call(lambda: corner_planes(tup(p), tup(toward))),
                    "cutaway": call(lambda: s.cutaway(corner_planes(tup(p), tup(toward)))),
                })
        projs = []
        for pj in projections:
            for scale in (1.0, 1.5):
                projs.append({"projection": pj, "scale": scale, "result": call(
                    lambda: s.project(proj(pj), scale))})
        cases.append({"name": name, "spec": spec, "solid": enc(s), "sections": sec, "corners": corners, "projections": projs})
    out["ops"] = cases

    # ---- the cuts used by the examples, then projected ----
    box = Solid.box(120, 80, 100)
    channel = build({"prism": [U120, 90]})
    stepped = Solid.stepped([(90, 30), (35, 100)], 70)
    block = Solid.stepped([(50, 40), (70, 110), (50, 40)], 90)
    examples = [
        ("box_clip", {"box": [120, 80, 100]}, "clip", [[70, 40, 50], [1.0, 1.0, 0.5]], box.clip((70, 40, 50), (1.0, 1.0, 0.5))),
        ("box_corner", {"box": [120, 80, 100]}, "corner", [[60, 40, 50], [1.0, 1.0, 1.0]], box.cutaway(corner_planes((60, 40, 50)))),
        ("stepped_wedge", {"stepped": [[[90, 30], [35, 100]], 70]}, "corner", [[105, 60, 35], [1, 1, 0]],
         stepped.cutaway(corner_planes((105, 60, 35), (1, 1, 0)))),
        ("channel_clip", {"prism": [U120, 90]}, "clip", [[0, 55, 0], [0.0, 1.0, -0.4]], channel.clip((0, 55, 0), (0.0, 1.0, -0.4))),
        ("block_corner", {"stepped": [[[50, 40], [70, 110], [50, 40]], 90]}, "corner", [[85.0, 55.0, 45.0], [1.0, 1.0, 1.0]],
         block.cutaway(corner_planes((85.0, 55.0, 45.0)))),
        ("block_half", {"stepped": [[[50, 40], [70, 110], [50, 40]], 90]}, "clip", [[0, 0, 45], [0, 0, -1]], block.clip((0, 0, 45), (0, 0, -1))),
    ]
    ex = []
    for name, spec, kind, args, cut in examples:
        r = {"name": name, "spec": spec, "kind": kind, "args": args, "cut": enc(cut),
             "cap_polygons": enc(cut.cap_polygons())}
        r["projections"] = [{"projection": pj, "scale": sc, "result": call(lambda: cut.solid.project(proj(pj), sc))}
                            for pj, sc in ((["isometric"], 1.5), (["oblique", 35, 0.55], 1.5), (["oblique", 45, 0.5], 1.0))]
        ex.append(r)
    out["example_cuts"] = ex

    # ---- section_points and plane_points ----
    sp = []
    for name in ("box_cuboid", "hull_octahedron", "hull_region", "prism_triangle"):
        s = build(solids[name])
        c = centre(s)
        for pj in (["oblique", 30, 0.6], ["isometric"]):
            for scale in (1.0, 0.66):
                n = [0.25, 1.0, 0.1]
                sp.append({
                    "solid": name, "spec": solids[name], "point": c, "normal": n, "projection": pj, "scale": scale,
                    "section_points": call(lambda: section_points(s, tup(c), tup(n), proj(pj), scale)),
                    "plane_points": call(lambda: plane_points(tup(c), tup(n), 125.0, proj(pj), scale)),
                    "plane_points_up": call(lambda: plane_points(tup(c), tup(n), 95.0, proj(pj), scale, up=(0.0, 0.0, 1.0))),
                    "plane_points_y": call(lambda: plane_points((0.0, 15.0, 0.0), (0.0, 1.0, 0.0), 95.0, proj(pj), scale)),
                })
    out["plane_helpers"] = sp

    # ---- projection objects ----
    out["projections"] = [
        {"projection": pj, "x": enc(list(proj(pj).x_axis)), "y": enc(list(proj(pj).y_axis)),
         "view": enc(list(proj(pj).view)), "name": proj(pj).name,
         "point": enc(proj(pj).point((1.0, 2.0, 3.0))), "depth": enc(proj(pj).depth((1.0, 2.0, 3.0)))}
        for pj in projections + [["oblique", 12.5, 0.75], ["oblique", 180, 1.0], ["oblique", -30, 0.3]]
    ]

    # ---- raw mesh functions ----
    cube_v = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [0, 0, 2], [2, 0, 2], [2, 2, 2], [0, 2, 2]]
    cube_f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]
    cv = [tuple(v) for v in cube_v]
    mesh = {}
    mesh["check_closed"] = [
        {"faces": cube_f, "result": call(lambda: sm.check_closed(cv, [tuple(f) for f in cube_f]))},
        {"faces": cube_f[:3], "result": call(lambda: sm.check_closed(cv, [tuple(f) for f in cube_f[:3]]))},
        {"faces": cube_f[:5], "result": call(lambda: sm.check_closed(cv, [tuple(f) for f in cube_f[:5]]))},
    ]
    mesh["orient"] = [
        {"faces": cube_f, "result": call(lambda: sm.orient(cv, [tuple(f) for f in cube_f]))},
        {"faces": [list(reversed(f)) for f in cube_f],
         "result": call(lambda: sm.orient(cv, [tuple(reversed(f)) for f in cube_f]))},
        {"faces": [[0, 1, 2, 3]] + cube_f[1:],
         "result": call(lambda: sm.orient(cv, [(0, 1, 2, 3)] + [tuple(f) for f in cube_f[1:]]))},
    ]
    outward = [tuple(f) for f in sm.orient(cv, [tuple(f) for f in cube_f])]
    mesh["signed_volume"] = enc(sm.signed_volume(cv, outward))
    mesh["signed_volume_empty"] = enc(sm.signed_volume(cv, []))
    mesh["helpers"] = {
        "extent": enc(sm.extent(cv)), "extent_empty": enc(sm.extent([])),
        "newell": enc(sm.newell(cv, outward[0])),
        "unit": [enc(sm.unit(v)) for v in [(3.0, 4.0, 0.0), (0.0, 0.0, 0.0), (1e-9, 0.0, 0.0), (-2.0, 0.5, 9.0)]],
        "unit_in": [[3.0, 4.0, 0.0], [0.0, 0.0, 0.0], [1e-9, 0.0, 0.0], [-2.0, 0.5, 9.0]],
        "edge_faces": [[a, b, m] for (a, b), m in sm.edge_faces(outward).items()],
    }
    planes = [([1.0, 1.0, 1.0], [1.0, 0.0, 0.0]), ([1.0, 1.0, 1.0], [1.0, 1.0, 1.0]), ([1.0, 1.0, 1.0], [0.0, -1.0, 0.0]),
              ([0.5, 1.0, 1.0], [1.0, 0.0, 0.0]), ([5.0, 0.0, 0.0], [1.0, 0.0, 0.0]), ([-5.0, 0.0, 0.0], [1.0, 0.0, 0.0]),
              ([1.0, 1.0, 1.0], [0.0, 0.0, 0.0]), ([0.0, 0.0, 1.0], [0.3, 0.2, 1.0]), ([2.0, 2.0, 2.0], [1.0, 1.0, 1.0]),
              ([0.0, 0.0, 0.0], [1.0, 1.0, 1.0]), ([1.0, 0.0, 0.0], [1.0, 0.0, 0.0])]
    mesh["clip_mesh"] = [{"point": p, "normal": n,
                          "result": call(lambda: sm.clip_mesh(cv, outward, tup(p), tup(n)))} for p, n in planes]
    mesh["split_mesh"] = [{"point": p, "normal": n,
                           "result": call(lambda: sm.split_mesh(cv, outward, tup(p), tup(n), "t"))} for p, n in planes]
    mesh["cutaway_mesh"] = [
        {"planes": pl, "result": call(lambda: sm.cutaway_mesh(cv, outward, [(tup(p), tup(n)) for p, n in pl]))}
        for pl in (
            [([1.0, 1.0, 1.0], [1.0, 0.0, 0.0])],
            [([1.0, 1.0, 1.0], [1.0, 0.0, 0.0]), ([1.0, 1.0, 1.0], [0.0, 1.0, 0.0])],
            [([1.0, 1.0, 1.0], [1.0, 0.0, 0.0]), ([1.0, 1.0, 1.0], [0.0, 1.0, 0.0]), ([1.0, 1.0, 1.0], [0.0, 0.0, 1.0])],
            [([1.0, 1.0, 1.0], [-1.0, 0.0, 0.0]), ([1.0, 1.0, 1.0], [0.0, -1.0, 0.0]), ([1.0, 1.0, 1.0], [0.0, 0.0, -1.0])],
            [([5.0, 1.0, 1.0], [1.0, 0.0, 0.0])],
            [([1.0, 1.0, 1.0], [1.0, 0.0, 0.0]), ([1.0, 1.0, 1.0], [-1.0, 0.0, 0.0])],
            [],
            [([1.0, 1.0, 1.0], [0.0, 0.0, 0.0])],
        )
    ]
    out["mesh"] = mesh

    # ---- hidden lines, directly, for a concave solid and a cube ----
    vis = []
    for name in ("box_cuboid", "prism_u", "poly_dented", "stepped_bearing", "stepped_stair", "hull_region"):
        s = build(solids[name])
        for pj in (["oblique", 35, 0.55], ["isometric"], ["oblique", 90, 0.5]):
            p = proj(pj)
            loops = s._outward or s.faces
            normals = [s.normal(i) for i in range(len(s.faces))]
            vis.append({"solid": name, "projection": pj,
                        "result": call(lambda: sv.visibility(s.vertices, loops, normals, p.x_axis, p.y_axis, p.view))})
    out["visibility"] = vis
    ctx.write_json("units/solids.json", out)
    return {k: len(v) for k, v in out.items() if isinstance(v, list)}
