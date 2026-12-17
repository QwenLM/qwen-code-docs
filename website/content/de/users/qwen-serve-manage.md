# Den Daemon ausführen und verwalten


Diese Befehle suchen, inspizieren und steuern die auf diesem Rechner laufenden [Daemon](./qwen-serve.md)-Prozesse. Für Service-Manager-Überwachung und Start nach einem Neustart verwenden Sie stattdessen die [lokalen Launch-Templates](./qwen-serve-deploy-local.md).

## Einen lokalen Daemon inspizieren und steuern

`qwen serve` veröffentlicht einen lokalen Discovery-Eintrag für jeden aktiven Listener, sodass ein zweites Terminal weder stdout parsen noch `ps` durchsuchen muss:

```bash
qwen daemon start --port 4170      # detached; wartet auf den Discovery-Eintrag
qwen daemon status                 # Ports, PIDs, Workspaces und Health
qwen daemon status --json          # ein JSON-Objekt pro Daemon
qwen daemon status --detail        # Version, Uptime, Sessions und Issues
qwen daemon logs --port 4170 -f    # der aufgezeichneten Logdatei folgen
qwen daemon stop --port 4170       # SIGTERM an den aufgezeichneten Prozess
qwen daemon restart --port 4170    # stoppen, dann mit den aufgezeichneten Einstellungen starten
qwen daemon cleanup --dry-run      # Vorschau, was die Hintergrund-Bereinigung freigeben würde
qwen daemon cleanup                # jetzt einen Bereinigungsdurchlauf ausführen
```

Einträge liegen im Runtime-Verzeichnis (`$QWEN_RUNTIME_DIR`, `$QWEN_HOME` oder `~/.qwen`) unter `daemon/daemon-<port>.json`. Sie sind unter POSIX `0600` und enthalten niemals das Bearer-Token. Ein Eintrag eines abgestürzten Daemons wird als `stale` gemeldet; `status --prune` oder `stop` entfernt ihn. `stop` sendet `SIGTERM` erst, nachdem der Listener auf `/health` antwortet oder seine PID noch lebt; `--force` fügt nach dem Graceful-Timeout `SIGKILL` hinzu. Wenn mehr als ein Daemon registriert ist, übergeben Sie `--port`; `stop` akzeptiert auch `--all`.

`qwen daemon cleanup` führt einen Durchlauf der Daemon-Hintergrund-Datenträgerbereinigung aus (abgelaufene Tool-Result-Payloads, nicht referenzierte verwaltete npm-Update-Versionen und veraltete ephemere Agent-Worktrees), ohne auf das geplante Intervall zu warten. `--dry-run` meldet Anzahlen und freigebare Bytes ohne etwas zu löschen; `--category tool-results,updates` begrenzt den Durchlauf; `--json` gibt den vollständigen Bericht aus. Er verwendet dieselben Discovery-, Listener-Identitätsverifizierungs- und Token-Regeln wie `status --detail` und beendet sich mit `1`, wenn der Bericht Fehler enthält oder jede angeforderte Kategorie übersprungen wurde — eine übersprungene Kategorie bedeutet, dass die Bereinigung nicht lief, daher wird sie niemals als abgeschlossener Durchlauf gemeldet. Das geplante Intervall und die Aufbewahrung werden über [`serve.cleanup.*`](./configuration/settings.md) konfiguriert; Session-gebundene Bereinigungen gehören zur Housekeeping-Engine, die von `general.cleanupPeriodDays` gesteuert wird.

`status --detail` fragt den Daemon nach seinem eigenen Status ab: Version, Uptime, aktive Sessions und Issue-Anzahl. Es sendet `QWEN_SERVER_TOKEN` nur, wenn der Eintrag besagt, dass der Daemon ein Bearer verwendet, und der aufgezeichnete Prozess lebt, adressierbar ist und zum aufgezeichneten Zeitpunkt gestartet wurde; einem Eintrag, dessen aufgezeichnete PID-Namensraum dieser Prozess nicht adressieren kann, wird das Bearer niemals gesendet. Ohne Token meldet ein Daemon, der ein Bearer erfordert, dass Authentifizierung erforderlich ist.

