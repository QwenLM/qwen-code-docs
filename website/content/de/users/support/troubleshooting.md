# Fehlerbehebung

Dieser Leitfaden bietet Lösungen für häufige Probleme und Tipps zur Fehlerbehebung, einschließlich der folgenden Themen:

- Authentifizierungs- oder Anmeldefehler
- Häufig gestellte Fragen (FAQs)
- Tipps zum Debugging
- Bestehende GitHub Issues, die deinem Problem ähneln, oder Erstellen neuer Issues

## Authentifizierungs- oder Anmeldefehler

- **Fehler: `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE` oder `unable to get local issuer certificate`**
  - **Ursache:** Möglicherweise befindest du dich in einem Unternehmensnetzwerk mit einer Firewall, die SSL/TLS-Datenverkehr abfängt und untersucht. Dies erfordert oft, dass ein benutzerdefiniertes Root-CA-Zertifikat von Node.js als vertrauenswürdig eingestuft wird.
  - **Lösung:** Setze die Umgebungsvariable `NODE_EXTRA_CA_CERTS` auf den absoluten Pfad deiner Root-CA-Zertifikatsdatei des Unternehmens.
    - Beispiel: `export NODE_EXTRA_CA_CERTS=/path/to/your/corporate-ca.crt`

- **Fehler: `Connection error. (cause: fetch failed)` bei einem Endpunkt mit selbstsigniertem Zertifikat**
  - **Ursache:** Du verbindest Qwen Code mit einem selbst gehosteten Server (z. B. einem lokalen Modell hinter `https://`), dessen TLS-Zertifikat selbstsigniert ist, weshalb Node.js es ablehnt.
  - **Lösung:** Es wird empfohlen, dem Zertifikat über `NODE_EXTRA_CA_CERTS` (siehe oben) zu vertrauen. Wenn dies in einem vertrauenswürdigen Labor-/privaten Netzwerk nicht praktikabel ist, überspringe die Verifizierung mit dem `--insecure`-Flag (oder `QWEN_TLS_INSECURE=1`):
    - Beispiel: `qwen --insecure --openaiBaseUrl https://192.168.1.10:8080 ...`
    - **Warnung:** Das Deaktivieren der Verifizierung entfernt den Schutz vor Man-in-the-Middle-Angriffen. Verwende dies nur für Endpunkte, denen du vollständig vertraust.

- **Fehler: `Device authorization flow failed: fetch failed`**
  - **Ursache:** Node.js konnte die Qwen OAuth-Endpunkte nicht erreichen (oft ein Proxy- oder SSL/TLS-Vertrauensproblem). Wenn verfügbar, gibt Qwen Code auch die zugrunde liegende Fehlerursache aus (z. B.: `UNABLE_TO_VERIFY_LEAF_SIGNATURE`). Hinweis: Dieser Fehler ist spezifisch für den Legacy-Qwen-OAuth-Flow.
  - **Lösung:**
    - Wenn du noch Qwen OAuth verwendest, wechsle über `/auth` zu API Key oder Coding Plan.
    - Wenn du dich hinter einem Proxy befindest, konfiguriere ihn über `qwen --proxy <url>` (oder die `proxy`-Einstellung in `settings.json`).
    - Wenn dein Netzwerk eine Corporate-TLS-Inspection-CA verwendet, setze `NODE_EXTRA_CA_CERTS` wie oben beschrieben.

- **Problem: UI kann nach Authentifizierungsfehler nicht angezeigt werden**
  - **Ursache:** Wenn die Authentifizierung nach der Auswahl eines Authentifizierungstyps fehlschlägt, wird die Einstellung `security.auth.selectedType` möglicherweise in `settings.json` gespeichert. Beim Neustart bleibt die CLI möglicherweise hängen, wenn sie versucht, sich mit dem fehlgeschlagenen Authentifizierungstyp zu authentifizieren, und kann die UI nicht anzeigen.
  - **Lösung:** Lösche den Konfigurationseintrag `security.auth.selectedType` in deiner `settings.json`-Datei:
    - Öffne `~/.qwen/settings.json` (oder `./.qwen/settings.json` für projektspezifische Einstellungen)
    - Entferne das Feld `security.auth.selectedType`
    - Starte die CLI neu, damit sie erneut nach der Authentifizierung fragt

