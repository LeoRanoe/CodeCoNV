#!/usr/bin/env bash
# Rapportsjablonen v1.2 A1 (LibreOffice): opens every generated .docx in LibreOffice Writer itself (soffice headless in the
# report converter container) and saves it as .odt; a file Writer cannot open gives no output. Writes libreoffice-check.json.
#   bash scripts/report-v12-libreoffice-check.sh <folder with .docx> [container]
set -euo pipefail
export MSYS_NO_PATHCONV=1  # Git Bash on Windows must not rewrite the container paths
folder="$1"
container="${2:-codeco-rapport-converter-gadugi}"
work="/tmp/lo-check-$$"
docker exec "$container" mkdir -p "$work/in" "$work/out"
for file in "$folder"/*.docx; do docker cp "$file" "$container:$work/in/"; done
version=$(docker exec "$container" soffice --version | head -1)
docker exec "$container" sh -c "cd $work/in && soffice --headless --norestore --convert-to odt --outdir $work/out *.docx > $work/log.txt 2>&1 || true"
{
  echo "{ \"libreoffice\": \"$version\", \"results\": ["
  first=1
  for file in "$folder"/*.docx; do
    name=$(basename "$file" .docx)
    if docker exec "$container" test -s "$work/out/$name.odt"; then ok=true; else ok=false; fi
    [ $first -eq 1 ] || echo ","
    first=0
    printf '  { "file": "%s.docx", "opened_and_saved_by_writer": %s }' "$name" "$ok"
  done
  echo; echo "] }"
} > "$folder/libreoffice-check.json"
docker exec "$container" rm -rf "$work"
grep -c '"opened_and_saved_by_writer": true' "$folder/libreoffice-check.json"