Mit `status --detail --json` bewahrt jedes `detail` eines Daemons auch die verfügbaren `runtime.process`-, `runtime.memory`- und `limits.memory`-Diagnosen von `/daemon/status`. Werte behalten ihre ursprünglichen Einheiten und Nulls; Felder, die bei älteren Daemons nicht verfügbar sind, werden weggelassen. `runtime.process` beschreibt den Daemon-Prozess, nicht seinen Prozessbaum. Child-RSS ist eine Stichprobensumme: prüfen Sie `children.sampled` und `oldestReadingAgeMs`, da die Stichprobe einen aktiven SSE/WS-Watcher erfordert und Null Stichproben nicht Null Child-Speicherverbrauch bedeuten.

`qwen daemon start` startet `qwen serve` detached, wartet auf seinen Discovery-Eintrag und gibt die gebundene URL, PID, den Logpfad und den Stopp-Befehl aus. Es verwirft die Identifikatoren der startenden Session und privaten Capability-Bindungen, sodass das Kind ein frischer Daemon ist, behält die Modell/Auth-Umgebung des Operators bei und übergibt `--no-token-qr`, damit das Startup-Log kein Token enthalten kann. Workspaces werden kanonisiert, relative Runtime-Verzeichnisse werden vor dem Spawn an das Startverzeichnis angeheftet, und Windows-Laufwerk-relative Wurzeln werden gegen das Startlaufwerk aufgelöst. Ein Non-Loopback-Bind erfordert `QWEN_SERVER_TOKEN`; verwenden Sie `qwen serve` direkt, wenn Sie ein ephemeres Token möchten. Das Startup-Log ist `0600` und wird nach einem erfolgreichen Start entfernt. Ohne `--wait` wird ein veröffentlichter Eintrag für ein kurzes Grace-Fenster erneut abgefragt: wenn der Daemon beendet wird oder einen Runtime-Startfehler meldet, gibt der Befehl das Ende des Startup-Logs aus und endet non-zero; eine Runtime, die beim Schließen des Fensters noch bootet, wird als gestartet gemeldet. `--wait` wartet, bis die Runtime bedient (kein `daemon_runtime_starting`-Issue und nicht `error`); ein Timeout behält das Startup-Log und endet non-zero.

