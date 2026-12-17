# Sessions und Workspaces


Wie ein [Daemon](./qwen-serve.md) mehrere Sessions und Workspaces hostet, wie Clients persistierte Sessions laden und fortsetzen, was bei einem Crash oder Neustart erhalten bleibt, und wie man sich bei einem Model Provider auf einem entfernten Daemon anmeldet.

## Sub-Session-Tiefe

Standardmäßig kann nur eine Top-Level-Session `create_sub_session` aufrufen. Um einem Kind zu erlauben, ein Enkel im selben Projekt-Workspace zu erstellen, setze `"serve": { "maxSubSessionDepth": 2 }` in `~/.qwen/settings.json` und starte `qwen serve` neu. Die Wurzel ist Level 0. Werte müssen ganze Zahlen von 1 bis 100 sein. Projekt-Einstellungen können dieses Limit nicht ändern. Wenn der Daemon die Eltern-Kette nicht lokal verifizieren kann, verweigert er weitere Delegation. Die bestehenden Concurrent-Limits gelten weiterhin. Live- und Standalone-Konversationen bleiben auf ein Level beschränkt.

## Multi-Session- und Multi-Workspace-Deployment

Übergib `--workspace` mehr als einmal, um mehrere nicht überlappende Workspaces in einem `qwen serve`-Prozess zu registrieren. Der erste Pfad ist primär. Jeder registrierte Workspace besitzt eine isolierte Runtime-Grenze, während der Daemon-weite Listener, die Authentifizierungsrichtlinie und das Gesamt-Session-Limit geteilt werden. Production versucht, das primäre ACP-Kind vorzuwärmen und wiederholt den ersten Aufruf nach einem Fehlschlag; vertrauenswürdige sekundäre Workspaces starten ihr eigenes Kind bei Bedarf, und nicht vertrauenswürdige sekundäre Workspaces starten kein ACP. Requests können einen registrierten Workspace über kanonisches `cwd` auswählen; Requests ohne `cwd` verwenden den primären Workspace. Verwende einen Daemon pro Benutzer oder Sicherheitsprinzipal; Workspace-Vertrauen ist ein Execution-Gate, keine ACL.

Ein nicht vertrauenswürdiges sekundäres Workspace ist in Web Shell als `untrusted` und `read-only` sichtbar. Es kann erweitert werden, um den persistierten Session-Katalog zu inspizieren, aber es kann noch nicht in Web Shell ausgewählt oder geöffnet, fortgesetzt, zum Erstellen von Sessions verwendet oder vollständig exportiert werden. Die REST-API folgt der bestehenden begrenzten Dateisystem-Lese-Richtlinie und legt auch ihren persistierten Session-Group-Katalog und, wenn `workspace_persisted_transcript` angekündigt wird, ihr aktives persistiertes Transkript über den begrenzten Workspace-qualifizierten Pager offen. Vorwärts- und Cursor-Lesen starten kein ACP-Kind; eine rückwärts erste Seite für eine Live-Session drainiert nur den bereits laufenden Recorder, um den persistierten Schwanz zu flushen. Ein vollständiger Workspace-qualifizierter Export erfordert ein vertrauenswürdiges Workspace und die separate `workspace_session_export`-Capability. Vertraue dem Workspace und starte den Daemon neu, bevor du Execution-, Mutations- oder Export-Features verwendest. Ein nicht vertrauenswürdiges primäres Workspace bleibt in Web Shell deaktiviert.

