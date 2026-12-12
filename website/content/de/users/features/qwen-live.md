# Qwen Live (Echtzeit-Sprache)

Qwen Live ist eine experimentelle Echtzeit-Sprachkonversation in der WebShell. Du
sprichst, und ein Realtime-Modell (Sprache-zu-Sprache) wie
`qwen3.5-omni-plus-realtime` antwortet laut — kein Push-to-Talk, kein Tippen.
Wenn eine Anfrage Tools oder tiefere Arbeit erfordert, übergibt das Realtime-Modell
die Aufgabe an den Qwen-Code-Agenten, und der Fortschritt des Agenten wird in den
weiterhin aktiven Call zurückgestreamt. Du kannst weitersprechen, um die Arbeit zu
steuern oder zu unterbrechen.

Qwen Live ist keine Diktierfunktion: Das Realtime-Modell führt die Konversation und
entscheidet, wann Backend-Ausführung sinnvoll ist. Für Sprache-zu-Text-Prompt-Eingabe
siehe [Voice Input](./voice-input.md).

## Voraussetzungen

- Ein Daemon mit aktivierter WebShell (`qwen serve` ohne `--no-web`) und
  aktivierter ACP-HTTP-Oberfläche (standardmäßig an; `QWEN_SERVE_ACP_HTTP=0` oder das
  `hosted-harness`-Profil deaktiviert sie).
