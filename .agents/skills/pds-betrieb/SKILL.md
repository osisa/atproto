---
name: pds-betrieb
description: >
  Betrieb des eigenen PDS dieses Forks: neuen Stand bauen, auf Dev und
  Produktion ausrollen, Umstellung mit einer Datenkopie testen, Rückfall,
  Einladungscodes erstellen, Botschutz und Übersetzung. Verwenden, wenn es um
  Ausrollen, CI/CD, Einladungen, Bots oder deutsche Texte geht.
---

# PDS-Betrieb

Vorgabe ist [docs/osisa/spezifikation.adoc](../../../docs/osisa/spezifikation.adoc).
Kennungen wie S-2 beziehen sich darauf. Adressen und Zugänge stehen in der internen
Betriebsdokumentation, nie hier.

## Änderung umsetzen

1. Spezifikation anpassen und freigeben lassen (A-1).
2. Auf `osisa` umsetzen, betroffene Tests laufen lassen:
   `cd packages/pds && DEV_INFRA=off pnpm exec vitest run <Datei>`
3. Pushen. `.github/workflows/osisa-pds.yaml` testet und baut das Image.

## Ausrollen

1. **Dev:** Stack auf `ghcr.io/<Organisation>/atproto:pds-<Commit>` stellen, Abnahme
   nach Spezifikation.
2. **Umstellungstest (T-1)** auf dem Docker-Host mit einer Sicherung der Produktion:
   `deploy/pds/umstellung-testen.sh <Sicherung> <altes Image> <neues Image> <env-Datei>`.
   Die env-Datei enthält Geheimnisse und wird danach gelöscht.
3. **Freigabe** des Betreibers einholen (A-4).
4. **Produktion:** Dienst stoppen, Datenverzeichnis sichern (D-5), Stack auf dasselbe
   Image stellen, Abnahme nach Spezifikation.

Das Image läuft als Benutzer 1000. Ein Datenverzeichnis eines anderen Images, das als
root lief, braucht einmalig `chown -R 1000:1000`.

`PDS_JWT_SECRET` und `PDS_PLC_ROTATION_KEY_K256_PRIVATE_KEY_HEX` nie ändern (D-3).

## Abgleich mit Bluesky

Nach Spezifikation „Abgleich mit Bluesky“:

```bash
git fetch origin && git fetch https://github.com/bluesky-social/atproto.git main
git log --oneline origin/main..FETCH_HEAD          # was ist neu?
git push origin FETCH_HEAD:refs/heads/main         # nur vorspulen, nie --force
git checkout osisa && git merge FETCH_HEAD
pnpm install && pnpm --filter @atproto/oauth-provider-ui i18n:extract && pnpm build
```

Danach leere `msgstr` in `locales/de/messages.po` übersetzen und neue Mailtexte
prüfen (L-3), die Tests aus `.github/workflows/osisa-pds.yaml` laufen lassen, pushen.

## Einladungen

`deploy/pds/einladungen.sh https://pds.example.com 100` (R-2)

## Deutsche Texte

- Oberfläche: `packages/oauth/oauth-provider-ui/src/locales/de/messages.po`
- Mails: `packages/pds/src/mailer/` (Betreff in `index.ts`, Inhalt in `templates/`)
- Startseite: `packages/pds/src/basic-routes.ts`
