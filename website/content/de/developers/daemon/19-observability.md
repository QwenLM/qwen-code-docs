# Observability & Debugging

## Overview

`qwen serve` wird derzeit mit **OpenTelemetry Span Instrumentation**, **strukturierten Datei-Logs** (`DaemonLogger`), **Access-Logs pro Request**, Debug-Stderr-Logs, strukturierten Preflight-Zellen und einem In-Memory Permission Audit Ring ausgeliefert. Diese Seite ist ein praktischer Leitfaden zur aktuellen Observability-Oberfläche und den Lücken, die beim Triage zu beachten sind.

## Was heute verfügbar ist

| Bereich                                     | Ort                                       | Zweck                                                                                                                                                                                                                                                                                   |
| ------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `QWEN_SERVE_DEBUG` Stderr-Logs              | `bridge.ts` und Aufrufstellen                     | Umgebungsvariablen-Werte `1` / `true` / `on` / `yes` (Groß-/Kleinschreibung wird ignoriert) geben `qwen serve debug: ...`-Zeilen auf stderr aus.                                                                                                                                                                                  |
| OpenTelemetry Span Instrumentation          | `server.ts` `daemonTelemetryMiddleware`        | Klassifizierte Daemon-API-Requests, die das Telemetrie-Middleware erreichen, werden in `withDaemonRequestSpan` eingehüllt; Attribute umfassen die kanonische Route, Workspace-Hash (wenn aufgelöst), sessionId, clientId und Statuscode. Permission-Routen haben eigene Spans. Der Prompt-Lifecycle wird End-to-End getracet. Die Konfiguration befindet sich in `settings.json` unter `telemetry`. |
| OpenTelemetry Daemon-Perf-Metriken           | `telemetry/*event-loop-lag*`, `daemon-metrics` | Event-Loop-Lag-Gauges für Daemon- und ACP-Child-Prozesse sowie Byte-Histogramme für Daemon-Child-Pipe-Nachrichten.                                                                                                                                                                                 |
| `DaemonLogger` strukturierte Datei-Logs         | `serve/daemon-logger.ts`                       | Hängt an eine stabile, größenrotierte `daemon.log` an. `info`/`warn`/`error`-Datensätze des Aufrufers, die mit einem aktiven, aufzeichnenden, gesampelten OTel-Span ausgegeben werden, enthalten `trace_id` und `span_id`; Dateidatensätze enthalten außerdem `runId` und PID. Der Boot gibt den ausgewählten stabilen/Fallback-Pfad aus; der vollständige Status zeigt Gesundheits-, Problem- und Datei-Kopier-Verlustzähler. |
| Access-Log-Middleware pro Request           | `server/access-log.ts`                         | Loggt Methode/Pfad, Status, Dauer, Session und erste rohe Client-ID nach jedem Request, außer aggregierten `304`-Revalidierungen (siehe die `304`-Polling-Anmerkung unten). Ein 60-Token-Burst / 2-pro-Sekunde-Bucket aggregiert überschüssigen Traffic in fünf feste Statuszähler. Health-, Heartbeat- und erfolgreiche SSE-Ausschlüsse bleiben erhalten. |
| `/health`                                   | `server.ts` Route                              | Liveness-Probe; `?deep=1` gibt erweiterte Details zurück.                                                                                                                                                                                                                                       |
| `/capabilities`                             | `server.ts` Route                              | Preflight-Feature-Discovery. Siehe [`11-capabilities-versioning.md`](./11-capabilities-versioning.md).                                                                                                                                                                                      |
| `/workspace/preflight`                      | Route -> `DaemonStatusProvider`                | Strukturierte Readiness-Zellen: Node-Version, CLI-Entry, ripgrep, git, npm, plus ACP-Level-Zellen, sobald ein Child aktiv ist.                                                                                                                                                                       |
| `/workspace/env`                            | Route -> `DaemonStatusProvider`                | Snapshot der Daemon-Prozess-Umgebungsvariablen. Secret-Umgebungsvariablen melden nur ihre Existenz; Proxy-URL-Credentials werden entfernt.                                                                                                                                                                                    |
| `/workspace/mcp`                            | Route -> bridge extMethod                      | Pool-, Budget- und Refusal-Snapshot.                                                                                                                                                                                                                                                       |
| `/workspace/skills`                 | Route -> retained Daemon-Observation                    | Warm-Reads geben den im Daemon lokalen Katalog sofort mit `snapshot.ageMs` zurück; Background-Revalidierung aktualisiert ihn. Cold-Reads warten auf ACP und dann auf die daemon-lokale Aufzählung. Nicht verfügbare Quellen melden `initialized: false` mit `errors`.                                                                                                      |
| `/workspace/providers`              | Route -> daemon-lokaler Provider (bridge-extMethod-Fallback) | Katalog- und Default-Model-Snapshot aus Workspace-Settings/Env, unabhängig von Child-Liveness; `acpChannelLive` meldet dies. `initialized` ist `true` bei Erfolg und `false` mit einem `errors`-Eintrag, wenn Settings oder Model-Konfiguration nicht aufgelöst werden können.                                                                                            |
| Pro-Session SSE                             | `GET /session/:id/events`                      | Echtzeit-Event-Stream.                                                                                                                                                                                                                                                                   |
| Web Shell UI                                | `GET /` (`packages/cli/src/serve/web-shell-static.ts`) | Browser-UI, das aus den gebündelten Web-Shell-Assets bereitgestellt wird: Chat, Session-Liste, Workspace-Inspektor und Permission-UX. Auf Loopback ist `http://127.0.0.1:4170/` der schnellste End-to-End-Validierungspfad, ohne SDK-Code schreiben zu müssen. Registrierungsregeln finden sich in [`02-serve-runtime.md`](./02-serve-runtime.md). |
| `PermissionAuditRing`                       | `permission-audit.ts`                          | In-Memory FIFO mit 512 Permission-Entscheidungen.                                                                                                                                                                                                                                               |
| Mediator `decisionReason` Audit             | `permissionMediator.ts`                        | Interne strukturierte Aufzeichnung, die erklärt, warum eine Permission-Anfrage zu diesem Ergebnis geführt hat.                                                                                                                                                                                                   |

