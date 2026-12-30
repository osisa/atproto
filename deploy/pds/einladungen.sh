#!/bin/sh
# Einladungscodes für einen PDS erstellen (Spezifikation R-2).
#
#   einladungen.sh <Adresse> <Anzahl Codes> [Konten pro Code, Standard 1]
#
# Fragt nach dem Admin-Passwort, ausser PDS_ADMIN_PASSWORD ist gesetzt.
# Gibt einen Code pro Zeile aus. Braucht curl.
set -eu

if [ $# -lt 2 ]; then
  sed -n '2,7p' "$0" >&2
  exit 2
fi
url=${1%/}
anzahl=$2
konten=${3:-1}

case $url in https://*) ;; *) echo 'Die Adresse muss mit https:// beginnen.' >&2; exit 2 ;; esac
case $anzahl$konten in *[!0-9]*) echo 'Anzahl und Konten müssen Zahlen sein.' >&2; exit 2 ;; esac

if [ -z "${PDS_ADMIN_PASSWORD:-}" ]; then
  printf 'Admin-Passwort für %s: ' "$url" >&2
  trap 'stty echo 2>/dev/null || true' EXIT
  stty -echo 2>/dev/null || true
  IFS= read -r PDS_ADMIN_PASSWORD
  stty echo 2>/dev/null || true
  echo >&2
fi

# Über stdin, damit das Passwort nicht in der Prozessliste erscheint
antwort=$(printf 'user = "admin:%s"\n' "$PDS_ADMIN_PASSWORD" |
  curl -sS -K - -X POST -H 'Content-Type: application/json' \
    -d "{\"codeCount\":$anzahl,\"useCount\":$konten}" \
    "$url/xrpc/com.atproto.server.createInviteCodes")

case $antwort in
  *'"codes"'*) ;;
  *) echo "Fehler: $antwort" >&2; exit 1 ;;
esac
printf '%s\n' "$antwort" | sed 's/.*"codes":\["//; s/"\].*//; s/","/\n/g'
