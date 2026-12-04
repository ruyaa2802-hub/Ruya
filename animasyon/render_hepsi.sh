#!/bin/bash
# Terlik Sınavı: tüm çekimleri sırayla render eder.
PY=${PY:-python}
cd "$(dirname "$0")"
for s in s1 s2 s3a s3b s3c s4 s5 s6 s7; do
  echo "== $s $(date +%T)"
  $PY terlik.py $s anim 540 32 2>&1 | grep -E "Saved|Error|BITTI" | tail -n 2
done
echo "TAMAM $(date +%T)"