Eine Session kann Arbeit an einen anderen registrierten Workspace übergeben. Übergib den absoluten Pfad oder die Workspace-ID des Ziels an `create_sub_session`. Die Benennung des aktuellen Workspaces des Aufrufers folgt demselben Berechtigungs-Flow wie das Weglassen des Selectors. Ein explizit benannter Workspace bleibt im Plan-Modus blockiert. Für einen anderen Workspace erfordern `default` und `auto-edit` eine einmalige menschliche Genehmigung; die Bestätigung zeigt den aufgelösten Workspace-Pfad und den vollständigen Prompt. `auto` verwendet seinen Klassifikator, auch wenn eine Legacy-Allow-Regel übereinstimmt, während `yolo` den Aufruf automatisch genehmigt, vorbehaltlich der bestehenden Waiver-Prüfungen. Explizite Ask-Regeln und Permission-Hooks können weiterhin eine Bestätigung erfordern. Automatische Bestätigung zeichnet ihren Live-Modus auf. Eine AUTO-Entscheidung kann im Genehmigungs-Flow auf `yolo` upgradet werden und wird dann mit `requiresYolo` weitergeleitet; andernfalls erfordert die aufgezeichnete AUTO-Entscheidung `auto`. Der aufgezeichnete Modus muss zum Zeitpunkt des Dispatch noch aktiv sein. Wenn er verloren geht oder zu `default` oder `auto-edit` gewechselt wird, ist eine neue Entscheidung unter dem neuen Modus erforderlich. Wenn sich die Ziel-Runtime vor dem Start ändert, fordere erneut eine Genehmigung an. Bestehende permanente Grants gelten, wenn der Workspace weggelassen wird. Deny-Regeln gelten für den übergebenen Selector, den registrierten Pfad und die Workspace-ID. Das Kind verwendet das Verzeichnis, `QWEN.md`, Skills und Einstellungen des Ziel-Workspaces. Sein Elternteil ist die aufrufende Session. Mit `completion: "first-turn"` wartet der Aufrufer auf den Text des ersten Turns. Mit `completion: "sent"` meldet das Tool Erfolg, nachdem die Bridge den Prompt dispatcht hat. Cross-Workspace-Aufrufe in diesem Modus benötigen aktivierte Chat-Aufzeichnung und geben das Ergebnis in einer Task-Benachrichtigung zurück, oder einen Abbruch, wenn die Ziel-Runtime vorher stoppt. Die Session-Links öffnen das Kind im Ziel-Workspace.

Beide Workspaces müssen vertrauenswürdig sein. Ein unbekannter oder nicht vertrauenswürdiger Selector gibt die Liste der benennbaren Workspaces zurück. Der Daemon liest die Genehmigungsmodi aus beiden Live-Sessions und wendet einen kompatiblen Modus auf das Kind an. Ein Ziel, das in `auto` startet, akzeptiert Aufrufer in `auto` oder `yolo`. Ein `auto`-Aufrufer kann an ein Ziel delegieren, das in `default` oder `yolo` startet. Ein `auto-edit`-Ziel lehnt diese Kombination ab. Wenn sich der Modus einer der beiden Sessions während des Starts ändert, kann der Aufrufer unter dem neuen Modus erneut versuchen. Cross-Workspace- und Linked-Daemon-Delegation und Tool-Follow-ups sind auf Top-Level-Aufrufer beschränkt. Starts zählen gegen `serve.maxConcurrentSubSessionsPerCaller` und `serve.maxConcurrentSubSessionsTotal` des Ziel-Workspaces. Das Ziel gibt den Execution-Slot frei, wenn der Turn endet. Der Workspace des Aufrufers verwendet sein eigenes `serve.maxConcurrentSubSessionsTotal`, um ausstehende Remote-`sent`-Completions zu begrenzen.

Um einen Prompt an eine bestehende Session zu senden, anstatt eine neue zu starten, übergib ihre ID als `sessionId`, mit `workspace`, wenn sie in einem anderen Workspace lebt. Auf demselben Daemon kann jede aktive Session außer der aufrufenden Session benannt werden, einschließlich Side-Tasks, Scheduled-Task-Runs und anderswo gestarteten Sessions. Sie behält ihren eigenen Elternteil und ihre Quelle. Die Session wird wiederhergestellt, wenn der Daemon sie bereits geschlossen hat, behält ihren früheren Kontext und ihren Namen und empfängt den Prompt nach jedem Turn, den sie gerade ausführt. Ein Follow-up, das einen Workspace benennt, benötigt dieselben Genehmigungs- und Modusprüfungen wie ein neuer Start dort. Im eigenen Workspace des Aufrufers muss der aktuelle Modus des Ziels bereits kompatibel sein und bleibt aktiv. Workspaces, die `consensus` verwenden, lehnen Tool-Follow-ups ab. Jedes mit `completion: "sent"` gesendete Follow-up kehrt zurück, sobald der Prompt in der Warteschlange steht, meldet sich, wenn er endet (oder schlägt fehl, wenn die Prüfungen ihn ablehnen, wenn sein Turn an der Reihe ist), und benötigt Chat-Aufzeichnung im Aufrufer. `model` und `name` können nicht mit `sessionId` kombiniert werden.

Für einen Linked Daemon gib `create_sub_session` denselben `daemon`-Link-Namen und den entfernten `workspace` zusammen mit der vollständigen `sessionId` des ursprünglichen Starts. Das Ziel prüft den Link-Grant und die Aufrufer-Session-ID gegen den gespeicherten Elternteil des Kindes. Es authentifiziert den Grant und verlässt sich auf den sendenden Daemon, um den Aufrufer zu identifizieren. Jedes Follow-up hat seine eigene Task-ID. Beide Daemons müssen Follow-ups unterstützen. Ein älteres Ziel kann noch neue Sessions starten, aber ein abgelehntes Follow-up startet niemals einen Ersatz. Wenn der Kontakt verloren geht, prüfe die Remote-Session, bevor du erneut sendest.

