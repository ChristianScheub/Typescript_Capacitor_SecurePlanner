# Secure Planner Trial veröffentlichen

Die Trial (`de.scheub.trialSecurePlaner`) wird aus demselben Code wie die Bezahl-App gebaut (`VITE_TRIAL=true`).
Sie hat einen eigenen Upload-Schlüssel. Sein SHA-1 beginnt mit `0B:C4:C4:BD`.

## 1. Secrets eintragen

Seite: https://github.com/ChristianScheub/Typescript_Capacitor_SecurePlanner/settings/secrets/actions
(„New repository secret“)

| Name | Wert |
| --- | --- |
| `TRIAL_KEYSTORE_BASE64` | die Keystore-Datei der Trial, Base64-kodiert (Befehl unten) |
| `TRIAL_KEYSTORE_PASSWORD` | Passwort der Keystore-Datei |
| `TRIAL_KEY_ALIAS` | Alias des Schlüssels in der Datei |
| `TRIAL_KEY_PASSWORD` | Passwort des Schlüssels (oft dasselbe wie das der Datei) |

Base64-Wert in die Zwischenablage (macOS), Pfad anpassen:

```bash
base64 -i /pfad/zum/trial-keystore.jks | pbcopy
```

`PLAY_SERVICE_ACCOUNT_JSON` ist schon eingetragen (Bezahl-App). In der Play Console unter „Nutzer und
Berechtigungen“ braucht dieses Dienstkonto auch für die Trial-App das Recht, Releases zu erstellen.

## 2. Probelauf (lädt nichts hoch)

https://github.com/ChristianScheub/Typescript_Capacitor_SecurePlanner/actions/workflows/release-android-trial.yml
→ „Run workflow“ → Haken bei `dry_run` → „Run workflow“.

Er prüft die Secrets und den Schlüssel, baut, signiert und lädt nichts hoch. Fehlt ein Secret oder ist es der
falsche Schlüssel, steht das als Meldung oben im Lauf. **Bestanden ist der Probelauf erst ohne Warnung**: Fehlt
ein Secret, bleibt er grün, prüft und signiert aber nichts. Ob das Dienstkonto das Recht hat, zeigt erst der
echte Lauf.

## 3. Release setzen (nur als Markierung)

Die Version kommt aus `package.json`, die Pipeline braucht kein Release. Wer eines anlegen will:
Tag `trial-v1.8.1` auf `main`, ohne den Haken „Set as the latest release“ (sonst verdrängt es das Release
der Bezahl-App).

**Kein Tag, der mit `v` beginnt:** Das startet die Workflows der Bezahl-App, der GitHub-APK und von iOS.

## 4. Pipeline starten

Vorher in der Play Console bei der Trial unter „Veröffentlichungsübersicht“ nachsehen, ob dort andere
Änderungen offen sind: Der Upload kann sie mit zur Prüfung einreichen.

Dieselbe Seite wie beim Probelauf → „Run workflow“, `dry_run` **nicht** angehakt. Der Lauf lädt in den Track
`internal` (interner Test).

## 5. Danach, in der Play Console

Interne Testversion auf einem Gerät über die alte Trial installieren und prüfen (Listen öffnen, Fingerabdruck,
Export). Erst dann selbst in die Produktion befördern.

## Falls etwas klemmt

- **„versionCode has already been used“:** im Feld `version_code` eine höhere Zahl eintragen (z. B. `10802`). Die Zahl ist dann für die Trial
  verbraucht; `10802` wäre auch der Code von Version 1.8.2, die bräuchte dann wieder eine höhere von Hand.
- **„Changes cannot be sent for review automatically“:** im Upload-Schritt `changesNotSentForReview: true` ergänzen.
- **Nur der Upload scheitert:** Das signierte Bundle hängt 7 Tage am Lauf („Artifacts“) als ZIP; entpacken und die
  `.aab` von Hand hochladen.
