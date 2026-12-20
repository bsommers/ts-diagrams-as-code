"""Example cases: each Python example's outputs, plus its spec when spec v1 can express it.

The TS port of an example script (``examples/<domain>/<stem>.ts``) must render
the same ``out.svg``. Examples whose diagram ``to_spec`` can express also gain
``spec.json`` and join the spec tier.
"""
from __future__ import annotations

import contextlib
import importlib.util
import io
import os
import sys
import traceback

from _model import outputs, write_case


def _scripts(root):
    ex = root / "examples"
    for p in sorted(ex.glob("*.py")):
        yield "_top", p
    for d in sorted(x for x in ex.iterdir() if x.is_dir() and not x.name.startswith(("_", "."))):
        for p in sorted(d.glob("*.py")):
            if p.name.startswith("_"):
                continue
            yield d.name, p
    yield "_top", root / "main.py"


def _load(path):
    spec = importlib.util.spec_from_file_location(f"ex_{path.parent.name}_{path.stem}", path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def export(ctx) -> dict:
    from diagrams_as_code.spec import to_spec

    cwd = os.getcwd()
    os.chdir(ctx.py_repo)
    index, failures, spec_count = [], [], 0
    try:
        for domain, path in _scripts(ctx.py_repo):
            rel = f"examples/{domain}/{path.stem}"
            try:
                with contextlib.redirect_stdout(io.StringIO()):
                    mod = _load(path)
                    fn = getattr(mod, "diagram", None)
                    if fn is None:
                        failures.append({"case": rel, "error": "no diagram() function"})
                        continue
                    diag = fn()
                    files = outputs(diag, path.stem)
                try:
                    files["spec.json"] = to_spec(diag)
                    spec_count += 1
                except Exception:
                    pass
                write_case(ctx, rel, files)
                index.append({"domain": domain, "stem": path.stem,
                              "script": str(path.relative_to(ctx.py_repo)),
                              "spec": "spec.json" in files})
            except Exception as exc:
                failures.append({"case": rel, "error": f"{type(exc).__name__}: {exc}",
                                 "trace": traceback.format_exc(limit=3)})
    finally:
        os.chdir(cwd)
    ctx.write_json("examples/index.json", index)
    ctx.write_json("examples/failures.json", failures)
    return {"cases": len(index), "with_spec": spec_count, "failures": len(failures)}