Öffne eine geschlossene Worktree-Session und warte, bis ihr Arbeitsverzeichnis wiederhergestellt ist, bevor du ein Follow-up sendest. Wenn sich der Worktree ändert, während ein Follow-up in der Warteschlange steht, kann das Follow-up fehlschlagen und erneut versucht werden. Wenn ein `first-turn`-Follow-up ein Timeout hat, kann sein Prompt noch in der Warteschlange stehen oder ausgeführt werden. Das Timeout-Ergebnis enthält jede Partialausgabe.

In Web Shell wird ein `first-turn`-Start im Chip über dem Composer des Aufrufers angezeigt. Der Chip kann bleiben, nachdem das Tool aufgehört hat zu warten. Er verschwindet, wenn der Turn endet oder das 30-Minuten-Beobachtungs-Limit abläuft, und das Ziel kann nach diesem Limit weiterlaufen. Die Beobachtungs-Uhr pausiert, während das Ziel auf Eingabe wartet. Klicke auf den Chip, um das Ziel im Seitenpanel zu öffnen. Genehmige oder antworte dort nur, wenn die Berechtigungsrichtlinie des Ziel-Workspaces diesem Client erlaubt abzustimmen. Bei `designated` kann ein an den Client gebundener Request, der den Prompt initiiert hat, nur von diesem Client beantwortet oder genehmigt werden. Bei `local-only` müssen Genehmigungs- und Antwortanfragen den Daemon über eine Loopback-Verbindung erreichen. Unter `consensus` kann ein Panel-Client, der nach dem Ausstellen einer Anfrage beitritt, diese nicht genehmigen oder die Frage beantworten.

Verwende in Web Shell `/send [--workspace <name>] [--session-id <id>] <message>`, um eine Nachricht an eine andere Session auf diesem Daemon zu senden. Ohne `--workspace` geht sie an den aktuellen Workspace. Ohne `--session-id` startet sie eine neue Session. Der Composer schlägt vertrauenswürdige Workspaces und ihre Sessions vor. Die Auswahl eines Workspaces genehmigt ein lokales Senden, das Ziel behält seinen eigenen Genehmigungsmodus, und du kannst auch von der Seite einer Sub-Session aus senden. Der Chip über dem Composer öffnet die lokale Session im Seitenpanel und zeigt an, wenn die Session eine Antwort oder Genehmigung benötigt.

Um an einen Linked Daemon zu senden, benenne den Link und einen Workspace-Pfad oder eine ID auf diesem Daemon. Um die Konversation fortzusetzen, verwende die vom Linked Daemon zurückgegebene vollständige Session-ID.

```text
/send --daemon devbox --workspace "/work/my project" Summarize the failing tests
/send --daemon devbox --workspace "/work/my project" --session-id <id> Explain the first failure
```

Der Remote-Daemon wendet dieselben Berechtigungen an wie ein Linked-Tool-Aufruf. Nur Kinder, die unter demselben Grant und derselben Aufrufer-Session erstellt wurden, können Follow-ups empfangen. Die Task wird über eine bestehende Verbindung zum Remote-Daemon geöffnet. Der Composer schlägt keine lokalen Workspaces oder Sessions für ein Remote-Ziel vor. Aktualisiere Web Shell und den sendenden Daemon vor der Verwendung von `--daemon`. Eine ältere Web Shell kann diese Option als Nachrichtentext behandeln und sie lokal senden.

Für beide Arten des Sendens benötigt die offene Session aktivierte Chat-Aufzeichnung. Sie zeigt die ausgehende Nachricht an und meldet die Antwort, wenn das Ziel endet.

Das Read-Only-Panel zeigt gespeicherte MCP-Karten-Ausgabe oder eine Zusammenfassung. Wenn der Ziel-Workspace die `consensus`-Berechtigungsrichtlinie verwendet, öffne die Ziel-Session und sende die Nachricht dort.

Mit aktivierter Agent Collaboration zählt derselbe Chip auch wartende und aktive Runs auf einem verwalteten Host. Wähle einen Run aus, um seine Karte in der aktuellen Konversation zu fokussieren. Die Karte zeigt den Fortschritt und lässt dich seine ausstehende Genehmigung beantworten. Der Run verlässt den Chip, wenn er endet.

