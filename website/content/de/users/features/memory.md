# Memory

Jede Qwen Code-Sitzung beginnt mit einem leeren Kontextfenster. Drei Mechanismen übertragen Wissen über Sitzungen hinweg, damit du dich nicht jedes Mal neu erklären musst:

- **QWEN.md** — Anweisungen, die _du_ einmal schreibst und die Qwen in jeder Sitzung liest
- **Auto-memory** — Notizen, die Qwen selbst basierend auf dem schreibt, was es von dir lernt
- **Externer Memory (`context_search`)** — ein optionales MCP-Tool, das Qwen bei Bedarf aufruft, um Mem0 oder einen lokalen Session-Index zu durchsuchen

> **Memory ist beratender Kontext, kein Durchsetzungs-Gate.** `QWEN.md` und Auto-memory leiten das Modell über Prompt-Kontext, aber sie blockieren oder fangen keine Tool-Aufrufe ab. Wenn das Modell eine gespeicherte Regel ignoriert, folgen die Aktionen weiterhin dem normalen Genehmigungs-Flow. Für dauerhafte Einschränkungen, die deterministisch gelten müssen (etwa das Blockieren von Shell-Befehlen oder das Verlangen einer ausdrücklichen Bestätigung vor bestimmten Tool-Aufrufen), verwende [`permissions.deny` / `permissions.ask`](../configuration/settings.md#permissions) (oder `/permissions`). Ein [`PreToolUse`-Hook](./hooks.md) kann einen Aufruf ebenfalls blockieren, ist aber schwächer als eine Permission-Regel: Ein Hook, der fehlschlägt oder ein Timeout hat, lässt den Aufruf durch, außer er setzt [`"onFailure": "block"`](./hooks.md#block-the-action-when-a-hook-fails), und ein in den Settings deaktivierter oder nach wiederholten Fehlern automatisch gestummter Hook läuft überhaupt nicht.

---

## QWEN.md: Deine Anweisungen an Qwen

QWEN.md ist eine reine Textdatei, in der du Dinge festhältst, die Qwen immer über dein Projekt oder deine Präferenzen wissen sollte. Betrachte sie als ein permanentes Briefing, das zu Beginn jedes Gesprächs geladen wird.

### Was in QWEN.md gehört

Füge Dinge hinzu, die du sonst in jeder Sitzung wiederholen müsstest:

- Build- und Testbefehle (`npm run test`, `make build`)
- Coding-Konventionen, die dein Team befolgt („alle neuen Dateien müssen JSDoc-Kommentare haben“)
- Architekturentscheidungen („wir verwenden das Repository-Pattern, rufen die Datenbank nie direkt aus den Controllern auf“)
- Persönliche Präferenzen („immer pnpm verwenden, nicht npm“)
- Eine Verifizierungsrichtlinie für kritische Arbeit – zum Beispiel „vor dem Abschluss gegen die Datenbank verifizieren“ (siehe [Enforce evidence-based conclusions](../common-workflow.md#enforce-evidence-based-conclusions) für eine sofort verwendbare Vorlage)

Füge keine Dinge hinzu, die Qwen durch das Lesen deines Codes selbst herausfinden kann. QWEN.md funktioniert am besten, wenn es kurz und spezifisch ist – je länger es wird, desto unzuverlässiger befolgt Qwen die Anweisungen.

### Wo QWEN.md erstellt wird

| Datei | Für wen sie gilt |
| --- | --- |
| `~/.qwen/QWEN.md` | Für dich, über alle deine Projekte hinweg |
| `QWEN.md` im Projekt-Root | Dein gesamtes Team (in die Versionskontrolle committen) |
| `.qwen/QWEN.local.md` | Nur für dich, nur in diesem Projekt (aus git heraushalten) |

Du kannst beliebige Kombinationen davon verwenden. Qwen lädt alle, wenn du eine Sitzung startest.

Wenn dein Repository bereits eine `AGENTS.md`-Datei für andere KI-Tools enthält, liest Qwen diese ebenfalls. Du musst Anweisungen nicht duplizieren.

#### Wann `.qwen/QWEN.local.md` verwendet wird

Verwende sie für **projektspezifische, aber persönliche** Anweisungen – Dinge, die zu diesem Projekt gehören, aber nicht mit dem Team geteilt werden sollten:

- Deine eigene Cluster-ID, der Namespace der Container Registry oder dein Cloud-Account
- Ein persönlicher Debug-Befehl, der deine lokale Umgebung hardcodiert
- Notizen, die Qwen über deine aktuelle Arbeit wissen soll, die du aber nicht committen möchtest

Sie wird **nach** der geteilten Projekt-`QWEN.md` geladen, sodass deine lokalen Anweisungen die des Teams ergänzen oder überschreiben können.

**Du musst sie selbst in die .gitignore aufnehmen.** Obwohl `.qwen/` oft als lokales Verzeichnis behandelt wird, generiert qwen-code keine `.gitignore` für dich, und einige Projekte committen `.qwen/settings.json`. Füge diese Zeile zu deiner `.gitignore` (oder deiner globalen git ignore) hinzu:

```
.qwen/QWEN.local.md
```

### Automatisch generieren mit `/init`

Führe `/init` aus und Qwen analysiert deine Codebasis, um eine initiale QWEN.md mit Build-Befehlen, Testanweisungen und gefundenen Konventionen zu erstellen. Wenn bereits eine existiert, schlägt es Ergänzungen vor, anstatt sie zu überschreiben.

### Auf andere Dateien verweisen

Du kannst QWEN.md auf andere Dateien verweisen, damit Qwen diese ebenfalls liest:

```markdown
See @README.md for project overview.

# Conventions

- Git workflow: @docs/git-workflow.md
```

Verwende `@path/to/file` überall in QWEN.md. Relative Pfade werden relativ zur QWEN.md-Datei selbst aufgelöst.

---

## Auto-memory: Was Qwen über dich lernt

Auto-memory läuft im Hintergrund. Nach jedem deiner Gespräche speichert Qwen leise nützliche Dinge, die es gelernt hat – deine Präferenzen, gegebenes Feedback, Projektkontext –, damit es diese in zukünftigen Sitzungen nutzen kann, ohne dass du dich wiederholen musst.

Das unterscheidet sich von QWEN.md: Du schreibst es nicht, Qwen tut es.

Wenn ein Turn endet, der eine Nachricht beantwortet, die über einen [Channel](./channels/overview) weitergeleitet wurde — GitHub, Telegram, DingTalk und die anderen — führt Qwen keine Extraktion durch und plant keine [periodische Bereinigung](#periodische-bereinigung): Der Absender ist oft nicht du, und eine Extraktion nach jeder weitergeleiteten Nachricht würde jeder einzelnen Modellaufrufe hinzufügen. In einer Session, die auch deine eigenen Prompts verarbeitet, wie etwa einer an einen Pull Request gebundenen, liest die Extraktion nach deinem nächsten Prompt weiterhin die aktuelle Konversation, sodass weitergeleitete Nachrichten, die sich noch darin befinden, weiterhin gelernt werden können. Memory-Abruf bleibt unberührt: Eine Antwort auf eine Channel-Nachricht kann auf bereits Gespeichertes zurückgreifen. Ein Channel-Chat bewahrt stattdessen langlebigen Kontext im [Channel-Memory](./channels/overview#channel-memory).

### Was Qwen speichert

Qwen sucht nach vier Arten von Dingen, die es wert sind, erinnert zu werden:

| Was | Beispiele |
| --- | --- |
| **Über dich** | Deine Rolle, dein Hintergrund, wie du gerne arbeitest |
| **Dein Feedback** | Von dir vorgenommene Korrekturen, von dir bestätigte Ansätze |
| **Projektkontext** | Laufende Arbeiten, Entscheidungen, Ziele, die nicht aus dem Code hervorgehen |
| **Externe Referenzen** | Dashboards, Ticket-Tracker, Dokumentationslinks, die du erwähnt hast |

Qwen speichert nicht alles – nur Dinge, die beim nächsten Mal tatsächlich nützlich wären.

### Wo es gespeichert wird

Project-Auto-memory befindet sich standardmäßig unter `~/.qwen/projects/<encoded-workspace-path>/memory/`. Qwen verwendet das Verzeichnis, in dem die Session gestartet wird, oder den registrierten Workspace in `qwen serve`. Ein von diesem Workspace aus erstellter Task-Worktree verwendet denselben privaten Project-Memory. Wenn du eine neue Session direkt in einem verlinkten Worktree öffnest, wählt dessen eigener Checkout-Pfad den Memory-Ordner aus.

Topic-Dateien sind einfaches Markdown. Bearbeite die Topics, um den Project-Memory zu aktualisieren und Qwen den Projektindex generieren zu lassen.

`MEMORY.md` ist ein kompakter Index mit Links zu Topic-Dateien. Qwen begrenzt den generierten Projektindex und seinen geladenen Inhalt auf 200 Zeilen und 25.000 UTF-16-Codeeinheiten. Ein Modell mit einem Kontextfenster unter 128K lädt bis zu 100 Zeilen und 12.500 Codeeinheiten. Zeilenenden werden vor der Budgetierung normalisiert. Unter Größendruck erhalten vollständige normale Einträge von bis zu 150 Codeeinheiten Platz vor längeren Einträgen. Die beibehaltenen Einträge behalten ihre ursprüngliche Reihenfolge und jeder Markdown-Link bleibt intakt.

Wenn der Neubau Einträge weglässt, meldet die gespeicherte Warnung die weggelassene Anzahl und bis zu drei Namen für jedes Limit, einschließlich des Topic-Datei-Scan-Limits, wo zutreffend. Die Zählungen bleiben getrennt, weil ein gruppierter Team-Eintrag mehrere Dateien repräsentieren kann. Die verlinkten Topic-Dateien bleiben für den Abruf bei Bedarf verfügbar. Merge redundante Topics, entferne veraltete oder kürze Frontmatter-Namen und -Beschreibungen, um mehr gespeicherte Topics in den Index zu bekommen.

Die Warnung für einen teilweise geladenen Index unterscheidet die Zeilen- und Zeichenbudgets. Das Kürzen von Beschreibungen kann beim Gesamtzeichenbudget helfen, selbst wenn kein Eintrag die normale Zeilenlänge überschreitet. Für Einträge, die dem generierten Format entsprechen, berücksichtigt dieser Rat Namen und Links, einschließlich gruppierter Links; prune oder merge Einträge, wenn diese Links allein das Budget verbrauchen. Handbearbeitete Formate oder gruppierte Suffixe, die stattdessen Beschreibungstext sein könnten, erhalten mögliche Abhilfen ohne Versprechen, dass das Kürzen passt. Wenn das Eintragszähler-Limit überschritten wird, müssen Einträge dennoch gepruned oder gemerged werden: Das Kürzen einer Beschreibung reduziert nicht die Anzahl der Einträge. Wenn beide Budgets überschritten werden, kann das Reduzieren des Index auf 200 Einträge immer noch kürzere Beschreibungen oder weniger Einträge erfordern, um das Zeichenbudget einzuhalten; die Warnung meldet die tatsächliche Kandidatenanzahl. Das Kürzen auf 150 Einheiten pro Eintrag reicht nicht immer aus, um das 25.000-Einheiten-Gesamt einzuhalten.

Das Projektbudget schließt seine nachgestellten Hinweise ein. User- und Team-Indexe können eine begrenzte Writer-Meldung zusätzlich zu ihrem Eintragsbudget anzeigen. Das Regenerieren eines gesättigten Index kann durch kürzere Beschreibungen freigegebenen Platz auffüllen. Bearbeite das `description`-Frontmatter der Topic-Dateien und überprüfe den regenerierten Index. Eine leere Beschreibung kann auf den Memory-Typ zurückfallen. Kürze Anzeigemetadaten oder merge Topics, um vollständige Links zu bewahren.

#### Memory aus einem älteren Worktree übernehmen

Führe `/memory migrate-worktree <alter Pfad>` in einer interaktiven Session aus, um nützliche Topics aus einer einzelnen älteren Library zu überprüfen. Verwende den ehemaligen Checkout-Pfad oder sein Memory-Verzeichnis unter der aktiven Memory-Basis. Qwen zeigt Quelle, Ziel, vorgeschlagene Änderungen und Konflikte an, bevor es um Bestätigung bittet. Die Genehmigung wendet die Änderungen auf den Project-Memory des aktuellen Workspace an. Die ursprüngliche Library bleibt verfügbar. Beide Libraries müssen in das Kontextfenster des Modells und das 512-KiB-Migrationsinputlimit passen. Das Modell kann bis zu 8.192 Output-Tokens pro Vorschlag zurückgeben.

#### Pinned memory

Platziere handgepflegte Dokumente, die die automatische Memory-Pflege bewahren soll, unter `pinned/` in einem verwalteten Memory-Verzeichnis, zum Beispiel `~/.qwen/projects/<project>/memory/pinned/architecture.md` oder `~/.qwen/memories/pinned/preferences.md`. Verwende dasselbe Frontmatter wie bei anderen Memory-Dokumenten. Gültige angepinnte Dateien sind für Qwen lesbar und werden beim nächsten Neubau von `MEMORY.md` berücksichtigt, unter denselben Größen- und Dateianzahl-Grenzen wie andere Memory-Dokumente.

Nur das `pinned/`-Verzeichnis auf oberster Ebene direkt innerhalb eines verwalteten Memory-Roots wird geschützt; verschachtelte Verzeichnisse wie `memory/project/pinned/` sind gewöhnlicher beschreibbarer Memory. Die automatische Extraktion und Dream-Worker gleichen den reservierten Verzeichnisnamen case-insensitiv ab.

Die automatische Extraktion wird angewiesen, angepinnte Datensätze und ihre gültigen Indexeinträge unverändert zu lassen, während Dream angewiesen wird, `pinned/` während der Konsolidierung zu überspringen. Automatische Extraktion, Hintergrund-Dream und der manuelle `/dream`-Slash-Befehl laufen alle über scoped Worker, die die pinned-Datei-Grenze bei ihren Schreib- und Bearbeitungstools durchsetzen, einschließlich Pfaden, die über einen Symlink nach `pinned/` führen. Befehlszeilenlöschung ist ebenfalls unterbunden: Nur der Projekt-Dream-Worker hält eine Shell, und seine Richtlinie ist read-only, während automatische Extraktion und der User-Memory-Dream-Worker überhaupt keine Shell halten. Du kontrollierst diese Dateien weiterhin direkt und kannst sie mit einer expliziten `/forget`-Anfrage entfernen.

> **Hinweis:** Der sichtbare `/dream`-Slash-Befehl läuft auf dem Haupt-Agenten. Er erhält dieselbe Überspring-Anweisung, erhält aber noch nicht das deterministische pro-Turn-Tool-Gate des geforkten Workers.

### Periodische Bereinigung

Qwen durchläuft periodisch seine gespeicherten Memories, um Duplikate zu entfernen und veraltete Einträge zu bereinigen. Dies läuft automatisch einmal täglich im Hintergrund, nachdem sich genügend Sitzungen angesammelt haben. Du kannst es manuell mit `/dream` auslösen, wenn du es sofort ausführen möchtest.

Deine Sitzung läuft normal weiter, während die Bereinigung im Hintergrund ausgeführt wird.

### Ein- und Ausschalten

Auto-memory ist standardmäßig aktiviert. Um es umzuschalten, öffne `/memory` und verwende die Schalter oben. Du kannst nur das automatische Speichern, nur die periodische Bereinigung oder beides ausschalten.

Du kannst sie auch in `~/.qwen/settings.json` (gilt für alle Projekte) oder `.qwen/settings.json` (nur für dieses Projekt) festlegen:

```json
{
  "memory": {
    "enableManagedAutoMemory": true,
    "enableManagedAutoDream": true
  }
}
```

### Langsame Prompt-Verarbeitung mit llama.cpp oder Ollama

Einige llama.cpp- und Ollama-Setups mit hybriden oder rekurrenten Modellen können die Prompt-Verarbeitung nur von gespeicherten Checkpoints aus fortsetzen. Wenn das erste geänderte Token vor jedem brauchbaren Checkpoint liegt, verarbeitet der Server möglicherweise den gesamten Prompt neu, anstatt nur die neuen Tokens.

In Qwen Code 0.25.1 wurde der flache `MEMORY.md`-Katalog ans Ende jeder Haupt-Chat-Anfrage verschoben, sogar zwischen Tool-Aufrufen im selben Turn. Ein großer Katalog konnte das erste geänderte Token vor die gespeicherten Checkpoints verschieben, wie in [#14203](https://github.com/QwenLM/qwen-code/issues/14203) zu sehen ist. Neuere Versionen halten einen unveränderten Katalog bei normalen Tool-Fortsetzungen an Ort und Stelle, sodass er sich nicht mehr bei jedem Schritt verschiebt. Andere Änderungen am Prompt, wie Context Compaction, können die Cache-Wiederverwendung weiterhin einschränken.

Wenn deine Server-Logs wiederholt `forcing full prompt re-processing` melden, aktualisiere zuerst Qwen Code. Um zu prüfen, ob der Katalog dazu beiträgt, setze `memory.enableManagedAutoMemory` in `settings.json` auf `false`, starte Qwen Code (oder den `qwen serve` Daemon) neu und vergleiche die Server-Logs für dasselbe Modell und denselben mehrstufigen Prompt in einer frischen Session. Das deaktiviert das automatische Speichern und lässt den Katalog bei neuen Anfragen weg, ohne gespeicherte Notizen zu löschen oder `QWEN.md` zu beeinflussen. Es garantiert keine Cache-Wiederverwendung.

### Structured Recall (opt-in)

Standardmäßig liest Qwen Memory als flachen `MEMORY.md`-Index. Das strukturierte Protokoll ersetzt diesen durch einen hierarchischen Memory-Baum, injiziert nur den für deine aktuelle Anfrage relevanten Subtree und gibt Qwen ein `search_memory`-Tool, um bei Bedarf vollständige Einträge abzurufen — was weniger Token kostet, sobald eine Memory-Sammlung über eine Handvoll Dateien hinauswächst.

Es ist standardmäßig ausgeschaltet. Schalte es in `settings.json` ein (Neustart erforderlich):

```json
{
  "memory": {
    "enableStructuredRecall": true
  }
}
```

oder für einen einzelnen Run mit `QWEN_CODE_MEMORY_STRUCTURED_RECALL=1`.

Das Einschalten startet eine Hintergrund-Metadatenmigration: Jede Memory-Datei erhält das Frontmatter (Kategorie, Keywords, Verwendungsszenarien), das der Recall benötigt. Es läuft in kleinen Batches von höchstens 10 Dateien pro Turn und schreibt nur Frontmatter neu, niemals den Inhalt einer Notiz. Während die Einstellung ausgeschaltet ist, wird die Migration niemals geplant, sodass nichts neu geschrieben wird und keine Hintergrund-Modellaufrufe erfolgen.

### Team memory (mit Collaborators geteilt)

Standardmäßig ist Auto-memory **privat für dich** – es befindet sich in deinem Home-Verzeichnis und wird nie geteilt. Team memory ist eine optionale Ebene, die das gesamte Team **über git** teilt.

Wenn aktiviert, erhält Qwen ein drittes Memory-Verzeichnis unter `.qwen/team-memory/` **innerhalb des Repositorys**. Es verwendet dasselbe One-File-per-Memory-Layout und denselben `MEMORY.md`-Index wie die privaten Ebenen. Da es in das Repo committet wird, wird es auf die normale Weise mit jedem Collaborator geteilt: Du führst `git pull` aus, um die Memories deiner Teammitglieder zu empfangen, und commit/push, um deine zu teilen. Qwen leitet dauerhaftes, projektweites Wissen hierhin – Konventionen, die jeder Contributor befolgen muss, geteilte Referenzpointer (Tracker, Dashboards) –, während persönliche und schnell veraltende Notizen privat bleiben.

Aktiviere es projektbezogen (oder global) in `settings.json`:

```json
{
  "memory": {
    "enableTeamMemory": true
  }
}
```

Es ist **standardmäßig ausgeschaltet**. Beachte folgende Hinweise:

- **Es ist versionskontrolliert und für jeden mit Repo-Zugriff sichtbar.** Behandle eine Team memory wie einen Commit in das Repo.
- **Secrets werden blockiert.** Schreibvorgänge in `.qwen/team-memory/` werden auf Credentials (API-Keys, Tokens, Private Keys) gescannt; ein erkanntes Secret wird abgelehnt und nie geschrieben. Der Scan ist ein Sicherheitsnetz, keine Garantie – lege dort keine sensiblen Daten ab.
- **Änderungen sind überprüfbar.** Team-memory-Schreibvorgänge erscheinen in `git status` / dem PR-Diff wie jede andere Datei, sodass sie vor dem Commit überprüft werden können. Im standardmäßigen Approval-Modus fragt Qwen auch vor jedem Team-Schreibvorgang nach; im `AUTO_EDIT`/YOLO-Modus (in dem du die automatische Genehmigung aktiviert hast) werden sie ohne Aufforderung angewendet, tauchen aber dennoch im Diff auf.
- **Das Verzeichnis muss von git getrackt werden.** Wenn die `.gitignore` deines Projekts `.qwen/*` ausschließt, schließe den Pfad wieder ein, damit er geteilt werden kann:

  ```gitignore
  !.qwen/team-memory/
  !.qwen/team-memory/**
  ```

  Hinweis: Verwende das File-Glob-Ignore-Format (`.qwen/*`), nicht das Verzeichnisformat mit einem abschließenden Schrägstrich (`.qwen/`). Ein Ignore im Verzeichnisformat lässt git den Ordner vollständig überspringen, sodass ein `!`-Wiedereinschluss darunter ein No-Op ist und die Team-Ebene in git stillschweigend leer bleibt. Qwen warnt beim Start einmal, wenn die Ebene aktiviert ist, aber ihr Verzeichnis von git ignoriert wird oder sich außerhalb eines git-Repositorys befindet, sodass diese Fehlkonfiguration nicht unbemerkt bleibt.

`QWEN_CODE_MEMORY_TEAM=1` / `=0` überschreibt die Einstellung für eine einzelne Ausführung.

### Automatischer git-Sync (optional)

Standardmäßig teilst du die Team memory mit dem normalen git-Workflow (`pull` zum Empfangen, `commit`/`push` zum Teilen). Damit Qwen das für dich erledigt, aktiviere den Sync:

```json
{
  "memory": {
    "enableTeamMemory": true,
    "enableTeamMemorySync": true
  }
}
```

Wenn aktiviert, synchronisiert Qwen beim Sitzungsstart nach bestem Bemühen das `.qwen/team-memory/`-Verzeichnis: Es baut den geteilten `MEMORY.md`-Index neu, führt **zuerst** einen Fast-Forward-Pull der Updates der Collaborators durch, committet dann deine Team-memory-Änderungen oben drauf und pusht **nur diesen Sync-Commit** (über eine explizite Single-Branch-Refspec) – sodass der Index, den du lädst, den neuesten Stand widerspiegelt. Es **stagt** nur das Team-Verzeichnis (deine anderen Working Changes werden nie committet) und blockiert die Sitzung niemals bei einem git-Fehler. Standardmäßig ausgeschaltet. `QWEN_CODE_MEMORY_TEAM_SYNC=1` / `=0` überschreibt die Einstellung für eine einzelne Ausführung.

Zwei Dinge, die du vor der Aktivierung wissen solltest:

- **Der Fast-Forward-Pull wirkt auf deinen gesamten aktuellen Branch, nicht nur auf `.qwen/team-memory/`** (git hat keinen pfadbasierten Pull). Der Sync wird also deinen Branch per Fast-Forward auf den Remote-Tip vorziehen. Der Push hingegen ist scoped: Er veröffentlicht **nur den Commit, den dieser Sync gerade erstellt hat**, pusht also niemals andere unpushed Commits von dir – wenn dein Branch bereits upstream voraus ist, committet der Sync lokal und überspringt den Push. Aktiviere ihn auf Branches, auf denen der Fast-Forward-Pull in Ordnung ist – oder führe ihn in einem dedizierten Checkout aus.
- **Ein divergierter Branch bleibt unberührt** (`--ff-only` mergt niemals). Wenn das passiert, tut der Sync in dieser Sitzung einfach nichts; löse die Divergenz auf (`git pull`) und er wird fortgesetzt. Ein Branch ohne Upstream (keine Tracking-Konfiguration) committet weiterhin lokal, überspringt aber den Push – es gibt kein Ziel zum Pushen.

---

## Befehle

### `/memory`

Öffnet das Memory-Panel. In der Web Shell bleiben Dateien read-only, wenn ihr vollständiger Text nicht verfügbar ist, einschließlich Dateien, die das Inhaltslimit überschreiten, Dateien, die sich während des Lesens ändern, und Dateien mit Byte-Order-Mark oder ungültigem UTF-8. Wenn sich eine Datei während des Lesens geändert hat, wähle ihren Memory-Tab erneut, um es erneut zu versuchen.

Von hier aus kannst du:

- Das Speichern von Auto-memory ein- oder ausschalten
- Die periodische Bereinigung (dream) ein- oder ausschalten
- Deine persönliche QWEN.md öffnen (`~/.qwen/QWEN.md`)
- Die Projekt-QWEN.md öffnen
- Den Auto-memory-Ordner durchsuchen

In der Web Shell verwende **Refresh** im Memory-Panel, um die Dateiliste und den Inhalt der ausgewählten Datei neu zu laden. Wenn ein temporärer Lesefehler die Datei read-only gemacht hat, behebe das Problem und klicke auf **Refresh**, um es zu wiederholen, ohne das Panel zu schließen. Die Bearbeitung wird erst nach einem vollständigen Lesen wiederhergestellt; gekürzter Inhalt bleibt read-only. Ein Refresh wird bestätigt, nachdem die ausgewählte Datei vollständig geladen wurde oder als nicht vorhanden bestätigt wurde. Wenn der Dateilisten-Refresh fehlschlägt, zeigt das Panel einen Fehler an. Wenn sich der Memory während der Aktualisierung der Dateiliste ändert, fordert dich das Panel mit einer Statusmeldung auf, erneut zu refreshen; es wird nichts auf die Festplatte geschrieben. Dein ungespeicherter Entwurf bleibt beim Fehlschlagen des Refreshs oder beim Verdrängen vor dem Neuladen der ausgewählten Datei erhalten. Ein Refresh, der die ausgewählte Datei neu lädt, ersetzt den Entwurf. Um `/memory refresh` vom Composer aus zu verwenden, schließe zuerst das Panel; der Befehl öffnet es erneut und das normale initiale Laden liest den Inhalt.

### `/memory migrate-team`

Migriert die **Team-Memory**-Ebene (`.qwen/team-memory/`) zum strukturierten Metadatenformat: Jede Datei erhält das Frontmatter (Name, Beschreibung, Kategorie, Keywords, Verwendungsszenarien), das der Memory-Recall benötigt. Persönlicher und Projekt-Memory werden automatisch im Hintergrund migriert, sobald [Structured Recall](#structured-recall-opt-in) aktiviert ist; Team-Memory wird über git geteilt, daher läuft das Neuschreiben nur auf ausdrückliche Anfrage und erscheint als überprüfbarer Commit. Führe es einmal pro Repository in einem vertrauenswürdigen Workspace mit aktivierter Team-Memory aus.

### `/init`

Generiert eine initiale QWEN.md für dein Projekt. Qwen liest deine Codebasis und füllt Build-Befehle, Testanweisungen und entdeckte Konventionen ein.

### `/remember <text>`

Speichert sofort etwas in Auto-memory, ohne zu warten, dass Qwen es automatisch aufgreift:

```
/remember always use snake_case for Python variable names
/remember the staging environment is at staging.example.com
```

Mit `/remember` gespeicherte Einträge sind beratender Kontext, keine erzwungenen Regeln. Für Einschränkungen, die vor einem Tool-Lauf durchgesetzt werden müssen, verwende `/permissions` ([`permissions.deny`](../configuration/settings.md#permissions)); ein [`PreToolUse`-Hook](./hooks.md) blockiert ebenfalls, aber nur während er tatsächlich läuft — siehe den Hinweis oben auf dieser Seite.

### `/forget <text>`

Entfernt Auto-memory-Einträge, die deiner Beschreibung entsprechen:

```
/forget old workaround for the login bug
```

### `/dream`

Führt die Memory-Bereinigung jetzt aus, anstatt auf den automatischen Zeitplan zu warten:

```
/dream
```

---

## Externer Memory (`context_search`)

Zusätzlich zu `QWEN.md` und Auto-memory kann Qwen Code externe Memory-Dienste und lokale Session-Indexe über das `context_search`-MCP-Tool abfragen. Im Gegensatz zu `QWEN.md` und Auto-memory wird `context_search` bei Bedarf vom Modell aufgerufen — es wird nichts bei jedem Turn automatisch abgerufen oder gesendet:

- **Mem0 (integrierter Adapter):** Konfiguriere `memory.mem0` in `~/.qwen/settings.json`, um eine Verbindung zu Mem0 Platform V3, PolarDB oder selbstgehostetem Mem0 OSS herzustellen. Siehe [Mem0](./mem0.md) für Setup und optionale Schreibbestätigung.
- **External Context MCP Profile v1 Server:** Jeder stdio- oder HTTP-MCP-Server, der den `context_search({ query })`-Vertrag implementiert, kann mit `qwen mcp add` oder `mcpServers` in `settings.json` registriert werden (setze `"includeTools": ["context_search"]`, sodass nur `context_search` für einen Profile v1 Server exponiert wird).

Jeder Eintrag registriert seinen eigenen Server, und mehr als einer kann gleichzeitig aktiv sein — Qwen exponiert das `context_search` jedes Servers separat (zum Beispiel `mcp__external-context__context_search` und `mcp__deja-context__context_search`) und das Modell wählt zwischen ihnen, also aktiviere nur den Korpus, den du durchsuchen möchtest, oder benenne das Backend in deiner Anfrage.

Welches Backend du auch verwendest, die Treffer, die `context_search` zurückgibt, werden zu Qwens Kontext hinzugefügt und an den für die Session konfigurierten Modell-Provider gesendet, und Aufrufe sind Genehmigungspflichtig, außer du erlaubst sie — ein lokaler Index hält die Suche lokal, nicht die Ergebnisse. Im Auto-Modus gehen die Abfrage und eine begrenzte Kopie der Argumente auch an das Klassifizierungsmodell.

### deja-vu

Ein lokaler CLI- und MCP-Server, der die Session-Transkripte von Coding-Agenten (Qwen Code, Claude Code, Codex, Cursor und andere) indiziert, die bereits auf die Festplatte geschrieben werden, unter Verwendung lokaler BM25-Suche, ohne Modellaufrufe oder API-Schlüssel zum Erstellen oder Abfragen des Index.

- **Repository:** https://github.com/vshulcz/deja-vu
- **Kosten:** Kostenlos und Open Source (MIT)
- **Am besten für:** Durchsuchen vergangener Sessions über Qwen Code und andere lokale Coding-Agenten auf demselben Rechner

#### Verfügbare Tools

- `context_search` — Indizierte lokale Session-Transkripte durchsuchen (`deja mcp --context-search`)

#### Setup

1. Installiere die `deja`-Binärdatei (zum Beispiel `brew install deja-vu`, `npm install -g @vshulcz/deja-vu` oder von den [GitHub Releases](https://github.com/vshulcz/deja-vu/releases)) und baue den initialen Index (`deja index`).
2. Registriere den Server mit einer der folgenden Methoden:

**Methode 1: CLI-Befehl**

```bash
qwen mcp add deja-context deja mcp --context-search --timeout 8000 --include-tools context_search
```

**Methode 2: `settings.json`**

```json
{
  "mcpServers": {
    "deja-context": {
      "command": "deja",
      "args": ["mcp", "--context-search"],
      "timeout": 8000,
      "includeTools": ["context_search"]
    }
  }
}
```

3. Führe `/mcp` aus, um zu bestätigen, dass `deja-context` verbunden ist. Eine normale interaktive
   Session nimmt den neuen Eintrag ohne Neustart auf. Wenn der Server
   fehlt, überprüfe die [MCP-Server-Genehmigung und Session-Einschränkungen](./mcp.md#server-approval-and-session-restrictions).

Um den Server später zu entfernen, führe `qwen mcp remove deja-context` aus (oder lösche den
`deja-context`-Eintrag aus `mcpServers` in `~/.qwen/settings.json`); eine laufende
interaktive Session nimmt die Entfernung ohne Neustart auf.

---

## Troubleshooting

### Qwen befolgt meine QWEN.md nicht

Öffne `/memory`, um zu sehen, welche Dateien geladen werden. Wenn deine Datei nicht aufgeführt ist, kann Qwen sie nicht sehen – stelle sicher, dass sie sich im Projekt-Root oder in `~/.qwen/` befindet.

Anweisungen funktionieren besser, wenn sie spezifisch sind:

- ✓ `Use 2-space indentation for TypeScript files`
- ✗ `Format code nicely`

Wenn du mehrere QWEN.md-Dateien mit widersprüchlichen Anweisungen hast, verhält sich Qwen möglicherweise inkonsistent. Überprüfe sie und entferne alle Widersprüche.

### Ich möchte sehen, was Qwen gespeichert hat

Führe `/memory` aus und wähle **Open auto-memory folder**. Alle gespeicherten Memories sind lesbare Markdown-Dateien, die du durchsuchen, bearbeiten oder löschen kannst.

### Qwen vergisst ständig Dinge

Wenn Auto-memory aktiviert ist, aber Qwen sich scheinbar nicht über Sitzungen hinweg an Dinge erinnert, versuche `/dream` auszuführen, um einen Bereinigungsdurchlauf zu erzwingen. Überprüfe auch `/memory`, um zu bestätigen, dass beide Schalter aktiviert sind.

Für Guidance, die immer in den Kontext geladen werden soll, füge sie stattdessen zu QWEN.md hinzu – Auto-memory-Recall ist best-effort, während QWEN.md immer geladen wird. Beide bleiben beratender Kontext statt erzwungener Regeln; für Einschränkungen, die auch dann gelten müssen, wenn das Modell Anweisungen ignoriert, konfiguriere [Permissions](../configuration/settings.md#permissions) – [Hooks](./hooks.md) können ebenfalls blockieren, aber nur während sie tatsächlich laufen.