## Was derzeit nicht verfügbar ist

- **Kein Prometheus- / Metrik-Endpunkt.** OTel-Metriken können exportiert werden, aber der Daemon stellt keinen Prometheus-Scrape-Endpunkt bereit.
- **Kein externes Audit-Sink für `PermissionAuditRing`.** Der Ring existiert, aber Fan-out-Hooks zu SIEM oder externem Speicher sind nicht verbunden.

## Debugging-Rezepte

### 1. Ist der Daemon aktiv?

```bash
curl -s http://127.0.0.1:4170/health
# {"status":"ok"}

curl -s 'http://127.0.0.1:4170/health?deep=1' | jq
# {"status":"ok","workspaceCount":N,"sessions":N,...}
```

Deep-Health summiert alle verwalteten Workspace-Runtimes auf, einschließlich Runtimes, die noch drainen. Es ist ein informativer Counter-Snapshot, keine Workspace-spezifische Readiness; verwende `/daemon/status`, wenn individuelle Workspace- oder Transport-Diagnosen relevant sind.

Ein 401 auf Loopback bedeutet, dass `--require-auth` wahrscheinlich aktiviert ist. Verwende `QWEN_SERVE_DEBUG=1` beim Start, um die Boot-Logs zu sehen.

### 2. Welche Features werden bereitgestellt?

```bash
curl -s http://127.0.0.1:4170/capabilities | jq
```

Prüfe `mcp_workspace_pool` (F2-Pool an?), `require_auth` (abgesichert?), `permission_mediation.modes` (unterstützte Policies) und `policy.permission` (aktive Policy).

### 3. Ist die Daemon-Host-Readiness in Ordnung?

```bash
curl -s http://127.0.0.1:4170/workspace/preflight | jq
```

Zellen mit `status: 'not_started'` sind auf ACP-Level und werden erst befüllt, nachdem die erste Session angehängt wurde. Zellen mit `status: 'fail'` enthalten eine geschlossene `errorKind`; leite die strukturierte Abhilfe aus [`18-error-taxonomy.md`](./18-error-taxonomy.md) ab.

### 4. Session-SSE-Stream tailen