Verwende separate Daemon-Prozesse, wenn du eine kleinere Fehler- oder Sicherheitsgrenze, unabhängige Bearer-Tokens, Quotas, Audit-Grenzen, Betriebssystem-Isolation oder unabhängige Resource-Überwachung benötigst. Der Multi-Workspace-Modus ist für einen Operator gedacht, der mehrere Repos hostet; er ist keine Multi-Tenant-Isolationsgrenze. Ein einzelnes Daemon-Token autorisiert jede Bearer-geschützte API-Route, die der Daemon bereitstellt, einschließlich des erlaubten Read-Only-Katalogs für alle registrierten Workspaces.

> **Abonniere BEVOR du `modelServiceId` beim Attach sendest.** Wenn ein Client `POST /session` mit einer `modelServiceId` sendet und der Workspace bereits eine Session hat, die ein anderes Modell ausführt, gibt der Daemon einen internen `setSessionModel`-Aufruf aus — Fehler werden NICHT als HTTP-Fehler propagiert (die Session bleibt auf ihrem aktuellen Modell betriebsbereit). Das sichtbare Fehlersignal ist ein `model_switch_failed`-Ereignis auf dem SSE-Stream der Session. Wenn du `POST /session` aufrufst und erst DANN `GET /session/:id/events` öffnest, verpasst du das Fehlerereignis und sprichst weiterhin stillschweigend mit dem falschen Modell. Öffne den SSE-Stream zuerst oder übergib `Last-Event-ID: 0` beim Abonnieren, um das älteste verfügbare Ereignis des Rings zu replayen.

Um mehrere **Benutzer oder Sicherheitsprinzipale** (jeder mit einem unabhängigen Token, Quota, Audit-Log, Sandbox oder Prozess-Fehlergrenze) zu verwalten oder über die Reichweite eines einzelnen Prozesses hinauszuskalieren (Cold-Start-Budget, FD-Anzahl, RSS), starte einen Daemon pro Prinzipal hinter einem externen Orchestrator. Jeder solche Daemon kann weiterhin mehrere Workspaces für diesen Prinzipal hosten. Der Orchestrator (Multi-Tenancy / OIDC / Quota / Audit / k8s) liegt **außerhalb des Gültigkeitsbereichs** des qwen-code-Projekts — siehe Issue [#3803](https://github.com/QwenLM/qwen-code/issues/3803) "External Reference Architecture" für die Design-Pointer.

## Laden und Fortsetzen einer persistierten Session

Der Daemon legt ACPs `session/load` und den Resume-Flow über HTTP frei, plus einen separaten Read-Only-Transkript-Pager:

| Route                                                   | Verwendung                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /session/:id/load`                                | Der Client hat **keine** nützliche lokale Historie gerendert (kalter Reconnect, Picker-dann-Öffnen). Für eine Live-Session gibt der Daemon das aktuelle begrenzte Replay-Snapshot-Fenster zurück und injiziert es; wenn älteres Replay verworfen wurde, beginnt der Snapshot mit `history_truncated`. Capability-Tag: `session_load`.                                                                                             |
| `POST /session/:id/resume`                              | Der Client hat die Turns bereits auf dem Bildschirm und benötigt nur das Daemon-seitige Handle zurück. Der Modell-Kontext wird auf der Agent-Seite ohne UI-Replay wiederhergestellt — der SSE-Stream bleibt sauber. Capability-Tag: `session_resume` (`unstable_session_resume` bleibt ein deprecated Alias für ältere Clients).                                                                                                 |
| `GET /session/:id/transcript`                           | Der Client benötigt das vollständige aktive persistierte Transkript. Es gibt id-lose Replay-Frames in Cursor-Seiten zurück und ruft nicht `/load` auf, hängt keinen Client an, seedet nicht den Live-EventBus, erstellt keine Live-Session und ändert nicht das Live-Replay-Fenster. Capability-Tag: `session_transcript`.                                                                                                                |
| `GET /workspaces/:workspace/session/:id/transcript`     | Der Client benötigt ein aktives persistiertes Transkript aus einem ausgewählten Workspace. Der Leser bleibt Daemon-lokal; eine rückwärts erste Seite für eine Live-Session flushet den persistierten Schwanz durch den bereits laufenden Recorder, ohne ACP zu starten oder Workspace-Einstellungen zu laden. Registrierte nicht vertrauenswürdige sekundäre Workspaces können diesen Read-Only-Pfad verwenden. Capability-Tag: `workspace_persisted_transcript`. |
| `GET /workspaces/:workspace/session/:id/export`         | Der Client benötigt einen vollständigen `html`-, `md`-, `json`- oder `jsonl`-Anhang aus einem ausgewählten vertrauenswürdigen Workspace. Er liest aktiven persistierten Speicher, ohne ACP zu starten oder auf primär zurückzufallen. Capability-Tag: `workspace_session_export`.                                                                                                                                                     |
| `GET /workspaces/:workspace/session/:id/archive/export` | Der Client benötigt dieselben Anhang-Formate aus archiviertem persistierten Speicher in einem ausgewählten vertrauenswürdigen Workspace. Er archiviert nicht zurück, startet kein ACP und fällt nicht auf eine aktive oder primäre Session zurück. Capability-Tag: `workspace_archived_session_export`.                                                                                                                                            |

Für Load und Resume bietet das TypeScript SDK statische Factories auf
`DaemonSessionClient`:

```ts
import { DaemonClient, DaemonSessionClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl: 'http://127.0.0.1:4170' });