- Öffne die WebShell über `https` oder `localhost` — der Browser-Tab ist
  Mikrofon und Lautsprecher, und Browser erteilen Mikrofonzugriff nur in einem
  [sicheren Kontext](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts).
  Für LAN- oder Remote-Zugriff konfiguriere
  [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- Ein DashScope-Realtime-API-Key oder eine konfigurierte
  [`realtimeOnly`-Modell-Route](../configuration/model-providers.md#live-voice-routen),
  deren `envKey` den Key bereitstellt.
- Ein vertrauenswürdiger primärer Workspace.

Der Browser-Endpunkt funktioniert auf jeder Plattform. Die native macOS
[Qwen Live Host](#native-macos-host-optional)-App ist ein optionales Extra.

## Einrichtung

Öffne den Abschnitt **Live** in der WebShell-Seitenleiste. Dessen Einstellungsseite zeigt
die **Qwen Live**-Karte (als Experimental gekennzeichnet):

1. **Enable Qwen Live** aktivieren.
2. **Realtime endpoint** — die OpenAI-kompatible Basis-URL der Region deines Keys oder
   der dedizierten Domain, zum Beispiel
   `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. Leer gelassen verwendet Live
   Peking (`https://dashscope.aliyuncs.com/compatible-mode/v1`); ein Key
   aus einer anderen Region wird mit `401` abgelehnt. Wenn eine `realtimeOnly`-Route
   als Realtime-Modell ausgewählt ist, folgt dieses Feld stattdessen der `baseUrl` der Route.
3. **DashScope Realtime API key** — füge einen Key ein, oder überspringe dieses Feld, indem
   du eine konfigurierte `realtimeOnly`-Route als **Realtime model** in
   Schritt 4 auswählst; die Route liefert dann sowohl den Endpunkt (abgeleitet von ihrer
   `baseUrl`) als auch den Key (gelesen aus ihrem `envKey`), und diese Zeile zeigt an,
   dass der Key vom ausgewählten Modell stammt. Ein hier eingefügter Key wird im Klartext
   in deiner Benutzer-Einstellungsdatei gespeichert. Um ihn aus den Einstellungen herauszuhalten,
   exportiere die Variable in der Umgebung des Daemons und wähle eine `realtimeOnly`-Route,
   deren `envKey` sie als Realtime-Modell benennt: die Route liest zuerst die Daemon-Umgebung
   und fällt dann auf den Klartext-`env`-Block von `settings.json` zurück, sodass ein Key,
   der in diesem Block verbleibt, weiterhin in den Einstellungen gespeichert wird.
4. **Realtime model** — wähle eine deiner konfigurierten `realtimeOnly`-Routen oder
   wähle **Other model id…**, um eine beliebige Realtime-Modell-ID einzugeben. Der Standard ist
   `qwen3.5-omni-plus-realtime`.
5. **Voice** — der Name der Ausgabe-Stimme des ausgewählten Modells (Standard `Tina`).
   Sie wird beim Provider geprüft, während Live aktiviert ist.
6. **Save**. Modell- und Stimmänderungen gelten für den nächsten Call.

Routenbasierte Konfiguration wird nur in Einstellungen auf Benutzer- oder Systemebene deklariert —
die `.qwen/settings.json` eines Projekts kann keine Live-Route hinzufügen oder umleiten. Siehe
[Live Voice routes](../configuration/model-providers.md#live-voice-routen) für
die `modelProviders`-Struktur und die `experimental.liveVoice.*`-Keys.

## Einen Call starten

Klicke auf den Live-Button in der Composer-Toolbar und wähle **Talk in this
browser**, dann erlaube den Mikrofonzugriff. Das Call-Panel zeigt:

- den Verbindungsstatus — _Listening_, _Thinking_, _Speaking_;
- ein Mikrofon-Aussteuerungsmesser und Stummschaltregler für Mikrofon und Lautsprecher;
- einen **Captions**-Toggle für den Konversationstext.

Kopfhörer liefern das beste Ergebnis: Sie halten die Antwort vom Mikrofon fern.

### Bildschirm teilen

Verwende **Share screen** im Call-Panel, um einen Bildschirm oder ein Fenster an das
Modell zu streamen, und stelle dann Fragen dazu, was es zeigt. Qwen kann während eines Calls
auch darum bitten, deinen Bildschirm zu sehen („Qwen asked to see your screen“) — teile einen,
damit es nachsehen kann. Halte die Seite und den Call offen, während die Bildschirmfreigabe aktiv ist.

### Aufgabenübergabe

In sich geschlossene Fragen werden direkt vom Realtime-Modell beantwortet. Wenn du
etwas verlangst, das Ausführung erfordert — Dateien lesen, Befehle ausführen,
Code bearbeiten — übergibt Live die Aufgabe als normalen Turn in einer
persistenten Live-Session an den Agenten, mit der üblichen Tool-Oberfläche und Genehmigungsaufforderungen.
Beantworte Genehmigungsaufforderungen in der WebShell wie gewohnt; die Sprachkonversation
bleibt aktiv, während der Agent arbeitet, und neue Sprache steuert oder unterbricht
denselben Turn.

### Immer nur ein Mikrofon

Nur ein Endpunkt hält einen Live-Call. Wenn ein anderer WebShell-Tab bereits
verbunden ist, bietet das Panel **Take over in this tab** an. Ein nativer Host
hat immer Vorrang vor einem Browser-Tab, und ein Browser-Tab kann niemals einen nativen Host verdrängen.

## Nativer macOS Host (optional) [#native-macos-host-optional]

Standardmäßig läuft Live vollständig im Browser. Unter macOS kannst du die native
**Qwen Live Host**-App aktivieren, die ein systemweites globales Tastenkürzel
(Standard `Command+E`) und Appshot-Bildschirmaufnahme hinzufügt:

1. Starte den Daemon mit `QWEN_SERVE_LIVE_NATIVE_HOST=1`.
2. Aktiviere Qwen Live im Abschnitt Live; die Karte lädt die
   signierte Host-App herunter, verifiziert und installiert sie.
3. Erteile die macOS-Berechtigungen, die sie anfordert: Mikrofon, Bedienungshilfen und
   Bildschirmaufnahme. Live bleibt nicht verfügbar, bis jede Berechtigung erteilt ist.

Ohne die Umgebungsvariable kann eine bereits installierte Host-App keine
Verbindung herstellen. Siehe [Qwen Live (experimental)](../qwen-serve.md#qwen-live-experimentell)
im Daemon-Leitfaden für die Bereitstellungsdetails.

## Fehlerbehebung

- **`401` beim Start** — der API-Key gehört zu einer anderen Region als der
  Endpunkt; setze den Endpunkt auf die Region deines Keys oder die dedizierte Domain.
- **„Live Voice is turned off, or this workspace is not trusted“** — aktiviere
  Qwen Live im Abschnitt Live und verwende einen vertrauenswürdigen primären Workspace.
- **Microphone could not be opened** — überprüfe die Website-Berechtigung und die
  Mikrofon-Berechtigung des Betriebssystems für deinen Browser; verwende `https` oder `localhost`.
- **Kein Live-Button** — der Daemon muss die WebShell bereitstellen (kein `--no-web`)
  mit aktivierter ACP-HTTP-Oberfläche (`QWEN_SERVE_ACP_HTTP=0` und das
  `hosted-harness`-Profil deaktivieren sie), und Live-Unterstützung bewerben; ältere
  Daemons haben möglicherweise keinen Browser-Endpunkt.

## Verwandt

- [Voice Input](./voice-input.md) — Sprache-zu-Text-Diktierfunktion.
- [Model Providers — Live Voice routes](../configuration/model-providers.md#live-voice-routen)
- [Daemon mode — Qwen Live](../qwen-serve.md#qwen-live-experimentell)
