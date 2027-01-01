# Nachfolgevorschläge

Qwen Code kann vorhersagen, was Sie als Nächstes eingeben möchten, und zeigt dies als Platzhaltertext im Eingabebereich an. Diese Funktion verwendet einen LLM-Aufruf, um den Gesprächskontext zu analysieren und einen natürlichen nächsten Schritt vorzuschlagen.

Diese Funktion funktioniert sowohl im CLI als auch in der WebShell durchgängig. Die Generierung erfolgt automatisch und serverseitig: Nach jedem sauber abgeschlossenen Turn (der `end_turn`-Stoppgrund des Daemons – ein `cancelled`-, `refusal`-, `max_tokens`- oder `max_turn_requests`-Turn erhält keinen) sendet der Daemon den Vorschlag auf dem Session-Stream (standardmäßig aktiviert; setzen Sie `ui.enableFollowupSuggestions` auf `false`, um dies zu deaktivieren), und der Composer der WebShell verbindet bereits den `useDaemonFollowupSuggestion`-Hook, sodass Vorschläge ohne zusätzliches Host-Wiring gerendert und angenommen werden können.

## Funktionsweise

Nachdem Qwen Code seine Antwort beendet hat, erscheint nach einer kurzen Verzögerung (~300 ms) ein Vorschlag als abgedunkelter Platzhaltertext im Eingabebereich. Nach der Behebung eines Fehlers könnte beispielsweise Folgendes erscheinen:

```
> die Tests ausführen
```

Der Vorschlag wird generiert, indem der Gesprächsverlauf an das Modell gesendet wird, das vorhersagt, was Sie als Nächstes natürlich eingeben würden. Enthält die Antwort einen expliziten Hinweis (z. B. `Tipp: Geben Sie „Kommentare posten“ ein, um Ergebnisse zu veröffentlichen`), wird die vorgeschlagene Aktion automatisch extrahiert.

## Vorschläge im CLI annehmen

| Taste          | Aktion                                          |
| -------------- | ----------------------------------------------- |
| `Tab`          | Vorschlag annehmen und in die Eingabe einfügen  |
| `Enter`        | Vorschlag annehmen und in die Eingabe einfügen  |
| `Rechtspfeil`  | Vorschlag annehmen und in die Eingabe einfügen  |
| Beliebiges Tippen | Verwerft den einzelnen Inline-Hinweis und tippt normal (Chips mit mehreren Optionen bleiben bis zum Absenden sichtbar) |

`Enter` füllt die Eingabe, anstatt sie abzuschicken. Wenn Sie also einen vorgeschlagenen Slash-Befehl (z. B. `/clear`) annehmen, wird er nie automatisch ausgeführt – Sie müssen ihn mit einem zweiten `Enter` selbst abschicken.

## Einzelne Vorschläge in der WebShell

Auf dem Desktop drücken Sie `Tab` oder `Rechtspfeil` oder klicken auf den vorgeschlagenen Text, um den Editor zu füllen, ohne abzuschicken. Sie können ihn vor dem Absenden bearbeiten. Send und `Enter` senden nur Ihren Entwurf, niemals die Vorhersage. Wenn Sie beispielsweise `run` eingeben und `run the tests` sehen, sendet `Enter` `run`. Ein leerer Entwurf kann keinen Vorschlag senden. Tags und Anhänge funktionieren auch ohne eingegebenen Text.

Die Tastaturvervollständigung erfordert einen sichtbaren Hinweis, einen Cursor am Ende des Entwurfs und keine Auswahl. Auf Touch-Geräten bewegt der Rechtspfeil der Bearbeitungszeile den Cursor, sobald der Vorschlag durch Tippen ausgeblendet wird, anstatt den Entwurf zu vervollständigen.

