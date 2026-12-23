#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
for e in chromium firefox webkit; do ./run.sh "$e" > "$e.log" 2>&1; done
