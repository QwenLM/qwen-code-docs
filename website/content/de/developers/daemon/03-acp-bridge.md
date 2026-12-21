# ACP Bridge

## Übersicht

`packages/acp-bridge/` bildet die Grenze zwischen der HTTP-Schicht des Daemons und dem ACP-Kindprozess. Es wird von `packages/cli/src/serve/` (dem `qwen serve`-Daemon) konsumiert und wurde in #4175 F1 Schritt 3 extrahiert, damit zukünftige Konsumenten (`channels/base/AcpBridge.ts`, der VS Code IDE Companion) dieselbe Bridge-Kernlogik nutzen können, ohne auf das CLI-Paket zugreifen zu müssen.

Jede aktive `WorkspaceRuntime` besitzt eine `HttpAcpBridge`-Instanz. Die Produktion versucht, das vertrauenswürdige primäre Child aus Kompatibilitätsgründen vorzuwärmen; vertrauenswürdige Secondaries öffnen ihren `AcpChannel` beim ersten Runtime-Kommando oder der ersten Session, und nicht vertrauenswürdige Secondaries können ACP nicht starten. Legacy-Primary-Routen behalten ihr bestehendes Kompatibilitätsverhalten. Innerhalb der Runtime stellt die Bridge gemultiplexte Sessions über den Channel, sessionbezogene `EventBus`-Instanzen, einen `MultiClientPermissionMediator`, einen `BridgeFileSystem`-Adapter sowie ACP-orientierte Helper (`spawnOrAttach`, `loadSession`, `resumeSession`, `sendPrompt`, `cancelSession`, `respondToPermission` sowie extMethod-RPCs für Workspace-Status und MCP-Restart) bereit. Bridges und Kindprozesse werden niemals über Workspace-Runtimes hinweg geteilt.

## Verantwortlichkeiten

- Starten oder Anhängen an den ACP-Kindprozess über eine austauschbare `ChannelFactory`. Standard-Factory: `defaultSpawnChannelFactory` (Subprozess `qwen --acp`). Tests injizieren `inMemoryChannel`.
- Verwalten von `aliveChannels` (Channel-Registry) und `byId` (Session-Registry).
- Multiplexen von N HTTP-seitigen Sessions auf einen ACP-Kindprozess via `connection.newSession()`.
- Serialisieren von sessionbezogenen Prompts über `promptQueue` (ACP erzwingt einen aktiven Prompt pro Session).
- Sessionbezogener FIFO für `setSessionModel`-Aufrufe, damit gleichzeitige Attaches mit unterschiedlichen Modellen nicht beim Agenten zu Race Conditions führen.
- Sessionbezogener `EventBus`, der `GET /session/:id/events` antreibt (siehe [`10-event-bus.md`](./10-event-bus.md)).
- Permission-Flow: `BridgeClient.requestPermission` → `MultiClientPermissionMediator.request` → Fan-out → Vote-Sammlung → ACP-Antwort (siehe [`04-permission-mediation.md`](./04-permission-mediation.md)).
- Datei-I/O: `BridgeFileSystem`-Adapter für ACP-Lese- und Schreibvorgänge; Same-Host-Daemon-Runtimes bewerben `readTextFile: false`, sodass normale Text-Lesevorgänge im Child bleiben, während finale Text-Schreibvorgänge delegiert bleiben (siehe [`07-workspace-filesystem.md`](./07-workspace-filesystem.md)).
- extMethod-RPCs für Workspace-weiten Status (`/workspace/mcp`, `/workspace/skills`, `/workspace/providers`), MCP-Restart und den optionalen privaten Managed-Tool-Guard-Callback.
- Lifecycle: Graceful `shutdown()` mit `KILL_HARD_DEADLINE_MS` (10s) pro Channel; synchrones `killAllSync()` für erzwungenes Beenden beim zweiten Signal.

## Architektur

**Öffentlicher Einstiegspunkt**: `createHttpAcpBridge(opts: BridgeOptions): HttpAcpBridge` in `packages/acp-bridge/src/bridge.ts`.

