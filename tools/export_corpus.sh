#!/usr/bin/env bash
# Regenerate the conformance corpus from the Python reference implementation.
#
#   DAC_PY_REPO=/path/to/diagrams-as-code tools/export_corpus.sh [--only NAME ...]
#
# DAC_PY_REPO defaults to ../diagrams-as-code beside this repository. The
# Python version is pinned so float behaviour (sum(), repr) is reproducible.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
py_repo="${DAC_PY_REPO:-$here/../diagrams-as-code}"
py_version="${DAC_PY_VERSION:-3.13}"
if [ ! -f "$py_repo/pyproject.toml" ]; then
  echo "error: DAC_PY_REPO=$py_repo is not the Python diagrams-as-code checkout" >&2
  exit 2
fi
exec uv run --project "$py_repo" --python "$py_version" \
  python "$here/tools/export_corpus.py" --py-repo "$py_repo" --out "$here/conformance" "$@"
