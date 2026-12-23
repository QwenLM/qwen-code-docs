# Qwen Code vom Smartphone außerhalb des Heimnetzwerks nutzen


Ihr [Wi-Fi-Pairing-Link](./qwen-serve-mobile.md) gibt Ihrem Smartphone keinen Weg nach Hause über Mobilfunkdaten. Verbinden Sie beide Geräte mit einem **privaten VPN**, damit sie einander erreichen können. Verwenden Sie HTTPS innerhalb des VPN. Für ein einzelnes Smartphone stellen Sie eine direkte Verbindung her. Wenn Sie bereits einen privaten Reverse Proxy betreiben, verwenden Sie stattdessen einen Domainnamen und melden Sie sich mit OAuth an.

> Ein autorisierter Browser kann Befehle auf Ihrem Computer ausführen. Leiten Sie keine Router-Ports weiter, aktivieren Sie keinen öffentlichen Tunnel und binden Sie nicht an `0.0.0.0`. Ein Domainname und HTTPS allein schränken den Zugriff nicht ein.

## Direkt über das VPN verbinden

1. Ermitteln Sie die VPN-Adresse des Computers in dessen VPN-Client. Ersetzen Sie unten `10.8.0.12`. Beschränken Sie den TCP-Port `4170` in der VPN-Richtlinie und der Host-Firewall auf Ihr Smartphone. Halten Sie den Computer wach.
2. Besorgen Sie ein Zertifikat für **diese VPN-Adresse**, das das Smartphone vertraut. Sie können [Set up HTTPS](./qwen-serve-mobile.md#set-up-https) mit der VPN-IP anstelle der Wi-Fi-IP folgen. Bewahren Sie den privaten Schlüssel auf dem Computer auf. Halten Sie vor dem Schritt zum Neustart von Local Control an.
3. Nachdem alle aktiven Tasks abgeschlossen sind, stoppen Sie den alten Foreground-Daemon mit `Ctrl+C`. Führen Sie im Projektverzeichnis Folgendes aus:

   ```sh
   qwen serve --hostname 10.8.0.12 --port 4170 --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem" --allow-origin https://10.8.0.12:4170
   ```

4. Öffnen Sie `https://10.8.0.12:4170/` auf dem Smartphone. Überprüfen Sie Adresse und Zertifikat, bevor Sie den Daemon-Token eingeben. Ohne `--token` oder `QWEN_SERVER_TOKEN` gibt dieser Listener beim Start ein neues Token aus. Halten Sie es und den QR-Code privat. Verwenden Sie keinen Modell-API-Schlüssel oder ein altes Local-Control-Token.

Schalten Sie Wi-Fi auf dem Smartphone aus, lassen Sie die VPN-Verbindung bestehen und senden Sie **Reply with OK. Do not use tools.** Überprüfen Sie die Antwort. Sie können jetzt [diese Adresse zu Ihrem Home-Bildschirm hinzufügen](./qwen-serve-mobile.md#add-qwen-code-to-your-home-screen).

## Alternative: Private Domain, Reverse Proxy und OAuth

Verwenden Sie einen eigenen Namen wie `qwen.example.com`. Ersetzen Sie ihn überall. Leiten Sie das private DNS auf die VPN-Adresse des Computers. Konfigurieren Sie auf diesem Computer den Proxy so, dass er HTTPS nur auf der VPN-Schnittstelle akzeptiert, mit einem vertrauenswürdigen Zertifikat für den Namen. Beschränken Sie Port `443` auf Ihr Smartphone. Lassen Sie den Daemon auf Loopback.

- Leiten Sie `/` und alle Pfade an `http://127.0.0.1:4170` weiter. Setzen Sie den Upstream-`Host` auf `127.0.0.1:4170`. Bewahren Sie `Origin`, Cookies und Query-Strings des Browsers. Loggen Sie keine Cookies oder OAuth-Callback-Parameter.
- Leiten Sie WebSocket-Upgrades weiter und deaktivieren Sie das Response-Buffering für Server-Sent Events (SSE). Cachen Sie keine Responses. Verwenden Sie den exakten Browser-Origin für `--allow-origin`, ohne Pfad oder abschließenden Schrägstrich.

Registrieren Sie eine GitHub-OAuth-App mit dem Callback `https://qwen.example.com/auth/oauth/callback/github`. Speichern Sie das Folgende als `$HOME/qwen-oauth.json` außerhalb des Projekts. Ersetzen Sie die Client-ID und **Ihre numerische GitHub-Benutzer-ID**. Für OIDC oder DingTalk siehe [built-in OAuth](./qwen-serve-security.md#built-in-third-party-oauth-login-github--oidc--dingtalk).

```json
{
  "enabled": true,
  "publicOrigin": "https://qwen.example.com",
  "allowBearer": false,
  "persistSessions": false,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "clientId": "YOUR_CLIENT_ID",
      "clientSecretEnv": "QWEN_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["YOUR_NUMERIC_USER_ID"]
    }
  ]
}
```

Übergeben Sie `QWEN_GITHUB_CLIENT_SECRET` über einen Secret Manager. Ein `QWEN_SERVER_TOKEN` ist nur erforderlich, wenn die Bearer-Anmeldung aktiviert bleibt (`allowBearer: true`); bei `allowBearer: false` meldet sich der Browser ausschließlich über OAuth an. Auch wenn `--allow-origin` ihn nicht wiederholt, vertraut der Daemon `publicOrigin` als Browser-Origin für OAuth-HTTP-Anfragen und WebSocket-Upgrades; die Angabe der exakten Browser-Origin in `--allow-origin` hält die konfigurierte Browser-Oberfläche explizit. Wenn der Host GitHub oder Ihren OIDC-Provider über einen HTTP-Proxy erreicht, setzen Sie `HTTPS_PROXY` oder `HTTP_PROXY` (und `NO_PROXY` für Ausschlüsse) in der Umgebung des Daemons; OAuth-Discovery-, Token-, JWKS- und Userinfo-Anfragen beachten diese. Stoppen Sie den direkten Daemon, bevor Sie diesen starten:

```sh
qwen serve --hostname 127.0.0.1 --port 4170 --require-auth --allow-origin https://qwen.example.com --oauth-config "$HOME/qwen-oauth.json"
```

Aktivieren Sie die Proxy-Route erst, nachdem der Start `allowBearer=false` gemeldet hat. Deaktivieren Sie die Route, bevor Sie den Daemon stoppen. Andernfalls könnte der Proxy einen späteren unauthentifizierten Dienst auf demselben Port freigeben.

Öffnen Sie `https://qwen.example.com/` auf dem Smartphone und melden Sie sich mit GitHub an, nicht mit einem Pairing-QR-Code. Wiederholen Sie den obigen Mobilfunktest.

## Zugriff widerrufen

Wenn Sie Ihr Smartphone verlieren, widerrufen Sie das Gerät im VPN und stoppen Sie den Daemon. Ein Neustart rotiert ein generiertes Token. Ein konfiguriertes Token müssen Sie selbst ersetzen. Mit `persistSessions: false` oben beendet ein Neustart alle OAuth-Sessions, die von diesem Daemon-Lauf ausgegeben wurden. Sichern Sie das Identitätsanbieter-Konto, bevor Sie erneut Zugriff gewähren. Das Entfernen eines Home-Bildschirm-Symbols oder das Trennen von Local Control schließt diese primären Listener nicht.

## Problembehandlung

- **Timeout:** Überprüfen Sie beide VPN-Verbindungen, die aktuelle Adresse des Computers, das private DNS und die Firewall-Regel für den gewählten Port.
- **Zertifikat-Warnung:** Stoppen Sie. Überprüfen Sie, ob das Smartphone dem Zertifikat vertraut und ob das Zertifikat die exakte IP oder den geöffneten Namen abdeckt.
- **403 oder fehlgeschlagene Anmeldung:** Bei `Invalid Host header` überprüfen Sie den Upstream-`Host` und Port. Bei einem Origin-Fehler vergleichen Sie den Browser-Origin mit `--allow-origin` und `publicOrigin`. Überprüfen Sie Callback und Account-ID, wenn GitHub zurückleitet, aber der Zugriff fehlschlägt.
- **Chat-Updates kommen gesammelt an oder Voice schlägt fehl:** Überprüfen Sie SSE-Buffering, WebSocket-Upgrades, den erlaubten Origin und die Mikrofonberechtigung.
