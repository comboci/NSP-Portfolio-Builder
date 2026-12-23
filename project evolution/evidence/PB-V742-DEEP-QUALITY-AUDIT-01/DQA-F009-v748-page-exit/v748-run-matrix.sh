#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
for n in 1 2 3; do PB_SEQ="$n" PB_MOTION=reduce PB_DECISION=save ./run-fast.sh webkit fa > "webkit-fa-fast-$n.log" 2>&1; done
for engine in webkit firefox chromium; do
 for lang in en fa; do
  PB_SEQ=normal PB_MOTION=no-preference PB_DECISION=save ./run-fast.sh "$engine" "$lang" > "$engine-$lang-normal.log" 2>&1
 done
done
for engine in webkit firefox chromium; do
 for decision in cancel discard; do
  PB_SEQ="$decision" PB_MOTION=no-preference PB_DECISION="$decision" ./run-fast.sh "$engine" fa > "$engine-fa-$decision.log" 2>&1
 done
done