## Häufig gestellte Fragen (FAQs)

- **F: Wie aktualisiere ich Qwen Code auf die neueste Version?**
  - A: Wenn du Qwen Code mit dem Standalone-Installer installiert hast, führe den Standalone-Installationsbefehl erneut aus. Wenn du es global über `npm` installiert hast, aktualisiere es mit dem Befehl `npm install -g @qwen-code/qwen-code@latest`. Wenn du es aus dem Quellcode kompiliert hast, hole die neuesten Änderungen aus dem Repository und baue es dann mit dem Befehl `npm run build` neu.

- **F: Wo werden die Konfigurations- oder Einstellungsdateien von Qwen Code gespeichert?**
  - A: Die Qwen Code-Konfiguration wird in zwei `settings.json`-Dateien gespeichert:
    1. In deinem Home-Verzeichnis: `~/.qwen/settings.json`.
    2. Im Stammverzeichnis deines Projekts: `./.qwen/settings.json`.

    Weitere Details findest du in der [Qwen Code-Konfiguration](../configuration/settings).

- **F: Warum werden in der Stats-Ausgabe keine Cached-Token-Counts angezeigt?**
  - A: Informationen zu zwischengespeicherten Tokens werden nur angezeigt, wenn auch tatsächlich zwischengespeicherte Tokens verwendet werden. Diese Funktion ist für API-Key-Nutzer verfügbar (z. B. Alibaba Cloud Model Studio API key oder Google Cloud Vertex AI). Du kannst dir deine gesamte Token-Nutzung weiterhin mit dem Befehl `/stats` anzeigen lassen.

- **F: Eine Anpassung (Extension, Hook, Skill, MCP-Server oder Subagent) scheint Qwen Code zu beeinträchtigen. Wie kann ich die Ursache isolieren?**
  - A: Starte Qwen Code mit dem `--safe-mode`-Flag, um alle Anpassungen für die Sitzung zu deaktivieren – Kontextdateien, Hooks, Extensions, Skills, MCP-Server, benutzerdefinierte Subagents (nur integrierte Subagents werden geladen), Berechtigungsregeln, aus den Einstellungen übernommene Approval-Mode-Overrides, Speicherfunktionen, Cross-Session-Messaging, LSP und Sandbox-Einstellungen. Hinweis: Die CLI-Flags `--yolo` und `--approval-mode` sind im Safe Mode weiterhin wirksam. Wenn das Problem im Safe Mode nicht mehr auftritt, aktiviere deine Anpassungen nacheinander wieder, um den Verursacher zu finden.
    - Beispiel: `qwen --safe-mode`
    - Alternative: Setze die Umgebungsvariable `QWEN_CODE_SAFE_MODE=true`, wenn die CLI keine Flags akzeptieren kann.
    - Hinweis: Im Gegensatz zum Flag wird eine exportierte `QWEN_CODE_SAFE_MODE`-Variable an Kindprozesse vererbt. Ein `qwen serve`-Daemon oder ein aus dieser Shell gestarteter Editor hostet jede seiner Sessions im Safe Mode, sodass diese Sessions ebenfalls unterdrückt werden: Sie schreiben keinen Session-Datensatz, und andere Sessions können sie weder auflisten noch ihnen Nachrichten senden. Hebe die Variable für den Daemon auf, anstatt sie in der Shell, die ihn startet, exportiert zu lassen.
    - Hinweis: „MCP-Server" bezieht sich hier auf Server, die in `settings.json` / `.mcp.json` des Projekts konfiguriert sind — lokaler, ambienter Zustand, gegen den der Safe Mode isolieren soll. MCP-Server, die du explizit für den aktuellen Aufruf bereitstellst (die `mcpServers` eines Embedding-ACP-Clients bei `session/new` oder `--mcp-config`), sind kein lokaler/ambienter Zustand und werden auch im Safe Mode berücksichtigt.

