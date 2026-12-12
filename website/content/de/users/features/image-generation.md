# Bildgenerierung

Qwen Code enthält ein integriertes `image_gen`-Tool, das einen Text-Prompt
mittels eines konfigurierten Bildmodells in ein PNG-Bild umwandelt. Fordern
Sie in einem Gespräch ein Bild an – z. B. „draw a poster for our release
party“ – ruft der Agent das Tool auf, speichert das Ergebnis im Workspace
und zeigt es Ihnen an. In der WebShell erscheinen generierte Bilder als
Artefakte im Artefakte-Panel.

Das Tool erfordert ein ausgewähltes Bildmodell; außerdem ist es in
`--bare`- oder `--safe-mode`-Sessions sowie bei konfigurierter
`tools.executionSandbox` nicht verfügbar.

## Einrichtung

### 1. Eine bildfähige Route konfigurieren

Die Bildgenerierung verwendet eine
[`modelProviders`](../configuration/model-providers.md)-Route mit dem Flag
`supportsImageGeneration: true` (oder dem älteren `imageOnly: true`). Die
Route muss eine explizite HTTPS-`baseUrl` ohne Credentials, Query-Parameter
oder Fragment sowie einen nicht-leeren `envKey` deklarieren; der API-Schlüssel
wird aus dieser Umgebungsvariable gelesen. DashScope-kompatible
Bild-Endpunkte und MiniMax (`api.minimax.io` / `api.minimaxi.com`) werden
unterstützt.

Das Tool hängt den Generierungspfad selbst an, daher ist als `baseUrl` der
API-Root anzugeben: für DashScope `https://dashscope.aliyuncs.com/api/v1` –
der Chat-Endpunkt `compatible-mode/v1` ist **keine** Bild-Base-URL und
schlägt mit HTTP 404 fehl. Für MiniMax verwenden Sie
`https://api.minimax.io/v1` (oder `https://api.minimaxi.com/v1`).

Der einfachste Weg in der WebShell ist **Settings → Models → + Add Model →
Custom Provider**, wobei **Model purpose** auf **Image generation** gesetzt
wird: Endpunkt und API-Schlüssel eingeben, dann die Modell-ID. Das Feld
„Model purpose“ existiert nur für das Custom-Provider-Preset; das
Alibaba/DashScope-Preset bietet es nicht, und das MiniMax-Preset liefert
bereits vorkonfigurierte Bild-Routen mit. Das Hinzufügen eines Bildmodells
ändert nichts am aktuellen Gesprächsmodell.

### 2. Das Bildmodell auswählen

Einer dieser Wege setzt
[`imageModel`](../configuration/settings.md#imagemodel):

- Die Zeile **Image Model** in den Settings öffnet einen Picker mit
  bildfähigen Routen (einschließlich der Option **Disabled**).
- `/model --image <model-id>` im Terminal.
- `imageModel` in `settings.json`.

Der Composer der WebShell unterstützt `/model --image` nicht; verwenden
Sie dort den Settings-Picker.

Eine Route kann beide Rollen übernehmen: mit `supportsImageGeneration: true`
und ohne `imageOnly` bleibt sie sowohl als Gesprächsmodell als auch als
Bildmodell wählbar. `imageOnly: true` reserviert die Route für die
Bildgenerierung und blendet sie in gewöhnlichen Modell-Selektoren aus.
Siehe
[Bildgenerierungs-Routen](../configuration/model-providers.md#image-generation-routes)
für die vollständige Konfigurationsstruktur.

## Ein Bild generieren

Fragen Sie in natürlicher Sprache; der Agent formuliert den Prompt und ruft
`image_gen` auf. Das Tool fragt standardmäßig nach Genehmigung, wie andere
Ausführungstools auch.

Sie können ein bestimmtes Seitenverhältnis anfordern – das Tool akzeptiert
eine optionale Größe im Format `width*height`, z. B. `1536*864`. Die
Gesamtpixelzahl muss zwischen `512*512` und `2048*2048` liegen.

Jedes generierte Bild wird:

- unter `.qwen/generated-images/<session>/<uuid>.png` im Workspace
  gespeichert;
- als Workspace-Artefakt („Generated image“) registriert, sichtbar im
  Artefakte-Panel der WebShell;
- an das Gesprächsmodell zurückgespielt, sofern dieses Bildeingaben
  akzeptiert, damit der Agent seine eigene Ausgabe prüfen und auf Anfrage
  iterieren kann.

## Fehlerbehebung

- **`image_gen` wird nicht angeboten / der Agent kann keine Bilder
  generieren** – `imageModel` muss auf genau eine bildfähige Route
  aufgelöst werden (eine `fastOnly`- oder `voiceOnly`-Route qualifiziert
  sich nicht) mit nicht-leerem `envKey` und einer reinen HTTPS-`baseUrl`
  – keine Credentials, kein Query, kein Fragment. Ein leerer oder nicht
  parsbarer Selektor, null oder mehrere passende Routen oder ein
  fehlendes bzw. ungültiges Feld führen dazu, dass das Tool nicht
  registriert wird – ohne Fehlermeldung. Eine Tool-übergreifende
  Deny-Regel (einschließlich `tools.disabled`) entfernt das Tool
  ebenfalls vor der Registrierung. War das Modell beim Sessionstart
  gültig und wird danach ungültig, schlägt der Tool-Aufruf stattdessen
  mit „Image generation is not configured with a valid endpoint“ fehl.
- **„Image generation requires the … environment variable“** – der
  `envKey` der Route ist in der Umgebung des Daemon (oder im
  `env`-Block von `settings.json`) nicht gesetzt.
- **„Image generation failed with HTTP 404“** – die `baseUrl` der Route
  ist nicht der vom Tool erwartete API-Root. Für DashScope verwenden
  Sie `https://dashscope.aliyuncs.com/api/v1`, nicht den Chat-Endpunkt
  `compatible-mode/v1`.
- **„Image generation returned an image URL that is not a safe public
  HTTPS URL“** – die Generierungsanfrage war erfolgreich, aber die vom
  Endpunkt zurückgegebene Download-URL wird abgelehnt: sie muss HTTPS
  verwenden, darf keine Credentials enthalten und muss auf eine
  öffentliche Adresse auflösen (localhost und private Netzwerk-Hosts
  werden abgelehnt). Diese Prüfung ist bedingungslos; selbst
  gehostete oder VPC-interne Gateways müssen eine öffentliche
  HTTPS-Bild-URL zurückgeben.
- **Das Modell fehlt im Picker** – die Route benötigt
  `supportsImageGeneration: true` (oder `imageOnly: true`);
  Bild-Eingabeunterstützung (`capabilities.vision`) allein qualifiziert
  eine Route nicht. Der Picker listet außerdem nur Routen in einem
  beschreibbaren Settings-Geltungsbereich auf (User oder Workspace,
  sofern vertrauenswürdig), deren Kombination aus Auth-Typ, ID und
  Base-URL eindeutig ist – eine System-scoped oder doppelte Route
  fehlt daher, auch wenn sie bildfähig ist. Im Terminal löst
  `/model --image <model-id>` eine eindeutige Route aus der Registry
  auf (einschließlich System-scoped Routen); eine doppelte ID wird
  auch dort abgelehnt – führen Sie `/model --image` ohne Argument aus
  und wählen Sie den genauen Endpunkt.

## Verwandt

- [Model Providers – Bildgenerierungs-Routen](../configuration/model-providers.md#image-generation-routes)
- [Settings-Referenz – imageModel](../configuration/settings.md#imagemodel)
- [Commands – /model](./commands.md)