```bash
curl -N -H 'Accept: text/event-stream' \
     -H 'Authorization: Bearer XYZ' \
     -H 'X-Qwen-Client-Id: debug-tail' \
     -H 'Last-Event-ID: 0' \
     'http://127.0.0.1:4170/session/<sid>/events'
```

`-N` deaktiviert das curl Output-Buffering. `Last-Event-ID: 0` fordert ein Replay für Ring-Events mit `id > 0` an.

### 5. Warum wurde eine Permission-Anfrage so aufgelöst?

`PermissionAuditRing` ist In-Memory und hat derzeit keine HTTP-Oberfläche. Aktiviere `QWEN_SERVE_DEBUG=1` und reproduziere das Problem; der Mediator gibt strukturierte Zeilen für jeden Vote und jede Entscheidung aus, einschließlich `decisionReason.type`. Ein späterer PR kann den Ring über HTTP verfügbar machen.

### 6. Welcher Consumer ist langsam?

`slow_client_warning` wird einmal pro Overflow-Episode ausgelöst, wenn die Queue 75 % erreicht. Abonniere den Session-SSE-Stream und suche nach dem synthetischen Frame; die Payload enthält `queueSize`, `maxQueued` und `lastEventId`. Wiederholte Warnungen deuten auf einen festsitzenden Consumer hin, normalerweise eine blockierte SDK-`for await`-Schleife.

### 7. Warum wurde ein MCP-Server abgelehnt?

Kombiniere `/workspace/mcp` pro Zelle `disabledReason: 'budget'`, die `refusedServerNames`-Liste und `mcp_child_refused_batch` SSE-Events. Vergleiche sie mit `/capabilities` `mcp_guardrails.modes` (`enforce` aktiv?) und dem Live-Status von `--mcp-client-budget`, sichtbar über `getReservedSlots()`.

### 8. Der Daemon fährt nicht herunter

Das erste Signal löst einen Graceful Shutdown aus (siehe [`02-serve-runtime.md`](./02-serve-runtime.md)). Wenn es nach 10s hängt, prüfe:

- ACP-Child-Prozess hat nicht auf Graceful Close reagiert.
- Lange SSE-Verbindungen hielten HTTP `server.close()` über `SHUTDOWN_FORCE_CLOSE_MS` (5s) hinaus offen.

Ein **zweites** SIGTERM/SIGINT löst absichtlich `bridge.killAllSync()` + `process.exit(1)` aus.

### 9. Ist der Daemon-Event-Loop, die Prompt-Queue oder die ACP-Pipe überlastet?

`GET /daemon/status` kann `runtime.perf` enthalten, wenn die Production-Daemon-Runtime den Perf-Snapshot-Provider injiziert:

```json
{
  "runtime": {
    "perf": {
      "eventLoop": { "meanMs": 1.2, "p50Ms": 1.0, "p99Ms": 9.5, "maxMs": 25 },
      "promptQueueWait": { "count": 3, "meanMs": 12.5, "maxMs": 35, "lastMs": 4 },
      "pipe": {
        "inbound": { "count": 42, "totalBytes": 100000, "maxBytes": 12000 },
        "outbound": { "count": 41, "totalBytes": 90000, "maxBytes": 11000 }
      }
    }
  }
}
```

Die Status-Payload ist nur für den Daemon. `promptQueueWait` fasst die im Daemon-Prozess beobachteten Prompt-FIFO-Queue-Wartezeit-Samples zusammen. Der ACP-Child-Event-Loop-Lag wird absichtlich nicht in `/daemon/status` aggregiert; er ist über den OTel-Gauge `qwen-code.acp.event_loop.lag` und über Stderr-Stall-Zeilen sichtbar, die in die Daemon-Logs weitergeleitet werden.

Neue OTel-Metriknamen:

- `qwen-code.daemon.event_loop.lag`, Gauge in Millisekunden mit `stat=mean|p50|p99|max`.
- `qwen-code.acp.event_loop.lag`, Gauge in Millisekunden mit `stat=mean|p50|p99|max`.
- `qwen-code.daemon.prompt.queue_wait`, Histogram in Millisekunden.
- `qwen-code.daemon.pipe.message_bytes`, Histogram in Bytes mit `direction=inbound|outbound`.

### 10. Hat die Datei-Protokollierung Datensätze verloren oder ist sie degradiert?