**Wichtige Typen**:

| Type                            | File                    | Role                                                                                                                                                                                                                  |
| ------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HttpAcpBridge`                 | `bridgeTypes.ts`        | Öffentliche Schnittstelle: `spawnOrAttach`, `loadSession`, `resumeSession`, `sendPrompt`, `cancelSession`, `subscribeEvents`, `respondToPermission`, `getWorkspaceMcpStatus`, `restartMcpServer`, `shutdown`, `killAllSync`, … |
| `BridgeSession`                 | `bridgeTypes.ts`        | `{ sessionId, workspaceCwd, attached, clientId?, createdAt? }` wird an HTTP-Handler zurückgegeben.                                                                                                                             |
| `BridgeOptions`                 | `bridgeOptions.ts`      | Konfiguration zur Erstellungszeit (siehe [Configuration](#configuration)).                                                                                                                                                       |
| `AcpChannel`                    | `channel.ts`            | `{ stream, kill(), killSync(), exited }` – ein ACP-NDJSON-Channel.                                                                                                                                                    |
| `ChannelFactory`                | `channel.ts`            | `(workspaceCwd, childEnvOverrides?) => Promise<AcpChannel>`.                                                                                                                                                          |
| `BridgeClient`                  | `bridgeClient.ts`       | Kapselt eine ACP `ClientSideConnection`; implementiert ACP `Client` (`requestPermission`, `readTextFile`, `writeTextFile`, `sessionUpdate`, `extNotification`).                                                             |
| `EventBus`                      | `eventBus.ts`           | Sessionbezogener In-Memory-Pub/Sub. Siehe [`10-event-bus.md`](./10-event-bus.md).                                                                                                                                            |
| `MultiClientPermissionMediator` | `permissionMediator.ts` | Mediator mit vier Richtlinien. Siehe [`04-permission-mediation.md`](./04-permission-mediation.md).                                                                                                                               |

**Interner Zustand (über Closure in `createHttpAcpBridge` gebunden)**:

| State           | Shape                           | Purpose                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aliveChannels` | `Map<string, ChannelInfo>`      | Channel-Registry, gekeyed nach Channel-ID. Jede `ChannelInfo` enthält `channel`, `connection`, `client` (ein `BridgeClient` pro Channel), `sessionIds: Set<string>`, `pendingRestoreIds`, `statusClosedReject?`, `isDying: boolean`.                                                                                                                                                                            |
| `byId`          | `Map<string, SessionEntry>`     | Session-Registry, gekeyed nach sessionId. Jeder `SessionEntry` enthält `channel`, `connection`, `events: EventBus`, `promptQueue: Promise<void>`, `modelChangeQueue: Promise<void>`, `pendingPermissionIds: Set<string>`, `clientIds: Map<string, count>`, `activePromptOriginatorClientId?`, `attachCount`, `spawnOwnerWantedKill`, `restoreState?`, `sessionLastSeenAt?`, `clientLastSeenAt: Map<string, ms>`. |
| `defaultEntry`  | `SessionEntry \| null`          | Die "einzelne" Session, die bei `sessionScope: 'single'` verwendet wird.                                                                                                                                                                                                                                                                                                                                                 |
| `defaultPolicy` | `PermissionPolicy`              | Konfiguriert über `BridgeOptions.permissionPolicy`.                                                                                                                                                                                                                                                                                                                                                         |
| `mediator`      | `MultiClientPermissionMediator` | Eine Instanz pro Bridge.                                                                                                                                                                                                                                                                                                                                                                                 |
| Constants       | —                               | `DEFAULT_INIT_TIMEOUT_MS = 10_000`, `MCP_RESTART_TIMEOUT_MS = 300_000`, `DEFAULT_MAX_SESSIONS = 128`, `MAX_EVENT_RING_SIZE = 1_000_000`, `DEFAULT_PERMISSION_TIMEOUT_MS = 0`, `DEFAULT_MAX_PENDING_PER_SESSION = 64`.                                                                                                                                                                                  |