Für einen authentifizierten Hintergrund-Daemon mit einem wiederverwendbaren lokalen Credential geben Sie ein stabiles Token über die Umgebung an und aktivieren den Token-Sidecar:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen daemon start --require-auth --save-token --wait
qwen daemon token --port 4170          # das gespeicherte Bearer ausgeben; die Ausgabe als Geheimnis behandeln
qwen daemon token --port 4170 --remove # nur den lokalen Sidecar löschen
```

Bevorzugen Sie `QWEN_SERVER_TOKEN` gegenüber `--token`, das in der Shell-Prozessliste sichtbar ist. `--save-token` erfordert ein explizit angegebenes Token und verweigert den Spawn ohne eines. Der Sidecar befindet sich unter `daemon/daemon-<port>-<pid>.token` im selben Runtime-Verzeichnis wie der Discovery-Eintrag; er ist unter POSIX `0600` und wird niemals in den Discovery-Eintrag oder das Daemon-Log aufgenommen. `qwen daemon stop` entfernt ihn, während `qwen daemon restart` ihn an die Ersatzinstanz weitergibt. `qwen daemon token --remove` löscht die lokale Kopie, ändert oder widerruft aber nicht das Credential des laufenden Daemons; stoppen und starten Sie den Daemon mit einem neuen Token, um es zu rotieren. Gewöhnliches `qwen serve`, einschließlich `--open-with-auth`, schreibt diesen Sidecar nicht.

`qwen daemon restart` stoppt einen registrierten Daemon über `daemon stop` und startet ihn über `daemon start --wait` auf seinem aufgezeichneten Port und Hostnamen neu, mit seinen aufgezeichneten Startup-Workspaces, dem Conversations-Arbeitsverzeichnis-Stamm, dem WebShell-Modus und der `--require-auth`-Einstellung; `--web`/`--no-web` und `--require-auth`/`--no-require-auth` überschreiben den Eintrag. Persistierte Workspace-Registrierungen werden vom neuen Daemon selbst wiederhergestellt, nicht als `--workspace` replayt. Jede andere `qwen serve`-Option (zum Beispiel `--profile`, `--channel`, `--allow-origin` oder Rate-Limits) wird auf den Standard zurückgesetzt, starten Sie also einen Daemon, der mit diesen konfiguriert ist, über `qwen serve` neu. Vor dem Stoppen irgendetwas verweigert restart einen HTTPS-Daemon, einen Startup-Workspace, der nicht mehr existiert, einen Run von innerhalb einer Shell, die der Daemon hostet (wie sein WebShell-Terminal), und einen Bearer-Daemon ohne `--token` oder `QWEN_SERVER_TOKEN`; ein laufender Bearer-Daemon muss das Token akzeptieren, daher rotiert restart niemals das Credential. Ein Token, das nur in einer Workspace-`.env`- oder Einstellungsdatei aufbewahrt wird, wird von `qwen daemon` nicht gelesen. `--force` wird nur an `daemon stop` weitergeleitet, wenn Sie es übergeben. Wenn der aufgezeichnete Port belegt ist, startet der Daemon auf dem nächsten freien Port und restart endet non-zero.

Der von einem aktuellen Daemon aufgezeichnete Conversations-Stamm wird von `daemon restart` beibehalten, auch wenn sich `QWEN_CONVERSATIONS_DIR` in der neu startenden Shell geändert hat. Ältere Discovery-Einträge ohne dieses Feld verwenden die Startumgebung oder den Standard; sie können die vorherige Auswahl nicht garantieren. Um ein anderes Stammverzeichnis zu wählen, stoppen Sie den Daemon und starten Sie ihn mit dem neuen Wert. Siehe [Conversations-Arbeitsverzeichnis](./qwen-serve-config.md#conversations-working-directory) für Persistenz- und Wiederherstellungsanforderungen.

## Daemon-Logdatei

`qwen serve` hängt Diagnoseeinträge über normale Neustarts hinweg am stabilen
aktiven Pfad an:

```
${QWEN_RUNTIME_DIR or ~/.qwen}/debug/daemon/daemon.log
```

Jeder Dateieintrag enthält eine zufällige `runId` pro Start und die Daemon-PID,
sowie sobald der Listener läuft, den tatsächlichen `port=`. Der Header jedes
Stderr-Eintrags beginnt mit `pid=` und nach dem Lauschen mit `port=` (die
Stack-Frames eines Fehlers folgen als eingerückte Fortsetzungszeilen unter
diesem Header), sodass Daemons, die sich einen Log-Sink teilen, pro Eintrag
nach PID filterbar zuordenbar bleiben. Ein erfolgreicher stabiler Owner
aktualisiert auch `debug/daemon/latest` auf `daemon.log` auf Plattformen, die
Symlinks unterstützen. Unter macOS/Linux folgen Sie der Rotation mit:

```bash
tail -F ~/.qwen/debug/daemon/daemon.log
```

Konfigurieren Sie auf anderen Plattformen den Viewer so, dass er den Pfadnamen
nach dem Ersetzen erneut öffnet. Ein Viewer, der nur den alten Datei-Handle
behält, bleibt nach der Rotation auf dem Archiv.

Das Log erfasst Lifecycle-Nachrichten, Routenfehler (mit `route=`- und
`sessionId=`-Kontext), ACP-Child-Stderr und — wenn `QWEN_SERVE_DEBUG=1`
gesetzt ist — zusätzliche Bridge-Breadcrumbs. Lifecycle-Nachrichten, Warnungen
und Fehler, die über `info` / `warn` / `error` geloggt werden, gehen weiterhin
an stderr; für sie ist das Datei-Log **additiv**, kein Ersatz. Der Boot-Eintrag
ist nur in der Datei. ACP-Child-Stderr ist es nicht: die Bridge schreibt jede
Child-Zeile beim Eintreffen an stderr, mit der PID und dem Workspace des
Childs vorangestellt, und zeichnet sie auch in der Datei auf. Ein gesprächiges
Child erzeugt also weiterhin eine externe Erfassung, und diese Änderung
ändert daran nichts.

Die Ausnahmen sind der routinemäßige zugriffsbezogene Eintrag pro Anfrage
(`INFO ... request completed`) und die unten beschriebene aggregierte
`access polls aggregated`-Zusammenfassung; beide haben dieselbe Opt-in-
Regelung. Solange das stabile Datei-Log gesund ist, wird dieser Eintrag nur
in die Datei geschrieben, sodass UI-Polling im Steady-State keine externe
Erfassung erzeugen kann, die keine eigene Rotation hat (`launchd`, `systemd`
oder Shell-Weiterleitung). Lesen Sie diese Einträge mit `tail -F
~/.qwen/debug/daemon/daemon.log`. Access-Einträge für Status 400 und höher
sind WARN und erreichen weiterhin stderr, ebenso wie jeder Access-Eintrag,
wenn das Datei-Log beeinträchtigt ist, wenn dieser Daemon in eine Fallback-
Familie schreibt, oder wenn das Datei-Logging mit `QWEN_DAEMON_LOG_FILE=0`
deaktiviert ist. Ein Eintrag, dessen Dateikopie abgelehnt oder verloren geht,
während der Daemon läuft — Warteschlangendruck, ein fehlgeschlagener Schreib-
vorgang, eine fehlgeschlagene Rotation — erreicht ebenfalls stderr. Ein
Eintrag, der beim Beenden des Prozesses noch in der Warteschlange ist, kann
wie jeder gepufferte Dateischreibvorgang verloren gehen, sodass die letzten
Anfragen vor einem Kill in beiden Zielen fehlen können; dasselbe gilt, wenn
der Stderr-Schreibvorgang selbst fehlschlägt, zum Beispiel wenn das Volume
der Erfassung voll ist. Sobald ein Log-Problem gemeldet wird, spiegelt dieser
Daemon für den Rest seiner Laufzeit wieder Access-Einträge an stderr.

Steady-State-`304 Not Modified`-Polling wird aggregiert statt pro Anfrage
aufgezeichnet. Jede Revalidierung wird pro Route gezählt, und etwa einmal
pro Minute erhält das Log eine `INFO ... access polls aggregated`-Zeile pro
verfolgter Route mit `polls=` und `windowMs=` (gemessen ab dem ersten `304`,
der in diesem Fenster gezählt wurde). Pro Fenster werden höchstens 32
verschiedene Routes verfolgt; darüber hinaus werden die Zähler der am
wenigsten abgefragten Routes in eine einzelne `route=(other routes)`-Zeile
gefaltet und sind nicht mehr individuell sichtbar. Nur `304`-Revalidierungen
werden aggregiert; jeder andere Status, den das Access-Log aufzeichnet, wird
weiterhin pro Anfrage geschrieben, abgesehen von den `GET /health`-, `POST
*/heartbeat`- und erfolgreichen `GET */events`-Ausschlüssen sowie dem
60-Eintrag-/2-pro-Sekunde-Limit des Access-Logs, das überschüssige Zeilen
in eine `access logs suppressed`-Warnung zusammenfasst. Das ausstehende
Fenster wird auch beim Graceful-Shutdown geschrieben.

Fehlgeschlagene Standalone-Session-Erstellung fügt `Standalone session creation failed.` mit der validierten Ziel-`sessionId`, der fehlgeschlagenen `phase`, dem sicheren `reason`, `dispatchState` und `cleanupOutcome` hinzu. Die Child-Erstellung behält die Child-ID und zeichnet den validierten Parent separat als `relatedSessionId` auf. Korrelieren Sie `source_persistence_failed`-Zeilen nach Session-ID für private Source-Acknowledgement- oder Transportdetails; `write_not_confirmed` identifiziert keine Dateisystemursache. Eine abgeschlossene Quarantäne ist von einem Rollback verschieden, und `unknown` stellt keinen Cleanup-Erfolg fest. Öffentliche Fehlercodes und das Retry-Verhalten bleiben unverändert. Diese Diagnosen lassen Roh-Ursachen, Prompts und Source-Payloads weg.

Die aktive Datei rotiert, bevor sie 10 MiB überschreiten würde. Jede Familie
behält vier Archive unter `archive/`, und jeder Dateieintrag ist auf 256 KiB
begrenzt. Die In-Memory-Warteschlange akzeptiert höchstens 4 MiB an
unabgeschlossenem Datei-Payload. Warteschlangendruck, Rotationsfehler oder
Dateisystemfehler können daher Dateikopien verlieren;
`GET /daemon/status?detail=full` zeigt Logger-Gesundheit, Issues und
verworfene Eintrags-/Byte-Zähler.

Nur ein Daemon darf die stabile Familie in einem Log-Namensraum besitzen.
Ein gleichzeitiger Daemon schreibt in
`debug/daemon/runs/run-<runId>/daemon.log`; das Startup-Banner und der
vollständige Status enthalten den maßgeblichen Pfad. `runs/recent-fallback`
ist ein Best-Effort-Locator für eine kürzliche Fallback-Familie und kann
auf eine zeigen, die noch aktiv ist. Ein gesunder Namensraum konvergiert
gegen etwa 100 MiB: etwa 50 MiB für stabil plus eine inaktive Fallback-
Familie. Aktive oder noch nicht veraltete Fallback-Familien werden
aufbewahrt, sodass gleichzeitige Daemons oder Crash/Restart-Stürme
temporär mehr verwenden können.

Ein Runtime-Verzeichnis ist ein Ownership- und Aufbewahrungsnamensraum.
Verwenden Sie unterschiedliche `QWEN_RUNTIME_DIR`-Werte, wenn Daemons
unabhängige Historie benötigen. Neue Daemon-Log-Verzeichnisse sind privat
für den Benutzer (`0700`) und neue Dateien verwenden unter POSIX `0600`.
Es gibt keinen altersbasierten Ablauf.

### Deaktivierung

Setzen Sie `QWEN_DAEMON_LOG_FILE=0` (oder `false`/`off`/`no`), um das
Datei-Logging vollständig zu überspringen. Jeder Eintrag, der vorher
stderr erreicht hat, erreicht es weiterhin, und routinemäßige Access-
Einträge kehren ebenfalls zu stderr zurück, da es keine Datei mehr gibt,
die sie aufnehmen könnte. Diese Einstellung reduziert daher nicht das
Wachstum einer externen Erfassung; sie erhöht es.

### Beziehung zu Session-Debug-Logs

Session-gebundene Debug-Logs (`~/.qwen/debug/<sessionId>.txt` und der
`~/.qwen/debug/latest`-Symlink) sind unabhängig. Das Daemon-Log liegt in
einem benachbarten `daemon/`-Unterverzeichnis; die Debug-Semantik pro
Session wird durch dieses Feature nicht geändert.

### Externe Rotation

Richten Sie keine externe Logrotate-Regel auf das aktive `daemon.log`.
Der Daemon ist der einzige unterstützte Schreiber und Rotator; externes
Umbenennen, Löschen oder Abschneiden invalidiert sein Größenmodell. Das
Kopieren oder Versenden von Einträgen ohne Mutation der Familie ist
sicher. Ältere `serve-<pid>.log`- und
`serve-<pid>-<workspaceHash>.log`-Dateien bleiben unberührt und werden
von der neuen Aufbewahrungsrichtlinie nicht gezählt.
