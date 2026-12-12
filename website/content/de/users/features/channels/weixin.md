# WeChat (Weixin)

Diese Anleitung beschreibt die Einrichtung eines Qwen Code-Kanals auf WeChat über die offizielle iLink Bot API.

## Voraussetzungen

- Ein WeChat-Konto, das QR-Codes scannen kann (mobile App)
- Zugriff auf die iLink Bot-Plattform (die offizielle Bot-API von WeChat)
- Das WeChat ClawBot-Plugin muss auf diesem Konto aktiviert sein. Die folgende Anmeldung autorisiert den Bot; das Plugin ist das, was Ihnen eine Konversation gibt, in der Sie mit ihm sprechen können. Siehe [Wohin Nachrichten gesendet werden](#where-to-send-messages) – dies ist der Schritt, der bei Erst-Einrichtungen am häufigsten übersehen wird.

## Einrichtung in der WebShell

Die Browser-Oberfläche wickelt den gesamten Ablauf ab, einschließlich der QR-Anmeldung – kein Terminal und keine manuell bearbeitete Einstellungsdatei.

1. Öffnen Sie **Channel settings** und wählen Sie **WeChat** aus den verfügbaren Plattformen.
2. Im Credentials-Bereich des Editors zeigt das WeChat-Kontopanel an, ob Sie angemeldet sind. Klicken Sie auf **Log in with QR code**.
3. Scannen Sie den angezeigten QR-Code mit WeChat und bestätigen Sie auf Ihrem Telefon. Das Panel wechselt von "Scan the QR code" zu "Scanned" zu "WeChat connected", und der Daemon speichert die Anmeldedaten für Sie.
4. Füllen Sie Kanalname, Workspace und Zugriffsrichtlinie aus, dann **Save**. Lassen Sie die Allowlist leer und genehmigen Sie Absender stattdessen unter **Pending requests** – siehe [Wer darf damit sprechen](#who-is-allowed-to-talk-to-it).
5. Starten Sie den Kanal von seiner Karte aus.
6. Senden Sie eine Nachricht in der 微信ClawBot-Konversation – [Wohin Nachrichten gesendet werden](#where-to-send-messages).

Das Panel bietet auch **Log in again** und **Log out**. Wenn der QR-Code abläuft, klicken Sie auf **Refresh QR code**. Wenn der Encoder keinen QR-Code darstellen kann, zeigt das Panel stattdessen die Login-URL als Link an.

Zwei wichtige Punkte:

- Das Konto wird **von jedem WeChat-Kanal auf diesem Daemon gemeinsam genutzt**. Erneutes Anmelden ersetzt es. Bereits laufende Kanäle behalten das vorherige Konto, bis Sie sie neu starten.
- Zum Speichern eines Kanals ist keine Anmeldung erforderlich. Sie können ihn vorab konfigurieren, aber zum Starten ist ein angemeldetes Konto erforderlich.

Wenn das Panel meldet, dass der Daemon die WeChat-Anmeldung nicht unterstützt, aktualisieren Sie den Daemon oder verwenden Sie den untenstehenden Terminal-Weg.

## Einrichtung über das Terminal

### 1. Anmeldung per QR-Code

WeChat verwendet die Authentifizierung per QR-Code anstelle eines statischen Bot-Tokens. Führen Sie den Login-Befehl aus:

```bash
qwen channel configure-weixin
```

Daraufhin wird eine QR-Code-URL angezeigt. Scannen Sie diese mit Ihrer WeChat-Mobil-App, um sich zu authentifizieren. Ihre Anmeldedaten werden in `~/.qwen/channels/weixin/account.json` gespeichert.

### 2. Konfiguration des Kanals

Fügen Sie den Kanal zu `~/.qwen/settings.json` hinzu:

```json
{
  "channels": {
    "my-weixin": {
      "type": "weixin",
      "privatePolicy": "pairing",
      "allowedUsers": [],
      "sessionScope": "user",
      "cwd": "/path/to/your/project",
      "model": "qwen3.5-plus",
      "instructions": "You are a concise coding assistant responding via WeChat. Keep responses under 500 characters. Use plain text only."
    }
  }
}
```

Hinweis: WeChat-Kanäle verwenden kein `token`-Feld – die Anmeldedaten stammen aus dem QR-Login-Schritt.

### 3. Starten des Kanals

```bash
# Nur den WeChat-Kanal starten
qwen channel start my-weixin

# Oder alle konfigurierten Kanäle gemeinsam starten
qwen channel start
```

Senden Sie ihm dann eine Nachricht – im nächsten Abschnitt erfahren Sie, welche Konversation dafür zu verwenden ist.

## Wohin Nachrichten gesendet werden

**Verwenden Sie die Konversation "微信ClawBot", nicht eine Direktnachricht an ein WeChat-Konto.**

Das Scannen des QR-Codes autorisiert einen Bot für Ihr Konto; es verwandelt dieses Konto nicht in einen Bot. Nachdem das Plugin aktiv ist, erscheint eine separate Konversation namens **微信ClawBot** in der Chatliste des Kontos, das den Code gescannt hat. Öffnen Sie diese Konversation und senden Sie Ihre Nachricht dorthin. Sie sollten eine Eingabeanzeige ("...") sehen, während der Agent verarbeitet, gefolgt von der Antwort.

Zwei Konsequenzen, die Sie vor dem Testen kennen sollten:

- **Eine Direktnachricht an das scannende Konto erreicht den Kanal niemals.** Sie kommt in WeChat auf Ihrem Telefon als gewöhnlicher Chat an, und der Kanal sieht gar nichts – kein Fehler, keine Logzeile, keine Pairing-Anfrage. Jede Diagnose sieht gesund aus, während nichts passiert.
- **Der Bot ist an das Konto gebunden, das gescannt hat.** Eine andere Person kann ihn nicht erreichen, indem sie dieses Konto anschreibt, und der Bot kann keine Konversation von selbst beginnen: Sie senden immer die erste Nachricht.

Wenn die 微信ClawBot-Konversation fehlt, ist das Plugin noch nicht aktiv. Gemäß WeChats [ClawBot-Dokumentation](https://developers.weixin.qq.com/doc/aispeech/knowledge/openapi/Clawbotrelated.html) wird das Plugin in den Einstellungen von WeChat auf dem Konto verwaltet, das den Code gescannt hat, und es erfordert eine aktuelle WeChat-Version mit installiertem OpenClaw auf dem Gerät. Konsultieren Sie diese Seite für die aktuellen Versionsanforderungen und Bindungsschritte, anstatt einer hier zitierten Versionsnummer.

## Wer darf damit sprechen

Unter der Standardrichtlinie `privatePolicy: "pairing"` wird die erste Nachricht eines unbekannten Absenders **nicht an den Agenten weitergeleitet**: Der Kanal zeichnet eine Pairing-Anfrage auf, antwortet mit einem 8-stelligen Pairing-Code und verwirft die Nachricht selbst. Es kommt also eine Antwort an – nur keine Antwort auf das, was Sie gefragt haben. Genehmigen Sie die Anfrage und **senden Sie eine weitere Nachricht**; die Genehmigung spielt die verworfene Nachricht nicht erneut ab.

In der 微信ClawBot-Konversation sind Sie der einzige Absender, die Anfrage, die Sie genehmigen, ist also die, die Ihre eigene erste Nachricht erzeugt hat. Siehe [DM Pairing](./overview#dm-pairing) für den vollständigen Ablauf, einschließlich der Genehmigung per Code vom Terminal aus.

`allowedUsers` genehmigt Absender vorab, sodass sie das Pairing überspringen. Es gleicht die **Plattform-Benutzer-ID** ab, die wie `oAbCd… @im.wechat` aussieht – nicht ein WeChat-Name oder Handle. Ein Eintrag, der nicht übereinstimmt, wird stillschweigend ignoriert, sodass ein hier eingegebenes Handle konfiguriert aussieht, aber niemals wirksam wird.

Der einfachste Weg ist, **`allowedUsers` leer zu lassen** und Personen unter **Pending requests** im Kanal-Editor zu genehmigen. Eine Genehmigung wird persistiert, übersteht also Neustarts. Wenn Sie das Feld vorab füllen möchten, lesen Sie die echte ID aus einer Pairing-Anfrage, anstatt sie zu raten.

## Bilder und Dateien

Sie können dem Bot Fotos und Dokumente senden, nicht nur Text.

**Fotos:** Senden Sie ein Bild (Screenshot, Foto usw.) und der Agent analysiert es mit seinen Vision-Fähigkeiten. Dafür ist ein multimodales Modell erforderlich – fügen Sie `"model": "qwen3.5-plus"` (oder ein anderes vision-fähiges Modell) zu Ihrer Kanal-Konfiguration hinzu. Während das Bild heruntergeladen und verarbeitet wird, wird eine Eingabeanzeige angezeigt.

**Dateien:** Senden Sie eine PDF-, Code-Datei oder ein anderes Dokument. Der Bot lädt sie von WeChats CDN herunter, entschlüsselt sie, speichert sie lokal und der Agent liest sie mit seinen Datei-Tools. Dies funktioniert mit jedem Modell.

## Konfigurationsoptionen

WeChat-Kanäle unterstützen alle Standard-Kanaloptionen (siehe [Kanalübersicht](./overview#options)), plus:

| Option    | Beschreibung                                                                         |
| --------- | ------------------------------------------------------------------------------------ |
| `baseUrl` | Überschreibt die Basis-URL der iLink Bot API (Standard: `https://ilinkai.weixin.qq.com`) |

## Wesentliche Unterschiede zu Telegram

- **Authentifizierung:** QR-Code-Anmeldung statt eines statischen Bot-Tokens. Sitzungen können ablaufen – der Kanal pausiert und protokolliert eine Nachricht, wenn dies geschieht.
- **Formatierung:** WeChat unterstützt nur reinen Text. Markdown in Agentenantworten wird automatisch entfernt.
- **Eingabeanzeige:** WeChat hat eine native "..."-Eingabeanzeige anstelle einer "Working..."-Textnachricht.
- **Gruppen:** Der WeChat iLink Bot ist auf Direktnachrichten beschränkt – Gruppenchats werden nicht unterstützt.
- **Medienverschlüsselung:** Bilder und Dateien werden auf WeChats CDN mit AES-128-ECB verschlüsselt. Der Kanal übernimmt die Entschlüsselung transparent.

## Tipps

- **Verwenden Sie Anweisungen im Klartext** – Da WeChat alle Markdown-Formatierungen entfernt, fügen Sie Anweisungen wie "Nur Klartext verwenden" hinzu, um zu vermeiden, dass der Agent formatierte Antworten erzeugt, die unübersichtlich aussehen.
- **Halten Sie Antworten kurz** – WeChat-Nachrichtenblasen funktionieren am besten mit prägnantem Text. Die Angabe einer Zeichenbegrenzung in Ihren Anweisungen hilft (z.B. "Antworten unter 500 Zeichen halten").
- **Sitzungsablauf** – Wenn Sie im Protokoll "Session expired (errcode -14)" sehen, ist Ihre WeChat-Anmeldung abgelaufen. Stoppen Sie den Kanal und führen Sie `qwen channel configure-weixin` erneut aus, um sich wieder anzumelden.
- **Zugriff einschränken** – Verwenden Sie `privatePolicy: "pairing"` oder `"allowlist"`, um zu kontrollieren, wer mit dem Bot sprechen kann. Details finden Sie unter [DM-Pairing](./overview#dm-pairing).

## Fehlerbehebung

### "WeChat-Konto nicht konfiguriert"

Führen Sie zuerst `qwen channel configure-weixin` aus, um sich per QR-Code anzumelden.

### "Session expired (errcode -14)"

Ihre WeChat-Anmeldesitzung ist abgelaufen. Stoppen Sie den Kanal und führen Sie erneut `qwen channel configure-weixin` aus.

### Bot antwortet nicht

Arbeiten Sie diese der Reihe nach ab – die ersten beiden erzeugen nirgends einen Fehler, sodass das Prüfen von Logs allein sie nicht findet:

1. **In welche Konversation haben Sie gesendet?** Es muss 微信ClawBot sein, nicht eine Direktnachricht an ein WeChat-Konto. Siehe [Wohin Nachrichten gesendet werden](#where-to-send-messages).
2. **Haben Sie eine Pairing-Anfrage genehmigt und dann eine neue Nachricht gesendet?** Die Nachricht, die die Anfrage ausgelöst hat, wird verworfen, und die Genehmigung bringt sie nicht zurück.
3. Stellen Sie sicher, dass der Kanal läuft (`qwen channel status` oder `qwen channel start my-weixin`).
4. Überprüfen Sie die Terminalausgabe auf Fehler. `[weixin] Poll error` deutet auf die Upstream-Verbindung hin; `Session expired (errcode -14)` bedeutet, dass Sie sich erneut anmelden müssen.
5. Wenn Sie `allowedUsers` vorab gefüllt haben, bestätigen Sie, dass der Eintrag eine Plattform-Benutzer-ID ist (`oAbCd… @im.wechat`) und kein WeChat-Handle. Ein nicht übereinstimmender Eintrag wird ohne Warnung ignoriert.

**"Nichts angekommen" von "angekommen und abgelehnt" unterscheiden.** Der Kanal protokolliert eingehende Entscheidungen in `<channel>-<hash>-channel-events.jsonl` unter seinem State-Verzeichnis (`~/.qwen/channels/<workspace-scope>/`). Wenn diese Datei nicht existiert, hat keine Nachricht den Kanal jemals erreicht – die Ursache liegt davor, fast immer die Konversation, an die Sie gesendet haben. Wenn sie existiert und `"outcome":"skipped"` mit `"reason":"sender_pairing_required"` enthält, ist die Nachricht angekommen und wartet auf Genehmigung, und das `actor`-Feld des Eintrags ist die genaue Plattform-Benutzer-ID, die zu genehmigen oder zur Allowlist hinzuzufügen ist.

### Bilder funktionieren nicht

- Stellen Sie sicher, dass Ihre Kanal-Konfiguration ein `model` enthält, das Vision unterstützt (z.B. `qwen3.5-plus`)
- Überprüfen Sie das Terminal auf CDN-Download-Fehler – diese können auf ein Netzwerkproblem hinweisen