**`isDying`-Invariante**: Jeder Teardown-Pfad muss `ChannelInfo.isDying = true` synchron **vor** dem Awaiting von `channel.kill()` setzen. `ensureChannel` behandelt einen sterbenden Channel als nicht vorhanden und startet einen neuen. Ohne dieses Flag würde ein gleichzeitiger `spawnOrAttach`, der während des SIGTERM-Grace-Windows (bis zu 10s) eintrifft, an einen Transport anhängen, der gleich geschlossen wird, und die sessionId des Aufrufers würde bei jedem Folgeaufruf ein 404 zurückgeben. Teardown umfasst Initialisierungsfehler, fehlgeschlagene Empty-Channel-Spawns, Workspace-Idle-Expiry und Shutdown; das Schließen der letzten Session gibt nur deren Lease frei und plant die Workspace-Idle-Policy.

**`channelInfo`-Retention-Invariante**: `channelInfo` **nicht** löschen, wenn `isDying = true` gesetzt wird. `killAllSync` muss den Channel während des SIGTERM-Grace-Windows weiterhin finden können, um bei `process.exit(1)` SIGKILL auszulösen. `aliveChannels` hält den sterbenden Eintrag, bis `channel.exited` feuert.

**BridgeClient Bounded Buffering**: ACP `extNotification`-Frames, die auf `BridgeClient` für eine sessionId eintreffen, die noch nicht in `byId` ist (weil die Antwort von `connection.newSession` noch nicht zurückgekehrt ist, aber die MCP-Discovery innerhalb von `newSession` bereits Budget-Events gefeuert hat), werden in eine Early-Events-Queue gepuffert, begrenzt durch `MAX_EARLY_EVENT_SESSIONS = 64` × `MAX_EARLY_EVENTS_PER_SESSION = 32` × `EARLY_EVENT_TTL_MS = 60_000`. Der Worst Case sind etwa 400 KB Heap. Ohne Pufferung würde der erste SSE-Replay-Ring-Slot für eine neue Session Events vermissen, die während ihrer Erstellung gefeuert wurden.

## Workflow

### spawnOrAttach (primärer Einstiegspunkt)

```mermaid
sequenceDiagram
    autonumber
    participant R as Route-Handler
    participant B as createHttpAcpBridge Closure
    participant CF as ChannelFactory
    participant CH as AcpChannel
    participant ACP as ACP-Kindprozess
    participant M as Mediator

    R->>B: spawnOrAttach({cwd?, sessionScope?, clientId?})
    B->>B: validiere cwd vs boundWorkspace<br/>(WorkspaceMismatchError)
    alt sessionScope=single und defaultEntry existiert
        B->>B: erhöhe attachCount<br/>registriere clientId
        B-->>R: {sessionId, attached: true, restoreState?}
    else Cold Path
        B->>CF: factory(workspaceCwd, childEnvOverrides)
        CF->>ACP: starte qwen --acp + pipes
        CF-->>B: AcpChannel
        B->>ACP: ACP initialize (timeout=DEFAULT_INIT_TIMEOUT_MS)
        ACP-->>B: initialize-Antwort
        B->>ACP: connection.newSession({cwd})
        ACP-->>B: {sessionId}
        B->>B: erstelle SessionEntry<br/>registriere in byId / defaultEntry
        B-->>R: {sessionId, attached: false}
    end
```

Wichtige Punkte:

- `sessionScope='single'` mit einem vorhandenen `defaultEntry` erhöht nur `attachCount`, registriert `clientId` und gibt `attached: true` zurück.
- Der Cold Path führt die ChannelFactory aus, führt ACP `initialize` aus (`DEFAULT_INIT_TIMEOUT_MS=10s`), ruft `connection.newSession({cwd})` auf und registriert dann den neuen `SessionEntry`.
- `SessionLimitExceededError` wird geworfen, wenn `byId.size >= maxSessions`.
- `InvalidClientIdError` wird geworfen, wenn `X-Qwen-Client-Id` außerhalb von `[A-Za-z0-9._:-]{1,128}` liegt.
- Der Disconnect-Reaper in `server.ts` trackt den Spawn-Owner über `attachCount`/`spawnOwnerWantedKill`, um zu vermeiden, dass eine Session abgerissen wird, deren Spawn-Owner die Verbindung getrennt hat, aber andere Clients bereits attached sind (siehe #3889 BQ9tV).

### Prompt-Serialisierung

```mermaid
sequenceDiagram
    autonumber
    participant R as Route
    participant E as SessionEntry
    participant Q as promptQueue (FIFO)
    participant BC as BridgeClient
    participant ACP as ACP-Kindprozess

    R->>E: sendPrompt(sessionId, body, clientId)
    E->>E: setze activePromptOriginatorClientId = clientId
    E->>Q: hängt an aufgelöstes Tail an
    Q->>BC: client.sendPrompt(sessionId, body)
    BC->>ACP: ACP prompt JSON-RPC
    ACP-->>BC: Antwort (nach potenziell mehreren requestPermission-Roundtrips)
    BC-->>E: Ergebnis
    E->>E: lösche activePromptOriginatorClientId
    E-->>R: Ergebnis
```

Fehler am Ende der Queue werden **unterdrückt**, damit die Ablehnung eines vorherigen Prompts nachfolgende Prompts nicht vergiftet; der ursprüngliche Aufrufer erhält die Ablehnung weiterhin auf seinem eigenen zurückgegebenen Promise. Das auf der Session zwischengespeicherte `transportClosedReject` setzt das Prompt-Promise gegen `channel.exited` in ein Race, sodass ein abgestürzter Kindprozess sofort sichtbar wird, anstatt zu hängen.

### Resource-Link-Prompt-Metadaten

Wenn der ACP-Kindprozess einen `resource_link` mit einer nicht-`file://`-URI in Modell-Input umwandelt, behält er den ` @URI`-Verweis bei und fügt den vom Client bereitgestellten `name` als ursprünglichen Dateinamen hinzu. Zum Beispiel wird `{ "type": "resource_link", "uri": "https://example.com/objects/7f9a2c", "name": "季度报告.csv" }` zu:

```text
 @https://example.com/objects/7f9a2c (original filename: "季度报告.csv")
```

Der Name wird JSON-quotiert, sodass Anführungszeichen und Newlines eindeutige Metadaten bleiben. Leere Namen und Legacy-Inputs ohne Name behalten den URI-Only-Text. Diese Konvertierung ruft keine Nicht-File-Ressourcen ab und leitet keine Dateinamen aus URI-Pfaden ab; `file://`-Links laufen weiterhin über den bestehenden File-Resolution-Pfad.

### Permission-Flow (High-Level)

```mermaid
sequenceDiagram
    autonumber
    participant ACP as ACP-Kindprozess (Agent)
    participant BC as BridgeClient.requestPermission
    participant E as SessionEntry
    participant M as Mediator
    participant EB as EventBus

    ACP->>BC: requestPermission(requestId, options)
    BC->>E: erfasse requestId in pendingPermissionIds
    BC->>M: request({requestId, sessionId, originatorClientId, allowedOptionIds}, timeoutMs)
    M->>EB: veröffentliche permission_request (Fan-out an Subscriber)
    Note over M: wartet auf Vote / Timeout / Cancel
    M-->>BC: PermissionResolution
    BC-->>ACP: RequestPermissionResponse (selected oder cancelled)
    BC->>E: lösche requestId
```

`InvalidPermissionOptionError` wird vor dem Mediator geworfen, wenn ein Wire-Vote versucht, `CANCEL_VOTE_SENTINEL` über das normale `optionId`-Feld zu injizieren – der Sentinel ist die einzige Escape-Hatch der Bridge, um eine Anfrage als `cancelled / agent_cancelled` kurzzuschließen, und darf nicht versehentlich vom Wire erreichbar sein. Siehe [`04-permission-mediation.md`](./04-permission-mediation.md).

### Shutdown

```mermaid
sequenceDiagram
    autonumber
    participant Op as runQwenServe
    participant B as Bridge
    participant CHs as Channels
    participant M as Mediator

    Op->>B: shutdown()
    B->>CHs: markiere jede ChannelInfo isDying = true (Bulk)
    B->>M: forgetSession für jede sessionId (pending → cancelled/session_closed)
    par pro Channel
        B->>CHs: channel.kill() (await up to KILL_HARD_DEADLINE_MS = 10s)
        CHs-->>B: exited
    end
    B-->>Op: fertig
    Note over Op,B: Zweites Signal → killAllSync()<br/>(löst SIGKILL synchron für jeden lebenden Kindprozess aus)
```

## Channel-Factory

`AcpChannel` (`channel.ts`) ist die Transportabstraktion der Bridge. Die Produktion verwendet `defaultSpawnChannelFactory` in `spawnChannel.ts`, die `qwen --acp` als Subprozess mit einem Stdio-Pipe-Paar ausführt. Tests injizieren `inMemoryChannel`, um den Agenten In-Process auszuführen. Die Bridge weiß nichts über den zugrunde liegenden Mechanismus – sie benötigt nur `{ stream, kill, killSync, exited }`.

`ChannelFactory` akzeptiert `childEnvOverrides`, damit jeder Daemon-Handle seine eigenen MCP-Budget-Umgebungsvariablen (`QWEN_SERVE_MCP_CLIENT_BUDGET`, `QWEN_SERVE_MCP_BUDGET_MODE`) übergeben kann, ohne `process.env` zu mutieren (was zu Race Conditions führen würde, wenn zwei eingebettete Daemons im selben Node-Prozess laufen).

## Zustand & Lifecycle

- Die Bridge-Erstellung ist synchron. Ein Aufrufer kann den Channel vor der ersten Session vorwärmen; andernfalls startet der erste `spawnOrAttach` den ACP-Kindprozess kalt. Ein fehlgeschlagenes Vorwärmen ermöglicht beim ersten Versuch einen erneuten Anlauf.
- `defaultEntry` ist die wiederverwendbare logische Session unter `sessionScope: 'single'`. Das Schließen einer Session entfernt nur deren Session-Lease. Nach dem Drainen aller Session-, Restore-, Workspace-Control-, Discovery-, Authentifizierungs- und Runtime-Operations-Work und wenn kein explizites Ensure-Keepalive-Window aussteht, beendet ein weggelassener oder null `channelIdleTimeoutMs` den Kindprozess sofort. Ein einfacher Preheat bleibt für die erste Nutzung erhalten und aktiviert diesen sofortigen Reaper nicht von sich aus. Ein positiver Wert oder ein aktives Keepalive-Window verzögert das Reaping; die längere verbleibende Verzögerung gewinnt.
- `MAX_EVENT_RING_SIZE = 1_000_000` ist eine weiche Obergrenze für `BridgeOptions.eventRingSize`, um Tippfehler von Operatoren vor ~500 MB pro-Session OOMs abzufangen.
- `DEFAULT_PERMISSION_TIMEOUT_MS = 0` lässt menschliche Permissions und Fragen standardmäßig unbegrenzt warten. `permissionResponseTimeoutMs` aktiviert eine Wallclock-Obergrenze, wenn Operatoren eine benötigen; Voter-Cancellation, Session-Cancellation und Shutdown bleiben auch ohne verfügbar.
- `DEFAULT_MAX_PENDING_PER_SESSION = 64` spiegelt `DEFAULT_MAX_SUBSCRIBERS` wider; überschüssige `requestPermission`-Aufrufe werden als cancelled mit einer Stderr-Warnung aufgelöst.

## Abhängigkeiten

| Upstream                                                                                     | Downstream                                     |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `@agentclientprotocol/sdk` — `ClientSideConnection`, `PROTOCOL_VERSION`, ACP-Typen           | `packages/cli/src/serve/` (der Daemon)         |
| `@qwen-code/qwen-code-core` — `ApprovalMode`, `TrustGateError` | `packages/channels/base/` (geplant, F4)        |
| `node:crypto`, `node:fs`, `node:path`                                                        | `packages/vscode-ide-companion/` (geplant, F4) |

## Konfiguration

`BridgeOptions` (`bridgeOptions.ts`):

| Key                                           | Default                                            | Purpose                                                                                                               |
| --------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `boundWorkspace`                              | (erforderlich)                                         | Kanonischer Workspace-Pfad, den die Bridge erzwingt.                                                                         |
| `sessionScope`                                | `'single'`                                         | `'single'` teilt eine Session über alle Clients; `'thread'` erstellt eine separate Session für jeden Konversations-Thread. |
| `channelFactory`                              | `defaultSpawnChannelFactory`                       | Austauschbare ACP-Kindprozess-Factory.                                                                                          |
| `initializeTimeoutMs`                         | `DEFAULT_INIT_TIMEOUT_MS = 10_000`                 | Timeout für den ACP `initialize`-Handshake.                                                                                   |
| `sessionRestoreTimeoutMs`                     | `60_000`                                           | Timeout für ACP `loadSession` / `unstable_resumeSession`; standardmäßig 60s, und ein explizit konfiguriertes Initialize-Timeout kann es erhöhen, aber niemals senken.      |
| `maxSessions`                                 | `DEFAULT_MAX_SESSIONS = 128`                        | Obergrenze für `byId.size`. `0` / `Infinity` = unbegrenzt; NaN/negativ wirft einen Fehler.                                                |
| `eventRingSize`                               | `DEFAULT_RING_SIZE` (aus `eventBus.ts`)           | Sessionbezogener Event-Ring; weich gedeckelt bei `MAX_EVENT_RING_SIZE`.                                                         |
| `permissionResponseTimeoutMs`                 | `DEFAULT_PERMISSION_TIMEOUT_MS = 0`                | Wallclock-Timeout pro Anfrage für den Mediator; `0` deaktiviert es.                                                           |
| `maxPendingPermissionsPerSession`             | `DEFAULT_MAX_PENDING_PER_SESSION = 64`             | Backpressure für High-Volume-Agenten.                                                                                   |
| `childEnvOverrides`                           | `{}`                                               | Handle-spezifische Env-Ergänzungen / -Bereinigungen für den ACP-Kindprozess.                                                                  |
| `externalToolGuard`                           | (keine)                                             | Optionaler Handler für die private Child-to-Parent-Pre-Execution-Entscheidung. Die Bridge akzeptiert ihn nur vom owning Channel für den aktuell aktiven Prompt. |
| `persistApprovalMode`, `persistDisabledTools` | —                                                  | Settings-Write-Hooks für die Wave-4-Mutationsrouten.                                                                  |
| `statusProvider`                              | (keine)                                             | Daemon-Host-Preflight-Zellen (`DaemonStatusProvider`).                                                                 |
| `delegateReadTextFileToClient`                | `true`                                              | Nur auf `false` setzen für Same-Host-Runtimes, damit jeder `FileSystemService.readTextFile`-Consumer im Child den regulären CLI-Dateisystemdienst verwendet. |
| `fileSystem`                                  | (keine)                                             | `BridgeFileSystem`-Adapter für ACP `readTextFile` / `writeTextFile`.                                                  |
| `permissionPolicy`                            | aus `policy.permissionStrategy` in `settings.json` | Einer von `first-responder` / `designated` / `consensus` / `local-only`.                                                 |
| `permissionConsensusQuorum`                   | aus `settings.json`                               | N für Consensus-Policy.                                                                                               |
| `permissionAudit`                             | `createNoOpPermissionAuditPublisher()`             | Verbindung zu `PermissionAuditRing` für den Audit-Trail.                                                                    |
| `channelIdleTimeoutMs`                        | `0`                                                | Auto-Reap-Verzögerung; einfacher Preheat überlebt seinen ersten Status-Read, und aktives Keepalive kann ihn verlängern.                                                           |

Timeouts bei Restores sind im aktuellen ACP-SDK nicht abbrechbar. Die Bridge hält daher einen Settlement-Fence und eine Capacity-Admission aufrecht, bis die eigentliche Anfrage abschließt oder ihr Transport geschlossen wird. Ein verspätetes Ergebnis wird genau einmal abgeschlossen und niemals registriert. Unsicherheit bei der Bereinigung quarantänt nur neue Session-Arbeit auf diesem Workspace; bestehender Session- und Workspace-Control-Datenverkehr läuft weiter, bis der Channel gedrainet und recycelt wird.

## Zusätzliche Bridge-Methoden

Neben den Kernaufrufen `spawnOrAttach`, `sendPrompt`, `cancelSession`,
`respondToPermission`, `loadSession` und `resumeSession` umfasst die
`HttpAcpBridge`-Schnittstelle nun diese Daemon-Hilfsfunktionen:

| Methode                                                      | Zweck                                         |
| ------------------------------------------------------------ | --------------------------------------------- |
| `generateSessionRecap(sessionId, context?)`                  | Generiert eine einzeilige Zusammenfassung der Session. |
| `generateSessionBtw(sessionId, question, signal?, context?)` | Beantwortet eine Nebenfrage / einen "btw"-Prompt. |
| `executeShellCommand(sessionId, command, signal?, context?)` | Führt einen Shell-Befehl auf dem Daemon-Host aus. |
| `getSessionContextUsageStatus(sessionId, opts?)`             | Gibt die Context-Window-Nutzung zurück.       |
| `getSessionSupportedCommandsStatus(sessionId)`               | Gibt die verfügbaren Slash-Befehle zurück.    |
| `getSessionTasksStatus(sessionId)`                           | Gibt einen Snapshot der Hintergrundtasks zurück. |
| `getSessionStatsStatus(sessionId)`                           | Gibt die Nutzungsstatistiken der Session zurück. |
| `setSessionApprovalMode(sessionId, mode, opts, context?)`    | Aktualisiert den Approval-Modus für eine Session. |
| `detachClient(sessionId, clientId?)`                         | Trennt einen Client explizit.                 |
| `addRuntimeMcpServer(name, config, originatorClientId)`      | Fügt zur Laufzeit einen MCP-Server hinzu.     |
| `removeRuntimeMcpServer(name, originatorClientId)`           | Entfernt zur Laufzeit einen MCP-Server.       |
| `manageMcpServer(serverName, action, originatorClientId)`    | Aktiviert / deaktiviert / authentifiziert / löscht die Authentifizierung. |
| `generateWorkspaceAgent(description, originatorClientId)`    | Generiert mit KI eine Subagent-Definition.    |
| `preheat()`                                                  | Wärmt das ACP-Child vor der ersten Session auf. |
| `getSessionLastEventId(sessionId)`                           | Liest die monotone Event-ID der Session.      |
| `getWorkspaceToolsStatus()`                                  | Gibt den Snapshot der integrierten Tool-Registry zurück. |
| `getWorkspaceMcpToolsStatus(serverName)`                     | Gibt die Tools für einen bestimmten MCP-Server zurück. |

`BridgeSpawnRequest.sessionScope` wurde von `'per-client'` in
`'thread'` umbenannt. `BridgeRestoredSession` enthält nun `compactedReplay`,
`liveJournal`, optional `lifecycleReplay` und `lifecycleReplayIncomplete` sowie
`lastEventId`. Das Lifecycle-Supplement enthält höchstens 1024 Metadata-Only-
Frames aus dem In-Memory-Replay-Fenster beim Aktualisieren einer persistierten Seite; es
kann diese Seite überlappen. Ein true-Incomplete-Flag bedeutet nicht verfügbare, degradierte oder
abgeschnittene Lifecycle-Abdeckung. Weder das Supplement noch ein false-Flag versprechen
vollständige Historie oder aktuell laufenden Status. Diese Replay-Felder sind ein begrenztes
In-Memory-Fenster für Live-Sessions, gedeckelt durch
`BridgeOptions.compactedReplayMaxBytes` (Standard 4 MiB, harte Obergrenze
256 MiB). Das laufende `liveJournal` ist separat durch
`BridgeOptions.maxJournalEvents` (Standard 10 000 Replay-Einträge) und
`BridgeOptions.maxJournalBytes` (Standard 8 MiB serialisierter Source-Events)
begrenzt. Aufeinanderfolgende kompatible Text- oder Thought-Chunks teilen sich
einen Replay-Eintrag mit höchstens 256 Source-Events pro Eintrag; andere Event-
und Attributionsgrenzen bleiben erhalten. Wenn älteres aufbewahrtes Replay
verworfen wurde, ist `compactedReplay[0]` der id-lose `history_truncated`-Marker;
wenn Journal-Einträge verworfen wurden, enthält `liveJournal[0]` einen
`history_truncated`-Marker mit `scope: 'live_journal'`. Seine Retained- und
Truncated-Counts beschreiben Source-Events, nicht Replay-Einträge. Das
vollständig persistierte Transkript verbleibt auf der Festplatte und wird von
dieser Bridge-Antwort nicht offengelegt.

Ein Paged Load überspringt die Aktualisierung persistierter Seiten, während ein Foreground-, Background- oder Goal-Turn aktiv ist oder eine Interaktion aussteht, und bedient stattdessen das verfügbare In-Memory-Replay. Wenn während eines Lesevorgangs Aktivität beginnt, behält die Bridge das Live-Replay und vermeidet weitere Refresh-Reads, einschließlich der Traversierung durch leere Seiten. Pagination-Anchor-Backfills für ein abgeschnittenes Replay-Fenster bleiben separat von diesem Refresh.

`BridgeClientRequestContext` ist der Request-
Context, der durch die Bridge-Aufrufe gereicht wird; er enthält `clientId`,
`fromLoopback: boolean` und `promptId`.

## Einschränkungen & bekannte Limits

- `MCP_RESTART_TIMEOUT_MS = 300_000` (5 min) – Das Bridge-Timeout für `/workspace/mcp/:server/restart` ist absichtlich groß gewählt, da `McpClientManager.MAX_DISCOVERY_TIMEOUT_MS` für Stdio-Server bis zu 5 Minuten betragen kann. Ein kürzeres Zeitlimit würde zu Fehlern durch Timeouts führen, während das ACP-Child im Hintergrund weiterhin versucht, die Verbindung wiederherzustellen.
- `BridgeOptions.eventRingSize > 1_000_000` löst bei der Konstruktion einen Fehler aus.
- `connection.unstable_resumeSession` wird über die stabile `session_resume`-Daemon-Capability bereitgestellt; `unstable_session_resume` bleibt als veralteter Kompatibilitäts-Alias für ältere SDKs verfügbar. Clients sollten `session_resume` per Feature-Detection erkennen.
- Das Bridge-Paket ist `@qwen-code/acp-bridge`. Der aktuelle Code importiert Event-Bus- und Status-Primitiven direkt aus den Paket-Subpfaden; `serve/acp-session-bridge.ts` bleibt als CLI-lokale Kompatibilitäts-Fassade für die umfassendere Bridge-Oberfläche erhalten.

## Referenzen

- `packages/acp-bridge/src/bridge.ts` (insb. `createHttpAcpBridge` ab Zeile 350+)
- `packages/acp-bridge/src/bridgeClient.ts`
- `packages/acp-bridge/src/bridgeTypes.ts`
- `packages/acp-bridge/src/bridgeOptions.ts`
- `packages/acp-bridge/src/channel.ts`
- `packages/acp-bridge/src/spawnChannel.ts`
- `packages/acp-bridge/src/bridgeErrors.ts`
- Issues: [#3803](https://github.com/QwenLM/qwen-code/issues/3803), [#4175](https://github.com/QwenLM/qwen-code/issues/4175).