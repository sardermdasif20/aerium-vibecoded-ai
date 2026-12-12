#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
[ -x .venv/bin/python ] || sh ./install.sh
exec .venv/bin/python run.py
