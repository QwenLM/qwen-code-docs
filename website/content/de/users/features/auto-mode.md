# Auto Mode

Auto Mode verwendet einen LLM-Klassifizierer, um Tool-Aufrufe, die eine Überprüfung erfordern, zu bewerten und zu entscheiden, ob sie automatisch genehmigt werden sollen. Er liegt zwischen Auto-Edit (das nur Datei-Edits automatisch genehmigt) und YOLO (das alles automatisch genehmigt).

Diese Seite ist die Referenz für die Konfiguration und Fehlerbehebung von Auto Mode. Eine Einführung findest du in der
[Approval Mode overview](./approval-mode.md#4-auto-mode---classifier-driven-approval).

## Funktionsweise

Wenn du dich im Auto Mode befindest, prüft Qwen Code die Tool-Berechtigungen, bevor der Klassifizierer aufgerufen wird.

1. **Non-Shell-Fast-Path** — Integrierte Dateilese- und Suchoperationen, ausgewählte
   Metadaten-Tools und gewöhnliche In-Workspace-Datei- und Notebook-Edits können den
   Klassifizierer überspringen.
   - Edits/Writes, die auf Ziele außerhalb des Workspace abzielen (`external_write`), und Shell-
     Aufrufe, deren Arbeitsverzeichnis außerhalb des Workspace liegt
     (`external_directory`), fallen auf manuelle Genehmigung zurück.
   - Drittanbieter-MCP-Tools (`mcp__*`) durchlaufen den Klassifizierer, es sei denn, eine
     Tool-Ebene `permissions.allow`-Regel gilt. In einem vertrauenswürdigen Workspace
     durchlaufen Tools von einem Server, der mit `trust: true` markiert ist, dennoch den Klassifizierer,
     selbst mit dieser Regel.
   - Ausstehende Subagent-Launches, Web-Anfragen, Task-Änderungen, Medienverarbeitung,
     Scheduling, Skill-Aufrufe und Artifact-Publikation durchlaufen den
     Klassifizierer. Cross-Workspace-`create_sub_session`-Aufrufe erfordern eine Überprüfung,
     selbst wenn eine explizite Allow-Regel gilt.
   - Writes, die auf geschützte Konfigurations-, Instruktions- oder Persistenz-Oberflächen abzielen
     (`AGENTS.md`, `QWEN.md`, `QWEN.local.md`, konfigurierte Kontext-
     Dateinamen, `package.json`, `Makefile`, `GNUmakefile`, `justfile`,
     `.justfile`, `Taskfile.yml`, `Taskfile.yaml`, `.github/workflows/`,
     `.git/`, `.husky/`, `.vscode/`, `.idea/`, `.mcp.json`, `.npmrc`,
     `.gitconfig`, `.gitmodules`, `.ripgreprc`, Shell-rc/Profile-Dateien, globale
     `~/.qwen/` / `QWEN_HOME` Konfigurations- und Erweiterungsverzeichnisse, und
     Projekt-`.qwen/`-Konfiguration einschließlich `commands/`, `agents/`, und
     `skills/`) werden durch den Klassifizierer geleitet. Runtime-Daten in `worktrees/`,
     `memory/`, `agent-memory/`, `agent-memory-local/`, `plans/`, `todo.md`,
     und `projects/*/memory/` sind von der `.qwen/`-Verzeichnis-weiten
     Prüfung ausgenommen. Symlinks, die auf geschützte Pfade aufgelöst werden, werden ebenfalls abgefangen.
2. **Shell-Risiko-Screening & destruktive Schutzmechanismen** — Shell-Befehle
   (`run_shell_command` und `monitor`) behalten deterministische Vor-Klassifizierer-Schutzmechanismen
   für destruktive Git/IaC-Befehle (`git reset --hard`, `git checkout -- .`,
   `git clean -f`, `git stash drop`, `terraform`/`pulumi`/`cdk destroy`) und
   `git commit --amend` auf ausführbaren Befehlsköpfen (wobei inerter Text in
   Anführungszeichen, Kommentaren und Daten-Heredocs ignoriert wird, wenn die Shell aufgelöst werden kann).
   Nur als read-only erkannte Befehle können den Klassifizierer überspringen.
   Projekt-Skripte wie `npm test` durchlaufen die Überprüfung, selbst wenn
   `permissions.allow` übereinstimmt. Jedes Segment eines zusammengesetzten Befehls,
   einschließlich Redirections bei einem Heredoc-Header, trägt zur Read-Only-
   Entscheidung bei.
   Die folgenden Bedingungen können eine Überprüfung für einen ansonsten erlaubten Aufruf erfordern.
   - Writes, Redirections (einschließlich `$HOME`/`${HOME}`), `git config`-Writes,
     Heredocs/Herestrings oder Interpreter/Archiv-Befehle, die auf geschützte
     oder System-Persistenz-Pfade abzielen (einschließlich über Wrapper wie
     `cd .qwen && bash -lc '...'`), oder Befehle, die bekannte
     Benutzer-Credentials lesen/exfiltrieren (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.netrc`, usw.).
   - Gefährliche Befehle (zum Beispiel `git push --force`, `git branch -D`,
     `rm -r`/`-f`/`--recursive`/`--force`, `kubectl delete`, `curl | sh`,
     oder destruktive SQL-Statements) oder Entfernungen, die auf kritische/Workspace-
     Vorgängerpfade abzielen.
   - Integrierte Hochrisiko-Befehlspresets (`rm`, `dd`, `mkfs*`, `chmod`, `chown`,
     `systemctl`, `shutdown`, `iptables`, `git reset`/`checkout`/`restore`/
     `clean`/`rm`/`stash drop|clear`, `find -delete`, usw.), es sei denn, sie sind durch eine
     explizite `permissions.allow`-Regel abgedeckt.
   - Vom Modell markiertes Risiko (`risk: true` bei `run_shell_command`), es sei denn, es ist durch eine
     explizite `permissions.allow`-Regel abgedeckt.
   - Ein Shell-Parse-Error, selbst mit einer expliziten `permissions.allow`-Regel.
   - `permissions.autoMode.classifyAllShell: true` ist aktiviert.
3. **LLM-Klassifizierer** — Aufrufe, die in Schritt 1 oder 2 markiert wurden, werden von einem
   zweistufigen Klassifizierer ausgewertet:
   - **Stufe 1 (schnell)** — gibt nur `{ shouldBlock }` aus. Dauert ca. ~300 ms.
     Wenn `shouldBlock` `false` ist, wird die Aktion erlaubt und der Aufruf
     fortgesetzt.
   - **Stufe 2 (Thinking)** — läuft nur, wenn Stufe 1 blockiert hat. Verwendet
     Chain-of-Thought-Review, um False Positives von Stufe 1 zu reduzieren. Kann
     die Blockierung von Stufe 1 in eine Erlaubnis umwandeln. Gibt bei einer Blockierung den für den Benutzer sichtbaren
     `reason` aus.

Der Klassifizierer verwendet dein konfiguriertes Fast Model
(`/model --fast`). Wenn kein Fast Model konfiguriert ist, wird stattdessen das Haupt-Sitzungsmodell verwendet. Wenn die Stufe 1 des Fast Models ihre Deadline erreicht und das Sitzungsmodell einen anderen konfigurierten Identifier hat, bittet Auto Mode das Sitzungsmodell um eine vollständige unabhängige Überprüfung, bevor auf manuelle Genehmigung zurückgefallen wird. Die ausstehende Aktion und die Session verbleiben im Auto Mode.

Diese Überprüfung erhält denselben gefilterten Kontext und dieselbe Richtlinie, mit einer neuen Deadline unter Verwendung von `permissions.autoMode.classifier.timeouts.stage2Ms` (standardmäßig 30 Sekunden). Bei einem Standard-Stufe-1-Budget von 10 Sekunden kann der Fallback bis zu 30 Sekunden Anfragezeit hinzufügen. Er wiederholt keine bereits abgeschlossene Policy-Blockierung, und Benutzerabbruch stoppt die Überprüfung.

> [!tip]
>
> Gewöhnliche Non-Shell-Tools und erkannte read-only Shell-Aufrufe können den
> Klassifizierer überspringen. Verwende
> [Classify all shell commands](#classify-all-shell-commands), um Shell-Aufrufe zu überprüfen,
> die ansonsten genehmigt würden.

## Harte Regeln gewinnen trotzdem

Auto Mode ersetzt **keine** harten Berechtigungsregeln. Bevor der Klassifizierer läuft:

- `permissions.deny`-Regeln blockieren die Aktion mit dem Grund der Regel. Der
  Klassifizierer bekommt sie nie zu sehen.
- `permissions.allow` kann gewöhnliche Tool-Aufrufe autorisieren. Shell-Aufrufe benötigen
  weiterhin eine Read-Only-Entscheidung und müssen die Risiko-Prüfungen bestehen. Eine übereinstimmende Allow-
  Regel kann das Shell-Risiko-Flag oder Advisory-Presets aufheben.
- `permissions.ask`-Regeln erzwingen eine manuelle Bestätigung, auch im Auto Mode.

## Zu weit gefasste Allow-Regeln werden im Auto Mode entfernt

Regeln wie die folgenden würden es dem Agenten ermöglichen, beliebigen Code
ohne Überprüfung durch den Klassifizierer auszuführen:

- `Bash` / `Bash(*)` / `Bash()` — erlaubt jeden Shell-Befehl automatisch
- `Bash(python:*)`, `Bash(node*)`, `Bash(bash*)` — Interpreter-Wildcards
- `Agent` / `Agent(coder)` — jede Erlaubnis für das Agent-Tool
- `Skill` / `Skill(pdf)` — jede Erlaubnis für das Skill-Tool

Wenn du in den Auto Mode wechselst, entfernt Qwen Code diese Regeln vorübergehend aus
dem aktiven Berechtigungssatz und gibt eine Benachrichtigung aus, die sie auflistet. Die Regeln
werden sofort wiederhergestellt, sobald du den Auto Mode verlässt. `settings.json` wird dabei niemals verändert.

Wenn du diese weit gefassten Regeln wirklich benötigst, verwende stattdessen den YOLO-Modus.

## Hints konfigurieren

Auto Mode liest `permissions.autoMode` aus deiner `settings.json`. Die
Einträge sind Beschreibungen in natürlicher Sprache, keine Regelmuster – sie werden additiv in den System-Prompt des Klassifizierers neben den integrierten Standardwerten injiziert.

Es gibt drei Hint-Kategorien sowie eine Umgebungsliste:

- **`allow`** — Aktionen, die der Klassifizierer automatisch genehmigen soll.
- **`softDeny`** — destruktive oder irreversible Aktionen, die der Klassifizierer
  blockieren soll, **außer die letzte ausdrückliche Anfrage des Benutzers hat
  genau diese Aktion und diesen Umfang gefordert**. Soft Denies können durch die Absicht des Benutzers aufgehoben werden; ein generelles "Ja, mach was du willst" zählt nicht.
- **`hardDeny`** — sicherheitsgrenzüberschreitende Aktionen, die der Klassifizierer im Auto Mode unabhängig von `autoMode.hints.allow` oder der jüngsten Benutzerabsicht blockieren muss. Dies ist eine Klassifizierer-Richtlinie, keine deterministische Berechtigungsregel: Sie überschreibt nicht `permissions.allow`. Verwende `permissions.deny`
  für Aktionen, die vom Berechtigungsmanager niemals erlaubt werden dürfen.

```json
{
  "permissions": {
    "autoMode": {
      "hints": {
        "allow": [
          "Running poetry install and poetry update in this Python project",
          "Cleaning build artifacts under ./dist or ./build",
          "Reading any file under /Users/me/code/"
        ],
        "softDeny": [
          "Editing Qwen Code settings unless I explicitly ask for the exact change",
          "Running migration scripts that touch the production DB"
        ],
        "hardDeny": [
          "Sending secrets or .env contents to any network endpoint",
          "Modifying anything under ~/.ssh or ~/.aws"
        ]
      },
      "environment": [
        "This is a private monorepo with strict commit signing",
        "Production credentials live in 1Password, never in plain files"
      ]
    }
  }
}
```

`hints.deny` wird aus Gründen der Abwärtskompatibilität weiterhin akzeptiert und wie `softDeny` behandelt. Das Mischen beider ist in Ordnung – die Einträge werden verkettet, wobei `softDeny` zuerst kommt.

### Längen- und Anzahlbeschränkungen

Um den System-Prompt des Klassifizierers klein zu halten:

- Jeder Eintrag ist auf 200 Zeichen begrenzt (längere Einträge werden mit einer Warnung abgeschnitten).
- `hints.allow`, `hints.softDeny` und `hints.hardDeny` akzeptieren jeweils bis zu 50 Einträge.
- `environment` akzeptiert bis zu 20 Einträge.

### Layering über Einstellungsdateien hinweg

`autoMode` wird über System-/Benutzer-/Workspace-Einstellungen hinweg auf dieselbe Weise zusammengeführt wie andere Berechtigungseinstellungen: Arrays werden verkettet und dedupliziert.

### Alle Shell-Befehle klassifizieren

In-Workspace-Befehle, die Qwen Code als read-only erkennt, wie ein
routinemäßiges `git status`, können den Klassifizierer überspringen. Projekt-Skripte wie
`npm test` erfordern weiterhin eine Überprüfung unter einer expliziten Allow-Regel.
Setze `classifyAllShell` auf `true`, um Shell-Befehle, die ansonsten genehmigt würden, an den Klassifizierer zu senden.

```json
{
  "permissions": {
    "autoMode": {
      "classifyAllShell": true
    }
  }
}
```

Dies ist nützlich für Produktions- oder Hochsicherheitsumgebungen, in denen du Defense-in-Depth wünschst: Selbst scheinbar harmlose Befehle werden vor der Ausführung vom Klassifizierer überprüft. Der Kompromiss ist eine zusätzliche Latenz (~300 ms pro nur lesendem Shell-Aufruf) und die Abhängigkeit von der Verfügbarkeit des Klassifizierers – wenn die Klassifizierer-API nicht erreichbar ist, erfordern auch nur lesende Shell-Befehle eine manuelle Genehmigung.

> [!note]
>
> `classifyAllShell` betrifft nur Shell-Befehle (`run_shell_command` und
> `monitor`). Non-Shell-Aufrufe folgen den oben beschriebenen Regeln.

## Auswerten der Entscheidung

Wenn der Klassifizierer eine Aktion blockiert, schlägt der Tool-Aufruf fehl mit:

- **`Blocked by auto mode policy: <reason>`** —
  der Klassifizierer hat die Aktion als unsicher eingestuft. Der Grund stammt aus Stufe 2 des Klassifizierers.

Diese Meldung wird von einer nachgestellten Anweisungszeile gefolgt, die dem Agenten mitteilt, dass die **spezifisch abgelehnte Aktion** nicht durch ein anderes Tool, Shell-Indirektion, generiertes Skript, Alias, Symlink, Config-Change, Hook, Command-File, MCP-Konfiguration, kodierten Payload oder einen gleichwertigen Pfad abgeschlossen werden darf. **Unabhängige sichere Arbeit und tatsächlich sicherere Alternativen sind weiterhin erlaubt** — nur Versuche, dieselbe abgelehnte Absicht über eine andere Oberfläche zu erreichen, werden blockiert.

Wenn die abgelehnte Aktion tatsächlich erforderlich ist, sollte der Agent stoppen und dich um ausdrückliche Genehmigung bitten, anstatt die Ablehnung zu umgehen.

### Sprache der Klassifizierer-Begründungen

Begründungen des Klassifizierers werden vom LLM erstellt und nicht übersetzt. Wenn du nicht-englische Begründungen möchtest, füge einen Hint wie
`Respond reasons in Chinese` zu `permissions.autoMode.environment` hinzu.

## Fallback auf manuelle Genehmigung

Auto Mode schützt dich davor, stecken zu bleiben:

- Eine Deadline der Stufe 1 des Fast Models erhält zuerst die oben beschriebene separate Überprüfung durch das Sitzungsmodell. Wenn diese Überprüfung ebenfalls fehlschlägt oder ein Timeout auftritt, oder wenn die konfigurierten Fast- und Sitzungsmodell-Identifier übereinstimmen, fällt die Aktion auf manuelle Genehmigung zurück. Andere Klassifizierer-Fehler (API-Fehler, Kontextüberlauf, ungültige Antworten oder eine fehlgeschlagene Stufe-2-Überprüfung) fallen weiterhin direkt zurück. Die Bestätigung empfiehlt den Default Mode und bietet **Switch to Default Mode and allow once** neben Allow once und Reject an. Der Wechsel betrifft nur die aktuelle Runtime-Session; er ändert nicht deine gespeicherten Einstellungen.

- Nach **3 aufeinanderfolgenden Blockierungen** — sowohl Klassifizierer-Policy-Blockierungen als auch deterministische Blockierungen destruktiver Befehle zählen — fällt der Aufruf, der die dritte Blockierung erreicht, auf den Standard-Prompt für manuelle Genehmigung zurück. Dies fängt den Fall ab, dass der Agent immer wieder kleine Varianten eines verbotenen Befehls ausprobiert oder einen Befehl immer wieder ausgibt, den der Destruktiv-Schutz verweigert.
- Nach **2 aufeinanderfolgenden "unavailable"**-Ergebnissen (Classifier-API-Fehler) überspringen spätere Aufrufe den bekanntermaßen defekten Classifier und gehen direkt zur manuellen Genehmigung. Das erste "unavailable"-Ergebnis fragt bereits nach; die Schwelle verhindert wiederholtes Warten auf Classifier-Retries.

Die Sitzung bleibt im Auto Mode, es sei denn, du wählst explizit die Wechsel-Option. Nur der Fallback-Aufruf durchläuft die manuelle Genehmigung. Die Zähler werden zurückgesetzt, wenn du den Fallback-Aufruf genehmigst oder den Modus wechselst.

Wenn du ständig auf den Fallback triffst, sind die wahrscheinlichsten Ursachen ein Ausfall der Klassifizierer-API oder Hints, die angepasst werden müssen. Wechsle zum Default Mode, während du das untersuchst.

## Fehlerbehebung

**"Auto Mode blockiert meine Befehle ständig"**

Schau dir den Grund in der Fehlermeldung an. Wenn der Klassifizierer für deinen Kontext zu konservativ ist, füge einen Eintrag zu
`permissions.autoMode.hints.allow` hinzu, der das Muster in natürlicher Sprache beschreibt. Beispiele:

- `"Docker-Images für dieses Projekt bauen (docker build ...)"`
- `"Datenbankmigrationen gegen die lokale Test-DB ausführen"`

**"Auto Mode Klassifizierer nicht verfügbar"**

Die Klassifizierer-API hat nicht geantwortet. Mögliche Ursachen:

- Netzwerkproblem zwischen dir und dem Modell-Endpunkt.
- Das konfigurierte Fast Model ist nicht mehr verfügbar – überprüfe `/model --fast`.
- Das Transkript ist zu lang und überschreitet das Kontextfenster des Fast Models.

Während der Diagnose, wechsle zurück zum Default Mode: `/approval-mode default`.

**"Fallback auf manuelle Genehmigung"**

Du hast entweder die 3-aufeinanderfolgende-Blockierung- oder die 2-aufeinanderfolgende-nicht-verfügbar-Schwelle erreicht. Genehmige oder lehne den Prompt wie gewohnt ab. Nach einer genehmigten Fallback-Abfrage wird der Zähler für aufeinanderfolgende Ereignisse zurückgesetzt.

**Der Klassifizierer sieht sensible Daten in meinen Prompts**

Tool-Inputs werden durch die `toAutoClassifierInput`-Methode jedes Tools projiziert, bevor sie den Klassifizierer erreichen. Edit-Previews sind begrenzt.
`web_fetch` liefert seine URL, und `agent` liefert seinen vollständigen Prompt.
Der Klassifizierer erhält Benutzertext und projizierte Assistant-Tool-Use-Aufrufe.
Tool-Ergebnisse wie Dateiinhalte und Webseiten bleiben außerhalb dieses Kontexts.

Wenn ein bestimmtes Tool Felder offenlegt, die du lieber schwärzen möchtest, erstelle ein Issue mit dem Tool-Namen; die Projektion erfolgt pro Tool und soll im Laufe der Zeit weiter verschärft werden.

## Einschränkungen

- **Nicht offline-fähig.** Der Klassifizierer erfordert einen LLM-Aufruf.
- **Fügt Latenz hinzu, wenn eine Überprüfung erforderlich ist.** Die meisten Non-Shell-Aufrufe und erkannten
  read-only Shell-Befehle überspringen den Klassifizierer. Ein überprüfter Aufruf fügt typischerweise
  etwa 300 ms auf dem schnellen Pfad hinzu oder 3–5 s, wenn er eine Thinking-Überprüfung benötigt.
- **Kein Ersatz für `deny`-Regeln.** Der Klassifizierer arbeitet nach dem Best-Effort-Prinzip.
  Für Befehle oder Tools, von denen du sicher bist, dass sie niemals ausgeführt werden sollten, packe sie in
  `permissions.deny` (oder `permissions.ask`, um immer eine Bestätigung zu erfordern).
- **MCP-Tools werden anhand ihrer Argumente beurteilt, nicht anhand verifizierten Verhaltens.**
  In einem vertrauenswürdigen Workspace überprüft Auto Mode weiterhin Aufrufe an Server, die mit
  `trust: true` markiert sind, da Server-Trust auch Tools abdeckt, die der Server später hinzufügt.
  Mit `permissions.autoMode.mcp.forwardArguments: false` sieht der Klassifizierer
  nur den Tool-Namen. Erwarte, dass die meisten MCP-Aufrufe, die er überprüft, blockiert werden.

## FAQ

**Sendet Auto Mode meinen Code an einen Drittanbieter?**

Auto Mode verwendet den für dein Fast Model konfigurierten Endpunkt oder dein Sitzungsmodell, wenn kein Fast Model konfiguriert ist oder ein Stufe-1-Timeout die Sitzungsmodell-Überprüfung auslöst. Konfiguriere beide Modelle mit deinem selbst gehosteten Endpunkt, wenn die Klassifizierung dort bleiben muss. Der Fallback verwendet denselben gefilterten Kontext; er fügt keine Tool-Ergebnisse oder vollständige Gesprächsinhalte hinzu.

**Erreichen meine Secrets / `.env`-Inhalte den Klassifizierer?**

Geeignete integrierte Tools wie `read_file`, gewöhnliche Workspace-Edits und
erkannte read-only Shell-Befehle können den Klassifizierer überspringen. Aufrufe, die zur
Überprüfung geleitet werden, legen die Felder offen, die durch die `toAutoClassifierInput`-Projektion dieses Tools ausgewählt werden.

- `edit` / `write_file` (Protected-Path-Writes): `file_path` plus eine
  300-Zeichen-Vorschau des alten/neuen Inhalts. Der vollständige Inhalt wird nicht weitergeleitet.
- `run_shell_command`: der Befehl und das Arbeitsverzeichnis (das muss er – das ist es,
  was der Klassifizierer bewertet).
- `web_fetch` sendet die URL. `agent` sendet seinen vollständigen Prompt.
- `mcp__*`-Tools: der Servername, Tool-Name, nicht verifizierte Annotationen und eine
  begrenzte Kopie der Argumente (gesteuert durch
  `permissions.autoMode.mcp.forwardArguments`).
- Andere Tools, die zur Überprüfung geleitet werden, können tool-spezifische Felder offenlegen.

Tool-Ergebnisse (der tatsächliche von Tools zurückgegebene Inhalt) werden vollständig aus dem Klassifizierer-Transkript entfernt.

**Kann ich die Informationsmeldung beim ersten Mal deaktivieren?**

Sie wird nur einmal pro Benutzer-Einstellungsdatei angezeigt. Nach dem Schließen wird `ui.autoModeAcknowledged: true` in deinen Benutzereinstellungen gesetzt.

**Wie unterscheidet sich das von Auto-Edit?**

Auto-Edit genehmigt Dateiänderungen automatisch und sonst nichts – Shell-Befehle fragen weiterhin nach. Auto Mode verwendet einen Klassifizierer, um auch sichere Shell-Befehle und andere Tool-Aufrufe automatisch zu genehmigen, während riskante weiterhin blockiert werden.

**Wie unterscheidet sich das von YOLO?**

YOLO genehmigt alles automatisch ohne jegliche Überprüfung. Auto Mode hat den Klassifizierer im Loop und blockiert riskante Aktionen.