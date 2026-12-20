"""Spec front end: parse_spec, validate_spec, load_spec, dumps and spec_schema, case by case.

Inputs come from three places: every spec in the Python repo (examples/specs, the generated
corpus specs), every input the Python spec tests feed to ``parse_spec`` / ``validate_spec`` (the
tests are run in-process under recording wrappers), and a generated set of hostile, invalid and
edge-case specs. Each input is a text or bytes source; the record holds the outcome of
``parse_spec`` and, when that succeeds, of ``validate_spec`` on its result: the normalized
spec's ``dumps()`` text, or the exact error (``str``, ``to_dict()``).

The three outside checks of ``validate_spec`` (theme list, icon lookup, label markup) are
recorded as tables so the TS tests can replay them without the modules that implement them.
"""
from __future__ import annotations

import base64
import copy
import hashlib
import importlib.util
import json
import os
import random
import sys
import tempfile
from pathlib import Path

REPR_LIMIT = 20000


def _err(e) -> dict:
    return {"str": str(e), "line": e.line, "issues": list(e.issues), "dict": e.to_dict()}


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", "surrogatepass")).hexdigest()


def export(ctx) -> dict:
    import diagrams_as_code.spec as spec_pkg
    from diagrams_as_code.spec import dumps, spec_schema, spec_summary
    from diagrams_as_code.spec import model as m
    from diagrams_as_code.spec import parse as parse_mod
    from diagrams_as_code.spec import validate as val_mod
    from diagrams_as_code.theme import list_themes

    orig_parse = parse_mod.parse_spec
    orig_validate = val_mod.validate_spec
    orig_icon, orig_markup = val_mod._icon_ok, val_mod._markup_error

    icons: dict[str, bool] = {}
    markup: dict[str, object] = {}

    def icon_ok(name):
        got = orig_icon(name)
        icons[name] = got
        return got

    def markup_error(text):
        got = orig_markup(text)
        markup[text] = got
        return got

    val_mod._icon_ok, val_mod._markup_error = icon_ok, markup_error

    # --- 1. record the inputs the Python spec tests use -----------------------------
    captured: dict[str, dict] = {}

    def keep(source) -> None:
        if isinstance(source, (bytes, bytearray)):
            if len(source) > 6000:
                return
            rec = {"bytes": base64.b64encode(bytes(source)).decode()}
        elif isinstance(source, str):
            if len(source) > 6000:
                return
            rec = {"text": source}
        elif isinstance(source, dict):
            try:
                text = json.dumps(source, allow_nan=False)
            except (TypeError, ValueError):
                return
            if len(text) > 6000:
                return
            rec = {"text": text}
        else:
            return
        captured.setdefault(json.dumps(rec, sort_keys=True), rec)

    def parse_rec(text):
        keep(text)
        return orig_parse(text)

    def validate_rec(data):
        keep(data)
        return orig_validate(data)

    spec_pkg.parse_spec, spec_pkg.validate_spec = parse_rec, validate_rec
    try:
        import pytest
        cwd = os.getcwd()
        tmp = tempfile.mkdtemp()
        os.chdir(tmp)
        try:
            tests = ctx.py_repo / "tests"
            pytest.main(["-q", "-p", "no:cacheprovider", "-o", "addopts=", "--rootdir", str(ctx.py_repo),
                         str(tests / "test_spec.py"), str(tests / "test_spec_interfaces.py")])
        finally:
            os.chdir(cwd)
    except Exception as exc:  # keep going: the generated cases still run
        print(f"[units_spec] pytest capture failed: {type(exc).__name__}: {exc}", file=sys.stderr)
    finally:
        spec_pkg.parse_spec, spec_pkg.validate_spec = orig_parse, orig_validate
    py_tests = list(captured.values())

    # --- 2. spec files ---------------------------------------------------------------
    files: list[tuple[str, dict]] = []
    for p in sorted((ctx.py_repo / "examples" / "specs").glob("*.json")):
        files.append((f"examples/specs/{p.name}", {"text": p.read_text(encoding="utf-8")}))
    seen_files = set()
    for pattern in ("examples/*/*/spec.json", "specs/*/spec.json"):
        for p in sorted(ctx.out.glob(pattern)):
            rel = "conformance/" + p.relative_to(ctx.out).as_posix()
            if rel not in seen_files:
                seen_files.add(rel)
                files.append((rel, {"text": p.read_text(encoding="utf-8")}))

    # --- 3. generated cases ------------------------------------------------------------
    gen = _generate(m)

    cases = []

    def add(group: str, name: str, source: dict) -> None:
        cases.append({"group": group, "name": name, "input": source})

    for rel, src in files:
        add("file", rel, src)
    for i, src in enumerate(py_tests):
        add("py_tests", f"py_tests/{i}", src)
    for name, src in gen:
        add("generated", name, src)

    def realize(source: dict):
        if "text" in source:
            return source["text"]
        if "bytes" in source:
            return base64.b64decode(source["bytes"])
        pre, unit, n, suf = source["repeat"]
        text = pre + unit * n + suf
        return text.encode("utf-8") if source.get("as_bytes") else text

    out_cases = []
    for case in cases:
        source = realize(case["input"])
        rec = dict(case)
        try:
            data = orig_parse(source)
            r = repr(data)
            rec["parse"] = {"ok": True, "repr": r if len(r) <= REPR_LIMIT else None, "sha": _sha(r)}
        except m.SpecError as e:
            rec["parse"] = {"error": _err(e)}
            out_cases.append(rec)
            continue
        try:
            norm = orig_validate(data)
            rec["validate"] = {"ok": True, "dumps": dumps(norm), "summary": spec_summary(norm)}
        except m.SpecError as e:
            rec["validate"] = {"error": _err(e)}
        except Exception as e:  # not a SpecError: recorded as is (e.g. OverflowError)
            rec["validate"] = {"exception": {"type": type(e).__name__, "message": str(e)}}
        out_cases.append(rec)

    # load_spec of a non-text, non-dict value, and parse_spec of other types.
    extra = []
    for label, value in (("int", 42), ("float", 1.5), ("none", None), ("list", [1]), ("bool", True)):
        try:
            orig_parse(value)
            extra.append({"name": label, "ok": True})
        except m.SpecError as e:
            extra.append({"name": label, "error": _err(e)})
    for label, value in (("list", [1, 2]), ("str", "x"), ("int", 3), ("none", None), ("float", 2.5), ("bool", False)):
        try:
            orig_validate(value)
            extra.append({"name": "validate_" + label, "ok": True})
        except m.SpecError as e:
            extra.append({"name": "validate_" + label, "error": _err(e)})

    # Keep only cases whose record can be written as UTF-8 JSON (a lone surrogate cannot).
    kept, dropped = [], 0
    for rec in out_cases:
        try:
            json.dumps(rec, ensure_ascii=False, allow_nan=False).encode("utf-8")
            kept.append(rec)
        except (UnicodeEncodeError, ValueError):
            dropped += 1
    if dropped:
        print(f"[units_spec] dropped {dropped} case(s) that are not UTF-8 encodable", file=sys.stderr)

    def encodable(table):
        good = {}
        for k, v in table.items():
            try:
                json.dumps([k, v], ensure_ascii=False).encode("utf-8")
                good[k] = v
            except UnicodeEncodeError:
                pass
        return dict(sorted(good.items()))

    schema_text = dumps(spec_schema())
    docs = ctx.py_repo / "docs" / "diagram-spec.schema.json"
    matches = docs.is_file() and docs.read_text(encoding="utf-8") == schema_text

    val_mod._icon_ok, val_mod._markup_error = orig_icon, orig_markup
    doc = {
        "python": sys.version.split()[0],
        "themes": list(list_themes()),
        "icons": encodable(icons),
        "markup": encodable(markup),
        "schema": schema_text,
        "schema_matches_python_docs": matches,
        "extra": extra,
        "cases": kept,
    }
    ctx.write_json("units/spec.json", doc)
    by_group = {}
    for rec in kept:
        by_group[rec["group"]] = by_group.get(rec["group"], 0) + 1
    return {"cases": len(kept), "by_group": by_group, "schema_matches_python_docs": matches}


