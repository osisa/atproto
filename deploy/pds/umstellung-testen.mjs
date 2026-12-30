// Läuft im PDS-Container, aufgerufen von umstellung-testen.sh.
/* global Buffer, URL, console, fetch, process, setTimeout */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const schritt = process.argv[2]
const basis = 'http://127.0.0.1:3000'
const text = 'Umstellungstest'
const sha = (x) => createHash('sha256').update(x).digest('hex')

const pruefe = (ok, was) => {
  console.log(`   ${ok ? 'ok    ' : 'FEHLER'} ${was}`)
  if (!ok) process.exitCode = 1
}

async function xrpc(nsid, { body, token, admin, params } = {}) {
  const url = new URL(`/xrpc/${nsid}`, basis)
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v)
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (token) headers.authorization = `Bearer ${token}`
  if (admin) {
    const login = `admin:${process.env.PDS_ADMIN_PASSWORD}`
    headers.authorization = `Basic ${Buffer.from(login).toString('base64')}`
  }
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

async function warten() {
  for (let i = 0; i < 60; i++) {
    const res = await xrpc('_health').catch(() => null)
    if (res?.ok) return res.data.version
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error('Der PDS startet nicht')
}

/** Alle Werte, die eine Umstellung nicht verändern darf (D-2) */
function erfassen() {
  const db = new DatabaseSync('/pds/account.sqlite', { readOnly: true })
  const alle = (sql) => db.prepare(sql).all()
  const stand = {
    konten: alle(
      'select did, handle, createdAt, takedownRef from actor order by did',
    ),
    zugaenge: alle(
      'select did, email, passwordScrypt from account order by did',
    ),
    repos: alle('select did, cid, rev from repo_root order by did'),
    einladungen: alle(
      'select code, availableUses, disabled from invite_code order by code',
    ),
  }
  db.close()
  stand.schluessel = readdirSync('/pds/actors', { recursive: true })
    .filter((p) => /(^|\/)did:[^/]+\/key$/.test(p))
    .sort()
    .map((p) => [p, sha(readFileSync(`/pds/actors/${p}`))])
  return stand
}

const datei = '/stand/stand.json'
const version = await warten()
console.log(`   Version ${version}`)

if (schritt === 'vorher') {
  const stand = erfassen()
  const konto = stand.konten.find((k) => !k.takedownRef)
  const passwort = sha(String(Math.random())).slice(0, 24)
  const gesetzt = await xrpc('com.atproto.admin.updateAccountPassword', {
    admin: true,
    body: { did: konto.did, password: passwort },
  })
  pruefe(
    gesetzt.ok,
    'Admin-Zugang funktioniert (Passwort eines Testkontos in der Kopie gesetzt)',
  )
  const sitzung = await xrpc('com.atproto.server.createSession', {
    body: { identifier: konto.did, password: passwort },
  })
  pruefe(sitzung.ok, 'Anmeldung erstellt')
  const { accessJwt, refreshJwt } = sitzung.data
  writeFileSync(
    datei,
    JSON.stringify({
      did: konto.did,
      passwort,
      accessJwt,
      refreshJwt,
      stand: erfassen(),
    }),
  )
  console.log(
    `   erfasst: ${stand.konten.length} Konten, ${stand.schluessel.length} Schlüssel, ` +
      `${stand.repos.length} Repositories, ${stand.einladungen.length} Einladungen`,
  )
} else {
  const v = JSON.parse(readFileSync(datei, 'utf8'))
  const jetzt = erfassen()
  for (const [was, name] of [
    ['konten', 'Konten und Handles'],
    ['zugaenge', 'Mailadressen und Passwörter'],
    ['schluessel', 'Signaturschlüssel'],
    ['repos', 'Repositories (CID und Revision)'],
    ['einladungen', 'Einladungen'],
  ]) {
    const gleich = JSON.stringify(jetzt[was]) === JSON.stringify(v.stand[was])
    pruefe(gleich, `${name} unverändert (${jetzt[was].length})`)
  }

  const alteSitzung = await xrpc('com.atproto.server.getSession', {
    token: v.accessJwt,
  })
  pruefe(
    alteSitzung.ok && alteSitzung.data.did === v.did,
    'bestehende Anmeldung weiterhin gültig',
  )
  const neueSitzung = await xrpc('com.atproto.server.createSession', {
    body: { identifier: v.did, password: v.passwort },
  })
  pruefe(neueSitzung.ok, 'Anmeldung mit Passwort')

  const liste = () =>
    xrpc('com.atproto.repo.listRecords', {
      params: { repo: v.did, collection: 'app.bsky.feed.post' },
    })
  if (schritt === 'nachher') {
    const beitrag = await xrpc('com.atproto.repo.createRecord', {
      token: neueSitzung.data.accessJwt,
      body: {
        repo: v.did,
        collection: 'app.bsky.feed.post',
        record: {
          $type: 'app.bsky.feed.post',
          text,
          createdAt: new Date().toISOString(),
        },
      },
    })
    pruefe(beitrag.ok, 'neuer Beitrag gespeichert')
    // Der Beitrag ändert das Repository des Testkontos gewollt
    v.stand.repos = erfassen().repos
    writeFileSync(datei, JSON.stringify(v))
  } else {
    const { data } = await liste()
    pruefe(
      data.records?.some((r) => r.value.text === text),
      'Beitrag aus dem neuen Stand lesbar',
    )
  }
}
