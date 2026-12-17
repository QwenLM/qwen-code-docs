# Prompts nach Zeitplan ausführen

> Verwende `/loop` und die Cron-Scheduling-Tools, um Prompts wiederholt auszuführen, den Status abzufragen oder einmalige Erinnerungen innerhalb einer Qwen Code-Sitzung festzulegen.

Geplante Tasks ermöglichen es Qwen Code, einen Prompt automatisch in einem bestimmten Intervall erneut auszuführen. Nutze sie, um ein Deployment zu überwachen, einen PR zu betreuen, den Fortschritt eines lang laufenden Builds zu prüfen oder dich selbst an etwas später in der Sitzung zu erinnern.

Vom Terminal aus erstellte Tasks sind sitzungsgebunden: Sie existieren nur im aktuellen Qwen Code-Prozess und verschwinden beim Beenden. Es wird nichts auf die Festplatte geschrieben.

Messaging-Channels verwenden einen separaten persistenten Scheduler, sodass Ergebnisse nach dem aktuellen Turn zurück an den ursprünglichen Chat gepusht werden können. Siehe [Scheduled Channel Loops](./channels/overview#scheduled-channel-loops) für die Channel-Befehle, das Persistenzverhalten und die Einschränkungen bei der Zustellung.

> **Tip:** Geplante Tasks sind standardmäßig aktiviert. Um sie zu deaktivieren, setze `experimental.cron: false` in deinen [Einstellungen](../configuration/settings.md) oder setze `QWEN_CODE_DISABLE_CRON=1` in deiner Umgebung.

## Workspace in Web Shell

Die Seite **Scheduled Tasks** zeigt den Workspace jedes Tasks auf seiner Karte an. Beim Erstellen oder Bearbeiten eines Tasks zeigt das Feld **Workspace**, wo er ausgeführt wird. Bei einem einzigen Workspace ist dieses Feld schreibgeschützt; wenn eine eingebettete WebShell einen vom Host festgelegten Workspace hat, wird zusätzlich **Fixed by host** angezeigt. Fahre mit der Maus über das Workspace-Label, um den vollständigen Pfad zu sehen.

Bei mehreren Workspaces wähle beim Erstellen eines Tasks einen Workspace aus. Ein bestehender Task verbleibt in seinem ursprünglichen Workspace. Workspace-Labels benötigen Workspace-Informationen vom Daemon oder Host; ein fehlendes Label bedeutet nicht, dass der Task ohne Workspace ausgeführt wird.

## WebShell-Task-Ergebnisse an einen Channel zustellen

Öffne in `qwen serve` die Seite **Scheduled Tasks** und erstelle oder bearbeite einen Task in seinem Workspace. Wähle ein persistentes Run-Ziel (eine dedizierte Session oder, wenn verfügbar, die aktuelle Session). Verwende **Add delivery channel**, um bis zu 16 Channel-Instanzen im Workspace zu konfigurieren, mit jeweils einem Ziel pro Instanz. Daemons mit Single-Destination-Support zeigen stattdessen den **Delivery Channel**-Selector.

Die Auswahl eines Channels mit einem konfigurierten Ziel verwendet dieses automatisch. Um beispielsweise einen Bericht an zwei Feishu-Gruppen zu senden, konfiguriere den Webhook jeder Gruppe als benannten Channel und füge beide Namen zum Task hinzu. Die Webhook-URL gehört in die Channel-Einstellungen. Wenn das gespeicherte Ziel eines bestehenden Tasks abweicht, bietet das Formular **Use configured destination** zum Ersetzen an. [Feishu-Webhooks](./channels/feishu-webhook.md) · [DingTalk-Webhooks](./channels/dingtalk-webhook.md)

Für andere Channels wähle einen kürzlichen Kontakt oder gib einen Zieltyp und eine ID ein. Prüfe Channel-Name, Typ und rohe ID, bevor du einen Kontakt auswählst. Wenn eine ID führende oder nachfolgende Leerzeichen enthält, zeigt das Formular den Originalwert an und bietet **Remove surrounding whitespace** an. Der konfigurierte Channel muss das Senden an dieses Ziel unterstützen.

Delivery ist standardmäßig deaktiviert. Ein erfolgreicher geplanter Run sendet dieselbe abschließende Antwort an jedes gespeicherte Ziel. Wenn die Zustellung an ein Ziel fehlschlägt, versucht Qwen Code weiterhin die anderen. Das Ergebnis des Tasks spiegelt den Agent-Run wider. Die Task-Karte listet die gespeicherten Ziele auf.

Um die Zustellung zu deaktivieren, entferne alle Ziele. Wähle im Single-Destination-Selector **Delivery off**. Das Bearbeiten anderer Felder bewahrt gespeicherte Ziele auf, einschließlich solcher, die nicht mehr in den kürzlich gesehenen Kontakten gefunden werden. Ladefehler oder fehlende Channels bewahren sie ebenfalls auf. Das Ändern des Workspaces beim Erstellen eines Tasks setzt die Entwurfsziele zurück. Ein bestehender Task gehört zu seinem ursprünglichen Workspace.

Wenn die Delivery-Unterstützung nach deinen Änderungen nicht mehr verfügbar ist, wähle **Discard delivery changes**, um die ursprünglichen Ziele wiederherzustellen und die Bearbeitung der anderen Felder des Tasks fortzusetzen. Bei einem neuen Task werden damit die Entwurfsziele gelöscht.

Delivery erfordert eine persistente Session. Bevor du einen Task speicherst, der für jeden Run eine neue Session erstellt (`per_run`), deaktiviere die Zustellung. Auf einer Daemon-Version mit Single-Destination-Support laufen Tasks, die mit mehreren Zielen gespeichert wurden, weiterhin, wobei die Zustellung pausiert ist, bis du erneut upgrade. Upgrade, bevor du diese Ziele bearbeitest oder löschst. Delivery erfolgt nach bestem Aufwand und hat keine dauerhaften Wiederholungen oder Fehlerbenachrichtigungen.

## Einen wiederkehrenden Prompt mit /loop planen

Die `/loop` [integrierte Skill](./skills.md) ist der schnellste Weg, um einen wiederkehrenden Prompt zu planen. Übergib ein optionales Intervall und einen Prompt, und Qwen Code richtet einen Cron-Job ein, der im Hintergrund ausgeführt wird, während die Sitzung geöffnet bleibt.

```text
/loop 5m prüfe, ob das Deployment abgeschlossen ist, und sag mir, was passiert ist
```

Qwen Code parst das Intervall, konvertiert es in einen Cron-Ausdruck, plant den Job und bestätigt den Rhythmus und die Job-ID. Anschließend führt es den Prompt sofort einmal aus – du musst nicht auf die erste Cron-Ausführung warten.

### Intervall-Syntax

Intervalle sind optional. Du kannst sie voranstellen, anhängen oder ganz weglassen.

| Form                          | Beispiel                                   | Geparstes Intervall           |
| :---------------------------- | :----------------------------------------- | :---------------------------- |
| Führendes Token               | `/loop 30m prüfe den Build`                | alle 30 Minuten               |
| Nachgestellte `every`-Klausel | `/loop prüfe den Build alle 2 Stunden`     | alle 2 Stunden                |
| Kein Intervall                | `/loop prüfe den Build`                    | Standardmäßig alle 10 Minuten |

Unterstützte Einheiten sind `s` für Sekunden, `m` für Minuten, `h` für Stunden und `d` für Tage. Sekunden werden auf die nächste Minute aufgerundet, da Cron eine Granularität von einer Minute hat. Intervalle, die nicht gleichmäßig in ihre Einheit teilbar sind, wie `7m` oder `90m`, werden auf das nächste saubere Intervall gerundet, und Qwen Code teilt dir mit, was es ausgewählt hat.

### Loop über einen anderen Befehl

Der geplante Prompt kann selbst ein Befehl oder ein Skill-Aufruf sein. Dies ist nützlich, um einen bereits verpackten Workflow erneut auszuführen.

```text
/loop 20m /review-pr 1234
```

Jedes Mal, wenn der Job ausgelöst wird, führt Qwen Code `/review-pr 1234` so aus, als hättest du ihn eingegeben.

### Autonomer Modus

Die Ausführung von `/loop` **ohne Prompt** startet eine autonome Schleife, anstatt einen festen Prompt zu wiederholen. Qwen Code fungiert als Verwalter der bereits im Gespräch etablierten Arbeit – es hält deine Arbeit am Laufen, während du abwesend bist:

```text
/loop
```

Ein bloßes `/loop` (kein Prompt, kein Intervall) führt eine autonome Schleife im eigenen Tempo aus; `/loop <Intervall>` ohne Prompt führt dieselbe autonome Schleife in einem festen Rhythmus aus (z. B. `/loop 10m`). Bei jeder Ausführung treibt es das voran, was das Gespräch bereits eingerichtet hat – es beendet angefangene Dinge, pflegt einen laufenden PR (beantwortet Review-Threads, behebt fehlgeschlagene CIs, löst Konflikte) und erfüllt Follow-up-Verpflichtungen. Es handelt nur auf Grundlage der Arbeit, die das Transkript bereits etabliert hat: Es erfindet niemals neue Arbeit oder nimmt irreversible Änderungen (Push, Delete, Send) ohne klare Autorisierung vor, und es stoppt, sobald alles ruhig ist.

### Loops verwalten

`/loop` unterstützt auch zwei Subcommands zur Verwaltung bestehender Jobs:

```text
/loop list
```

Listet alle geplanten Jobs mit ihren IDs und Cron-Ausdrücken auf.

```text
/loop clear
```

Bricht alle geplanten Jobs auf einmal ab.

## Eine einmalige Erinnerung festlegen

Verwende für einmalige Erinnerungen die natürliche Sprache, um zu beschreiben, was du möchtest, anstatt `/loop` zu benutzen. Qwen Code plant einen einmalig ausgeführten Task, der sich nach der Ausführung selbst löscht.

```text
erinnere mich um 15 Uhr daran, den Release-Branch zu pushen
```

```text
prüfe in 45 Minuten, ob die Integrationstests bestanden haben
```

Qwen Code legt die Ausführungszeit mithilfe eines Cron-Ausdrucks auf eine bestimmte Minute und Stunde fest und bestätigt, wann er ausgeführt wird.

## Session nur bei Änderungen aufwecken

Ein wiederkehrender Task kann ein **Gate** tragen: ein Shell-Befehl, der bei jeder Ausführung außerhalb des Modells läuft. Wenn er nichts ausgibt und mit 0 endet, wird die Ausführung übersprungen – kein Turn wird ausgeführt und nichts wird zur Konversation hinzugefügt. Wenn er eine Ausgabe erzeugt, wird der Prompt des Tasks mit dieser Ausgabe ausgeführt, die als vom Befehl erzeugte Daten markiert ist. Ein Befehl, der fehlschlägt, Binärdaten ausgibt oder länger als 60 Sekunden läuft, wird einmalig gemeldet und dann still gezählt, bis er wieder erfolgreich ist oder blockiert wird; `CronList` zeigt den Zählerstand.

Verwende ein Gate für Watcher, die normalerweise still sind, mit einem Befehl, der seinen eigenen Cursor verwaltet und nur das ausgibt, was sich geändert hat:

```text
führe alle 2 Minuten ./check-pr.sh 15057 als Gate aus; wenn es etwas ausgibt, bearbeite die aufgelisteten Ereignisse
```

Qwen Code ruft `CronCreate` mit `gate: "./check-pr.sh 15057"` auf und bestätigt den Befehl so wie es einen `Monitor`-Befehl bestätigt: einmalig, wenn der Task erstellt wird, mit der Option, ihn immer zuzulassen. Der Befehl wird dann unbeaufsichtigt aus dem Projektverzeichnis mit der Umgebung der Session ausgeführt. Ein dauerhaftes gated Task funktioniert nach einem Neustart weiter, wenn der Befehl read-only ist, eine gespeicherte `Monitor(...)`- oder `Bash(...)`-Regel ihn zulässt oder die Session im Auto- oder Yolo-Modus läuft; andernfalls meldet die nächste Ausführung die hinzuzufügende Regel, anstatt den Befehl auszuführen. Diese Regel ist diejenige, die "always allow" von `Monitor` speichern würde, und bei einem zusammengesetzten Befehl (einem Test einer Command-Substitution, einem `if`, einem Heredoc) deckt sie möglicherweise nicht jeden Teil ab; packe solche Prüfungen in ein Skript und erlaube stattdessen das Skript. Eine Deny-Regel für den Befehl stoppt das Gate in jedem Modus.

Ein Gate muss im Vordergrund abgeschlossen werden, daher wird ein Befehl, der einen Teil von sich mit `&` in den Hintergrund schiebt, abgelehnt, ebenso wie einer, der nur aus Kommentaren besteht. Ein Gate läuft bereits in einer Shell, daher schreibe den Befehl selbst statt eines Shell-Wrappers darum: `bash -c '…'` wird abgelehnt, damit die Berechtigungsregeln genau den Text prüfen, der ausgeführt wird; die Fehlermeldung benennt den Befehl, den sie geprüft hätten. Die `&`-Prüfung liest den Text, anstatt ihn auszuführen, daher verweigert sie bei Unsicherheit: Ein `&` innerhalb eines Kommentars, eines Heredoc oder `(( … ))` wird ebenfalls abgelehnt, also packe solche Befehle in ein Skript und verwende das Skript als Gate. Eine Schreibweise, der sie nicht folgen kann (`eval`, ein Skript, das in `sh` gepipt wird), wird erkannt, wenn das Gate läuft: Ein Gate, das mit nichts auf stdout endet, während etwas, das es im Hintergrund gestartet hat, immer noch stdout hält, wird als Fehler gemeldet, nicht still übersprungen, und was es in seiner Prozessgruppe laufen gelassen hat, wird gestoppt (unter Linux und macOS; ein Teil, der in eine eigene Prozessgruppe gewechselt ist, wie `setsid` es tut, wird nicht gestoppt). Unter der bwrap-Shell-Ausführungssandbox (nicht verfügbar für `qwen serve`-Sessions) endet der Hintergrundteil mit dem Befehl, daher gilt dort nur die Textprüfung.

Formuliere einen gated Prompt als Anweisungen ("für jedes Ereignis in der Gate-Ausgabe, …"), nicht als Slash-Befehl. In einem `qwen serve`-Daemon bietet das Scheduled-Task-Formular der WebShell denselben Gate-Befehl, die Task-Karte zeigt seine jüngsten Ergebnisse, und "Run now" bei einem gated Task fordert das Modell auf, zunächst das Gate selbst auszuführen, genau wie geschrieben, und dem Task nur zu folgen, wenn der Befehl mit 0 endet und etwas auf der Standardausgabe ausgibt (eine geplante Ausführung ignoriert Warnungen auf der Standardfehlerausgabe, und das Modell sollte das auch); ein Task, der an die aktuelle Daemon-Konversation gebunden ist (`sessionMode: "current"`), kann ebenfalls ein Gate tragen.

## Geplante Tasks verwalten

Bitte Qwen Code in natürlicher Sprache, Tasks aufzulisten oder abzubrechen, oder referenziere die zugrunde liegenden Tools direkt.

```text
welche geplanten Tasks habe ich?
```

```text
brich den Deploy-Check-Job ab
```

Unter der Haube verwendet Qwen Code diese Tools:

| Tool         | Zweck                                                                                                           |
| :----------- | :-------------------------------------------------------------------------------------------------------------- |
| `CronCreate` | Plant einen neuen Task. Akzeptiert einen 5-feldrigen Cron-Ausdruck, den auszuführenden Prompt, ob er wiederkehrend oder einmalig ausgeführt wird, und einen optionalen Gate-Befehl. |
| `CronList`   | Listet alle geplanten Tasks mit ihren IDs, Zeitplänen, Prompts sowie dem Gate und seinen jüngsten Ergebnissen auf, wenn eines gesetzt ist. |
| `CronDelete` | Bricht einen Task anhand der ID ab.                                                                             |

Jeder geplante Task hat eine 8-stellige ID, die du an `CronDelete` übergeben kannst. Eine Sitzung kann bis zu 50 geplante Tasks gleichzeitig enthalten.

## Wie geplante Tasks ausgeführt werden

Der Scheduler prüft jede Sekunde auf fällige Tasks und reiht sie ein, wenn die Sitzung im Leerlauf ist. Ein geplanter Prompt wird zwischen deinen Zügen ausgelöst, nicht während Qwen Code mitten in einer Antwort ist. Wenn Qwen Code beschäftigt ist, wenn ein Task fällig wird, wartet der Prompt, bis der aktuelle Zug beendet ist. Ein gated Task führt zunächst seinen Gate-Befehl aus und wird nur in die Warteschlange gestellt, wenn der Befehl eine Ausgabe erzeugt.

Alle Zeiten werden in deiner lokalen Zeitzone interpretiert. Ein Cron-Ausdruck wie `0 9 * * *` bedeutet 9 Uhr morgens dort, wo du Qwen Code ausführst, nicht UTC.

### Jitter

Um zu vermeiden, dass jede Sitzung die API zum exakt gleichen Zeitpunkt trifft, fügt der Scheduler einen kleinen deterministischen Offset zu den Ausführungszeiten hinzu:

- **Wiederkehrende Tasks** werden bis zu 10 % ihrer Periode verzögert ausgelöst, maximal 15 Minuten. Ein stündlicher Job kann jederzeit zwischen `:00` und `:06` ausgelöst werden.
- **Einmalige Tasks**, die für den Anfang oder das Ende einer Stunde geplant sind (Minute `:00` oder `:30`), werden bis zu 90 Sekunden zu früh ausgelöst.

Der Offset wird aus der Task-ID abgeleitet, sodass derselbe Task immer denselben Offset erhält. Wenn das exakte Timing wichtig ist, wähle eine Minute, die nicht `:00` oder `:30` ist, zum Beispiel `3 9 * * *` anstelle von `0 9 * * *`, und der Jitter für einmalige Tasks wird nicht angewendet.

### Ablauf wiederkehrender Tasks

Wiederkehrende Tasks laufen standardmäßig 7 Tage nach ihrer Erstellung automatisch ab. Der Task wird ein letztes Mal ausgeführt und löscht sich dann selbst. Dies begrenzt, wie lange ein vergessener Loop laufen kann.

Um das Limit zu ändern, setze `experimental.cronRecurringMaxAgeDays` in deinen [Einstellungen](../configuration/settings.md) oder setze die Umgebungsvariable `QWEN_CODE_CRON_MAX_AGE_DAYS` (die Umgebungsvariable hat Vorrang – praktisch für Cloud- oder Container-Deployments, bei denen das Bearbeiten von `settings.json` unpraktisch ist). Ein Wert von `0` deaktiviert den Ablauf vollständig, sodass die Tasks laufen, bis du sie löschst – nützlich für lang laufende Daemon-Deployments, die tägliche Berichte, Digests oder fortlaufendes Monitoring hosten. Das konfigurierte Limit gilt auch für dauerhafte Tasks, die nach einem Neustart von der Festplatte wiederhergestellt werden.

Einmalige Tasks laufen nicht nach Zeit ab – sie löschen sich einfach selbst, nachdem sie einmal ausgeführt wurden.

## Cron-Ausdruck-Referenz

`CronCreate` akzeptiert Standard-5-Feld-Cron-Ausdrücke: `minute hour day-of-month month day-of-week`. Alle Felder unterstützen Wildcards (`*`), einzelne Werte (`5`), Schritte (`*/15`), Bereiche (`1-5`) und kommagetrennte Listen (`1,15,30`).

| Beispiel       | Bedeutung                    |
| :------------- | :--------------------------- |
| `*/5 * * * *`  | Alle 5 Minuten               |
| `0 * * * *`    | Jede Stunde zur vollen Stunde|
| `7 * * * *`    | Jede Stunde 7 Minuten nach   |
| `0 9 * * *`    | Jeden Tag um 9 Uhr lokal     |
| `0 9 * * 1-5`  | Wochentags um 9 Uhr lokal    |
| `30 14 15 3 *` | 15. März um 14:30 Uhr lokal  |

Day-of-week verwendet `0` oder `7` für Sonntag bis `6` für Samstag. Wenn sowohl day-of-month als auch day-of-week eingeschränkt sind (keines ist `*`), stimmt ein Datum überein, wenn eines der beiden Felder übereinstimmt – dies folgt der Standard-Semantik von vixie-cron.

Erweiterte Syntax wie `L`, `W`, `?` und Namensaliase wie `MON` oder `JAN` werden nicht unterstützt.

## Einschränkungen

Die sitzungsgebundene Planung hat folgende inhärente Einschränkungen:

- Tasks werden nur ausgelöst, während Qwen Code läuft und im Leerlauf ist. Das Schließen des Terminals oder das Beenden der Sitzung bricht alles ab.
- Kein Nachholen für verpasste Ausführungen. Wenn die geplante Zeit eines Tasks verstreicht, während Qwen Code mit einer lang laufenden Anfrage beschäftigt ist, wird er einmalig ausgelöst, wenn Qwen Code wieder im Leerlauf ist, und nicht einmal pro verpasstem Intervall.
- Keine Persistenz über Neustarts hinweg. Ein Neustart von Qwen Code löscht alle sitzungsgebundenen Tasks.