// Kalter Reconnect — der Daemon replayt das begrenzte Snapshot-Fenster über SSE.
const session = await DaemonSessionClient.load(client, 'persisted-id');

// Oder, wenn deine UI die Historie bereits hat, das Replay überspringen:
// const session = await DaemonSessionClient.resume(client, 'persisted-id');

for await (const event of session.events()) {
  // Zuerst die replayten `session_update`-Frames (nur bei load),
  // dann Live-Ereignisse.
}
```

Prüfe `caps.features.session_load`, `caps.features.session_resume` oder `caps.features.session_transcript` vor dem Aufruf der passenden Route — ältere Daemons geben `404` zurück. `unstable_session_resume` wird weiterhin als deprecated Kompatibilitäts-Alias angekündigt. Gleichzeitige Same-Action-Requests für dieselbe ID werden zusammengeführt; Cross-Action-Rennen (ein `load`, der gegen ein `resume` läuft) und Caller-supplied-id-Spawns, die gegen ein Restore laufen, erhalten `409 restore_in_progress` mit `Retry-After: 5`. Ein Restore, der `limits.sessionRestoreTimeoutMs` überschreitet, erhält wiederholbares `504 session_restore_timeout` mit einem vom Budget abgeleiteten `Retry-After` (begrenzt auf 5–120 s); der noch laufende Kind-Request bleibt eingezäunt, bis die Bereinigung abgeschlossen ist, und Same-ID-Retries während dieses Fensters erhalten `409 restore_in_progress` mit `reason: awaiting_abandoned_cleanup` und einem vom Budget abgeleiteten `Retry-After`, begrenzt auf 5–120 Sekunden, anstatt einer festen 5-Sekunden-Verzögerung. Wenn die Bereinigung ungewiss ist oder das aufgegebene Restore nach seiner Frist immer noch kein vollständiges Restore-Budget beglichen hat, erhält frische Session-Arbeit vorübergehend `503 acp_channel_unavailable` mit `reason: restore_cleanup_failed` oder `restore_settlement_overdue`. Eine Session-Initialisierung, die ein Timeout hat, aber nicht promptly beglichen wird, kann ebenfalls `reason: new_session_cleanup_failed` zurückgeben, wenn die späte Bereinigung unklar ist, oder `new_session_settlement_overdue`, wenn der Kind-Request für ein weiteres Initialisierungs-Budget ausstehend bleibt. Bereits laufende Sessions bleiben aus allen vier Gründen nutzbar. Siehe die [Protokollreferenz](../developers/qwen-serve-protocol.md) für das vollständige Fehler-Envelope.

Für vollständiges persistiertes Replay, seite mit `DaemonClient.getSessionTranscriptPage(sessionId, { cursor, limit })` oder der rohen REST-Route:

```bash
curl "http://127.0.0.1:4170/session/$SESSION_ID/transcript?limit=100"
```

Für einen registrierten Workspace verwende `client.workspaceById(workspaceId).getSessionTranscriptPage(sessionId, { cursor, limit })` oder `/workspaces/:workspace/session/:id/transcript`. Die Workspace-qualifizierte Methode verwendet immer natives REST, auch wenn der SDK-Client einen ersetzbaren ACP-Transport hat. Ihre Cursor sind nur für die Daemon-Lebensdauer gültig und müssen nach einem Daemon-Neustart ab Seite eins neu gestartet werden. Eine rückwärts erste Seite für eine Live-Session flushet den persistierten Schwanz durch den Recorder des bereits laufenden Kindes, bevor sie gelesen wird (kein Kind-Start oder Einstellungen-Laden).

Für einen vollständigen Anhang aus einem vertrauenswürdigen registrierten Workspace, prüfe `workspace_session_export` und rufe `client.workspaceById(workspaceId).exportSession(sessionId, { format: 'html' })` oder die rohe Route `/workspaces/:workspace/session/:id/export` auf. Leite die Unterstützung nicht von `session_export` oder `workspace_qualified_rest_core` ab: ältere Daemons können beides ankündigen und dennoch nur primären Export beibehalten. Die aktuelle WebShell-Exportaktion bleibt primär-only; verwende das SDK oder die REST-Route für einen anderen Workspace.

Für einen archivierten Anhang, prüfe `workspace_archived_session_export` und rufe `client.workspaceById(workspaceId).exportArchivedSession(sessionId, { format: 'html' })` oder `/workspaces/:workspace/session/:id/archive/export` auf. Dieser Pfad liest archivierten Speicher direkt und gibt `409 session_not_archived` für eine nur-aktive ID zurück; er archiviert die Session nicht zurück. Web Shell bietet denselben Export für archivierte Zeilen in vertrauenswürdigen primären und sekundären Workspaces an, wenn die Capability vorhanden ist.

`limit` ist die Zielanzahl aktiver Chat-Datensätze, nicht emittierte Replay-Frames; ein Datensatz kann mehrere `session_update`-Ereignisse erzeugen. Eine rückwärts Seite kann auf höchstens `3 * limit` Datensätze expandieren, um Turn- und Tool-Call/Result-Grenzen zu wahren. Die erste Antwort friert die JSONL-Snapshot-Größe ein und gibt `nextCursor` zurück, während `hasMore` true ist. Spätere Seiten ignorieren Anhänge nach Seite 1, geben aber `409` zurück, wenn die Datei gelöscht, gekürzt, ersetzt, archiviert wurde oder anderweitig mit dem eingefrorenen Cursor in Konflikt steht. Sehr große Snapshots geben `413 transcript_too_large` vor dem Indizieren zurück, damit der Daemon auf dem Request-Pfad keine unbegrenzten Transkriptdateien scannt.

Die singuläre Route (`GET /session/:id/transcript`) und ihr Geschwister `GET /session/:id/turn-index` lesen jetzt Daemon-lokal und teilen sich den In-Prozess-Transkript-Index-Cache des Daemons mit der Workspace-qualifizierten Route. Der Cache überlebt den ACP-Kind-Exit (Session-Wechsel, Idle-TTL, Kind-Respawn), sodass wiederholtes Seiten nicht mehr ein Kind neu startet oder den Index pro Seite neu aufbaut, und `--channel-idle-timeout-ms` beeinflusst die Transkript-Paging-Kosten nicht mehr. Der Cache ist eine In-Memory-Map, sodass ein Daemon-Neustart ihn einmal neu aufbaut. Nur eine rückwärts erste Seite für eine Live-Session überquert die Live-Flush-Barriere, die einen bereits laufenden Recorder drainiert, ohne ein Kind zu starten. Da das Daemon-lokale Replay keine vollständige `Config` übergibt, fallen replayte Tool-Calls auf den persistierten Tool-Namen mit `kind: "other"` und leeren `locations` zurück (aufgelöste Tool-Icons und Datei-Links sind auf diesem Pfad nicht verfügbar).

Hinweis: Die Live-Session-Historie-Replay ist zweifach begrenzt: durch die Count- und Byte-Limits des SSE-Rings für `Last-Event-ID`-Reconnects und durch `--compacted-replay-max-bytes` für den Snapshot, der von `POST /session/:id/load` zurückgegeben wird. Lange Historien mit gesprächigen Turns können eine der beiden Grenzen überschreiten. Der Daemon zeigt Snapshot-Kürzung mit `history_truncated` an; verwende `/transcript`, wenn du die vollständige aktive persistierte Historie benötigst.

## Durability-Modell

**Live-Sessions werden durch Daemon-Neustarts unterbrochen, aber persistierte Sessions bleiben auf der Festplatte und können neu geladen werden:**

- Ein Kind-Prozess-Crash veröffentlicht `session_died` und entfernt die Live-Session aus den Maps des Daemons. Die persistierte Session auf der Festplatte **kann** über `POST /session/:id/load` neu geladen werden, wenn ein frischer Agent-Kind-Prozess startbar ist.
- Ein Daemon-Neustart verliert jede In-Flight-Live-Session. Die persistierten Sessions bleiben auf der Festplatte und können gegen einen neuen Daemon-Prozess geladen werden, vorbehaltlich derselben Workspace-Bindungsregeln.
- Lange Client-Trennungen (>5 min bei einem gesprächigen Turn) können den SSE-Replay-Ring überholen (Standard 8000 Frames) — `Last-Event-ID`-Reconnect löst `state_resync_required` aus. Für Mobile- / instabile-Netzwerk-Clients, plane, SSE bei langen Ausfällen erneut zu öffnen oder `POST /session/:id/load` aufzurufen, um das aktuelle begrenzte Replay-Snapshot wiederherzustellen; gehe nicht davon aus, dass diese Route das vollständige Transkript zurückgibt.
- Datei-Operationen (`writeTextFile`) sind über Crashes hinweg atomar (Write-then-Rename); sie sind nicht atomar über Daemon-Neustarts hinweg im Sinne von Replay — der Datei-Schreibvorgang landete oder landete nicht.

Wenn deine Integration serverseitige Cross-Restart-Durability über das hinaus benötigt, was `session/load` abdeckt (z. B. server-verwaltete Retry-Queues), benötigst du weiterhin eine Recovery auf Anwendungsebene. Halte keinen langlaufenden, Neustart-empfindlichen Zustand innerhalb der Session des Daemons.

## Bekannte Grenzen

### Sessions in einem Workspace teilen sich ein `qwen --acp`-Kind

Mehrere Sessions auf demselben vertrauenswürdigen Workspace **teilen sich den `qwen --acp`-Kind-Prozess dieser Runtime** über die native Multi-Session-Unterstützung des Agents. Die Bridge ruft `connection.newSession({cwd, mcpServers})` für jede Session auf — der Agent speichert sie in seiner Sessions-Map und demultiplext per-call sessionId. Production kann bis zu ein primäres Kind besitzen (Vorwärmung standardmäßig versucht) plus ein On-Demand-Kind pro vertrauenswürdigem sekundären; nicht vertrauenswürdige sekundäre besitzen keines.

Konkrete Kosten bei N=5 Sessions auf demselben Workspace:

| Resource                             | Pro Session                                           | Bei N=5                                                          |
| ------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------------- |
| Daemon Node-Prozess                  | einer                                                 | **30–50 MB** (ein Daemon)                                        |
| `qwen --acp`-Kind                    | geteilt                                               | **60–100 MB** (ein Kind)                                         |
| MCP-Server-Kinder                    | Workspace-Pool wenn angekündigt; sonst pro Session    | geteilt nach passenden Pool-Einträgen, oder bis zu 3×N im Legacy-Fallback |
| `FileReadCache` (In-Child-Heap)      | geteilt                                               | einmal geparst                                                   |
| `CLAUDE.md` / Hierarchie-Memory-Parse | geteilt                                              | einmal geparst                                                   |
| OAuth-Refresh-Token-Zustand          | geteilt                                               | **ein Refresh-Pfad**                                             |
| Auto-Memory gelernte Fakten          | geteilt                                               | eine Wissensbasis pro Kind                                       |
| Cold Start                           | nur erster                                            | <200 ms nach erster Session                                      |

Jede aktive Workspace-Runtime hält **eine Bridge-Grenze**. Production versucht, den primären Channel vorzuwärmen und wiederholt bei Fehlschlag beim ersten Aufruf; ein vertrauenswürdiger sekundärer öffnet seinen Channel und Kind bei Bedarf, während ein nicht vertrauenswürdiger sekundärer dies niemals tut. Ein Channel bleibt aktiv, solange mindestens eine Session live ist. Nach dem letzten `killSession` beendet die Runtime ihr Kind sofort standardmäßig oder nach der konfigurierten Channel-Idle-Grace; ein Crash auf Channel-Ebene reißt ihn ebenfalls herunter, ohne eine andere Runtime auszuwählen.

**MCP-Server-Kinder** verwenden den Workspace-scopierten Transport-Pool, wenn `mcp_workspace_pool` angekündigt wird: passende `(Workspace-Runtime, Server-Name, Config-Fingerprint)`-Einträge werden über Sessions hinweg referenzgezählt. Wenn die Capability fehlt, spawn der Legacy-Per-Session-Manager sie unabhängig.

### Prompt-Bodies sind auf 10 MB begrenzt

Siehe [Zugriff und Sicherheit](./qwen-serve-security.md#default-deployment-threat-model) für das Limit und seinen Workaround.

## Anmeldung an einem entfernten Daemon

Wenn der Daemon auf einem entfernten Pod läuft (keine gemeinsame Anzeige mit dir), kann
ein Client einen OAuth-Device-Flow über HTTP auslösen. Der Daemon pollt den IdP selbst;
deine Aufgabe ist es nur, eine URL auf einem Gerät mit Browser zu öffnen.

Für neue Setups verwende [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) mit einem Plus- oder Pro-Abonnement. Verwende dasselbe Qwen-Konto für das Abonnement und die Browser-Autorisierung.

1. Starte die Anmeldung mit `POST /auth/subscription/flows?paywallScene=cli`. Behalte die `id` aus der Antwort.
2. Polle `GET /auth/subscription/flows/:id`. Öffne `authorizationUrl`, wenn sie erscheint, und schließe die Anmeldung im Browser ab.
3. Wenn der Flow `ready` erreicht, rufe `POST /workspaces/:workspace/auth/subscription` für den Workspace auf, der das Abonnement verwenden wird.

> [!note]
>
> Die kostenlose Qwen-OAuth-Stufe wurde am 2026-04-15 eingestellt. Die `qwen-oauth`-Beispiele unten sind eine Referenz für das Legacy-Device-Flow-Protokoll.

```bash
# 1. Einen Flow starten. Der Daemon kontaktiert den IdP, gibt einen Code + URL zurück.
curl -X POST http://127.0.0.1:4170/workspace/auth/device-flow \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"providerId":"qwen-oauth"}'
# → 201 {
#     "deviceFlowId": "fa07c61b-…",
#     "userCode": "USER-1",
#     "verificationUri": "https://chat.qwen.ai/api/v1/oauth2/device?entry=qwen_code&paywallScene=cli",
#     "verificationUriComplete": "https://chat.qwen.ai/...?user_code=USER-1&entry=qwen_code&paywallScene=cli",
#     "expiresAt": 1700000600000,
#     "intervalMs": 5000,
#     "attached": false
#   }