Nutzen Sie die Task-Toolbar über dem Composer, um PR-Details, lokale Konflikte oder fehlgeschlagene Subtasks zu öffnen. Verwenden Sie die linken und rechten Pfeiltasten, um zwischen Tasks und Verknüpfungen zu wechseln. Das Verwerfen von Statusvorschlägen lässt Ihre Tasks und Inline-Vorschläge verfügbar. PR-Prompts erscheinen in der kompakten Leiste über dem Composer, während Subtask-Entwürfe unter der Antwort bleiben und einen bearbeitbaren Entwurf füllen. Während Statusaktionen verfügbar sind, bleibt die Rangliste der Modellvorschläge verborgen, ohne die zwischengespeicherte Vorschlagsgruppe zu verwerfen.

## Anklickbare Follow-up-Chips

In der WebShell setzen Sie `ui.followupSuggestionCount` auf `2` oder `3`, um eine anklickbare Liste von Follow-up-Optionen direkt unter der letzten Assistant-Antwort anzuzeigen, anstelle des einzelnen Inline-Hinweises, sortiert nach Wahrscheinlichkeit:

- Wählen Sie einen Vorschlag aus, um den vollständigen Text in den Composer einzufügen. Sie können ihn auch fokussieren und `Enter` oder `Space` drücken. Auf Touch-Geräten öffnet das Auswählen eines Vorschlags den Composer, falls er eingeklappt ist.
- Wenn Ihr Entwurf nicht mehr zur ersten Option passt, kehrt die erste Option in die Liste zurück, damit sie sichtbar bleibt.
- Wählen Sie einen Vorschlag aus, um den vollständigen Text in den Composer einzufügen. Sie können ihn auch fokussieren und `Enter` oder `Space` drücken. Auf Touch-Geräten öffnet das Auswählen eines Vorschlags den Composer, falls er eingeklappt ist.
- Wenn Sie bereits einen Entwurf haben, beginnt der Vorschlag in einer neuen Zeile danach. Ihr vorhandener Text, Tags und Anhänge bleiben bestehen. Prüfen Sie den kombinierten Entwurf vor dem Absenden. Vorschläge lassen den Shell-Modus und Entwürfe, die mit `!` oder `/` beginnen, unverändert.
- PR-Verknüpfungen unter einer Antwort füllen die vollständigen Anweisungen einschließlich der PR-URL aus. In den separaten PR-Header-Details sendet das Auswählen des Labels weiterhin den Prompt, und der Stift öffnet eine Vorschau.
- Chips ersetzen den Inline-Ghost-Text-Hinweis (und auf Touch-Geräten den einzelnen antippbaren Einfüge-Chip) für diesen Turn – ein Turn erzeugt entweder das eine oder das andere, niemals beides.
- Tippen blendet die Liste nicht aus. Drücken Sie `Tab` oder `Rechtspfeil`, oder klicken Sie auf die graue Vervollständigung, um die erste Option in den Editor einzufügen. Wenn Sie innerhalb von 30 Minuten nach dem ersten Erscheinen der Liste zur Session zurückkehren oder die Seite im selben Tab neu laden, kann die WebShell eine zwischengespeicherte Liste ohne erneuten Modellaufruf wiederherstellen. Sie müssen weiterhin denselben Server, dieselben Anmeldedaten und denselben Workspace verwenden, und die Liste muss weiterhin zur zuletzt abgeschlossenen Foreground-Antwort passen. Verwendete oder verworfene Listen kehren nicht zurück. Nur von Ihnen gesendete Prompts erscheinen im Prompt-Verlauf.
- Jeder Chip ist 2–80 Zeichen lang ohne Wortanzahl-Limit; Slash- (`/`) und Shell- (`!`) Befehle werden niemals als anklickbare Chips ausgegeben, sodass ein einzelner Klick keinen Befehl automatisch ausführen kann.
- `1` (der Standardwert) behält den einzelnen Inline-Vorschlag (oder den einzelnen antippbaren Einfüge-Chip auf Touch-Geräten).