# ------------------------------------------------------------------------------------------

BASE = {
    "version": 1, "title": "T", "theme": "paper", "layout": "auto", "direction": "LR",
    "caption": "Cap **b**",
    "groups": [{"id": "g1", "label": "G"}, {"id": "g2", "parent": "g1"}],
    "nodes": [{"id": "a", "label": "A", "kind": "database", "group": "g2", "width": 150,
               "height": 70.5, "metadata": {"vendor": "ACME", "10": "x", "2": "y"}},
              {"id": "b", "group": "g1"}, {"id": "c", "at": [10, 20.5]}],
    "edges": [{"from": "a", "to": "b", "label": "x", "style": "dashed", "color": "#c00",
               "routing": "curve", "arrow": "both"}, {"from": "g1", "to": "c"}],
}
MINI = {"version": 1, "nodes": [{"id": "a"}, {"id": "b"}], "edges": [{"from": "a", "to": "b"}]}


def _generate(m) -> list[tuple[str, dict]]:
    out: list[tuple[str, dict]] = []

    def text(name, s):
        out.append((name, {"text": s}))

    def data(name, obj):
        out.append((name, {"text": json.dumps(obj)}))

    def raw_bytes(name, b):
        out.append((name, {"bytes": base64.b64encode(b).decode()}))

    def mut(name, fn, base=BASE):
        d = copy.deepcopy(base)
        fn(d)
        data(name, d)

    def node0(name, **kw):
        d = copy.deepcopy(MINI)
        d["nodes"][0].update(kw)
        data(name, d)

    def edge0(name, **kw):
        d = copy.deepcopy(MINI)
        d["edges"][0].update(kw)
        data(name, d)

    # -- valid and edge-case valid -------------------------------------------------------
    data("valid/base", BASE)
    data("valid/mini", MINI)
    text("valid/version_1.0", '{"version": 1.0, "nodes": [{"id": "a"}]}')
    text("valid/version_1e0", '{"version": 1e0, "nodes": [{"id": "a"}]}')
    text("valid/sizes_int_float_exp", '{"version": 1, "nodes": [{"id": "a", "width": 1e2, "height": 20, "at": [0, 1.5e3]},'
                                      ' {"id": "b", "width": 130.0, "height": 1000.0, "at": [-0.0, 10000]}], "layout": "manual"}')
    text("valid/tiny_float_repr", '{"version": 1, "nodes": [{"id": "a", "at": [1e-5, 0.0001], "width": 20.000000000000004}]}')
    text("valid/crlf_and_tabs", '\r\n\t{\r\n"version"\t:\r1 ,"nodes":[{"id":"a"}]}\n\n')
    text("valid/bom_str", '\ufeff{"version": 1, "nodes": [{"id": "a"}]}')
    raw_bytes("valid/bom_bytes", b'\xef\xbb\xbf{"version": 1, "nodes": [{"id": "a"}]}')
    raw_bytes("valid/utf8_bytes", '{"version": 1, "title": "caf\u00e9 \u2603 \U0001f600", "nodes": [{"id": "a"}]}'.encode())
    text("valid/escapes", '{"version": 1, "title": "q\\"\\\\\\/\\b\\f\\n\\r\\t\\u00e9\\ud83d\\ude00", "nodes": [{"id": "a"}]}')
    text("valid/id_trailing_newline", '{"version": 1, "nodes": [{"id": "a\\n"}, {"id": "b"}], "edges": [{"from": "a\\n", "to": "b"}]}')
    text("valid/color_trailing_newline", '{"version": 1, "nodes": [{"id": "a"}, {"id": "b"}], "edges": [{"from": "a", "to": "b", "color": "red\\n"}]}')
    text("valid/numeric_metadata_keys", '{"version": 1, "nodes": [{"id": "a", "metadata": {"10": "x", "2": "y", "b": "z", "1": "w"}}]}')
    text("valid/metadata_empty_dropped", '{"version": 1, "nodes": [{"id": "a", "metadata": {}}]}')
    text("valid/caption_empty_dropped", '{"version": 1, "caption": "", "nodes": [{"id": "a"}]}')
    text("valid/schema_key", '{"$schema": "https://x", "version": 1, "nodes": [{"id": "a"}]}')
    text("valid/unicode_label", '{"version": 1, "nodes": [{"id": "a", "label": "\\u00e9\\u4e2d\\ud83d\\ude00 \\u0000x"}]}')
    text("valid/math_label", '{"version": 1, "nodes": [{"id": "a", "label": "$x^2$ and $\\\\frac{a}{b}$"}]}')
    text("valid/icon", '{"version": 1, "nodes": [{"id": "a", "icon": "database"}]}')
    text("valid/depth_12", '{"version": 1, "nodes": [{"id": "a", "metadata": {"k": "v"}}], "x": ' + '[' * 8 + ']' * 8 + '}')
    text("valid/depth_ignored_in_strings", json.dumps({"version": 1, "nodes": [{"id": "a", "label": "[" * 100 + '\\"{{{'}]}))
    text("valid/escape_0_surrogates", '{"version": 1, "nodes": [{"id": "a", "label": "\\ud83d\\ude00\\ud83d"}], "x": "\\ud83d"}')

    # -- root -------------------------------------------------------------------------
    for i, s in enumerate(["[]", "[1, 2]", '"x"', "42", "1.5", "null", "true", "false", "{}"]):
        text(f"root/non_object_{i}", s)
    text("root/empty_object_nodes_required", "{}")
    for i, v in enumerate([None, True, False, 0, 2, "1", 1.5, -1, [1], {"a": 1}, "x'y", 'q"q', "'\"", 10 ** 30, 1e999]):
        d = copy.deepcopy(MINI)
        d["version"] = v
        text(f"version/{i}", json.dumps(d).replace("Infinity", "1e999"))
    d = copy.deepcopy(MINI); del d["version"]; data("version/missing", d)
    for k in ("title", "theme", "layout", "direction", "caption"):
        for j, v in enumerate([5, None, [], {}, True, 1.5]):
            mut(f"root/{k}_type_{j}", lambda d, k=k, v=v: d.__setitem__(k, v), MINI)
    mut("root/theme_unknown", lambda d: d.__setitem__("theme", "no_such_theme"), MINI)
    mut("root/layout_bad", lambda d: d.__setitem__("layout", "grid"), MINI)
    mut("root/direction_bad", lambda d: d.__setitem__("direction", "RL"), MINI)
    mut("root/title_too_long", lambda d: d.__setitem__("title", "t" * 201), MINI)
    mut("root/title_at_limit", lambda d: d.__setitem__("title", "t" * 200), MINI)
    mut("root/title_astral_at_limit", lambda d: d.__setitem__("title", "\U0001f600" * 200), MINI)
    mut("root/title_astral_over_limit", lambda d: d.__setitem__("title", "\U0001f600" * 201), MINI)
    mut("root/title_nul", lambda d: d.__setitem__("title", "a\x00b"), MINI)
    mut("root/caption_too_long", lambda d: d.__setitem__("caption", "c" * 1001), MINI)
    mut("root/title_bad_markup", lambda d: d.__setitem__("title", "$\\nosuch$"), MINI)
    mut("root/title_unclosed_math", lambda d: d.__setitem__("title", "$x^{$"), MINI)
    mut("root/caption_bad_markup", lambda d: d.__setitem__("caption", "see $\\nosuch{$"), MINI)
    mut("root/schema_not_string", lambda d: d.__setitem__("$schema", 5), MINI)
    mut("root/unknown_keys", lambda d: d.update({"extra": 1, "shape": 2, "type": 3, "a/b": 4, "t~x": 5}), MINI)
    mut("root/unknown_key_long", lambda d: d.update({"k" * 100: 1}), MINI)
    mut("root/unknown_key_quote", lambda d: d.update({"it's": 1, 'say "hi"': 2, "both '\"": 3}), MINI)
    mut("root/unknown_key_unicode", lambda d: d.update({"caf\u00e9": 1, "\u2028": 2, "\U0001f600": 3, "\x00": 4, "\u00a0": 5}), MINI)
    mut("root/unknown_key_astral_long", lambda d: d.update({"\U0001f600" * 70: 1}), MINI)

    # -- collections -------------------------------------------------------------------
    for k in ("nodes", "groups", "edges"):
        for j, v in enumerate([None, 5, "x", {}, {"a": 1}, True]):
            mut(f"coll/{k}_type_{j}", lambda d, k=k, v=v: d.__setitem__(k, v), MINI)
    mut("coll/nodes_empty", lambda d: d.__setitem__("nodes", []), MINI)
    d = copy.deepcopy(MINI); del d["nodes"]; data("coll/nodes_missing", d)
    for k, limit in (("nodes", 250), ("edges", 500), ("groups", 100)):
        mut(f"coll/{k}_over_limit", lambda d, k=k, limit=limit: d.__setitem__(k, [{}] * (limit + 1)), MINI)
    data("coll/nodes_at_limit", {"version": 1, "nodes": [{"id": f"n{i}"} for i in range(250)]})
    for j, item in enumerate([1, "x", None, [], [1], True, 2.5]):
        mut(f"coll/node_item_type_{j}", lambda d, item=item: d["nodes"].append(item), MINI)
        mut(f"coll/edge_item_type_{j}", lambda d, item=item: d["edges"].append(item), MINI)
        mut(f"coll/group_item_type_{j}", lambda d, item=item: d.__setitem__("groups", [item]), MINI)
    data("coll/issue_cap_nodes", {"version": 1, "nodes": [{"id": f"n{i}", "kind": "nope"} for i in range(70)]})
    data("coll/issue_cap_exactly_50", {"version": 1, "nodes": [{"id": f"n{i}", "kind": "nope"} for i in range(50)]})
    data("coll/issue_cap_51", {"version": 1, "nodes": [{"id": f"n{i}", "kind": "nope"} for i in range(51)]})
    data("coll/issue_two_exact", {"version": 1, "nodes": [{"id": "a", "kind": "nope"}, {"id": "b", "kind": "x"}]})

    # -- nodes -------------------------------------------------------------------------
    node0("node/no_id_removed") if False else None
    d = copy.deepcopy(MINI); del d["nodes"][0]["id"]; data("node/id_missing", d)
    for j, v in enumerate([None, 5, True, [], {}, 1.5, "", "1x", "a b", "a.b", "-a", "a" * 64, "a" * 65, "\u00e9", "a\n\n", "a\nb", " a", "a ", "\U0001f600"]):
        node0(f"node/id_{j}", id=v)
    for j, v in enumerate(["hexagon", "BOX", None, 5, [], "", "icon", "server_rack", "diamond", "cloud", "cylinder"]):
        node0(f"node/kind_{j}", kind=v)
    for j, v in enumerate([5, None, [], True, 1.5]):
        node0(f"node/label_type_{j}", label=v)
    node0("node/label_too_long", label="x" * 501)
    node0("node/label_at_limit", label="x" * 500)
    node0("node/label_nul", label="\x00")
    node0("node/label_markup_bad", label="$\\nosuch$ and $x$")
    node0("node/label_markup_unclosed", label="$a_{$")
    node0("node/label_markup_ok", label="$\\alpha + \\beta$")
    node0("node/label_dollar_only", label="cost $5 and $6")
    for j, v in enumerate(["nope", "", 5, None, [], "x" * 65, "database", "server", "\U0001f600"]):
        node0(f"node/icon_{j}", icon=v)
    for j, v in enumerate([5, None, "", "1g", [], True, "g1"]):
        node0(f"node/group_{j}", group=v)
    for key in ("width", "height"):
        for j, v in enumerate([True, False, "5", None, [], {}, 19, 20, 19.99, 1000, 1001, 1000.5, -1, 0, -0.0, 1e999, -1e999, 10 ** 30, -10 ** 30, 10 ** 400, 130.0, 25, 2 ** 53, 2 ** 53 + 1, 1e-5]):
            d = copy.deepcopy(MINI)
            text(f"node/{key}_{j}", json.dumps({**d, "nodes": [{"id": "a", key: v}]}).replace("Infinity", "1e999"))
    for j, v in enumerate([[], [1], [1, 2, 3], "x", None, 5, {}, [1, "2"], [True, 2], [None, None], [-1, 5], [5, -1], [10001, 0], [10000, 10000], [0, 0], [-0.0, 1e999], [1.5, 2.5], [10 ** 30, 1], [[], {}]]):
        text(f"node/at_{j}", json.dumps({"version": 1, "nodes": [{"id": "a", "at": v}]}).replace("Infinity", "1e999"))
    for j, v in enumerate([[], "x", None, 5, True, {"": "v"}, {" ": "v"}, {"\t\n": "v"}, {"k": 1}, {"k": None}, {"k": ["x"]}, {"k" * 64: "v"}, {"k" * 65: "v"}, {"k": "v" * 500}, {"k": "v" * 501}, {"\u00a0": "v"}, {"\u200b": "v"}, {"a/b": 1}, {"a~b": 1}, {"\U0001f600" * 65: "v"}, {"\U0001f600" * 64: "v"}]):
        node0(f"node/metadata_{j}", metadata=v)
    node0("node/metadata_21", metadata={f"k{i}": "v" for i in range(21)})
    node0("node/metadata_20", metadata={f"k{i}": "v" for i in range(20)})
    node0("node/metadata_mixed_errors", metadata={"": 1, "ok": "v", "b" * 70: "x", "n": 5})
    node0("node/unknown_keys", shape="box", type="x", color="red", Id="x")
    node0("node/many_errors", id="1", kind="no", label=5, icon=3, group=4, width="w", height=[], at="x", metadata=7, extra=1)

    # -- groups ------------------------------------------------------------------------
    def groups_case(name, groups, nodes=None, **extra):
        d = {"version": 1, "groups": groups, "nodes": nodes if nodes is not None else [{"id": "a", "group": groups[0]["id"] if groups and isinstance(groups[0], dict) and isinstance(groups[0].get("id"), str) else None}]}
        if d["nodes"][0].get("group") is None:
            d["nodes"][0].pop("group", None)
        d.update(extra)
        data(name, d)

    groups_case("group/id_missing", [{}])
    groups_case("group/id_bad", [{"id": "1"}])
    groups_case("group/label_type", [{"id": "g", "label": 5}])
    groups_case("group/label_too_long", [{"id": "g", "label": "x" * 501}])
    groups_case("group/parent_bad_type", [{"id": "g", "parent": 5}])
    groups_case("group/parent_bad_id", [{"id": "g", "parent": "1x"}])
    groups_case("group/parent_dangling", [{"id": "g", "parent": "zz"}])
    groups_case("group/parent_self", [{"id": "g", "parent": "g"}])
    groups_case("group/cycle_2", [{"id": "g", "parent": "h"}, {"id": "h", "parent": "g"}])
    groups_case("group/cycle_3", [{"id": "g", "parent": "h"}, {"id": "h", "parent": "i"}, {"id": "i", "parent": "g"}])
    groups_case("group/cycle_tail", [{"id": "t", "parent": "g"}, {"id": "g", "parent": "h"}, {"id": "h", "parent": "g"}],
                nodes=[{"id": "a", "group": "t"}])
    groups_case("group/empty", [{"id": "g"}], nodes=[{"id": "a"}])
    groups_case("group/two_empty", [{"id": "g"}, {"id": "h"}], nodes=[{"id": "a"}])
    groups_case("group/duplicate", [{"id": "g"}, {"id": "g"}], nodes=[{"id": "a", "group": "g"}])
    groups_case("group/same_as_node", [{"id": "a"}], nodes=[{"id": "a"}])
    groups_case("group/unknown_keys", [{"id": "g", "kind": "box", "x": 1}], nodes=[{"id": "a", "group": "g"}])
    for depth in (8, 9, 10):
        gs = [{"id": f"g{i}", **({"parent": f"g{i - 1}"} if i else {})} for i in range(depth)]
        groups_case(f"group/depth_{depth}", gs, nodes=[{"id": "a", "group": gs[-1]["id"]}])
    gs = [{"id": f"g{i}", **({"parent": f"g{i - 1}"} if i else {})} for i in range(12)]
    groups_case("group/depth_12_each_reported", gs, nodes=[{"id": "a", "group": "g11"}])
    groups_case("group/child_fills_ancestors", [{"id": "o"}, {"id": "i", "parent": "o"}], nodes=[{"id": "a", "group": "i"}])
    groups_case("group/node_group_dangling", [{"id": "g"}], nodes=[{"id": "a", "group": "g"}, {"id": "b", "group": "zz"}])

    # -- duplicates and references ------------------------------------------------------
    data("ref/dup_node_ids", {"version": 1, "nodes": [{"id": "a"}, {"id": "b"}, {"id": "a"}, {"id": "a"}]})
    data("ref/dup_node_group_ids", {"version": 1, "groups": [{"id": "x"}], "nodes": [{"id": "x", "group": "x"}]})
    data("ref/manual_missing_at", {"version": 1, "layout": "manual", "nodes": [{"id": "a"}, {"id": "b", "at": [1, 2]}, {"id": "c"}]})
    data("ref/manual_ok", {"version": 1, "layout": "manual", "nodes": [{"id": "a", "at": [1, 2]}]})
    for j, e in enumerate([{}, {"from": "a"}, {"to": "b"}, {"from": 5, "to": "b"}, {"from": "a", "to": None}, {"from": "a", "to": "zz"},
                           {"from": "zz", "to": "a"}, {"from": "zz", "to": "yy"}, {"from": "a", "to": "a"}, {"from": "zz", "to": "zz"},
                           {"from": "1", "to": "b"}, {"from": "a", "to": "b", "extra": 1}, {"from": "a", "to": "b", "shape": "x"}]):
        d = copy.deepcopy(MINI); d["edges"] = [e]; data(f"edge/ref_{j}", d)
    for k, vals in (("style", ["wavy", 5, None, "", "SOLID", "dotted"]), ("arrow", ["up", 5, None, "", "both", "none"]),
                    ("routing", ["spline", 5, None, "", "direct", "orthogonal"]),
                    ("color", ["red;x", 5, None, "", "#12", "#1234567", "#ggg", "#abc", "#AABBCC", "r" * 30, "r" * 31, "re d", "red\n", "red\n\n", "#abc\n", "\u00e9", True]),
                    ("label", [5, None, [], "x" * 501, "x" * 500, "a\x00", "$\\nosuch$", ""])):
        for j, v in enumerate(vals):
            edge0(f"edge/{k}_{j}", **{k: v})
    data("edge/group_to_inside_node", {"version": 1, "groups": [{"id": "g"}], "nodes": [{"id": "a", "group": "g"}], "edges": [{"from": "g", "to": "a"}]})
    data("edge/inside_node_to_group", {"version": 1, "groups": [{"id": "g"}], "nodes": [{"id": "a", "group": "g"}], "edges": [{"from": "a", "to": "g"}]})
    data("edge/group_to_inside_group", {"version": 1, "groups": [{"id": "o"}, {"id": "i", "parent": "o"}], "nodes": [{"id": "a", "group": "i"}], "edges": [{"from": "o", "to": "i"}, {"from": "i", "to": "o"}]})
    data("edge/group_to_outside_ok", {"version": 1, "groups": [{"id": "o"}, {"id": "i", "parent": "o"}], "nodes": [{"id": "a", "group": "i"}, {"id": "b"}], "edges": [{"from": "o", "to": "b"}, {"from": "b", "to": "i"}]})
    data("edge/group_self", {"version": 1, "groups": [{"id": "g"}], "nodes": [{"id": "a", "group": "g"}], "edges": [{"from": "g", "to": "g"}]})
    data("edge/dangling_and_inside", {"version": 1, "groups": [{"id": "g"}], "nodes": [{"id": "a", "group": "g"}], "edges": [{"from": "g", "to": "zz"}, {"from": "g", "to": "a"}]})
    data("edge/cycle_member_edge", {"version": 1, "groups": [{"id": "g", "parent": "h"}, {"id": "h", "parent": "g"}], "nodes": [{"id": "a", "group": "g"}, {"id": "b"}], "edges": [{"from": "h", "to": "a"}]})
    data("edge/duplicate_edges_ok", {"version": 1, "nodes": [{"id": "a"}, {"id": "b"}], "edges": [{"from": "a", "to": "b"}, {"from": "a", "to": "b"}]})
    mut("edge/many_errors", lambda d: d.__setitem__("edges", [{"from": "x", "style": 1, "arrow": 2, "color": 3, "routing": 4, "label": 5, "zz": 1}]), MINI)

    # -- everything wrong at once -----------------------------------------------------------
    data("multi/everything", {"version": 2, "title": 5, "theme": "dark", "layout": "grid", "direction": 1, "caption": [],
                              "nodes": [{"id": "1x", "shape": "box"}, {"id": "ok", "kind": "hexagon", "width": -1, "at": [1]}, 5],
                              "groups": ["x", {"id": 3}], "edges": [{"from": "a"}, None], "extra": True})
    data("multi/references_after_clean_items", {"version": 1, "layout": "manual", "groups": [{"id": "g"}, {"id": "g", "parent": "g"}],
                                                "nodes": [{"id": "a", "group": "zz"}, {"id": "a"}], "edges": [{"from": "a", "to": "a"}, {"from": "q", "to": "g"}]})
    data("multi/item_errors_hide_reference_errors", {"version": 1, "nodes": [{"id": "a", "kind": "x"}, {"id": "a"}], "edges": [{"from": "a", "to": "zz"}]})

    # -- hostile text ----------------------------------------------------------------------
    for j, s in enumerate(["", " ", "\n\n", "\t", "\x0b", "\x0c", "\x1c\x1d\x1e\x1f", "\x85", "\xa0", "\u1680", "\u2000\u200a", "\u2028\u2029", "\u202f\u205f\u3000", "\ufeff", "\ufeff\ufeff", "\ufeff ", "\u200b", "\u0000"]):
        text(f"hostile/blank_{j}", s)
    text("hostile/two_boms_then_object", '\ufeff\ufeff{"version": 1, "nodes": [{"id": "a"}]}')
    raw_bytes("hostile/bom_bom_bytes", b'\xef\xbb\xbf\xef\xbb\xbf{"version": 1}')
    raw_bytes("hostile/bom_only_bytes", b'\xef\xbb\xbf')
    raw_bytes("hostile/empty_bytes", b'')
    raw_bytes("hostile/ws_bytes", b' \n\t ')
    for j, b in enumerate([b"\xff\xfe\x00", b"\x80", b"\xc0\x80", b"\xc1\xbf", b"\xc2", b"\xc2\x20", b"\xe0\x80\x80", b"\xe0\xa0", b"\xe0", b"\xe0\x20\x80",
                           b"\xed\xa0\x80", b"\xed\xa0", b"\xe2\x82", b"\xe2\x82\x20", b"\xe2\x20\xac", b"\xf0\x80\x80\x80", b"\xf0\x90\x80", b"\xf0\x90", b"\xf0",
                           b"\xf4\x90\x80\x80", b"\xf4\x8f\xbf", b"\xf5\x80\x80\x80", b"\xf8", b"\xfe", b"ab\xffcd", b"{\"version\": 1, \"title\": \"\xe9\"}",
                           b"\xf0\x9f\x98", b"\xf0\x9f\x98\x20", b"\xf0\x9f\x20\x80", b"\xef\xbb", b"\xef\xbb\x20"]):
        raw_bytes(f"hostile/utf8_{j}", b)
    out.append(("hostile/oversize_text", {"repeat": ["", "x", m.MAX_SPEC_CHARS + 1, ""]}))
    out.append(("hostile/oversize_text_astral", {"repeat": ["", "\U0001f600", m.MAX_SPEC_CHARS + 1, ""]}))
    out.append(("hostile/limit_text_ok_then_json_error", {"repeat": ["", "x", m.MAX_SPEC_CHARS, ""]}))
    out.append(("hostile/limit_astral_ws_then_error", {"repeat": ["", "\U0001f600", m.MAX_SPEC_CHARS, ""]}))
    out.append(("hostile/limit_spaces_empty", {"repeat": ["", " ", m.MAX_SPEC_CHARS, ""]}))
    out.append(("hostile/oversize_bytes", {"repeat": ["", "x", 4 * m.MAX_SPEC_CHARS + 1, ""], "as_bytes": True}))
    out.append(("hostile/big_bytes_under_limit", {"repeat": ["", "x", 4 * m.MAX_SPEC_CHARS, ""], "as_bytes": True}))
    out.append(("hostile/long_valid_list", {"repeat": ['{"version": 1, "x": [', "1,", 100000, '1], "nodes": [{"id": "a"}]}']}))
    out.append(("hostile/deep_arrays_100k", {"repeat": ["", "[", 100000, ""]}))
    for depth in (11, 12, 13, 14):
        text(f"hostile/depth_arrays_{depth}", "[" * depth + "]" * depth)
        text(f"hostile/depth_objects_{depth}", '{"a": ' * depth + "1" + "}" * depth)
        text(f"hostile/depth_spec_{depth}", '{"version": 1, "nodes": [{"id": "a"}], "x": ' + "[" * (depth - 2) + "]" * (depth - 2) + "}")
    text("hostile/depth_unbalanced_close", "]" * 20 + "[" * 12)
    text("hostile/depth_with_string_brackets", '{"version": 1, "nodes": [{"id": "a", "label": "' + "[" * 50 + '"}]}')
    text("hostile/depth_escaped_quote", '{"version": 1, "nodes": [{"id": "a", "label": "x\\"' + "[" * 50 + '"}]}')
    text("hostile/depth_unterminated_string", '{"a": "' + "[" * 50)
    text("hostile/dup_top", '{"version": 1, "version": 1, "nodes": [{"id": "a"}]}')
    text("hostile/dup_nested", '{"version": 1, "nodes": [{"id": "a", "id": "b"}]}')
    text("hostile/dup_metadata", '{"version": 1, "nodes": [{"id": "a", "metadata": {"k": "1", "k": "2"}}]}')
    text("hostile/dup_quote_key", '{"it\'s": 1, "it\'s": 2}')
    text("hostile/dup_unicode_key", '{"caf\\u00e9": 1, "caf\\u00e9": 2, "\\ud83d\\ude00": 1}')
    text("hostile/dup_escaped_equal", '{"a": 1, "\\u0061": 2}')
    text("hostile/dup_then_syntax_error", '{"a": 1, "a": 2, "b": }')
    text("hostile/dup_inner_before_outer", '{"x": {"y": 1, "y": 2}, "x": 1}')
    text("hostile/dup_outer_first_then_inner", '{"x": 1, "x": {"y": 1, "y": 2}}')
    text("hostile/nan_inf", '{"version": 1, "nodes": [{"id": "a", "width": NaN}]}')
    for j, s in enumerate(["NaN", "Infinity", "-Infinity", "[NaN]", "[Infinity, 1]", '{"a": -Infinity}', "-NaN", "nan", "inf", "Infinit", "NaNx", "-Infinityx", "[1, NaN, }", '{"a": NaN, "a": 1}']):
        text(f"hostile/const_{j}", s)
    text("hostile/int_4300_digits", '{"version": 1, "nodes": [{"id": "a", "width": ' + "1" * 4300 + "}]}")
    text("hostile/int_4301_digits", '{"version": 1, "nodes": [{"id": "a", "width": ' + "1" * 4301 + "}]}")
    text("hostile/int_neg_4301_digits", '{"version": 1, "nodes": [{"id": "a", "width": -' + "1" * 4301 + "}]}")
    text("hostile/int_4300_in_key_position_array", "[" + "9" * 4300 + "]")
    text("hostile/int_400_digits_width", '{"version": 1, "nodes": [{"id": "a", "width": ' + "1" + "0" * 400 + "}]}")
    text("hostile/int_400_digits_at", '{"version": 1, "nodes": [{"id": "a", "at": [1' + "0" * 400 + ', 1]}]}')
    text("hostile/int_400_digits_version", '{"version": 1' + "0" * 400 + ', "nodes": [{"id": "a"}]}')
    text("hostile/int_20_digits_version", '{"version": 12345678901234567890, "nodes": [{"id": "a"}]}')
    text("hostile/float_huge_exp", '{"version": 1, "nodes": [{"id": "a", "width": 1e999, "height": -1e999}]}')
    text("hostile/float_version_inf", '{"version": 1e999, "nodes": [{"id": "a"}]}')
    text("hostile/float_version_repr", '{"version": 0.1e-6, "nodes": [{"id": "a"}]}')
    text("hostile/py_code", "__import__('os').system('true')")
    text("hostile/yaml", "version: 1\nnodes: []\n")
    text("hostile/huge_int_literal_digits", '{"version": 1, "nodes": [{"id": "a", "width": 1' + "0" * 5000 + "}]}")
    for j, s in enumerate(['{"version": 1,}', '{"a":1,}', '[1,]', '[1,2,]', '{"a":[1,],}', '{,}', '[,]', '{"a" 1}', '{"a":}', '{"a"}', '{"a"', '{"a":', '{"a":1', '{"a":1,', '{', '[', '[1', '[1,', '{"a":1 "b":2}', '[1 2]',
                           "{'a': 1}", '{a: 1}', '{"a": 01}', '{"a": 1.}', '{"a": .5}', '{"a": +1}', '{"a": -}', '{"a": 1e}', '{"a": 1e+}', '{"a": 1.5e3}', '{"a": 1E-2}', '{"a": -0}', '{"a": -0.0}', '{"a": 0e0}', '{"a": 1.e3}', '{"a": 1.0.0}', '{"a": --1}',
                           '{"a": tru}', '{"a": nul}', '{"a": fals}', '{"a": True}', '{"a": None}', '{"a": truee}', '{"a": nulll}', '{"a": "x}', '{"a": "x\\"}', '{"a": "\\x"}', '{"a": "\\u12"}', '{"a": "\\u12G4"}', '{"a": "\\uZZZZ"}', '{"a": "\\u123"', '{"a": "\\u1234',
                           '{"a": "\\ud83d"}', '{"a": "\\ud83d\\u0041"}', '{"a": "\\ud83d\\uZZZZ"}', '{"a": "\\ude00"}', '{"a": "\\ud83d\\ude0"}', '{"a": "\\ud83d\\ude00\\ud83d\\ude00"}', '{"a": "\\ud83d\\\\ude00"}', '{"a": "\\ud83dxxxxxxx"}', '"\\ud83d\\u12', '"\\ud83d\\u123', '"\\ud83d\\u1234', '"\\ud83d\\u1234"', '"\\ud83d\\u12"', '"\\ud83d\\u12345"', '"\\ud83d\\ude00', '"\\ud83d\\ude00"', '"\\ud83d\\ude00"x', '"\\ud83d\\ude0', '"\\ud83d\\', '"\\ud83d\\n"', '"\\ud83d\\u"', '"\\ud83d\\uzzzz', '"\\ud83d\\uzzzzz', '"\\u1234', '"\\u123', '"\\u123"', '"\\u1234"', '"\\u12345', '"\\uzzz', '"\\uzzzz', '"\\uzzzzz',
                           '{"a": "tab\there"}', '{"a": "nl\nhere"}', '{"a": "\x00"}', '{"a": "\x1f"}', '{"a": "\x7f\x80"}', '{"a": "\\/"}', '{"a": "\\a"}', '{"a": "\\"}', '"abc', '"abc\\', '"\\u"', '"\\u12', '"\\u1234"',
                           '1 2', '{} {}', '{}x', '[]]', '}', ']', ':', ',', '"a" "b"', 'null null', 'truefalse', '{"a":1}\n\n x', '\n\n\n  [1,\n 2,\n x]', '{\n"a":\n1,\n"b" 2}', '\r\n\r\n{"a"\r\n:\r\n}', '\n{"a": \u00e9}', '\U0001f600', '{"\U0001f600": x}', '\u00e9\n\u00e9x', '"\U0001f600\U0001f600" x', '{"version": 1,\n "nodes": [}',
                           '[1, 2, 3', '{"a": [1, {"b": }]}', '{"a": {"b": {"c": ]}}}', '{"a": 1}}', '[[1]', '{"a": [1}', '{"a": [}', '[{]', '[}', '{]']):
        text(f"json/syntax_{j}", s)
    # fuzz: single mutations of valid texts, with a fixed seed
    rnd = random.Random(20261220)
    seeds = [json.dumps(MINI), json.dumps(BASE, indent=1), json.dumps({"version": 1, "title": "caf\u00e9 \U0001f600", "nodes": [{"id": "a", "label": "x\ny"}]}, ensure_ascii=True)]
    alphabet = list('{}[],:"\\ \n\t0123456789.-+eEtrufalsn') + ["\u00e9", "\U0001f600", "\x00", "\x1f", "u", "NaN", "\\u", "\\ud83d", "\\ude00", "\\u00"]
    for j in range(260):
        s = rnd.choice(seeds)
        for _ in range(rnd.choice([1, 1, 1, 2, 3])):
            pos = rnd.randrange(len(s) + 1)
            op = rnd.choice(["del", "ins", "ins", "trunc", "dupchunk"])
            if op == "del" and s:
                s = s[:pos] + s[pos + rnd.randint(1, 3):]
            elif op == "ins":
                s = s[:pos] + rnd.choice(alphabet) + s[pos:]
            elif op == "trunc":
                s = s[:pos]
            else:
                chunk = s[pos:pos + rnd.randint(1, 6)]
                s = s[:pos] + chunk + s[pos:]
        text(f"json/fuzz_{j}", s)
    return out