# 2. Öffne die URL auf deinem Handy / Laptop, gib den User-Code ein.
# 3. Polle auf Abschluss (oder abonniere SSE für das auth_device_flow_authorized-Ereignis):
curl http://127.0.0.1:4170/workspace/auth/device-flow/fa07c61b-… \
  -H "Authorization: Bearer $TOKEN"
# → Status-Übergänge: pending → authorized
```

Das TypeScript SDK kapselt beide Schritte in einem einzigen Helper:

```ts
import { DaemonClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl, token });
const flow = await client.auth.start({ providerId: 'qwen-oauth' });
console.log(`Öffne ${flow.verificationUri}\nCode: ${flow.userCode}`);
const result = await flow.awaitCompletion({ signal: abortCtrl.signal });
// result.status === 'authorized'
```

**Der Daemon öffnet niemals einen Browser in deinem Namen.** Auch bei lokaler Ausführung bleibt der Daemon passiv — er gibt die URL zurück und überlässt es dem SDK / Benutzer, zu entscheiden, wo sie geöffnet wird. Das ist absichtlich: ein Daemon auf einem Headless-Pod, der `xdg-open` aufrufen würde, würde stillschweigend fehlschlagen und die tatsächliche Auth-Oberfläche verschleiern. Spiegle die "Press Enter to open browser"-UX von `gh auth login` in deinem Client nach.

**`--require-auth` und Entwickler-Komfort.** Device-Flow-Routen verwenden das strikte Mutations-Gate. Der Token-lose Trusted-Loopback-Standard darf einen Flow direkt starten und verwalten; ein nicht vertrauenswürdiger Embed ohne Credentials gibt `401 token_required` zurück. Setze ein verwaltetes `QWEN_SERVER_TOKEN` und übergib `--require-auth` auf gemeinsamen Hosts, CI-Runnern, entfernten Entwicklungsmaschinen oder überall, wo lokale Prozesse sich nicht gegenseitig vertrauen.

**Cross-Daemon-Einschränkung.** `oauth_creds.json` wird Daemon-übergreifend geteilt (`~/.qwen/oauth_creds.json`), sodass eine erfolgreiche Anmeldung in Daemon A automatisch beim nächsten Token-Refresh von Daemon B übernommen wird — aber die SDK-Clients von Daemon B erhalten nicht das `auth_device_flow_authorized`-Ereignis (Ereignisse sind pro Daemon).

**Cross-Client-Übernahme.** Zwei SDK-Clients auf demselben Daemon, die beide `POST /workspace/auth/device-flow` für denselben Provider aufrufen, erhalten den Per-Provider-Singleton: der erste Aufruf startet eine frische IdP-Anfrage und gibt `attached: false` zurück; der zweite Aufruf gibt den BESTEHENDEN In-Flight-Eintrag mit `attached: true` zurück. Die Übernahme wird im Audit-Trail aufgezeichnet (unter der `X-Qwen-Client-Id` des zweiten Clients), gibt aber KEIN separates Ereignis aus — beide Clients beobachten schließlich dasselbe `auth_device_flow_authorized`, sobald der Benutzer die IdP-Seite abgeschlossen hat. Wenn deine UI "Ich habe das gestartet" von "dem Flow eines anderen, dem ich beigetreten bin" unterscheidet, verzweige basierend auf dem `attached`-Feld, das von `start()` zurückgegeben wird.