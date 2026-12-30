#!/bin/sh
# Umstellungstest (Spezifikation D-1 bis D-3, T-1): prüft ein neues PDS-Image
# mit einer Kopie der Daten, ohne Netzwerk. Das Original wird nur gelesen.
#
#   umstellung-testen.sh <Datenverzeichnis> <altes Image> <neues Image> <env-Datei>
#
# <Datenverzeichnis>: konsistente Sicherung, nicht das Verzeichnis eines
#                     laufenden Dienstes.
# <env-Datei>:        PDS_*-Variablen der Produktion, eine pro Zeile. Enthält
#                     Geheimnisse: Rechte 600, danach löschen.
set -eu

[ $# -eq 4 ] || { sed -n '2,12p' "$0" >&2; exit 2; }
quelle=$1 alt=$2 neu=$3 env=$4
hier=$(cd "$(dirname "$0")" && pwd)
name=pds-umstellungstest-$$
arbeit=$(mktemp -d)
chmod 700 "$arbeit"
aufraeumen() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -rf "$arbeit"
}
trap aufraeumen EXIT
trap 'exit 1' INT TERM

cp -a "$quelle" "$arbeit/data"
mkdir "$arbeit/stand"
# Das neue Image läuft als Benutzer node (1000), das alte kann root sein
chown -R 1000:1000 "$arbeit/data" "$arbeit/stand"

schritt() { # <Image> <Schritt>
  docker run -d --name "$name" --network none --env-file "$env" \
    -e PDS_PORT=3000 -e PDS_DATA_DIRECTORY=/pds \
    -e PDS_BLOBSTORE_DISK_LOCATION=/pds/blocks \
    -e PDS_EMAIL_SMTP_URL= -e PDS_EMAIL_FROM_ADDRESS= -e PDS_CRAWLERS= \
    -v "$arbeit/data:/pds" -v "$arbeit/stand:/stand" "$1" >/dev/null
  if ! docker exec -i "$name" node --input-type=module - "$2" <"$hier/umstellung-testen.mjs"; then
    echo "--- Log des Containers" >&2
    docker logs --tail 15 "$name" 2>&1 | cut -c1-400 >&2
    exit 1
  fi
  docker stop -t 20 "$name" >/dev/null
  docker rm "$name" >/dev/null
  chown -R 1000:1000 "$arbeit/data" "$arbeit/stand"
}

echo "1. Alter Stand ($alt)"
schritt "$alt" vorher
echo "2. Neuer Stand ($neu)"
schritt "$neu" nachher
echo "3. Rückfall auf den alten Stand"
schritt "$alt" rueckfall
echo 'Umstellungstest bestanden.'