Verwende den vollständigen Daemon-Status:

```bash
curl -s 'http://127.0.0.1:4170/daemon/status?detail=full' | \
  jq '{status, issues, daemon: {runId: .daemon.runId, logMode: .daemon.logMode, logHealth: .daemon.logHealth, logPath: .daemon.logPath, logIssues: .daemon.logIssues, droppedRecords: .daemon.logDroppedRecords, droppedBytes: .daemon.logDroppedBytes}}'
```

`stable` ist der normale Owner, `fallback` bedeutet, dass ein anderer Daemon die stabile Familie besitzt, und `stderr-only` bedeutet, dass die Datei-Protokollierung deaktiviert oder nicht verfügbar ist. `fallback/ok` ist unter beabsichtigter Nebenläufigkeit zu erwarten. Eine `daemon_log_degraded`-Warnung enthält keinen Pfad; fordere vollständige Details an, um den tatsächlichen Pfad und die Logger-Issue-Codes zu erhalten. Verwende `runId`, um Neustarts innerhalb der stabilen Datei zu trennen.

### 11. Steht der Daemon unter Memory-Druck?

```bash
curl -s 'http://127.0.0.1:4170/daemon/status' | \
  jq '.runtime.memory.pressure'
```

`level` ist `normal` / `soft` / `hard` / `critical`, klassifiziert aus `ratio` —
dem schlechteren Wert aus `rssRatio` (RSS gegen erkanntes Cgroup/Host-Speicherlimit,
das ist, was der OOM-Killer beobachtet) und `heapRatio` (V8-Heap-Nutzung gegen
`heap_size_limit` dieses Prozesses — der gesamte Heap, nicht nur der Old-Space,
den `--max-old-space-size` benennt). `source` gibt an, welcher Wert ihn erzeugt hat.
Prüfe `source` vor Aktionen: `unknown` bedeutet, dass der Daemon keine Seite
messen konnte, `normal` ist dort also das Fehlen eines Messwerts, kein
Gesundheitsbeweis. Eine Seite wird nur gemeldet, wenn sowohl Zähler als auch
Nenner verwendbar waren, `source` unterscheidet also auch ein Null-`rssBytes` /
`heapUsedBytes` von einem echten Wert.

Bei `hard` oder `critical` Pressure gibt der bestehende Metrics-Sampler berechtigte detached-retention-Einträge älteste-zuerst durch den Conditional-Close-Guard des Childs frei. Attached Sessions und gemeldete Hintergrund-Arbeit bleiben geschützt. `--memory-pressure-mode off` deaktiviert Pressure-Issues und diese Rückgewinnung, während der Readout verfügbar bleibt; prompt-settled Retention ohne detached-retention-Markierung bleibt unverändert.

**`rssRatio` ist nur so gut wie ihr Nenner, und
`limits.memory.availableMemorySource` ist die Note dafür.** Unter einer Cgroup
(`constrained`) ist es exakt das Limit, das der OOM-Killer durchsetzt, die Ratio
bedeutet also, was sie sagt. Auf Bare-Metal (`host`) ist es die Größe der
gesamten Maschine, während der Daemon tatsächlich abstirbt, wenn die _Maschine_
keinen Speicher mehr hat — was von jedem anderen Prozess auf der Kiste abhängt.
Ein Daemon, der 20 % eines 64-GB-Hosts neben einem 55-GB-Nachbarn hält, meldet
`level: normal, source: rss` bis er getötet wird. Unter `source: 'host'` ist
`rssRatio` als **Untergrenze** des tatsächlichen Drucks zu lesen. Das ist
unabhängig von unkalibrierten Schwellwerten: Keine Schwellwertwahl korrigiert
einen Nenner, der das Falsche misst.

Zwei weitere Dinge, die dies **nicht** abdeckt. Es ist nur der Daemon-**Root**-Prozess,
ein Daemon, dessen `qwen --acp`-Children die Wachstumstreiber sind, kann durchgehend
`normal` melden — lies `runtime.memory.children` daneben, das den RSS der live
Children summiert (und über `sampled` angibt, wie viele tatsächlich gemeldet haben).
Und steigender Pressure löst eine `daemon_memory_pressure`-Warnung aus, separat von der oben beschriebenen begrenzten detached-retention-Rückgewinnung; es gibt keinen allgemeinen Heap-Reduktionsmechanismus.

