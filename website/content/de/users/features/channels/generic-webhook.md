# Generic Webhook versenden

Sende Task-Ergebnisse und explizite Benachrichtigungen an einen Empfänger, den du selbst kontrollierst. Jeder
benannte `generic-webhook` Channel sendet eine feste JSON-Nachricht an eine URL. Verwende dies,
wenn dein Service den Empfangs-Contract implementieren kann; verwende die Plattform-
Adapter für DingTalk-, Feishu- oder WeCom-Gruppen-Webhooks.

## Einen Channel konfigurieren

Füge eine benannte Instanz zur `settings.json` deines Workspace hinzu:

```json
{
  "channels": {
    "build-reports": {
      "type": "generic-webhook",
      "webhookUrl": "$REPORT_WEBHOOK_URL",
      "bearerToken": "$REPORT_WEBHOOK_TOKEN"
    }
  }
}
```

Setze diese Umgebungsvariablen in der Umgebung, die Qwen Code startet.
`bearerToken` ist optional: Lass es weg, wenn der Empfänger keine Bearer-
Authentifizierung erfordert. Beide Felder sind Secrets; die Konfigurations-Ansicht verbirgt ihre Werte.
Halte Credentials außerhalb von Task-Prompts und Delivery-Zielen.

Starte den Daemon im Workspace:

```bash
qwen serve --channel build-reports
```

Der Start macht den Channel lokal bereit. Er kontaktiert nicht den Empfänger und
verifiziert keine Credentials. Das Stoppen bricht laufende Anfragen ab. Starte den
Channel neu oder lade ihn neu, um Konfigurationsänderungen zu übernehmen.

## WebShell verwenden

Wähle in Channels den gewünschten Workspace und wähle **Generic Webhook**. Gib
der Instanz einen Namen, trage die Webhook-URL ein und gib optional ein Bearer-Token ein.
Für einen beabsichtigten lokalen oder privaten Empfänger, erweitere **Advanced settings** und
aktiviere **Allow local and private endpoints**. Speichere und starte den Channel.

Die URL und das Token verwenden die bestehenden Secret-Steuerungen, einschließlich Umgebungs-
Referenzen und explizitem Ersetzen oder Löschen des optionalen Tokens. Empfangs-,
Pairing- und Agent-Session-Einstellungen gelten nicht für diese Integration.

Verwende beim Erstellen eines geplanten Tasks eine persistente Task-Session und wähle den
benannten Channel als Delivery-Ziel. WebShell füllt den konfigurierten
Endpunkt automatisch aus; es werden keine beobachteten Kontakte oder manuell eingegebene Chat-IDs benötigt.
Bestehende manuelle Trigger- und pro-Run-Session-Einschränkungen gelten weiterhin.
Task-Karten zeigen den Channel-Namen und die Ziel-ID an; der Editor beschreibt
Generic-Ziele als Endpunkte und behält die IM-Gruppen-Formulierung für Plattform-Adapter.

Diese Steuerungen werden mit Hosts geteilt, die `WebShellWithProviders` verwenden, wenn der Host
Channels und geplante Tasks aktiviert und einen Daemon-Workspace bereitstellt. Builds
die nur das Backend unterstützen, zeigen Generic Webhook nicht in Channels an;
verwende die `settings.json`- und `qwen serve --channel`-Schritte oben, bis du ein Upgrade durchführst.

## Empfangs-Contract

Qwen Code sendet einen HTTP-`POST` mit `Content-Type: application/json`:

```json
{
  "version": 1,
  "text": "# Build report\n\nAll checks passed."
}
```

Falls konfiguriert, enthält die Anfrage auch `Authorization: Bearer <token>`.
Der Adapter bewahrt den empfangenen Text unverändert, einschließlich Markdown. Dein Empfänger entscheidet, wie er ihn rendert,
speichert oder weiterleitet. Version-1-Empfänger sollten `version: 1` erfordern, einen
String-`text` akzeptieren und unbekannte Felder für zukünftige kompatible Erweiterungen tolerieren.

Gib **beliebigen 2xx-Status** zurück, einschließlich eines leeren `204`, um den Empfang zu bestätigen.
Der Response-Body wird ignoriert. Bestätigung bedeutet nicht, dass eine nachgelagerte
Benachrichtigung gelesen oder zugestellt wurde. Redirects werden nicht verfolgt.

Es gibt keine benutzerdefinierten Payload-Templates, beliebigen Header, Anhänge, Event-
Metadaten, HMAC-Signaturen oder automatische Retries. Wiederholte manuelle Übermittlungen können
zu doppelten Nachrichten führen; es wird keine Exactly-once- oder Idempotenz-Garantie gegeben.

## Ziel- und Task-Delivery

Verwende die bestehende Workspace-Notify-API mit diesem Body:

```json
{
  "text": "# Build report\n\nAll checks passed.",
  "delivery": {
    "kind": "channel",
    "target": {
      "channelName": "build-reports",
      "type": "chat",
      "id": "default"
    }
  }
}
```

`chat/default` ist das logische Ziel des konfigurierten Endpunkts, kein Chat auf
einer IM-Plattform. Andere IDs, Benutzer-Ziele und Threads werden abgelehnt. Eine Channel-
Instanz repräsentiert einen Endpunkt; erstelle eine weitere Instanz für einen weiteren Empfänger.

Persistente geplante Tasks können dasselbe Ziel speichern. Die Delivery verwendet das bestehende
Best-Effort-Verhalten für erfolgreiche Endergebnisse. Bestehende pro-Run-Session- und
manuelle Trigger-Einschränkungen gelten weiterhin. Diese Integration fügt keine eingehenden
Webhook-Tasks, Fehler-/Abbruch-Events oder Agent-Konversationen hinzu.

## Netzwerkzugriff

Standardmäßig muss die URL **HTTPS** verwenden und darf nur zu öffentlichen Adressen auflösen.
Credentials in URL-User-Info, Fragmenten und Redirects werden nicht unterstützt.

URLs verwenden die Standard-URL-Parsung, einschließlich Hostname-Groß-/Kleinschreibung, Default-Port- und
Internationalized-Domain-Normalisierung. Validierung und Delivery verwenden denselben
Parser; der geparste Hostname wird aufgelöst und vor dem Verbindungsaufbau geprüft.

Um deinen eigenen lokalen oder privaten Netzwerk-Empfänger zu erreichen, setze explizit die
Channel-spezifische `allowPrivateNetwork`-Option:

```json
{
  "channels": {
    "local-reports": {
      "type": "generic-webhook",
      "webhookUrl": "http://127.0.0.1:8787/reports",
      "allowPrivateNetwork": true
    }
  }
}
```

Dies erlaubt Loopback-, RFC-1918-IPv4- und IPv6-Unique-Local-Ziele über
HTTP oder HTTPS. Öffentliches HTTP bleibt abgelehnt. Link-Local-, Multicast-, Reserved-
und bekannte Cloud-Metadata-Adressen bleiben blockiert. Hostnamen werden bei jedem
Senden geprüft; alle zurückgegebenen Adressen müssen die Richtlinie erfüllen. Die geprüfte Adresse
wird an die Verbindung gepinnt, auch bei Verwendung eines Proxys, während HTTPS den
ursprünglichen Hostnamen für die Zertifikatverifizierung beibehält.

Der Transport berücksichtigt den aufgelösten Workspace-Proxy und das bestehende `NO_PROXY`-Verhalten.
Ein Endpunkt, der nur innerhalb des Netzwerks eines entfernten Proxys aufgelöst werden kann, wird nicht unterstützt:
Qwen Code muss ihn lokal auflösen und validieren können.

## Limits und Fehler

Jeder Versuch führt höchstens eine Anfrage mit einer 15-Sekunden-Frist aus, einschließlich
DNS-Lookup. Der Adapter begrenzt den serialisierten JSON-Body auf **640 KiB**. Die
gemeinsame Delivery-Schicht mit ihrer **100.000 UTF-16-Einheiten**-Textgrenze gilt zuerst und kann
längere Eingaben kürzen, bevor sie den Adapter erreicht. Der Adapter lehnt Bodys
über seinem Byte-Limit ab und kürzt oder teilt Text nicht weiter.

HTTP-408-, 425-, 429- und 5xx-Antworten werden als vorübergehende Delivery-Fehler gemeldet;
andere Nicht-2xx-Antworten sind permanente Fehler. Keine Klassifizierung fügt
automatische Retries hinzu. Timeouts und Abbrüche können dazu führen, dass der Remote-Empfang
unbekannt bleibt. Diagnosen lassen die Empfänger-URL, das Token, den Body und den rohen Antworttext weg.

## Minimaler lokaler Empfänger

Speichere dies als `receiver.mjs` und führe `node receiver.mjs` aus. Er lauscht nur auf
Loopback und demonstriert den oben beschriebenen unauthentifizierten lokalen Contract:

```js
import { createServer } from 'node:http';

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/reports') {
    response.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 640 * 1024) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (message.version !== 1 || typeof message.text !== 'string') {
      response.writeHead(400).end();
      return;
    }
    console.log(message.text);
    response.writeHead(204).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(8787, '127.0.0.1');
```

Für dieses nur-IPv4-Beispiel, behalte `127.0.0.1` in der Webhook-URL: `localhost`
könnte zuerst zu IPv6 `::1` aufgelöst werden, auf dem dieser Empfänger nicht lauscht.

Für einen gehosteten Empfänger, verwende HTTPS und validiere das optionale Bearer-Token, bevor
du den Body verarbeitest. Gib 2xx erst zurück, nachdem deine Anwendung die
Nachricht akzeptiert hat.