## Attachment-Upload gibt HTTP 413 hinter einem Reverse Proxy zurück

Ein Proxy kann eine Anfrage ablehnen, bevor sie `qwen serve` erreicht, selbst wenn das Attachment innerhalb des 8-MiB-Dateilimits des Daemons liegt. Nur das Daemon-Body-Limit zu erhöhen, ändert nichts am Proxy-Limit.

Verwende einen Daemon- und TypeScript-SDK/WebShell-Build, der `session_attachment_chunk_upload` unterstützt. Attachments größer als 512 KiB werden dann in 512-KiB-Requests hochgeladen, ohne ihre Bytes oder Bildqualität zu ändern. Ältere Daemons behalten den Single-Request-Upload-Pfad. Wenn du den Proxy betreibst, kannst du auch dessen Request-Body-Limit erhöhen, um die ursprüngliche Attachment-Anfrage zu bedienen. Proxies mit Limits unter 512 KiB benötigen weiterhin eine Konfigurationsänderung.

Das Attachment-Limit bleibt bei 8 MiB. Wenn ein Upload abläuft oder der Daemon neu startet, wiederhole den Attachment-Versuch aus der UI. Ein abgeschlossener Upload, dessen Response verloren ging, kann in den Attachments der Session verbleiben; Abbrüche entfernen keine bereits abgeschlossene Datei.

## Häufige Fehlermeldungen und Lösungen

- **Fehler: `EADDRINUSE` (Address already in use) beim Starten eines MCP-Servers.**
  - **Ursache:** Ein anderer Prozess verwendet bereits den Port, an den der MCP-Server binden möchte.
  - **Lösung:**
    Stoppe entweder den anderen Prozess, der den Port verwendet, oder konfiguriere den MCP-Server so, dass er einen anderen Port verwendet.

- **Fehler: Command not found (beim Versuch, Qwen Code mit `qwen` auszuführen).**
  - **Ursache:** Die CLI ist nicht korrekt installiert oder befindet sich nicht im `PATH` deines Systems.
  - **Lösung:**
    Die Aktualisierung hängt davon ab, wie du Qwen Code installiert hast:
    - Wenn du `qwen` mit dem Standalone-Installer installiert hast, führe den Standalone-Installationsbefehl erneut aus und öffne dann ein neues Terminal.
    - Wenn du `qwen` global installiert hast, stelle sicher, dass das globale `npm`-Binärverzeichnis in deinem `PATH` enthalten ist. Du kannst es mit dem Befehl `npm install -g @qwen-code/qwen-code@latest` aktualisieren.
    - Wenn du `qwen` aus dem Quellcode ausführst, stelle sicher, dass du den richtigen Befehl zum Aufrufen verwendest (z. B. `node packages/cli/dist/index.js ...`). Zum Aktualisieren hole die neuesten Änderungen aus dem Repository und baue es dann mit dem Befehl `npm run build` neu.

- **Fehler: `MODULE_NOT_FOUND` oder Importfehler.**
  - **Ursache:** Dependencies sind nicht korrekt installiert oder das Projekt wurde nicht gebaut.
  - **Lösung:**
    1.  Führe `npm install` aus, um sicherzustellen, dass alle Dependencies vorhanden sind.
    2.  Führe `npm run build` aus, um das Projekt zu kompilieren.
    3.  Überprüfe mit `npm run start`, ob der Build erfolgreich abgeschlossen wurde.