Die Einstellung wird auf `1`–`3` begrenzt; ein gebrochener Wert wird abgerundet.

### Auf Touch-Geräten

Phones und Tablets verwenden den Plain-Textarea-Composer mit touch-spezifischen Vorschlagssteuerelementen. Dort erscheint der Vorschlag als einzelner antippbarer Chip über der Eingabe, der den vorgeschlagenen Text selbst mit einem Einfügesymbol anzeigt; die Bearbeitungszeile hat keine follow-up-spezifische Taste:

- Tippen Sie auf den Chip, um den Vorschlag in die Eingabe einzufügen, und bearbeiten oder senden Sie ihn dann selbst – dieselbe „einfügen-nicht-absenden“-Semantik wie Tab auf dem Desktop.
- Tippen Sie auf die Schließen-Schaltfläche des Chips, um den Vorschlag zu ignorieren; das Verwerfen zieht niemals den Fokus in die Eingabe oder öffnet die Tastatur.
- Send füllt oder sendet niemals eine Vorhersage, auch nicht für Slash-Befehle. Tippen Sie auf den einzelnen Chip oder verwenden Sie den →-Pfeil der Bearbeitungszeile, um einen Vorschlag zu füllen, und prüfen Sie dann den Entwurf vor dem Absenden. Ein vollständig eingetippter Befehl funktioniert weiterhin wie gewohnt.
- Der Chip wird ausgeblendet, sobald Sie mit der Eingabe beginnen.
- Auf Touch-Geräten zeigt eine Vorschlagsgruppe zunächst die erste Option unter der Antwort an. Verwenden Sie den Chevron, um den Rest zu sehen, oder das ×, um die gesamte Gruppe zu verwerfen, ohne zu senden.
- Die Eingabe behält ihren gewöhnlichen Platzhalter, während der Chip angezeigt wird, sodass der Vorschlagstext nur einmal erscheint; der Desktop zeigt ihn weiterhin als Platzhalter und Ghost-Text. Im vollbildmäßigen erweiterten Editor erscheint der Vorschlag als Platzhalter dieser Textarea, solange Ihr Entwurf leer ist.
- Im erweiterten Touch-Layout bietet die Bearbeitungszeile auch Cursortasten: Auf/Ab bewegt zwischen den Zeilen, die Sie auf dem Bildschirm sehen (einschließlich automatisch umgebrochener Zeilen), behält Ihre Spalte über kurze Zeilen bei und scrollt lange Entwürfe, um den Cursor sichtbar zu halten; Rechts bewegt ein ganzes Zeichen – niemals ein Emoji trennend – oder akzeptiert den sichtbaren Vorschlag, wenn noch Text hinzuzufügen ist, genau wie der Rechtspfeil auf dem Desktop; eine Slash-Taste fügt `/` ein, ohne die Buchstabentastatur zu verlassen. Sie pausieren, während eine IME-Komposition aktiv ist.

## Wann Vorschläge erscheinen

Das interaktive CLI und der Daemon entscheiden dies getrennt voneinander, und sie wenden nicht dieselben Bedingungen an: Das CLI steuert die Generierung selbst, während der Daemon sie serverseitig für jeden Client steuert, der mit der Session verbunden ist.

Beide Seiten erfordern alle folgenden Bedingungen:

- Das Modell hat mindestens einmal geantwortet, auch wenn die erste Antwort nur Text enthält
- Der Genehmigungsmodus ist nicht auf `plan` gesetzt
- Die Funktion ist aktiviert (standardmäßig aktiviert – setzen Sie `ui.enableFollowupSuggestions` auf `false`, um sie zu deaktivieren)

Das interaktive CLI erfordert zusätzlich:

- Die Session ist interaktiv – das CLI generiert niemals Vorschläge im eigenen nicht-interaktiven oder SDK-Modus
- Das Modell hat seine Antwort abgeschlossen (nicht während des Streamings)
- Die letzte Antwort enthält keine Fehler
- Es sind keine Bestätigungsdialoge anhängig (z. B. Shell-Bestätigung, Berechtigungen). Ein Renderer liest diesen Zustand direkt; der andere steuert die Generierung über seine eigenen ausstehenden Tool-Aufrufe und kann einen Shell-Dialog nicht sehen, der mitten im Turn geöffnet wird, sodass dennoch ein Vorschlag im Hintergrund generiert werden kann. In diesem Fall wird nichts angezeigt – der Composer wird ausgehängt, während der Dialog sichtbar ist – es kostet also nur den Generierungsaufruf dieses Turns, nicht einen Vorschlag, den Sie versehentlich ausführen könnten.

Der Daemon erfordert zusätzlich:

- Der Turn wurde sauber beendet, das heißt sein Stoppgrund ist `end_turn` – ein abgebrochener, abgelehnter oder gekürzter Turn erhält keinen Vorschlag
- Automatische Turns werden nicht vom Todo-Stop-Guard gehalten, und kein vorgemerkter Prompt wartet auf Ausführung
- Der neueste Eintrag im Gesprächsverlauf ist eine Modellantwort
- Ein Channel hat den Turn nicht gesendet: Ein Turn eines Channels, einschließlich eines Turns, der an eine an einen Pull Request gebundene Session ausgeliefert wird, erhält keinen

Da die daemon-seitige Generierung für jeden mit der Session verbundenen Client erfolgt, geschieht sie auch für Clients, die das Ergebnis nicht rendern können. Ein solcher Client – ein Headless- oder SDK-Konsument einer Daemon-Session, der nicht dem eigenen nicht-interaktiven Modus des CLI oben entspricht – sollte `ui.enableFollowupSuggestions` auf `false` setzen, um die LLM-Kosten pro Turn für verworfene Ausgaben zu vermeiden.

Vorschläge werden automatisch verworfen, wenn:

- Sie mit der Eingabe beginnen (nur der einzelne Inline-Hinweis)
- Sie einen neuen Prompt absenden oder ein neuer Foreground-Turn beginnt (Hintergrundbenachrichtigungen blenden die Liste nicht aus)
- Der Vorschlag angenommen wird

## Schnelles Modell

Standardmäßig verwenden Vorschläge dasselbe Modell wie Ihr Hauptgespräch. Für Vorschläge mit geringerer Latenz konfigurieren Sie ein dediziertes schnelles Modell:

### Per Befehl

```
/model --fast qwen3-coder-flash
```

Oder verwenden Sie `/model --fast` (ohne Modellnamen), um einen Auswahldialog zu öffnen.

### Via settings.json

```json
{
  "fastModel": "qwen3-coder-flash"
}
```

Das schnelle Modell wird für Eingabevorschläge und spekulative Ausführung verwendet. Wenn nicht konfiguriert, wird das Hauptgesprächsmodell als Fallback verwendet.

> **Kostenhinweis:** Ein schnelles Modell senkt die Latenz, aber nicht unbedingt die Kosten. Die Vorschlagsgenerierung verwendet den Präfix-Cache Ihres Gesprächs erneut (über `ui.enableCacheSharing`, standardmäßig aktiviert) – aber ein Präfix-Cache ist pro Modell. Wenn Sie `fastModel` auf ein anderes Modell setzen, wird ein separater Cache erstellt, sodass der gesamte Gesprächsverlauf auf dem schnellen Modell erneut als ungecachte Eingabe abgerechnet wird. Bei langen Gesprächen kann die Standardeinstellung (Hauptmodell + gemeinsamer Cache) **günstiger** sein als ein schnelles Modell, da der Großteil des Verlaufs zum reduzierten Cache-Tarif abgerechnet wird. Setzen Sie `fastModel` nur, wenn die Latenz wichtiger ist als die Kosten pro Turn.