Unter `--memory-pressure-mode off` wird jeder obige Wert weiterhin gemeldet und
das Issue nicht ausgelöst, der Top-Level-`status` bleibt also, was er gewesen
wäre. Verwende `off` beim Kalibrieren der Schwellwerte gegen eine reale
Workload, oder wenn du auf `status` alertest und kein unkalibriertes Signal ihn
verändern soll.

### 12. Warum ist ein Hosted Turn langsam, bis er das Modell erreicht?

Starte das Hosted Harness mit `QWEN_SERVE_DEBUG=1`. Es schreibt pro Prompt eine `qwen serve debug: Hosted Turn timing {...}`-Zeile, beim ersten Model-Event oder wenn der Turn ohne eines endet:

- `receivedAt`: wann der Work-Poll den Prompt empfangen hat, in Epoch-Millisekunden. Jede andere Zeit in der Zeile ist in Millisekunden danach. Eine Push-Anfrage startet an ihrer Route.
- `marks`: `route`, `ready` (MCP und Hooks), `admitted` (Input committed, 202 als nächstes gesendet), `inputCommitted` (User-Nachricht), `modelSetup`, `configLoaded`, `configInitialized`, `authReady`, `requestPrepared`, `modelStarted` (Recovery-Snapshot committed, Provider-Aufruf als nächstes), dann `firstEvent` oder `ended`. Eine Mark, die der Turn nicht erreicht hat, fehlt.
- `store`: der Session Store meldet den Turn als gestartet, jeweils mit seinem Start-`at` und seiner Zeit bis zu den Response-Headern `ms`. Ein noch offener Aufruf hat kein `ms`. Die Liste endet, wenn die Zeile geschrieben wird, spätere Aufrufe des Turns sind also nicht enthalten.
- `loopBusyMs` und `loopUtilization`: wie beschäftigt der Event-Loop ab `route` war, für alle Sessions zusammen.

Wenn eine gequeuete Nachricht einem laufenden Turn beitritt, schreibt das Harness eine `qwen serve debug: Hosted guidance timing {...}`-Zeile. Sie deckt die Pause zwischen zwei Replies desselben Turns ab. Die Zeile hat dieselben Felder:

- `receivedAt` ist, wann der Claim, der die Nachricht gefunden hat, gestartet ist.
- Seine Marks sind:
  - `claimed`;
  - `assistantCommitted` (der Datensatz der vorherigen Reply);
  - `guidanceCommitted` (die gequeueten Nachrichten);
  - `requestPrepared`, `modelStarted` und `firstEvent` für die nächste Model-Anfrage;
  - `toolsExecuted`, wenn diese Anfrage Tools aufruft;
  - `firstText`, wenn der erste Text der nächsten Reply das Harness erreicht, oder `ended`.
- `store` listet die dazwischen gemachten Aufrufe: die Claims, die Commits und die Tool-Aufrufe.

Jedes Create oder Load, das einen Cold-Open-Slot belegt, schreibt eine `qwen serve debug: Hosted cold open timing {...}`-Zeile, wenn es den Slot freigibt, unabhängig davon, ob der Open erfolgreich war. Sie hat dieselben Felder ohne `promptId` und fügt `status` hinzu, den HTTP-Status der Route-Antwort. Ihr `receivedAt` ist, wann die Route gestartet ist. Ihre Marks sind `slot`, `writer` (Writer erworben), `journal` (Journal zurückgelesen), `recovered` (Journal replayed und Activation installiert), `sessionDiagnostics` und `executionDiagnostics` (Model-Nutzung und Ausführungsdiagnostik wiederhergestellt, wenn der Store sie unterstützt) und `ended`.

Eine `qwen serve debug: Hosted event loop delay {...}`-Zeile alle 5 Sekunden gibt die Verzögerung seit der vorherigen Zeile an. Sie enthält das 20-ms-Sampling-Intervall, ein idle Prozess meldet also etwa 20. Ihre `utilization` ist die Event-Loop-Auslastung über dasselbe Intervall.