- **Fehler: "Operation not permitted", "Permission denied" oder ähnlich.**
  - **Ursache:** Wenn Sandboxing aktiviert ist, versucht Qwen Code möglicherweise Operationen, die durch deine Sandbox-Konfiguration eingeschränkt sind, wie z. B. das Schreiben außerhalb des Projektverzeichnisses oder des System-Temp-Verzeichnisses.
  - **Lösung:** Weitere Informationen, einschließlich der Anpassung deiner Sandbox-Konfiguration, findest du in der Dokumentation [Konfiguration: Sandboxing](../features/sandbox).

- **Qwen Code wird in "CI"-Umgebungen nicht im interaktiven Modus ausgeführt**
  - **Problem:** Qwen Code wechselt nicht in den interaktiven Modus (es erscheint kein Prompt), wenn eine Umgebungsvariable gesetzt ist, die mit `CI_` beginnt (z. B. `CI_TOKEN`). Der Grund dafür ist, dass das vom zugrunde liegenden UI-Framework verwendete Paket `is-in-ci` diese Variablen erkennt und von einer nicht-interaktiven CI-Umgebung ausgeht.
  - **Ursache:** Das Paket `is-in-ci` prüft auf das Vorhandensein von `CI`, `CONTINUOUS_INTEGRATION` oder einer beliebigen Umgebungsvariable mit dem Präfix `CI_`. Wenn eine dieser Variablen gefunden wird, signalisiert dies, dass die Umgebung nicht-interaktiv ist, was die CLI daran hindert, in ihrem interaktiven Modus zu starten.
  - **Lösung:** Wenn die Variable mit dem `CI_`-Präfix für die Funktion der CLI nicht benötigt wird, kannst du sie für den Befehl temporär entfernen, z. B. `env -u CI_TOKEN qwen`

- **DEBUG-Modus funktioniert nicht über die .env-Datei des Projekts**
  - **Problem:** Das Setzen von `DEBUG=true` in der `.env`-Datei eines Projekts aktiviert den Debug-Modus für die CLI nicht.
  - **Ursache:** Die Variablen `DEBUG` und `DEBUG_MODE` werden automatisch aus den `.env`-Dateien des Projekts ausgeschlossen, um Interferenzen mit dem Verhalten der CLI zu verhindern.
  - **Lösung:** Verwende stattdessen eine `.qwen/.env`-Datei oder konfiguriere die Einstellung `advanced.excludedEnvVars` in deiner `settings.json`, um weniger Variablen auszuschließen.

- **Trackpad-Scrollen in tmux ändert die Prompt-Historie, anstatt durch die Konversation zu scrollen**
  - **Problem:** In einer tmux-Sitzung kann das Scrollen mit dem Trackpad oder Mausrad durch vorherige Prompts blättern, ähnlich wie das Drücken von `Pfeil nach oben` oder `Pfeil nach unten`.
  - **Ursache:** tmux kann Radgesten in einfache Pfeiltasten-Sequenzen übersetzen. Diese Sequenzen sind für qwen-code nicht mehr von echten Pfeiltastendrücken zu unterscheiden.
  - **Lösung:** Wenn der Screen-Reader-Modus deaktiviert ist, stelle sicher, dass `ui.useTerminalBuffer` aktiviert ist; verwende dann `Shift+Up` / `Shift+Down` oder das Mausrad, wenn tmux Mausrad-Ereignisse an die App weiterleitet (erfordert `ui.mouseTracking`). Um einfache `Pfeil nach oben` / `Pfeil nach unten` an den Viewport weiterzugeben, während der Composer leer ist, setze `ui.arrowKeysScrollTranscript` auf `true`; die Eingabe-Historie ist dann über `Strg+P` / `Strg+N` erreichbar. Wenn du den Host-Scrollback bevorzugst, passe deine tmux-Maus-Bindings für Mausrad-Ereignisse an.

