# Voice Input

Qwen Code kann Sprache in Prompt-Text transkribieren. In der WebShell zeichnet ein Mikrofon-Button im Composer die Stimme auf, transkribiert sie mit einem ASR-Modell und fügt das Transkript in den Composer ein, damit es vor dem Absenden überprüft werden kann. Das interaktive Terminal bietet ebenfalls Diktat mit der `Space`-Taste (siehe [Keyboard shortcuts](../reference/keyboard-shortcuts.md)), mit einem Unterschied: Im Terminal-Tap-Modus wird der Prompt beim Stoppen der Aufnahme abgesendet (siehe [Dictate a prompt](#dictate-a-prompt)).

Voice Input ist Diktat, keine Konversation: Es erzeugt Text für den aktuellen Prompt. Für eine Echtzeit-Sprachkonversation mit dem Agent, siehe [Qwen Live](./qwen-live.md).

## Requirements

- Ein Daemon mit aktivierter WebShell (`qwen serve` ohne `--no-web`).
- Ein Transkriptionsmodell ausgewählt in [`voiceModel`](../configuration/settings.md#voicemodel).
  Unterstützte ASR-Modell-IDs, nach Transport:
  - `qwen3-asr-flash` (mit optionalen datierten Snapshots) — Batch-Transkription
    über einen OpenAI-kompatiblen Chat-Completions-Endpunkt wie DashScope.
  - `qwen3-asr-flash-realtime`, die `fun-asr-*realtime`-Familie und die
    `paraformer-realtime-*`-Familie (z. B. `fun-asr-realtime`,
    `paraformer-realtime-v2`) — Streaming-Transkription über einen
    DashScope-artigen WebSocket, abgeleitet von der `baseUrl` der Route
    (`/api-ws/v1/realtime` oder `/api-ws/v1/inference`). Der Endpunkt muss
    diese WebSocket-Pfade bereitstellen; ein generischer OpenAI-kompatibler
    HTTP-Gateway kann sie nicht bedienen. Audio wird mit 16 kHz aufgenommen,
    daher passen Modelle nur für 8 kHz (wie `fun-asr-flash-8k-realtime`)
    nicht zur Aufnahmerate.
- Voice-Diktat aktiviert mit `general.voice.enabled: true`.
- Ein [sicherer Kontext](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts):
  Öffne die WebShell über `localhost` / `127.0.0.1` oder über HTTPS. Browser
  blockieren den Mikrofonzugriff bei normalem HTTP über eine LAN-IP — siehe
  [HTTPS / TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- Mikrofonberechtigung für die Seite im Browser (und für den Browser in den
  Datenschutz-Einstellungen des Betriebssystems).

Die oben genannten Anforderungen an Daemon, sicheren Kontext und
Browser-Berechtigung gelten für die WebShell. Das interaktive Terminal führt
Diktat lokal ohne Daemon aus, benötigt aber dennoch ein ausgewähltes
Sprachmodell und `general.voice.enabled`.

## Setup

### 1. Sprachmodell hinzufügen und auswählen

Wenn noch keine sprachfähige Route vorhanden ist, füge eine hinzu über
**Settings → Models → + Add Model → Custom Provider**, wobei **Model purpose**
auf **Voice transcription** gesetzt wird (das Model-purpose-Feld existiert
nur für das Custom-Provider-Preset): Gib die OpenAI-kompatible Base-URL und
den API-Key des Providers ein, dann die ASR-Modell-ID. Dadurch wird eine
reine Sprach-Route registriert und das aktuelle Konversationsmodell
beibehalten; das Transkriptionsmodell wird dadurch **nicht** ausgewählt. Der
hier eingegebene API-Key wird im Klartext im `env`-Block der Einstellungen
gespeichert.

Wähle dann das Transkriptionsmodell über einen dieser Wege:

- Tippe `/model --voice` in den Composer, um den Sprachmodell-Picker zu
  öffnen, oder `/model --voice <model-id>`, um eines direkt zu setzen.
- Die Zeile **Voice Model** in den Einstellungen öffnet denselben Picker.
- Setze `voiceModel` in der `settings.json` (siehe die
  [Einstellungsreferenz](../configuration/settings.md#voicemodel)).

Für DashScope ist die `baseUrl` der Sprach-Route das OpenAI-kompatible Root
`https://dashscope.aliyuncs.com/compatible-mode/v1`: das Batch-Modell ruft
dort Chat Completions auf, und die Streaming-Modelle leiten ihr WebSocket vom
selben Host ab. Die API-Root für Bildgenerierung (`.../api/v1`, vermittelt
durch den [Image Generation](./image-generation.md)-Guide) ist **keine**
Sprach-Base-URL und unterbricht beide Transporte.

Die `baseUrl` der Route muss HTTPS sein. Loopback-Endpunkte
(`http://localhost`, `http://127.0.0.1`, `http://[::1]`) sind erlaubt, und
ein vertrauenswürdiger verwalteter HTTP- oder Private-Network-Endpunkt kann
ausgenommen werden, indem seine exakte vollständige URL in
`security.allowedInsecureVoiceBaseUrls` eingetragen wird (nur aus User-,
System- oder System-Defaults-Geltungsbereich beachtet; siehe die
[Einstellungsreferenz](../configuration/settings.md)). Metadaten-, Link-Local-
und Übergangsbereichsadressen sowie Hostnamen, die auf Loopback auflösen,
bleiben blockiert, auch wenn sie aufgelistet sind.

### 2. Diktat aktivieren

Setze `general.voice.enabled` auf `true` in der User- oder
Workspace-`settings.json`:

```json
{
  "general": {
    "voice": {
      "enabled": true,
      "mode": "hold"
    }
  }
}
```

Das [`/voice`](./commands.md)-Kommando des Terminals verwaltet dieselben
Einstellungen (`/voice hold`, `/voice tap`, `/voice off`, `/voice status`).

Sobald aktiviert, erscheint der Mikrofon-Button in der Composer-Toolbar. In
einem Multi-Workspace-Daemon löst jeder vertrauenswürdige Workspace sein
eigenes Sprachmodell und eigene Einstellungen auf; nicht vertrauenswürdige
sekundäre Workspaces bieten keine Voice-Eingabe.

## Dictate a prompt

- **Hold-Modus** (Standard): Halte den Mikrofon-Button gedrückt, sprich,
  und lass los, um zu stoppen.
- **Tap-Modus** (`general.voice.mode: "tap"`): Einmal klicken, um die
  Aufnahme zu starten, erneut klicken, um zu stoppen.

Während der Aufnahme zeigt der Button eine Live-Wellenform und die
verstrichene Zeit; bei einem Streaming-ASR-Modell erscheint außerdem der
vorläufige Transkript-Text daneben. Beim Stoppen wird das finale Transkript
in den Composer eingefügt — bei Bedarf bearbeiten, dann wie gewohnt absenden.
Wenn nichts erkannt wurde, bietet ein Hinweis „No speech detected" eine
Wiederholung an; Transport- und Berechtigungsfehler werden inline mit einer
Wiederholen-Aktion angezeigt.

Im interaktiven Terminal fügt der Hold-Modus ebenfalls das Transkript ein,
ohne es abzusenden. Der Tap-Modus verhält sich anders: Er stoppt und
**sendet** den Prompt ab — beim zweiten `Space`-Druck oder automatisch nach
anhaltender Stille, wenn das Audio-Backend Stille-Erkennung unterstützt (der
native Recorder und SoX können das; der `arecord`-Fallback nicht, sodass dort
der Tap-Modus aufnimmt, bis erneut `Space` gedrückt wird) — sodass
Tool-Ausführung und Berechtigungsabfragen sofort starten können.

## Tuning transcription

Alle Einstellungen befinden sich unter `general.voice` (siehe die
[Einstellungsreferenz](../configuration/settings.md) für Standardwerte):

| Setting                          | Effekt                                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `general.voice.mode`             | `"hold"` (Halten zum Sprechen) oder `"tap"` (Tippen zum Starten, erneut Tippen zum Stoppen).                                                                                  |
| `general.voice.language`         | Bevorzugte gesprochene Sprache, z. B. `"english"` oder `"chinese"`. Leer = automatische Erkennung.                                                                            |
| `general.voice.keytermsFile`     | Pfad zu einer Keyterms-Datei (ein Begriff pro Zeile, `#`-Kommentare), die Domain-Begriffe zur Erkennungs-Bias-Liste hinzufügt. Nur User-/System-Geltungsbereich; Inhalt wird an den ASR-Provider gesendet. |
| `general.voice.refineTranscript` | Das Transkript vor dem Einfügen mit dem schnellen Modell bereinigen (Standard: ein). Nur interaktives Terminal; die WebShell fügt das ASR-Transkript unverändert ein.           |

Bei jeder `qwen3-asr-*`-Diktierung wird ein eingebautes Entwickler-Vokabular
(Begriffe wie `Qwen`, `MCP`, `grep`, `TypeScript`) an den ASR-Provider
gesendet, um die Erkennung zu biasen; die eigene Keyterms-Datei fügt Begriffe
obenauf hinzu. Die Datei ist standardmäßig `.qwen/voice-keyterms.txt`, wenn
vorhanden, wird nur in vertrauenswürdigen Workspaces gelesen und gilt nur für
Qwen-ASR-Modelle. Die `keytermsFile`-Einstellung wird nur aus User-/System-
Einstellungen beachtet (ein Workspace-Wert wird ignoriert), und der Inhalt der
Datei wird zusammen mit der eingebauten Liste an den Provider gesendet.

Im interaktiven Terminal entfernt die Transkript-Verfeinerung Füllwörter und
korrigiert Erkennungsfehler, während die Bedeutung erhalten bleibt. Bei einem
Fehler wird auf das rohe Transkript zurückgefallen, und die Verfeinerung wird
übersprungen, wenn kein schnelles Modell konfiguriert ist. Die WebShell
verfeinert Transkripte nicht.

## Troubleshooting

- **Kein Mikrofon-Button** — `general.voice.enabled` ist ausgeschaltet, oder
  der Daemon bewirbt die Voice-Funktion nicht (z. B. wenn die ACP-HTTP-Oberfläche
  mit `QWEN_SERVE_ACP_HTTP=0` deaktiviert ist).
- **"Microphone needs a secure context"** — Öffne die WebShell über
  `localhost`/`127.0.0.1` oder konfiguriere [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- **"Microphone blocked"** — Erlaube das Mikrofon für die Seite
  (Kamera-/Schloss-Symbol in der Adressleiste) und für den Browser in den
  Datenschutz-Einstellungen des Betriebssystems.
- **"No voice model is configured for this workspace"** — Wähle ein Modell
  mit `/model --voice` oder den Einstellungen-Picker.
- **"must use an https baseUrl" / "must not use a private-network baseUrl"** —
  Der Endpunkt der Sprach-Route ist unverschlüsseltes HTTP oder in einem
  privaten Netzwerk. Verwende HTTPS oder eine Loopback-Adresse, oder füge die
  exakte vollständige URL des Endpunkts zu
  `security.allowedInsecureVoiceBaseUrls` hinzu (nur User-, System- oder
  System-Defaults-Geltungsbereich). Metadaten-, Link-Local- und
  Übergangsbereichsadressen sowie Hostnamen, die auf Loopback auflösen,
  bleiben blockiert, auch wenn sie aufgelistet sind.
- **"Streaming voice transcription requires native audio capture"
  (Terminal)** — Die Streaming-ASR-Modelle benötigen den nativen Recorder.
  Installiere/Rebuilde `@qwen-code/audio-capture`, oder wechsle `voiceModel`
  zu `qwen3-asr-flash` für Batch-Transkription.
- **Remote Deployments** — Das Sprach-WebSocket benötigt in manchen
  Proxy-Setups einen expliziten `--allow-origin`-Eintrag; siehe
  [Daemon mode](../qwen-serve.md).

## Related

- [Qwen Live](./qwen-live.md) — Echtzeit-Sprachkonversationen.
- [Model Providers](../configuration/model-providers.md) — Provider-Routen
  und Anmeldedaten.
- [Einstellungsreferenz](../configuration/settings.md) — `voiceModel` und
  `general.voice.*`.