Um zu sehen, wie lange ein Store-Aufruf gewartet hat, bevor Java ihn bearbeitet hat, aktiviere das Tomcat Access Log auf der Control Plane mit einem Pattern wie `%{begin:msec}t %D %m %U` und vergleiche seine Begin-Zeit mit `receivedAt + at`. Die Uhren der Hosts müssen übereinstimmen.

## Ablauf

### Typischer Triage-Ablauf

```mermaid
flowchart TD
    A[User meldet Problem] --> B{Daemon aktiv?}
    B -->|no| BD[Prozess prüfen; Boot-Logs prüfen]
    B -->|yes| C{Capabilities entsprechen den Erwartungen?}
    C -->|no| CD["--require-auth, QWEN_SERVE_NO_MCP_POOL, settings.json prüfen"]
    C -->|yes| D{Preflight komplett grün?}
    D -->|no| DD["errorKind-Zelle beheben"]
    D -->|yes| E{Problem ist session-spezifisch?}
    E -->|yes| ES["SSE für diese Session tailen;<br/>QWEN_SERVE_DEBUG=1 + reproduzieren"]
    E -->|no| EW["/workspace/mcp prüfen,<br/>/workspace/env"]
```

## State und Lifecycle

- `QWEN_SERVE_DEBUG` wird bei jeder Prüfung über `isServeDebugMode()` aus `debug-mode.ts` gelesen; das Umschalten erfordert keinen Neustart. Boot-Logs sind nicht verfügbar, außer die Umgebungsvariable wurde beim Boot gesetzt.
- `PermissionAuditRing` ist auf 512 FIFO-Einträge begrenzt; ältere Einträge werden stillschweigend verworfen.
- `DaemonStatusProvider` baut Zellen pro Request neu auf und cachet nicht; vermeide unnötiges Hochfrequenz-Polling.
## Abhängigkeiten

- `process.stderr.write` für Debug-Ausgaben auf stderr.
- `DaemonLogger` für strukturierte Datei-Logs.
- OpenTelemetry SDK über `initializeTelemetry` und `createDaemonBridgeTelemetry`.
- `node:perf_hooks.monitorEventLoopDelay` für Gauges zur Daemon- und ACP-Event-Loop-Verzögerung.
- `node:process` zur Inspektion von Umgebungsvariablen und Signalen.

## Konfiguration

| Einstellung                     | Auswirkung                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| `QWEN_SERVE_DEBUG`              | Aktiviert ausführliche Stderr-Logs. Siehe [`17-configuration.md`](./17-configuration.md).  |
| `settings.json` `telemetry`     | Steuert das OTel-Verhalten: `enabled`, `otlpEndpoint`, `otlpProtocol` und signal-spezifische Endpunkte. |
| `DaemonLogger`-Logpfad          | Stabile `debug/daemon/daemon.log` oder ein run-spezifischer Fallback, der beim Boot ausgewählt wird. |
| `PermissionAuditRing`-Größe     | Derzeit fest auf 512 hartcodiert.                                                          |
| `slow_client_warning`-Schwellenwert | `0.75` / `0.375`, hartcodiert in `eventBus.ts`.                                        |

## Einschränkungen und bekannte Grenzen

