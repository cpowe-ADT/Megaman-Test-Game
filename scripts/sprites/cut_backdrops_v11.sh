#!/bin/sh
# v1.1 (V11-11): recut every parallax layer from the same Higgsfield sources with the longest repeat that still joins,
# dissolve the join, then grade. v1.0 took the shortest repeat (110 to 340 px), so a 448 px view showed the same
# tower three times and Weather's clouds jumped at the seam. Run from the repo root.
set -e
cd scripts/sprites
PY=../../.venv/bin/python
for b in relay pyro tide volt basalt ferro mire gale glacier omega; do
  $PY cut_background_layer.py --in ../../assets/backgrounds/source/$b/${b}_far_v1.png --out ../../assets/backgrounds/$b/${b}_far.png --factor 3 --min-period 1000 --min-overlap 180 --seam 150
  $PY cut_background_layer.py --in ../../assets/backgrounds/source/$b/${b}_mid_v1.png --out ../../assets/backgrounds/$b/${b}_mid.png --factor 4 --key --min-period 1000 --min-overlap 180 --seam 120
done
cd ../..
.venv/bin/python scripts/sprites/grade_v11.py
