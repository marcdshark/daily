#!/bin/sh
# earth.py with the venv; -I keeps the path clean, so the folder is added by hand
cd "$(dirname "$0")"
exec ../santa/venv/bin/python -I -c "import sys; sys.path.insert(0,'.'); import earth; earth.main(sys.argv[1:])" "$@"