- **DaemonLogger-Datei-Logs sind strukturierter Text**, dessen `trace_id`-, `span_id`-, `route`-, `sessionId`- und `clientId`-Felder mit einem regulären Ausdruck durchsucht oder extrahiert werden können. `info`/`warn`/`error`-Datensätze des Aufrufers enthalten Trace-Felder nur, wenn der Log-Aufruf mit einem aktiven, aufzeichnenden, gesampelten OTel-Span läuft. `raw`- und Boot-Datensätze, Datei-Drop-Zusammenfassungen und Access-Log-Unterdrückungszusammenfassungen lassen sie absichtlich weg. Korrelation ist Best-Effort: Exporter-Ausfälle können einen gesampelten Trace im Backend nicht verfügbar machen. Diese hochfrequenten Identifikatoren dienen der diagnostischen Suche, nicht als Metrik-Labels oder Aggregation. `QWEN_SERVE_DEBUG`-Stderr-Logs bleiben unstrukturierter Text.
- **Akzeptierte Prompt-, Continuation- und Cancellation-Mutationen haben Lifecycle-Logs.** `prompt enqueued`, `continuation enqueued` und `cancel sent` enthalten `sessionId`, `promptId` (falls zutreffend) und `clientId` (falls angegeben); Prompt-Inhalt wird nicht geloggt. Verwende eine eigene, stabile Client-ID für jeden unabhängigen Controller. Controller, die absichtlich eine ID teilen, sind in diesen Datensätzen nicht unterscheidbar.
- **DaemonLogger-Retention ist größenbasiert, nicht altersbasiert.** Die aktive Datei und vier Archive sind pro Familie begrenzt; lebende Fallback-Owner werden niemals gelöscht.
- **Access-Summaries sind bewusste Verlustbuchhaltung.** Eine WARN-`access logs suppressed`-Meldung repräsentiert einzelne Access-Datensätze, die sowohl von stderr als auch von der Datei weggelassen wurden; sie bedeutet nicht, dass HTTP-Requests verworfen wurden.
- **Steady-State-`304`-Polling wird aggregiert, nicht verloren.** Eine `304`-Antwort wird pro Route gezählt statt pro Request protokolliert. Das 60-s-Fenster beginnt bei der ersten gezählten `304`; nach seinem Ablauf emittiert die nächste `304` eine INFO-`access polls aggregated`-Zeile pro Route mit `polls`, `status=304` und der verstrichenen Zeit seit der ersten gezählten `304` des Fensters als `windowMs` und gehört dann zum neuen Fenster. Maximal 32 Route-Keys werden getrackt; ein neuer Key bei Sättigung verdrängt einen am wenigsten gepollten Key in den einzigen `(other routes)`-Overflow, während bereits getrackte Keys weiter hochzählen. Abgeschnittene Keys tragen `routeOriginalBytes`. Eine `304` verbraucht kein Rate-Limit-Token und wird nicht als Suppression gezählt, diese Zusammenfassung ist also eine Volumenreduktion, nicht die Verlustbuchhaltung oben; sie gibt allerdings eine bereits ausstehende `access logs suppressed`-Zusammenfassung aus beiden Budgets frei, wobei jedes sein eigenes Token belastet, und die Freigabe einer Reject-Zusammenfassung verbraucht niemals ein Operator-Token. Jeder andere Status, einschließlich anderer 3xx, behält seinen pro-Request-Datensatz. Das Fenster wird durch die nächste `304` oder durch das Graceful-Shutdown-Siegel geleert, niemals durch einen Timer. Siehe [Access-Log 304 Poll Aggregation](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-12-09-access-log-304-aggregation.md).
- **Ein regulärer Access-Datensatz ist file-only bei einem gesunden stabilen Sink.** Das Access Log opt-in pro Aufruf mit `{ accessLog: true }`, ein unabhängiger Aufrufer, der denselben `request completed`-Text loggt, spiegelt also weiterhin; die Policy liest dieses Flag, nicht die Nachricht. Ein geopt-in INFO-Datensatz erreicht stderr, wenn der Logger nicht `stable` ist, ein Issue meldet (Health `degraded`) oder nach `close()` keine Datei-Datensätze mehr akzeptiert. WARN/ERROR-Access-Datensätze (Status >= 400) und jeder andere `info`/`warn`/`error`-Datensatz behalten ihre stderr-Kopie in allen Modi, eine externe Supervisor-Erfassung bleibt also nützlich für Lifecycle und Fehler, während steady-state Polling sie nicht mehr vergrößert; `raw`-, Boot- und Datei-Drop-Zusammenfassungs-Datensätze bleiben file-only, wie zuvor. Der Datei-Datensatz ist unverändert, einschließlich seiner Trace-Felder. Siehe [Daemon Access-Log stderr Mirror Policy](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-12-09-daemon-access-log-stderr-mirror.md).
- **Access-Datensatz-Verlustfenster sind begrenzt, nicht eliminiert.** Nur ein unterdrückter Access-Datensatz trägt den Drop-Point-Fallback: wenn der laufende Daemon seine Datei-Kopie verweigert oder verliert (Queue-Overflow, vergifteter Sink, fehlgeschlagener Append oder Rotation), wird dieser Datensatz erneut auf stderr ausgegeben, und eine wiederhergestellte Kopie kann nach den dahinter gequeueten Datensätzen eintreffen. `raw()` übergibt keinen Fallback, eine verworfene ACP-Child-stderr-Zeile oder Datei-Drop-Zusammenfassung wird also in `droppedRecords` gezählt und ist verloren; der stderr-Forwarder der Bridge schreibt jede Child-Zeile selbst nach `process.stderr`, bevor er sie an `raw()` übergibt, Child-stderr erreicht also unabhängig von dieser Policy eine externe Erfassung. Issues sind kumulativ für den Run, ein einzelner Fehler stellt also das Mirroring für den Rest der Lebensdauer dieses Daemons wieder her. Ein Datensatz, der noch gequeuelt ist, wenn der Prozess endet — SIGKILL oder `process.exit()` nach Ablauf eines begrenzten Shutdown-Drains — ist aus beiden Sinks verloren, im Gegensatz zu einem Datensatz, der seine synchrone stderr-Kopie behalten hat. stderr selbst kann ebenfalls fehlschlagen (EPIPE, ein geschlossener Deskriptor, ein volles Capture-Volumen); ein unterdrückter Datensatz verliert seine Datei-Kopie nicht mehr an einen werfenden stderr-Write zur Emit-Zeit, aber ein Datensatz, dessen Datei-Kopie verloren geht und dessen Fallback-stderr-Write ebenfalls fehlschlägt, ist aus beiden verloren.
- **Externes Logrotate darf die aktive Familie nicht verändern.** Verwende einen Shipper, der liest/kopiert und den stabilen Pfadnamen nach dem Ersetzen wieder öffnet.
- **OpenTelemetry-Spans enthalten eine anfragebezogene Korrelation.** Klassifizierte Daemon-API-Requests, die Bearer-Authentifizierung, Rate-Limiting und Body-Parsing passieren, tragen die Attribute kanonische Route, sessionId, clientId und (eindeutig aufgelöst) `qwen-code.workspace.hash`. Requests, die von einem früheren Middleware-Gate abgelehnt wurden, haben diese Request-Spans nicht.
- **HTTP-Metriken sind daemon-global.** OpenTelemetry-HTTP-Request-Metriken und der Web-Shell-Status-Metriken-Ring enthalten keine Workspace-Dimension. Eine erfolgreiche Session-SSE-Verbindung hat einen Request-Span, wird aber von gewöhnlichen Request-Count/Duration-Metriken ausgeschlossen, da ihre Lebensdauer keine Request-Latenz ist; fehlgeschlagene SSE-Handshakes werden normal gezählt.
- **`runtime.perf` ist nur für den Daemon.** Die Event-Loop-Verzögerung von Child-Prozessen wird dort absichtlich nicht berichtet; verwende OTel oder weitergeleitete Stderr-Stall-Warnungen für ACP-Child-Stalls.
- **`/workspace/preflight`-Zellen auf ACP-Ebene erfordern eine aktive Sitzung.** Bei einem inaktiven Daemon können Auth / MCP / Skills / Providers den `status: 'not_started'` anzeigen; dies ist das erwartete Verhalten.
- **`/workspace/env` meldet nur das Vorhandensein von Secrets, nicht deren Werte.** Exponiere die Antwort nicht, wenn schon das bloße Vorhandensein eines Secrets sensibel ist.
- **Der Audit-Ring ist prozesslokal** und die Historie geht bei einem Daemon-Neustart verloren.
- **Hier ist kein Load-Test-Rezept dokumentiert.** Die Performance-Baseline befindet sich im Branch `test/perf-daemon-baseline`.

## Referenzen

- `packages/cli/src/serve/daemon-status-provider.ts`
- `packages/cli/src/serve/daemon-logger.ts` (`DaemonLogger`, `buildDaemonLogLine`)
- `packages/cli/src/serve/debug-mode.ts` (`isServeDebugMode`)
- `packages/acp-bridge/src/permissionMediator.ts` (`PermissionDecisionReason`)
- `packages/cli/src/serve/server.ts` (`daemonTelemetryMiddleware`, Access-Log-Middleware)
- Konfiguration: [`17-configuration.md`](./17-configuration.md)
- Fehler-Taxonomie: [`18-error-taxonomy.md`](./18-error-taxonomy.md)
- Benutzer-Operations-Leitfaden: [`../../users/qwen-serve-manage.md`](../../users/qwen-serve-manage.md)