"""Export the conformance corpus from the Python reference implementation.

Every module in ``tools/corpus/`` that defines ``export(ctx)`` is run in name
order. Each writes its own files under ``ctx.out`` (``conformance/``) and, for
generated TypeScript data tables, under ``ctx.ts_data`` (``src/data/``).

The TypeScript test suite reads only these files: the Python implementation is
never needed to run the TS tests, only to regenerate the corpus.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import platform
import sys
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent


@dataclass
class Context:
    py_repo: Path
    out: Path
    ts_data: Path
    manifest: dict = field(default_factory=dict)

    def write_json(self, rel: str, data: object) -> Path:
        path = self.out / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, indent=1, ensure_ascii=False, allow_nan=False) + "\n",
                        encoding="utf-8")
        return path

    def write_text(self, rel: str, text: str) -> Path:
        path = self.out / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def write_ts(self, name: str, text: str) -> Path:
        path = self.ts_data / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path


def _git_head(repo: Path) -> str:
    import subprocess
    try:
        return subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True,
                              text=True, check=True).stdout.strip()
    except Exception:
        return "unknown"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--py-repo", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--only", nargs="*", default=None, help="corpus module names to run")
    args = ap.parse_args()
    py_repo = args.py_repo.resolve()
    sys.path.insert(0, str(py_repo / "src"))
    sys.path.insert(0, str(HERE / "corpus"))
    os.environ.setdefault("PYTHONHASHSEED", "0")
    ctx = Context(py_repo=py_repo, out=args.out.resolve(), ts_data=(HERE.parent / "src" / "data"))
    ctx.out.mkdir(parents=True, exist_ok=True)
    modules = sorted(p for p in (HERE / "corpus").glob("*.py") if not p.name.startswith("_"))
    failed = 0
    for path in modules:
        name = path.stem
        if args.only and name not in args.only:
            continue
        spec = importlib.util.spec_from_file_location(f"corpus_{name}", path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        if not hasattr(mod, "export"):
            continue
        print(f"[corpus] {name}", flush=True)
        try:
            ctx.manifest[name] = mod.export(ctx) or {}
        except Exception as exc:  # report and continue so one module cannot hide the others
            failed += 1
            print(f"[corpus] {name} FAILED: {type(exc).__name__}: {exc}", file=sys.stderr)
    import diagrams_as_code
    meta = {
        "python": platform.python_version(),
        "diagrams_as_code": getattr(diagrams_as_code, "__version__", "unknown"),
        "py_commit": _git_head(py_repo),
        "modules": ctx.manifest,
    }
    if args.only:
        old = ctx.out / "manifest.json"
        if old.exists():
            prev = json.loads(old.read_text())
            prev.get("modules", {}).update(meta["modules"])
            meta["modules"] = prev["modules"]
    ctx.write_json("manifest.json", meta)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