Der Denk-/Überlegungsmodus wird automatisch für alle Hintergrundaufgaben (Vorschlagsgenerierung und Spekulation) deaktiviert, unabhängig von der Denkkonfiguration Ihres Hauptmodells. So wird vermieden, dass Token für interne Überlegungen verschwendet werden, die für diese Aufgaben nicht benötigt werden.

## Konfiguration

Diese Einstellungen können in `settings.json` konfiguriert werden:

| Einstellung                     | Typ     | Standard | Beschreibung                                                                 |
| ------------------------------- | ------- | -------- | ---------------------------------------------------------------------------- |
| `ui.enableFollowupSuggestions`  | boolean | `true`   | Aktiviert oder deaktiviert Nachfolgevorschläge                               |
| `ui.followupSuggestionCount`    | number  | `1`      | Anzahl der Follow-up-Optionen in der WebShell (`1` Inline, `2`–`3` Chips)    |
| `ui.enableCacheSharing`         | boolean | `true`   | Verwendet cache-bewusste verzweigte Abfragen zur Kostensenkung (experimentell) |
| `ui.enableSpeculation`          | boolean | `false`  | Führt Vorschläge spekulativ vor dem Absenden aus (experimentell)             |
| `fastModel`                     | string  | `""`     | Modell für Eingabevorschläge und spekulative Ausführung                      |

### Beispiel

```json
{
  "fastModel": "qwen3-coder-flash",
  "ui": {
    "enableFollowupSuggestions": true,
    "enableCacheSharing": true
  }
}
```

## Überwachung

Die Nutzung des Vorschlagsmodells wird in der `/stats`-Ausgabe angezeigt und zeigt die vom schnellen Modell für die Vorschlagsgenerierung verbrauchten Token an.

Das schnelle Modell wird auch in der `/about`-Ausgabe unter „Fast Model“ angezeigt.

## Qualität der Vorschläge

Vorschläge durchlaufen Qualitätsfilter, um sicherzustellen, dass sie nützlich sind:

- Müssen 2–12 Wörter (CJK: 2–30 Zeichen) und insgesamt unter 100 Zeichen lang sein. Thai-, Lao-, Khmer- und Myanmar-Text ohne Leerzeichen wird stattdessen durch Wörterbuch-basierte Wortsegmentierung gezählt (bis zu 12 Wörter), und Tibetan- und Dzongkha-Text ohne Leerzeichen wird durch Silbensegmentierung gezählt (bis zu 20 Silben). Bei Node-Builds ohne vollständiges ICU werden diese Segmentfenster durch Zeichengrenzen ersetzt (60 Zeichen für Thai, Lao, Khmer und Myanmar; 80 Zeichen für Tibetan und Dzongkha)
- Werden über Prompts angewiesen, bewertende Phrasen („sieht gut aus“, „danke“) über alle Sprachen hinweg zu vermeiden; der deterministische Filter lehnt gängige englische bewertende Phrasen ab
- Werden über Prompts angewiesen, KI-Stimme („Lassen Sie mich…“, „Ich werde…“) über alle Sprachen hinweg zu vermeiden; der deterministische Filter lehnt gängige englische KI-Stimme-Präfixe ab
- Dürfen keine mehreren Sätze sein oder Formatierungen enthalten (Markdown, Zeilenumbrüche)
- Dürfen keine Metakommentare sein („nichts vorzuschlagen“, „Stille“)
- Dürfen keine Fehlermeldungen oder vorangestellten Bezeichnungen sein („Vorschlag: …“)
- In Skripten mit Leerzeichen-Trennung sind Ein-Wort-Vorschläge nur für gängige Befehle erlaubt (yes, commit, push usw.). Ein einzelnes Wort oder eine einzelne Silbe in Thai, Lao, Khmer, Myanmar, Tibetan oder Dzongkha ist erlaubt
- Slash-Befehle (z. B. `/commit`) sind als Ein-Wort-Vorschläge immer erlaubt
