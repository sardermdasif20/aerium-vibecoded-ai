#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
PYTHON=${AERIUM_PYTHON:-python3}
"$PYTHON" -c 'import sys; assert (3,11)<=sys.version_info[:2]<=(3,13), "AERIUM supports Python 3.11–3.13"'
"$PYTHON" -m venv .venv
.venv/bin/python -m pip --disable-pip-version-check install --require-hashes -r requirements.lock
echo "Installed. Start the workspace with ./start.sh"
