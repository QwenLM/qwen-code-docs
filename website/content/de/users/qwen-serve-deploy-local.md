# Lokale Startvorlagen für `qwen serve`

Referenzvorlagen zum Ausführen von `qwen serve` als langlebiger Hintergrundprozess auf einer Entwickler-Workstation. Für die gewöhnliche lokale Hintergrundnutzung beginnen Sie mit den eingebauten `qwen daemon start` Lifecycle-Befehlen im [Daemon-Management-Leitfaden](./qwen-serve-manage.md#inspect-and-control-a-local-daemon). Verwenden Sie diese Vorlagen, wenn Sie Service-Manager-Überwachung, Start nach Neustart oder ein benutzerdefiniertes Logging-Setup benötigen. Lesen Sie die [Bereitstellungs- und Sicherheitshinweise](./qwen-serve.md#before-you-expose-it), bevor Sie den Listener über Loopback hinaus verfügbar machen.

> **Zielgruppe**: Entwickler, die den Daemon über Neustarts hinweg laufen lassen möchten, mit Logs an einem dauerhaften Ort und einer sauberen `restart-on-failure`-Lösung. Wenn Sie den Daemon nur für die Dauer einer einzigen Shell-Sitzung benötigen, ist ein einfaches `qwen serve` (Vordergrund, Strg-C zum Stoppen) ausreichend; wenn Sie nur einen abgekoppelten lokalen Prozess benötigen, ist `qwen daemon start` einfacher.

Für den Telefonzugang testen Sie zuerst [Lokale Steuerung und HTTPS](./qwen-serve-mobile.md) im Vordergrund. Die folgenden Vorlagen aktivieren keine lokale Steuerung.

## Ein Bearer-Token generieren (einmalig)

```bash
openssl rand -hex 32 > ~/.qwen-serve-token  # Beispiel für einen benutzerverwalteten Pfad
chmod 600 ~/.qwen-serve-token
export QWEN_SERVER_TOKEN="$(cat ~/.qwen-serve-token)"
```

Der Pfad und Dateiname oben sind Beispiele für diese Service-Manager-Vorlagen, kein eingebauter Speicherort, den Qwen Code automatisch erkennt. Daemons, die über `qwen daemon start` gestartet werden, können stattdessen den eingebauten `--save-token` Sidecar und den `qwen daemon token` Befehl verwenden; siehe [Inspect and control a local daemon](./qwen-serve-manage.md#inspect-and-control-a-local-daemon). Die systemd- und launchd-Vorlagen unten übergeben den Token weiterhin explizit, da sie `qwen serve` direkt aufrufen. Siehe [Authentication](./qwen-serve-security.md#authentication) für die Token-Auswahlregeln.

> **Binden Sie dieses `export` nur an die aktuelle Shell-Sitzung.** Fügen Sie es nicht in `~/.bashrc` / `~/.zshrc` ein – ein export auf Profilebene legt den Bearer-Token für jeden von dieser Shell gestarteten Prozess offen (IDE-Unterprozesse, Browser-Debugger, `npm`-Skripte aus anderen Projekten). Verwenden Sie für langlebige Setups die unten beschriebenen Mechanismen `EnvironmentFile=` (systemd) / `EnvironmentVariables` (launchd) – beide beschränken den Token auf den Daemon-Prozess.

Der Daemon liest den Bearer-Token entweder aus `--token <wert>` auf der CLI oder aus der Umgebungsvariable `QWEN_SERVER_TOKEN` (Leerzeichen werden in beiden Fällen entfernt). Der TypeScript SDK `DaemonClient`-Konstruktor fällt auf `QWEN_SERVER_TOKEN` zurück, wenn keine `token`-Option übergeben wird (PR 27 Fallback – Clients mit gesetzter Umgebungsvariable müssen den Wert nie durch ihr Skript schleusen).

Ein `export` auf Shell-Ebene deckt sowohl den Server-Start als auch die SDK-Client-Konstruktion ab (halten Sie es nur auf die Sitzung beschränkt, gemäß dem obigen Hinweis).

## Workspace-Lifecycle und Prozessgrenzen

Ein Daemon kann mehrere isolierte Workspace-Runtimes unter demselben Listener hosten.
Wiederholen Sie `--workspace` mit absoluten Verzeichnissen, um explizite Startup-
Runtimes zu erstellen; das erste ist primär. Primäre und andere explizite Startup-/
statische Runtimes können ohne Neustart des Prozesses nicht entfernt werden.

Zusätzliche Workspaces können auch während der Laufzeit des Daemons über
`POST /workspaces` registriert werden. Übergeben Sie `persist: true`, um eine
dynamische sekundäre im Benutzer-Registrierungsspeicher zu behalten, sodass sie
beim nächsten Start wiederhergestellt wird. Nicht vertrauenswürdige Registrierungen
bleiben für Diagnostik, begrenzte Dateilesungen und deklarierte persistierte
Lesungen sichtbar, können aber keinen ACP starten. Dynamische und persistiert-
wiederhergestellte Sekundärworkspaces sind entfernbar: Eine normale Entfernung
wird abgelehnt, während die Runtime beschäftigt ist, während eine erzwungene
Entfernung die Beendigung aktiver Ressourcen anfordert und die logische Entfernung
zusagt, bevor dasselbe cwd erneut hinzugefügt werden kann. Die Bereinigung ist
begrenzt und best-effort nach dem Persistierungs-Commit-Punkt; Fehler werden
protokolliert, anstatt die entfernte Runtime wiederherzustellen.

Die Runtime-Isolation umfasst cwd, Umgebungs-Overlay, Dateisystem-/Trust-Grenze,
Workspace-Services, Bridge, Voice-Lease-State, Channel-Worker und die ACP/MCP-
Ressource-Grenze. Production versucht, das vertrauenswürdige primäre ACP-Child
aus Kompatibilitätsgründen vorzuwärmen; vertrauenswürdige Sekundärworkspaces
starten bei ihrem ersten Runtime-gestützten Befehl oder ihrer ersten Session,
und nicht vertrauenswürdige Sekundärworkspaces starten keinen ACP. Legacy-primäre
Routen behalten ihr bestehendes Kompatibilitätsverhalten.
Authentifizierung, HTTP-Rate-Limits, Listener- und Voice-Admission-Caps,
Gesamt-Session-Admission, Metriken, Shutdown und der Prozess-Fehlerradius
bleiben daemon-global. Verwenden Sie separate Daemons, wenn diese Prozessgrenzen
unabhängig sein müssen.

## Linux: systemd-Benutzer-Unit

> **Finden Sie zuerst Ihr `qwen`-Binary und die vertrauenswürdigen Tool-Verzeichnisse.** Der `ExecStart=` in der Unit-Datei muss einen **absoluten Pfad** enthalten, und das explizite `PATH` muss vertrauenswürdige Verzeichnisse für Tools enthalten, die Daemon-Sessions benötigen, wie `gh`, `git`, `npm` und den `node`-Interpreter, der von einem skriptbasierten `qwen`-Launcher verwendet wird. Dienstmanager lesen nicht Ihr Shell-Profil. Führen Sie `which qwen gh git npm node` in Ihrer normalen Shell aus und ersetzen Sie dann die tatsächlichen Executable- und Verzeichnispfade überall dort, wo die Vorlage unten `/PFAD/ZU/qwen` und `/PFAD/ZU/BENUTZER/BIN` zeigt.

`~/.config/systemd/user/qwen-serve.service`:

```ini
[Unit]
Description=Qwen Code-Daemon (Loopback-HTTP + SSE)
After=network.target

[Service]
Type=simple
# Ersetzen Sie durch Ihr Projekt; %h wird unter Benutzer-Units zu $HOME expandiert.
WorkingDirectory=%h/project-a
# Führen Sie `which qwen` aus, um den absoluten Pfad zu finden. systemd liest $PATH nicht.
ExecStart=/PFAD/ZU/qwen serve --hostname 127.0.0.1 --port 4170 --workspace %h/project-a --workspace %h/project-b
# Ersetzen Sie den ersten Eintrag durch vertrauenswürdige Verzeichnisse, die den
# Interpreter von qwen und benutzerinstallierte Tools enthalten. systemd liest keine Shell-Profile.
Environment=PATH=/PFAD/ZU/BENUTZER/BIN:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Lesen Sie den Bearer-Token aus einer chmod 600-Datei, anstatt ihn in der Unit
# inline zu setzen. `Environment=` würde den Token in der Unit-Datei offenlegen
# (normalerweise 644 = weltlesbar). EnvironmentFile hält den Token in der
# benutzereigenen Secret-Datei, die Sie bereits mit `chmod 600` erstellt haben.
EnvironmentFile=%h/.qwen-serve-token-env
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

Erstellen Sie die Umgebungsdatei einmalig (die Token-Datei aus dem Setup-Schritt enthält den rohen Wert; diese Datei verpackt ihn in `KEY=value`-Form, damit systemd sie als Umgebungszuweisung liest):

```bash
echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
chmod 600 ~/.qwen-serve-token-env
```

Verwaltung:

```bash
systemctl --user daemon-reload
systemctl --user enable --now qwen-serve.service
loginctl enable-linger "$(whoami)"               # Benutzer-Manager nach Abmeldung / über Neustart hinweg aktiv halten
journalctl --user -u qwen-serve -f               # Logs mitverfolgen
systemctl --user restart qwen-serve.service     # nach Token-Rotation
systemctl --user disable --now qwen-serve.service
```

Ohne `loginctl enable-linger` wird die systemd-Instanz auf Benutzerebene heruntergefahren, wenn sich der Benutzer abmeldet, und startet erst beim nächsten Login neu – auf einem headless Entwicklungsrechner würde der Daemon das Ende einer SSH-Sitzung nicht überleben. `enable-linger` ist das, was „über Neustarts hinweg“ tatsächlich funktionieren lässt.

**Systemweite Alternative** (gemeinsam genutzte Entwicklungsrechner, seltener): Legen Sie die Unit unter `/etc/systemd/system/qwen-serve@.service` mit `User=%i` ab, verwalten Sie sie via `sudo systemctl enable --now qwen-serve@<benutzername>.service`. Ansonsten gleicher `[Service]`-Rumpf. Das nicht sensible `PATH` kann in `Environment=` bleiben, aber setzen Sie den Bearer-Token niemals dort: Verwenden Sie `EnvironmentFile=` mit Verweis auf die `chmod 600`-Datei des Benutzers. Wählen Sie für Einzelbenutzer-Workstations die Benutzerebene + linger.

## macOS: launchd-Benutzer-Agent

> **Finden Sie zuerst Ihr `qwen`-Binary und die vertrauenswürdigen Tool-Verzeichnisse.** Gleiche Einschränkung wie bei systemd: `ProgramArguments` muss einen **absoluten Pfad** enthalten, während `EnvironmentVariables.PATH` vertrauenswürdige Verzeichnisse enthalten muss, die Tools für Daemon-Sessions benötigen. Führen Sie `which qwen gh git npm node` in Ihrer normalen Shell aus. Häufige Orte auf macOS sind `/opt/homebrew/bin` (Homebrew auf Apple Silicon), `/usr/local/bin` (Homebrew auf Intel und manuelle Installationen), `~/.nvm/versions/node/vX.Y.Z/bin` (nvm) und `~/.volta/bin` (Volta). Ersetzen Sie unten die tatsächlichen absoluten Pfade; launchd expandiert `~` oder Shell-Variablen nicht.

`~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.qwenlm.qwen-serve</string>
  <key>ProgramArguments</key>
  <array>
    <!-- Führen Sie `which qwen` aus, um den absoluten Pfad zu finden; launchd liest $PATH nicht. -->
    <string>/PFAD/ZU/qwen</string>
    <string>serve</string>
    <string>--hostname</string>
    <string>127.0.0.1</string>
    <string>--port</string>
    <string>4170</string>
    <string>--workspace</string>
    <string>/Users/IHR-BENUTZERNAME/project-a</string>
    <string>--workspace</string>
    <string>/Users/IHR-BENUTZERNAME/project-b</string>
  </array>
  <!-- launchd expandiert `~` oder `$HOME` NICHT – absolute Pfade verwenden. -->
  <key>WorkingDirectory</key>
  <string>/Users/IHR-BENUTZERNAME/project-a</string>
  <key>EnvironmentVariables</key>
  <dict>
    <!-- launchd liest keine Shell-Profile. Ersetzen Sie den ersten Eintrag durch
         vertrauenswürdige Verzeichnisse, die den Interpreter von qwen und Benutzertools enthalten. -->
    <key>PATH</key>
    <string>/PFAD/ZU/BENUTZER/BIN:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <!-- COMMITEN Sie diese Datei NICHT mit einem echten Token. Setzen Sie außerdem chmod 600
         auf die plist selbst, damit der inline-Token nicht weltlesbar ist. -->
    <key>QWEN_SERVER_TOKEN</key>
    <string>TOKEN-HIER-EINFÜGEN</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <!-- Nur bei Nicht-Null-Exit neu starten (entspricht systemd Restart=on-failure).
       Ein bloßes `<true/>` würde auch nach einem sauberen SIGTERM neu starten, was
       `kill <pid>` als Stoppsignal unmöglich macht – der Bediener müsste
       stattdessen `launchctl unload` ausführen. SuccessfulExit=false behebt das. -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <!-- Drosselt Neustart-Stürme bei dauerhaften Fehlern (entspricht systemd
       RestartSec=5; launchds Standard würde <1s neu starten). -->
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <!-- Loggen in die Benutzer-Bibliothek, nicht nach /tmp. /tmp ist weltbeschreibbar
       (Symlink-Angriffsrisiko auf gemeinsam genutzten Workstations) und wird von
       periodic-daily nach 3 Tagen bereinigt; `~/Library/Logs/qwen-serve/` ist
       benutzerbezogen und überlebt. launchd kürzt diese bei jedem `load`,
       daher löscht der Unload→Load-Token-Rotationszyklus vorherige Diagnose-Logs –
       sichern Sie sie, wenn Sie eine Untersuchung nach einem Vorfall benötigen. -->
  <key>StandardOutPath</key>
  <string>/Users/IHR-BENUTZERNAME/Library/Logs/qwen-serve/out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/IHR-BENUTZERNAME/Library/Logs/qwen-serve/err.log</string>
</dict>
</plist>
```

Verwaltung:

```bash
mkdir -p ~/Library/Logs/qwen-serve                                       # nur beim ersten Mal
chmod 600 ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist             # plist enthält den inline-Token
launchctl load   ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist
launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist      # zum Stoppen
tail -f ~/Library/Logs/qwen-serve/out.log ~/Library/Logs/qwen-serve/err.log
```

Nach einer Bearbeitung der plist (z. B. Token-Rotation) müssen Sie `unload` und dann `load` ausführen – `launchctl` lädt plist-Änderungen nicht automatisch neu wie `systemd daemon-reload`. Hinweis: Jedes `load` kürzt die Logdateien, also sichern Sie sie, wenn Sie vor der Rotation einen Vorfall untersuchen.

Nach dem Start oder Neustart eines der beiden Services öffnen Sie eine neue Daemon-Session und überprüfen, dass die benötigten Tools aufgelöst werden, ohne `PATH` im Befehl zu ändern, zum Beispiel `command -v gh`. Wenn ein Tool fehlt, fügen Sie sein vertrauenswürdiges, absolutes Verzeichnis zum `PATH` auf Service-Ebene hinzu und laden Sie den Service neu; verlassen Sie sich nicht auf `~/.zshrc`, `~/.bashrc` oder ein anderes interaktives Shell-Profil.

## tmux-Sitzung (interaktive Überwachung)

Setzt voraus, dass `QWEN_SERVER_TOKEN` bereits in Ihrer Shell exportiert ist (siehe Setup-Abschnitt oben):

```bash
tmux new -d -s qwen-serve "qwen serve --hostname 127.0.0.1 --workspace /absolute/path/project-a --workspace /absolute/path/project-b"
tmux attach -t qwen-serve   # Live-Logs anzeigen; Strg-b d zum Trennen
tmux kill-session -t qwen-serve
```

`tmux new -d` erbt die Umgebung der Eltern-Shell, sodass `QWEN_SERVER_TOKEN` automatisch durchfließt. Am besten geeignet, wenn Sie gelegentlich die stdout des Daemons (Auth-Warnungen, MCP-Erkennungsfortschritt, Warnungen zu langsamen Clients) sehen möchten, ohne sich auf eine Service-Unit festzulegen. Überlebt das Schließen des Terminals, aber nicht einen Host-Neustart.

## nohup-Einzeiler (schnell und schmutzig)

Setzt voraus, dass `QWEN_SERVER_TOKEN` bereits in Ihrer Shell exportiert ist:

```bash
nohup qwen serve --hostname 127.0.0.1 \
  --workspace /absolute/path/project-a \
  --workspace /absolute/path/project-b \
  > qwen-serve.log 2>&1 &
echo $!  # Daemon-PID; merken, wenn Sie später sauber `kill` möchten
```

Explizite absolute `--workspace`-Werte halten den Daemon unabhängig vom aktuellen Verzeichnis der Shell. Ein Client sollte einen der angezeigten `capabilities.workspaces[]`-Einträge auswählen und dessen cwd beim Erstellen einer Sitzung übergeben.

In Ordnung für einmalige „Lass mich das im Hintergrund laufen lassen, während ich an der API herumprobiere"-Workflows. **Nicht empfohlen** für alles, was über eine einzelne Sitzung hinausgeht – kein Neustart bei Absturz, Logdatei wächst unbegrenzt, keine saubere Möglichkeit, den Daemon zu finden, wenn Sie die PID vergessen haben. Bevorzugen Sie tmux für interaktive Überwachung oder systemd/launchd für alles, was einen Neustart überdauern soll.

## Überprüfen, ob der Daemon läuft

```bash
curl http://127.0.0.1:4170/health                                   # → {"status":"ok"}
curl -H "Authorization: Bearer $QWEN_SERVER_TOKEN" \
  http://127.0.0.1:4170/capabilities | jq .protocolVersions         # Feature-Set des Daemons
```

Wenn Auth konfiguriert ist (`--token` oder `QWEN_SERVER_TOKEN`), benötigt jede normale API-Route außer `/health` auf einem gewöhnlichen Loopback-Bind `Authorization: Bearer <token>`; Channel-Webhook-Eingang verwendet immer seinen konfigurierten `x-qwen-webhook-secret`, und Web Shell-Dokument- und Asset-Routen bleiben pre-auth. `--require-auth=true` erfordert einen Token beim Start und verschiebt zusätzlich `/health` auf Loopback hinter das Bearer-Gate, ohne die Webhook-Authentifizierung zu ändern. Wenn Sie den Daemon ohne Token auf dem Loopback-Standard gestartet haben (der `qwen serve`-Nullkonfigurationspfad), benötigt keiner der Aufrufe einen Header und jeder lokale Prozess, der den primären Listener erreichen kann, erhält volle Operator-API-Berechtigung, einschließlich Code-Ausführung als Daemon-Benutzer. Die obigen Vorlagen konfigurieren alle einen Token, daher wird der `Authorization`-Header in der Praxis benötigt. Wenn `/capabilities` `401` zurückgibt, stimmt der Token in der Unit/plist nicht mit dem per `export` gesetzten Token überein, den Ihr `curl` verwendet.

## Token-Rotation

1. Generieren Sie einen neuen Token + schreiben Sie die Umgebungsdatei, auf die die Unit verweist:
   ```bash
   openssl rand -hex 32 > ~/.qwen-serve-token
   chmod 600 ~/.qwen-serve-token
   echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
   chmod 600 ~/.qwen-serve-token-env
   ```
   (Für die launchd-/nohup-/tmux-Vorlagen: Bearbeiten Sie den `<string>`-Wert in der plist oder exportieren Sie `QWEN_SERVER_TOKEN` neu. Vergessen Sie nicht `chmod 600` auf die plist, wenn Sie sie neu generieren.)
2. Starten Sie den Daemon neu:
   - **systemd**: `systemctl --user restart qwen-serve.service`
   - **launchd**: `launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist && launchctl load ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`
   - **tmux / nohup**: `kill <pid>` und dann mit dem neuen Token in der Umgebung neu ausführen
3. Aktualisieren Sie alle Client-SDKs/Skripte. Der TypeScript SDK `DaemonClient` liest `QWEN_SERVER_TOKEN` automatisch (PR 27 Fallback) – exportieren Sie den neuen Wert in jeder Client-Shell neu und erstellen Sie den Client neu.

## Neustart- und Absturzverhalten

Die Neustart-Semantik der Dienstmanager unterscheidet sich zwischen den Vorlagen:

- **systemd `Restart=on-failure`** – Neustart nur bei Nicht-Null-Exit/Signal. Ein sauberes SIGTERM (`systemctl stop`) löst **keine** Neustart-Schleife aus.
- **launchd `KeepAlive` mit `SuccessfulExit=false`** (obige Vorlage) – entspricht systemd-Verhalten. Ein bloßes `<true/>` hätte auch nach einem sauberen Exit neu gestartet. `ThrottleInterval=10` begrenzt die Rate von Neustart-Stürmen bei dauerhaften Fehlern, analog zu systemds `RestartSec=5`.
- **tmux / nohup** – kein automatischer Neustart. Ein Daemon-Absturz hinterlässt eine tote PID, bis Sie ihn neu starten.

Innerhalb der **Lebensdauer eines einzelnen Daemon-Prozesses** erholen sich Client-Trennungen über SSE-`Last-Event-ID`-Resume gemäß dem Abschnitt [Durabilitätsmodell](./qwen-serve-sessions.md#durability-model) im Benutzerhandbuch – der Wiedergabe-Ring befindet sich im Arbeitsspeicher.

Ein **Neustart** des Daemons unterbricht jede laufende Live-Session und leert den In-Memory-Replay-Ring. Persistierte Session-Inhalte bleiben auf der Festplatte erhalten und können gegen den neuen Daemon-Prozess geladen werden, vorbehaltlich derselben Workspace-Bindungsregeln. Siehe [Loading and resuming a persisted session](./qwen-serve-sessions.md#loading-and-resuming-a-persisted-session) für die verfügbaren Wiederherstellungswege.

## Umfang und verwandte Bereitstellungshinweise

- **Container und Reverse Proxies** – diese Seite bietet nur lokale Service-Manager-Vorlagen. Für Listener-, Browser-Ursprungs- und Zertifikatanforderungen siehe [An einen Netzwerk-Interface binden](./qwen-serve-security.md#bind-to-a-network-interface) und [HTTPS / TLS](./qwen-serve-security.md#https--tls). Multi-Tenant-Bereitstellungen erfordern einen externen Orchestrator mit separaten Daemons für unabhängige Sicherheitsprinzipale.
- **Hostübergreifende Föderation / Multi-Daemon-Koordination** – ein Daemon kann mehrere registrierte Workspace-Runtimes hosten, aber Daemons koordinieren den Session-Zustand nicht untereinander.
- **Windows-nativer Dienst** (`nssm`, Service Control Manager-Wrapper) – verwenden Sie vorerst [WSL2](https://learn.microsoft.com/en-us/windows/wsl/) und folgen Sie dem obigen systemd-Abschnitt.

Siehe [Bevor Sie es verfügbar machen](./qwen-serve.md#before-you-expose-it) und [Authentication](./qwen-serve-security.md#authentication) für das aktuelle Sicherheitsmodell und die Token-Optionen.