- **Streaming-Ausgabe flackert oder reißt im Windows Terminal oder tmux**
  - **Problem:** Während eine Antwort gestreamt wird, kann der Bildschirm in sichtbaren Schüben neu gezeichnet werden, besonders wenn der Inhalt die Viewport-Höhe überschreitet.
  - **Ursache:** Ink kann bei einem überlaufenden Frame den gesamten Bildschirm löschen und neu zeichnen. Es emittiert synchronisierte Update-Marker (DECSET 2026) um die Neuzeichnung, sodass kompatible Terminals sie als Einheit darstellen können. Ältere Windows-Terminal-Versionen und die klassische Windows-Konsole (conhost) unterstützen diese Marker nicht.
  - **Lösung:** Verwende Windows Terminal 1.24 oder höher und versuche dieselbe Session erneut. Wenn du tmux verwendest, nutze 3.7 oder höher mit einem äußeren Terminal, das synchronisierte Updates unterstützt. Wenn das Flackern weiterhin auftritt, teste dieselbe Session außerhalb von tmux und gib deine Terminal- und tmux-Versionen an. Siehe die [Windows-Terminal-Implementierung](https://github.com/microsoft/terminal/pull/18826) und die [tmux 3.7 Release Notes](https://github.com/tmux/tmux/blob/3.7/CHANGES#L279-L280).
  - **Umgebungs-Overrides:** `QWEN_CODE_FORCE_SYNCHRONIZED_OUTPUT=1` und `QWEN_CODE_DISABLE_SYNCHRONIZED_OUTPUT=1` steuern den zusätzlichen Wrapper von Qwen Code. Ink emittiert in interaktiven Sessions seine eigenen Marker, und Qwen Code überspringt seinen Wrapper im Screen-Reader-Modus.

- **Bildschirm flackert oder reißt in einem webbasierten Terminal (z. B. Alibaba Cloud Workbench)**
  - **Problem:** Wenn Qwen Code in einem browserbasierten Terminal ausgeführt wird (z. B. Alibaba Cloud Workbench), flackert oder reißt die TUI-Ausgabe kontinuierlich.
  - **Ursache:** Mit dem Standardwert `ui.useTerminalBuffer: true` (Virtualized History) rendert Qwen Code die Konversation in einem App-eigenen Viewport mit Vollbild-ANSI-Neuzeichnungen. Hochlatenz-Webterminals können diese Neuzeichnungen oft nicht schnell genug anwenden, was sich als Flackern oder Reißen bemerkbar macht. Solche Terminals melden typischerweise `TERM=xterm` auf einer TTY ohne `COLORTERM` oder `TERM_PROGRAM`, sodass Qwen Code sie derzeit noch nicht automatisch von gewöhnlichen Terminals unterscheiden kann.
  - **Lösung:** Setze `"ui.useTerminalBuffer": false` in deiner `settings.json` und starte neu. Dies schaltet das Rendering zurück auf Append-Only-Ausgabe und den nativen Scrollback-Buffer des Terminals, was Webterminals gut handhaben können. Optional kannst du auch `"ui.mouseTracking": false` setzen, um native Rechtsklick-Menüs und anklickbare Links wiederherzustellen.
    - Beispiel:
      ```json
      {
        "ui": {
          "useTerminalBuffer": false
        }
      }
      ```
    - **Hinweis:** `ui.renderMode` steuert nur den Markdown-Anzeigemodus und beeinflusst nicht das Flackern. Während `ui.useTerminalBuffer` deaktiviert ist, gelten die In-App-Viewport-Scrolltasten (`Shift+↑/↓`, `PgUp`/`PgDn`, `Strg+Home/End`) nicht – verwende stattdessen den eigenen Scrollback des Terminals.

- **Rechtsklick funktioniert nicht, Links öffnen sich nicht oder Text kann im Terminal nicht ausgewählt werden**
  - **Problem:** Native Rechtsklick-Kontextmenüs, OSC-8-Hyperlink-Klicks und die native Textauswahl des Terminals funktionieren nicht, während Qwen Code läuft.
  - **Ursache:** Wenn `ui.mouseTracking` aktiviert ist (Standard), erfasst Qwen Code alle Mausereignisse über SGR-Maus-Tracking, um die In-App-Textauswahl, Klick-zum-Positionieren, Zeilen-Hover, History-Item-Toggling und Viewport-Scrolling zu ermöglichen. Das Terminal leitet jedes Mausereignis an die App weiter, anstatt es nativ zu verarbeiten. Qwen Code liefert eigene Ersetzungen, während das Tracking aktiv ist: Ein einfacher Klick öffnet einen http(s) OSC 8-Hyperlink, und ein Rechtsklick auf einen Link oder eine Textauswahl öffnet ein In-App-Kontextmenü.
  - **Lösung:** Wenn du die native Verarbeitung des Terminals bevorzugst, setze `"ui.mouseTracking": false` in deiner `settings.json`. Dadurch wird jegliche In-App-Mausinteraktion deaktiviert, einschließlich des In-App-Link-Öffnens und des Kontextmenüs. In der Virtualized History (`ui.useTerminalBuffer: true`, Standard) scrollt das Mausrad dann nicht mehr durch das Transkript. Verwende stattdessen `Shift+↑/↓`, `PgUp/PgDn` oder `Ctrl+Home/End`. Um auch den nativen Terminal-Scrollback wiederherzustellen, setze `"ui.useTerminalBuffer": false`. Erfordert Neustart.

## IDE Companion verbindet nicht

- Stelle sicher, dass in VS Code nur ein einzelner Workspace-Ordner geöffnet ist.
- Starte das integrierte Terminal nach der Installation der Extension neu, damit es Folgendes erbt:
  - `QWEN_CODE_IDE_WORKSPACE_PATH`
  - `QWEN_CODE_IDE_SERVER_PORT`
- Wenn es in einem Container ausgeführt wird, überprüfe, ob `host.docker.internal` aufgelöst wird. Andernfalls mappe den Host entsprechend.
- Installiere den Companion mit `/ide install` neu und verwende „Qwen Code: Run“ in der Command Palette, um zu überprüfen, ob er gestartet wird.

## Verbindungsabbrüche auf manchen Netzwerken (TLS-Stack-selektive Middleboxes)

- **Problem:** Auf manchen Carrier- oder Unternehmensnetzwerken werden HTTPS-Verbindungen zu API-Endpunkten unmittelbar nach dem TLS-ClientHello zurückgesetzt (TCP RST). Qwen Code versucht es immer wieder (`ECONNRESET` ist ein wiederholbarer Transportfehler), bis das Budget erschöpft ist, und zeigt dann einen generischen Verbindungsfehler an – während `curl`, Python und andere Tools auf demselben Rechner und Netzwerk im selben Moment einwandfrei funktionieren.
- **Ursache:** Manche Middleboxes filtern Verbindungen nach dem TLS-ClientHello-Fingerprint und setzen solche zurück, die von bestimmten TLS-Stack-Generationen emittiert werden. Auf betroffenen Links werden OpenSSL-3.0-Ära-Stacks und Electron/BoringSSL (verwendet von der VS-Code-Extension und dem Daemon) zurückgesetzt, während OpenSSL-3.5-Generation-Stacks – einschließlich aktueller Node.js-Builds – sich normal verbinden.
- **Lösung:** Stelle die Verbindung mit einem 3.5-Generation-TLS-Stack her:
  - **CLI:** Verwende einen aktuellen Build einer unterstützten Node.js-Linie (aktuelle Node 22/24/25-Builds liefern alle einen 3.5-Generation-OpenSSL aus). Ältere Builds derselben Major-Version können noch auf einer betroffenen Generation sein – aktualisiere, anstatt auf eine alte Minor-Version zu pinnen.
  - **VS-Code-Extension / Daemon:** Die Extension läuft auf Electrons TLS-Stack und kann ihn clientseitig nicht ändern. Betreibe ein kleines lokales Relay – einen lokalen Prozess auf einem 3.5-Generation-Stack – und richte Qwen Code über das Model-Base-URL-Override darauf aus (der benutzerdefinierte Endpunkt in `settings.json` oder `--openaiBaseUrl` für die CLI), sodass der TLS-Egress mit dem neueren Stack erfolgt.
- **So unterscheidest du das von einem instabilen Netzwerk:**
  - Der Abbruch ist deterministisch – jeder Versuch schlägt sofort fehl, über alle Retries hinweg, und erholt sich nicht im Laufe der Zeit;
  - auf demselben Rechner und im selben Moment funktionieren andere TLS-Stacks gegen denselben Endpunkt;
  - das Pinnen von TLS-Versionen oder das Ändern der DNS-Auflösung hilft nicht.

## Exit Codes

Qwen Code verwendet spezifische Exit Codes, um den Grund für die Beendigung anzugeben. Dies ist besonders nützlich für Skripting und Automatisierung.

| Exit Code | Fehlertyp                  | Beschreibung                                                                                      |
| --------- | -------------------------- | ------------------------------------------------------------------------------------------------- |
| 41        | `FatalAuthenticationError` | Ein Fehler ist während des Authentifizierungsprozesses aufgetreten.                               |
| 42        | `FatalInputError`          | Der CLI wurde eine ungültige oder fehlende Eingabe übergeben. (nur im nicht-interaktiven Modus)   |
| 44        | `FatalSandboxError`        | Ein Fehler ist in der Sandboxing-Umgebung aufgetreten (z. B. Docker, Podman oder Seatbelt).       |
| 52        | `FatalConfigError`         | Eine Konfigurationsdatei (`settings.json`) ist ungültig oder enthält Fehler.                      |
| 53        | `FatalTurnLimitedError`    | Die maximale Anzahl an Konversationsrunden für die Sitzung wurde erreicht. (nur im nicht-interaktiven Modus) |

## Tipps zum Debugging

- **CLI-Debugging:**
  - Verwende das `--verbose`-Flag (falls verfügbar) bei CLI-Befehlen für eine detailliertere Ausgabe.
  - Überprüfe die CLI-Logs, die sich oft in einem benutzerspezifischen Konfigurations- oder Cache-Verzeichnis befinden.

- **Core-Debugging:**
  - Überprüfe die Server-Konsolenausgabe auf Fehlermeldungen oder Stack Traces.
  - Erhöhe die Ausführlichkeit der Logs, wenn dies konfigurierbar ist.
  - Verwende Node.js-Debugging-Tools (z. B. `node --inspect`), wenn du serverseitigen Code schrittweise durchlaufen musst.

- **Tool-Probleme:**
  - Wenn ein bestimmtes Tool fehlschlägt, versuche, das Problem zu isolieren, indem du die einfachstmögliche Version des Befehls oder der Operation ausführst, die das Tool durchführt.
  - Überprüfe bei `run_shell_command` zuerst, ob der Befehl direkt in deiner Shell funktioniert.
  - Überprüfe bei _Dateisystem-Tools_, ob die Pfade korrekt sind, und prüfe die Berechtigungen.

- **Pre-Flight-Checks:**
  - Führe immer `npm run preflight` aus, bevor du Code committest. Dies kann viele häufige Probleme im Zusammenhang mit Formatierung, Linting und Typfehlern abfangen.

## Bestehende GitHub Issues, die deinem Problem ähneln, oder Erstellen neuer Issues

Wenn du auf ein Problem stößt, das in diesem _Fehlerbehebungsleitfaden_ nicht behandelt wird, durchsuche den Qwen Code [Issue Tracker auf GitHub](https://github.com/QwenLM/qwen-code/issues). Wenn du kein Issue findest, das deinem Problem ähnelt, erstelle ein neues GitHub Issue mit einer detaillierten Beschreibung. Pull Requests sind ebenfalls willkommen!