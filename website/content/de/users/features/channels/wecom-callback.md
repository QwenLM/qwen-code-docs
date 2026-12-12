# WeCom Self-Built-Application-Callback

Verwende `wecom-callback`, um über eine WeCom Self-Built-Application mit Qwen Code zu chatten
(企业微信自建应用). Der Channel empfängt verschlüsselte HTTP-Callbacks und sendet Textantworten
über die Application-API. Für intelligente Roboter mit einer Bot-ID und einem Secret verwende
den separaten [WeCom-WebSocket-Channel](./wecom).

## Voraussetzungen

- Ein WeCom-Administrator und eine Self-Built-Application mit Berechtigung zum Empfang
  von Nachrichten und zum Senden von Application-Nachrichten.
- Die Enterprise-Corp-ID, die Agent-ID und das Secret der Application sowie der Callback-Token
  und der EncodingAESKey, die in den Message-Receiving-Einstellungen der Application konfiguriert sind.
- Eine öffentliche HTTPS-Callback-URL, die an den lokalen Listener weitergeleitet wird. Konfiguriere
  die vertrauenswürdigen ausgehenden IPs und den sichtbaren Mitgliederbereich der Application
  entsprechend den Anforderungen deines Mandanten. Halte die Uhr des Qwen-Hosts synchronisiert.

Siehe die offizielle Dokumentation zur [Callback-Verschlüsselung](https://developer.work.weixin.qq.com/document/path/90968)
und zur [Application-Message-API](https://developer.work.weixin.qq.com/document/path/90236)
für Plattformanforderungen.

## Konfiguration

Füge einen benannten Channel zu `~/.qwen/settings.json` hinzu:

```json
{
  "channels": {
    "my-wecom-app": {
      "type": "wecom-callback",
      "corpId": "$WECOM_CORP_ID",
      "agentId": "$WECOM_AGENT_ID",
      "corpSecret": "$WECOM_APP_SECRET",
      "token": "$WECOM_CALLBACK_TOKEN",
      "encodingAESKey": "$WECOM_ENCODING_AES_KEY",
      "webhookHost": "127.0.0.1",
      "webhookPort": 8645,
      "privatePolicy": "allowlist",
      "allowedUsers": ["zhangsan"],
      "sessionScope": "user",
      "groupPolicy": "disabled",
      "cwd": "/path/to/your/project"
    }
  }
}
```

Setze die fünf Umgebungsvariablen in dem Prozess, der Qwen Code startet. Die Agent-ID
ist ein positiver Integer-**String**, z. B. `"1000002"`. Der EncodingAESKey ist der
43 Zeichen lange Schlüssel aus der WeCom-Konsole. Der Callback-Token ist vom Application-Secret
und dem API-Access-Token verschieden; Qwen ruft API-Access-Token automatisch ab. Die drei
Secret-Felder werden im Channel-Management maskiert.

Der Listener ist standardmäßig auf `127.0.0.1:8645` konfiguriert, mit dem festen Pfad `/wecom/callback`.
Leite deine öffentliche URL an diesen Pfad weiter, wobei Query-String und Body erhalten bleiben.
Bei Container-Deployments binde explizit an ein erreichbares Interface. Verwende separate
Channel-Namen und Ports für mehrere Applications.

## Ausführung und Plattformverifizierung

1. Führe `qwen channel start my-wecom-app` aus.
2. Gib in den Message-Receiving-Einstellungen der Self-Built-Application die öffentliche
   HTTPS-URL ein, die auf `/wecom/callback` endet, sowie Token und EncodingAESKey. Speichere
   die Einstellungen; Qwen entschlüsselt und gibt die Verification-Challenge zurück.
3. Füge ein Testmitglied zum sichtbaren Bereich der Application hinzu und trage seine WeCom-
   User-ID in `allowedUsers` ein. Sende eine Textnachricht an die Application. Erwarte eine
   Textantwort von dieser Application.
4. Sende von einem sichtbaren Mitglied außerhalb von `allowedUsers`. Erwarte keinen Agent-Task
   und keine Antwort. Qwen bestätigt den Callback dennoch, um Plattform-Retrys zu vermeiden.
5. Fordere eine lange Antwort mit chinesischem Text und Emoji an. Erwarte geordnete Textnachrichten,
   jede innerhalb des 2048-Byte-Limits der Plattform.
6. Stoppe den Channel und bestätige, dass der lokale Listener geschlossen wird.

Wenn die URL-Verifizierung fehlschlägt, überprüfe den Reverse Proxy, den Callback-Pfad, die Uhr,
Corp-ID, Token und EncodingAESKey. Wenn Callbacks eintreffen, aber Antworten fehlschlagen,
überprüfe Agent-ID, Application-Secret, Application-Sichtbarkeit und vertrauenswürdige ausgehende IPs.
Application-Secrets und Callback-Schlüssel dürfen niemals in Logs oder Issues veröffentlicht werden.

## Unterstütztes Verhalten und Limits

- Text-Private-Nachrichten und Textantworten. Geteilte Zugriffsrichtlinien, Pairing,
  Befehle, Berechtigungen und Sessions gelten. Verwende Member-User-IDs für Zugriffsregeln.
- Proaktive Nachrichten können einzelne Benutzer adressieren. Gruppen, Threads, Medien,
  Application-Events und Streaming-Antworten werden nicht unterstützt.
- Callbacks werden authentifiziert, entschlüsselt und bestätigt, bevor die Agent-Ausführung
  abgeschlossen ist. Antworten verwenden die Application-Message-API, nicht die synchrone
  Antwort des Callbacks. Zugelassene Nachrichten-IDs werden für mindestens fünf Minuten
  und bis zum Ablauf ihres signierten Zeitfensters im Speicher unterdrückt; Anfragen
  außerhalb des fünfminütigen Signatur-Zeitfensters schlagen fehl. Abgewiesene Absender
  verbrauchen keine Retry-Cache-Kapazität.
- Laufende Arbeit wird nicht dauerhaft gequeuet. Ein Neustart des Prozesses nach einer
  Bestätigung kann diesen Task verlieren, und ein Neustart leert den Retry-Cache.

## Testing ohne Enterprise-Mandant

Führe von `packages/channels/wecom` aus:

```bash
npx vitest run src/wecom-callback-crypto.test.ts src/wecom-callback-adapter.test.ts src/callback-plugin.test.ts src/WeComAdapter.test.ts
```

Die Tests verwenden ein unabhängiges veröffentlichtes SDK-Verschlüsselungs-Fixture, echte
Loopback-HTTP-Anfragen, die gemeinsamen Inbound-Zugriffsprüfungen und gemockte
Application-API-Antworten. Sie decken Handshake-Verifizierung, Authentifizierungsfehler,
Retrys, Empfänger-Isolation, Unicode-Splitting und Shutdown ab. Sie benötigen keine echten
Credentials und senden keine Nachrichten an WeCom. Die oben beschriebenen
Plattformverifizierungsschritte sind weiterhin erforderlich, um die öffentliche URL,
Berechtigungen und Netzwerkkonfiguration eines echten Mandanten zu validieren.