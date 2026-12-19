# Zugriff und Sicherheit


Der [Daemon-Modus](./qwen-serve.md) lauscht standardmäßig auf `127.0.0.1:4170` ohne Authentifizierung. Diese Seite behandelt alles, was beeinflusst, wer den Daemon erreichen kann: Freigabe aus der WebShell, Bindung an eine Netzwerkschnittstelle, Bearer-Tokens, HTTPS, OAuth-Anmeldung und die Regeln, die der Daemon in jedem Modus durchsetzt.

## Remote-Verbindungen aus der WebShell erlauben

Um sich von einem anderen Rechner mit einem laufenden lokalen Daemon zu verbinden, öffnen Sie dessen WebShell
und navigieren Sie zu **Settings → Connections → Allow remote connections**. Remote-Zugriff
ist standardmäßig deaktiviert. Aktivieren Sie ihn, wählen Sie bei Aufforderung eine Netzwerkschnittstelle und kopieren
Sie die angezeigte Adresse und das Bearer-Token in das Verbindungsformular der anderen WebShell.
Kein zusätzlicher Terminalbefehl oder Daemon-Neustart ist erforderlich.

Der Remote-Listener bedient dieselben Workspaces und Sessions wie der lokale
Listener. Er verwendet zunächst denselben numerischen Port auf der gewählten Schnittstelle. Wenn
diese Adresse belegt ist, wählen Sie in den erweiterten Einstellungen einen anderen Port; Qwen
ändert nicht stillschweigend Ports oder stoppt einen anderen Dienst. HTTP-Seiten auf
`localhost` und `127.0.0.1` auf jedem Port sind erlaubt. Die erweiterten Einstellungen akzeptieren
zusätzliche exakte Browser-Origin, einschließlich HTTPS-Seiten.

Das Deaktivieren des Zugriffs oder das Zurücksetzen des Tokens widerruft bestehende Remote-Verbindungen;
lokale Clients und Daemon-eigene laufende Tasks werden fortgesetzt. Erneutes Aktivieren generiert ein
neues Token. Die Einstellung wird über Daemon-Neustarts hinweg nicht persistiert. Das Token ist
nur dem autorisierten lokalen Operator zugänglich. Ein primärer Listener, der bereits durch explizite Start-/Proxy-Konfiguration freigegeben ist, wird separat gekennzeichnet und
wird durch diesen Schalter nicht geschlossen.

Die Adresse muss über Netzwerk und Firewall erreichbar sein. HTTP verschlüsselt das Token nicht; verwenden Sie ein vertrauenswürdiges Netzwerk oder konfigurieren Sie HTTPS. Eine HTTPS-Seite
kann sich nicht mit einem Remote-HTTP-Endpunkt verbinden. Die UI unterscheidet Authentifizierungs-,
Richtlinien- und Mixed-Content-Fehler; ein generischer Browser-Netzwerkfehler kann
CORS-, Zertifikat- und Konnektivitätsfehler nicht zuverlässig unterscheiden.

## An eine Netzwerkschnittstelle binden

```bash
qwen serve --hostname 0.0.0.0
```

Wenn weder `--token` noch `QWEN_SERVER_TOKEN` angegeben wird, generiert ein Non-Loopback-Listener ein 128-Bit-ephemerales Bearer-Token (22 URL-sichere Zeichen) und gibt es einmalig beim Start aus. Explizite Flag-Werte haben Vorrang vor der Umgebung; bei einer Non-Loopback-Bindung führt ein explizit leerer Wert weiterhin zu fail-closed und verweigert den Boot, während er bei Loopback `QWEN_SERVER_TOKEN` überschattet und die Bindung im vertrauenswürdigen Token-losen Modus belässt, der unter `--require-auth` beschrieben ist. Das Standard-Loopback-Verhalten bleibt unverändert.

Bei Wildcard-Bindungen listet der Start token-lokale lokale/Netzwerk-URLs von tatsächlichen Schnittstellen auf und — für das generierte Token oder für Ihr eigenes Token an einem interaktiven Terminal — einen **QR-Code mit Geheimnis** für eine gekennzeichnete Private-LAN-Adresse. Die Wildcard-Aufzählung listet nur dieselbe Private/Link-Local-LAN-Population, die Local Control automatisch ankündigt (RFC 1918 / RFC 3927 IPv4, plus fc00::/7 ULA IPv6 bei Dual-Stack-Bindungen); `--local-control-address` kann Local Control eine Adresse außerhalb dieser Menge zuweisen, die diese Aufzählung niemals ausgibt; der Software-Schnittstellenfilter, der VPN-Adapter und Container-Bridges fernhält, ist eine **Namens-Heuristik** ([#9158](https://github.com/QwenLM/qwen-code/issues/9158)), keine Garantie, daher können k8s-Overlay-Namen (`cbr0`, `cali*`, `vxlan.*`) durchrutschen. Eine explizite Non-Loopback-Bindung gibt stattdessen genau die gewählte Adresse aus und QR-codiert sie — einschließlich einer routbaren Adresse. Innerhalb eines Containers ist die aufgezählte Adresse die eigene Schnittstelle des Containers, das Erreichen eines veröffentlichten Ports bedeutet also das Ersetzen der Host-Adresse; ein pty-allozierter Container gilt als interaktives Terminal, seine Logs bleiben also geheimnistragend. Scannen Sie den QR-Code, um die eingebaute WebShell mit dem Bearer im URL-Fragment zu öffnen. Der Browser entfernt die Anmeldeinformationen aus der URL und bewahrt sie im tab-spezifischen `sessionStorage` auf. Alternativ öffnen Sie eine gedruckte URL und geben das Token ein; fehlende oder abgelaufene Anmeldeinformationen zeigen ein Wiederholungsformular. Generierte Token rotieren beim Neustart. `--no-web` lässt den QR-Code weg, und ein gepiptes/umgeleitetes stdout veröffentlicht niemals ein stabiles Operator-Token in einem QR-Code — dieser Fall gibt einen Unterdrückungshinweis aus, der `--token-qr` nennt, sowie einen Adressen-nur-QR-Code (die WebShell fragt beim Eintreffen nach dem Token); übergeben Sie `--token-qr` oder setzen Sie `serve.tokenQr` in User-, System- oder System-Defaults-Einstellungen, um dennoch den vollständigen Token-tragenden QR-Code auszugeben; `--no-token-qr` unterdrückt den Startup-Quickstart-Token-QR für diesen Lauf auf jedem Quickstart-Pfad, einschließlich eines interaktiven Terminals und eines generierten Tokens (das weiterhin als eigene Klartext-Zeile ausgegeben wird); er regelt nicht den Local-Control-Pairing-QR, den `--local-control` konstruktionsbedingt ausgibt. Das Anfordern des QR-Codes, wo keiner gedruckt werden kann — `--no-web`, unaufgelöste WebShell-Assets oder eine Loopback-Bindung — gibt dies auf stderr aus, anstatt still zu schweigen. Adressen implizieren keine Firewall- oder NAT-Erreichbarkeit; keine öffentliche IP wird automatisch erkannt.

Die Same-Origin-**HTTP**-Anfragen der eingebauten WebShell funktionieren ohne `--allow-origin`; andere Browser-Origin benötigen weiterhin diese Allowlist, und `Origin: null` bleibt abgelehnt. WebSocket-gestützte Features (Terminal, Voice) und Browser, die den Daemon über einen TLS-terminierenden Reverse-Proxy erreichen, erfordern weiterhin einen expliziten `--allow-origin <origin>`-Eintrag — weitergeleitete Header werden niemals vertraut, um Same-Origin herzustellen. Ebenso jeder Plain-HTTP-Intermediär, der den `Host`-Header umschreibt: nginx' Standard-`proxy_set_header Host $proxy_host` und k8s Ingress lassen den Daemon einen `Host` sehen, der nicht mehr zum `Origin` des Browsers passt. Übergeben Sie `--allow-origin <origin>` für den Origin, den Ihr Browser tatsächlich sieht, oder konfigurieren Sie den Proxy, `Host` wortgetreu weiterzuleiten. Bei einer **Non-Loopback**-Bindung benötigt eine reine Port-Übersetzung (`docker -p 8080:4170`) nichts — die Same-Origin-Prüfung vergleicht `Origin` mit dem weitergeleiteten `Host` und konsultiert niemals den Lausch-Port. Bei der Standard-**Loopback**-Bindung tut sie es nicht: die DNS-Rebinding-Host-Allowlist akzeptiert nur den eigenen Port des Daemons, daher wird ein Port-übersetzender Tunnel (`ssh -L 8080:localhost:4170`) mit `403 Invalid Host header` für jede Anfrage abgelehnt, einschließlich des Shell-Dokuments, und `--allow-origin` kann dies nicht überschreiben — leiten Sie denselben Port weiter (`ssh -L 4170:localhost:4170`) oder binden Sie Non-Loopback. Der **Mobile access**-Pairing-QR wird aus dem Schema und `Host` der Anfrage aufgebaut, die ihn anfordert — niemals aus weitergeleiteten Headern — daher behält er hinter einem TLS-terminierenden Proxy das eigene `http`-Schema des Daemons, und der Austausch lehnt die `https`-Seite des Telefons ab, weil die Einladung an den Origin gebunden ist, für den sie ausgestellt wurde. Pairen Sie beim Surfen der direkten Adresse des Daemons, oder geben Sie das Token auf dem Telefon ein. Bei aktiviertem OAuth und `allowBearer: false` ist der **Mobile access**-Pairing-QR absichtlich nicht verfügbar — öffnen Sie stattdessen die `publicOrigin` des Daemons im Telefon-Browser und melden Sie sich mit OAuth an. Das Bearer gewährt volle Daemon-API-Autorität, einschließlich Code-Ausführung. Behandeln Sie Terminal-Tokens und QR-Aufnahmen als Geheimnisse. HTTP ist unverschlüsselt; die bestehenden `--tls-cert`- und `--tls-key`-Optionen bieten HTTPS mit Ihrem eigenen Zertifikat.

## Mit einem Remote-Daemon aus Ihrer WebShell verbinden

Um einen Remote-Daemon aus der WebShell auf Ihrem eigenen Rechner zu verwenden, geben Sie den Origin des Remote-Daemons (z. B. `https://dev-box.example:4170`) und dessen Bearer-Token im Verbindungsbildschirm oder **Daemon Status** ein. Der Remote-Daemon muss den Origin Ihrer lokalen Seite erlauben. Ein Browser-Tab auf einem festen Port kann diesen Origin auflisten, z. B. `qwen serve --hostname 0.0.0.0 --allow-origin http://localhost:4170`; das WebSocket des Terminals benötigt diesen Eintrag ebenfalls. Der **Desktop-Client** ist anders: er lädt seine eigene Shell von `http://127.0.0.1:<OS-zugewiesener Port>`, daher ändert sich sein Seiten-Origin bei jedem Start und kein fester Eintrag kann ihn treffen. Melden Sie diese Origin-Klasse explizit mit `--allow-origin http://127.0.0.1:*` an, was jeden Port auf genau diesem Loopback-Host sowohl für die REST-API als auch das Terminal/Voice-WebSocket zulässt. Ziehen Sie dies `*` vor: `*` lässt jeden Browser-Origin zu und deckt nur REST ab, nicht das WebSocket-Gate. Das Token wird pro Tab und pro Daemon-Origin aufbewahrt und niemals für einen anderen Daemon wiederverwendet. Die Seitenleiste listet Workspaces von jeweils einem ausgewählten Daemon auf; das Wechseln des Daemons lädt die Seite neu und kombiniert nicht lokale und Remote-Projektlisten. Verwenden Sie das bestehende Formular **Add workspace**, um einen absoluten Pfad auf dem ausgewählten Daemon zu registrieren. Ein Link, dessen `?daemon=` einen Origin nennt, mit dem dieser Browser sich noch nicht verbunden hat, wird nicht kontaktiert, bis Sie ihn auf dem Verbindungsbildschirm bestätigen. Cross-Origin-Verbindungen bieten die browserlokale Dateibrücke nicht an, weder in der Standalone- noch in der eingebetteten WebShell. Eine HTTPS-Seite kann sich nicht mit einem HTTP-Daemon verbinden, also bedienen Sie beide über HTTPS außerhalb vertrauenswürdiger Netzwerke.

## Authentifizierung

Für alles über Loopback hinaus erfordert jede API-Anfrage ein Bearer-Token. Geben Sie ein stabiles Token für wiederverwendbare Clients an, oder starten Sie ohne eines und verwenden Sie das ephemerales Token, das der Daemon generiert und ausgibt:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --hostname 0.0.0.0 --port 4170
# → verwendet QWEN_SERVER_TOKEN; generiert ein ephemerales Token, wenn keine Token-Quelle angegeben ist
```

Clients senden dann `Authorization: Bearer <token>` bei normalen API-Anfragen — `$QWEN_SERVER_TOKEN`, wenn Sie eines exportiert haben, oder das beim Start ausgegebene Bearer, wenn der Daemon es generiert hat (dieser Pfad setzt niemals die Umgebungsvariable, also kopieren Sie den Wert aus der Startausgabe). `/health` ist **nur bei gewöhnlichen Loopback-Bindungen** ausgenommen, damit k8s/Compose-Liveness-Probes im Pod keine Anmeldeinformationen benötigen. Bei Non-Loopback-Bindungen (`--hostname 0.0.0.0` usw.) erfordert `/health` das Token wie die anderen normalen API-Routen — andernfalls kann ein Angreifer beliebige Adressen abtasten, um die Existenz des Daemons zu bestätigen. Channel-Webhook-Eingang ist in jedem Modus separat und verwendet sein konfiguriertes `x-qwen-webhook-secret` anstelle des Daemon-Bearers. Verwenden Sie `/capabilities`, um zu überprüfen, dass Ihr konfiguriertes Token Ende-zu-Ende korrekt ist:

> **Gehärtetes Loopback (`--require-auth`).** Das Standard-Loopback-Verhalten ohne Token ist für einen Einzelbenutzer-Laptop in Ordnung, aber unsicher auf gemeinsam genutzten Dev-Hosts, CI-Runnern oder Multi-Tenant-Workstations, wo jeder lokale Benutzer `curl 127.0.0.1:4170` ausführen kann. Übergeben Sie `--require-auth`, um das Bearer-Token auf jeder normalen API-Route obligatorisch zu machen — einschließlich `/health` und `/capabilities` — auch bei Bindung an `127.0.0.1`. Channel-Webhook-Eingang bleibt unabhängig authentifiziert durch `x-qwen-webhook-secret`. WebShell-Dokument- und Asset-Routen bleiben pre-auth; verwenden Sie `--no-web`, um sie zu entfernen. Der Boot schlägt fehl, wenn keine Token-Quelle aufgelöst wird, und bei Loopback bedeutet das `--token`, `QWEN_SERVER_TOKEN` oder `--open-with-auth` — letzteres installiert sein eigenes generiertes Token vor dem Boot, daher startet `--require-auth --open-with-auth`. Generation-Schlüssel bei der `--hostname`-Schreibweise: Loopback-Schreibweisen (`127.0.0.0/8`, `localhost`, `::1`, `[::1]`) generieren niemals, während jede andere Schreibweise — einschließlich eines DNS-Namens, der zufällig auf Loopback auflöst — ein ephemerales Bearer generiert, das `--require-auth` erfüllt und beim Start ausgegeben wird (nur Token, wenn der Socket Loopback gebunden hat), rotierend bei jedem Neustart, also pinnen Sie `--token` oder `QWEN_SERVER_TOKEN` für wiederverwendbare Clients. Mit dem Flag kann ein **unauthentifizierter** Client `/capabilities` nicht lesen, um zu entdecken, dass Auth erforderlich ist; die Entdeckungsoberfläche ist der 401-Response-Body selbst. Nach der Authentifizierung ist der Tag `caps.features.require_auth` eine Post-Auth-Bestätigung, dass das Deployment gehärtet ist (nützlich für Audit-/Compliance-UIs):
>
> ```bash
> qwen serve --require-auth --token "$(openssl rand -hex 32)"
> # → /health, /capabilities, /session, … alle erfordern Authorization: Bearer …
> curl http://127.0.0.1:4170/health
> # → 401
> curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4170/capabilities | jq '.features | index("require_auth")'
> # → 13   (oder welcher Index — nicht-null nach Authentifizierung bedeutet, dass der Tag vorhanden ist)
> ```

```bash
# Fügen Sie das Bearer ein, das der Daemon beim Start ausgegeben hat, oder Ihr eigenes QWEN_SERVER_TOKEN.
TOKEN='<printed bearer>'
curl -H "Authorization: Bearer $TOKEN" http://your-host:4170/capabilities
# → {"v":1,"mode":"http-bridge","features":[...],"modelServices":[],"workspaceCwd":"/path/to/your-project"}
# Falsches Token → 401
```

Der Token-Vergleich ist konstantzeitlich (SHA-256 + `crypto.timingSafeEqual`); 401-Antworten sind einheitlich über „fehlender Header", „falsches Schema" und „falsches Token", sodass ein Side-Channel nicht unterscheiden kann.

### Authentifizierte WebShell-Ausführung

Für einen authentifizierten Einzelbenutzer-Start ohne manuelle Token-Erstellung, melden Sie sich explizit an:

```bash
qwen serve --open-with-auth
```

Dieser nur-Loopback-Modus generiert ein 256-Bit-Bearer-Token, wenn weder `--token` noch `QWEN_SERVER_TOKEN` eines bereitstellt, und übergibt es dann der geöffneten WebShell als `#token=` URL-Fragment. Die Shell entfernt das Fragment und bewahrt die Anmeldeinformationen im `sessionStorage` dieses Tabs auf; Aktualisieren funktioniert, aber das Schließen des Tabs oder Neustarten des Daemons verliert die Anmeldeinformationen. In CI, SSH oder einer anderen Umgebung, in der Auto-Open nicht verfügbar ist, startet der Daemon und gibt die Fragment-URL zum manuellen Öffnen aus. Die ausgegebene URL ist geheimnistragend.

Das Flag ist standardmäßig aus, beinhaltet das Browser-Öffnen-Verhalten und erfordert die WebShell, gebaute WebShell-Assets und eine Loopback-Bindung. Bloßes `qwen serve --open` bleibt Token-los bei Loopback. Im Authenticated-Open-Modus weisen normale API-Routen andere lokale Clients ohne Bearer ab; statische WebShell-Assets und Loopback-`/health` behalten ihr bestehendes Pre-Authentifizierungs-Verhalten, außer `--require-auth` ist ebenfalls gesetzt. Verwenden Sie für mehrere Clients oder eine wieder öffennbare WebShell stattdessen ein stabiles gemeinsames Token:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --open
```

`--open-with-auth` ist ein CLI-eigener Komfort, keine weitere Daemon-Token-Quelle: es wählt `--token`, wenn diese Option definiert ist (auch wenn leer), andernfalls `QWEN_SERVER_TOKEN`, dann trimmt es den gewählten Wert und generiert nur, wenn das Ergebnis leer ist. Der Daemon persistiert den generierten Wert nicht und exportiert ihn nicht als `QWEN_SERVER_TOKEN`; die bestehende interne Authenticated-Child-Übergabe bleibt unverändert. Die WebShell speichert ihre Browser-Kopie nur im `sessionStorage` des empfangenden Tabs; dieser Modus fügt keinen Cross-Tab- oder External-Client-Anmeldeinformationen-Entdeckungsmechanismus hinzu. Das Token ist nicht unabhängig widerrufbar oder an eine Client-Identität gebunden. Besitz gewährt dieselbe Daemon-Autorität wie jedes andere Bearer-Token. Siehe das [Design für authentifizierte WebShell-Ausführung](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-08-22-serve-open-with-auth.md) und verwandte zukünftige Arbeiten in [#4514](https://github.com/QwenLM/qwen-code/issues/4514).

## HTTPS / TLS

Standardmäßig bedient der Daemon plain HTTP. Das ist in Ordnung auf `localhost`, aber ein Telefon oder Tablet, das eine LAN-IP trifft (`https://192.168.x.x:4170`), ist **kein** [sicherer Kontext](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) über `http://` — daher blockieren Browser `getUserMedia` (Voice-Eingabe), WebRTC und andere Nur-Sicherer-Kontext-APIs. Übergeben Sie `--tls-cert` + `--tls-key`, um die WebShell über HTTPS zu bedienen und sie freizuschalten:

```bash
# 1. Installieren Sie eine lokale CA und vertrauen Sie ihr (einmalig). Das mobile Gerät muss
#    dieser CA ebenfalls vertrauen — mkcert gibt aus, wo das Root-Zertifikat liegt.
mkcert -install

# 2. Generieren Sie ein Zertifikat für die LAN-IP Ihres Rechners. Fügen Sie localhost / 127.0.0.1 zu
#    den SANs hinzu: mit `--open` schreibt der Daemon die Browser-URL auf
#    127.0.0.1 um, daher würde ein nur auf die LAN-IP skaliertes Zertifikat abgelehnt mit
#    ERR_CERT_COMMON_NAME_INVALID. (mkcert benennt die Ausgabe nach allen Hosts.)
mkcert 192.168.1.100 localhost 127.0.0.1

# 3. Starten Sie den Daemon über HTTPS. Non-Loopback-Bindungen erfordern weiterhin ein Token,
#    und der Browser-Origin muss über CORS erlaubt sein.
qwen serve \
  --hostname 0.0.0.0 \
  --token "$(openssl rand -hex 32)" \
  --tls-cert "./192.168.1.100+2.pem" \
  --tls-key "./192.168.1.100+2-key.pem" \
  --allow-origin "https://192.168.1.100:4170"
# → qwen serve listening on https://0.0.0.0:4170
```

Hinweise:

- **Beide Flags oder keines** — der Boot schlägt fehl, wenn nur eines angegeben wird (ein Zertifikat ohne Schlüssel kann keinen HTTPS-Listener starten).
- **TLS ist orthogonal zur Auth** — HTTPS verschlüsselt den Transport; wenn ein Bearer-Token konfiguriert ist, blockiert es normale API-Routen außer `/health` bei einer gewöhnlichen Loopback-Bindung. Übergeben Sie `--require-auth`, um auch Loopback-`/health` zu blockieren. Channel-Webhook-Eingang verwendet immer sein eigenes gemeinsames Geheimnis. Non-Loopback-Bindungen tragen immer ein Token, mit oder ohne TLS — das übergebene oder das ephemerales, das der Daemon generiert und beim Start ausgibt.
- **Geltungsbereich ist nur TLS-Terminierung** — keine automatische Generierung, kein ACME / Let's Encrypt. Dies ist ein LAN-/Dev-Komfort; für Internet-exponierte Deployments terminieren Sie TLS an einem Reverse-Proxy (siehe das [Bedrohungsmodell](#default-deployment-threat-model) unten).
- **Channel-Worker wählen den Daemon über `https://` zurück an** — sie müssen daher auch dem bedienenden Zertifikat vertrauen. Ein selbstsigniertes Zertifikat (oder eine Fullchain, die ihr eigenes Root trägt) benötigt nichts: der Daemon injiziert es in die `NODE_EXTRA_CA_CERTS` jedes Workers. Der obige mkcert-Flow ist **CA-ausgestellt**, sodass das Leaf allein die Kette nicht verankern kann — exportieren Sie `NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem"` in der Startumgebung des Daemons vor dem Start mit `--channel`. Ein Operator-gesetzter Wert wird mit dem Daemon-Zertifikat _zusammengeführt_, nicht ersetzt. Ohne ihn bootet der Daemon grün, während jeder Channel-Worker in einer Restart-Schleife mit `UNABLE_TO_VERIFY_LEAF_SIGNATURE` läuft; das Daemon-Log benennt die Lücke beim Boot.
- **Eine IPv6-Wildcard-Bindung wird auf dem Loopback zurückgewählt, den dieser Host tatsächlich zuweist** — `--hostname ::` (oder `[::]`) bindet einen IPv6-Socket. (Ein leeres `--hostname` erreicht niemals den Listener: der Boot verweigert es als Operatorfehler vor dem Binden, daher schlägt eine Compose-Datei mit einem nicht gesetzten `HOSTNAME` laut statt still zu wildcarden.) Dieser Socket ist Dual-Stack (Node pinnt `IPV6_V6ONLY=0` darauf, daher ändert das `net.ipv6.bindv6only`-Sysctl dies nicht), und beide Loopbacks erreichen ihn normalerweise — aber ein Host ohne IPv4 hat nur `::1`, während ein Host, der `::` bindet, aber kein `::1` auf seinem Loopback trägt (zum Beispiel `net.ipv6.conf.lo.disable_ipv6=1`), nur `127.0.0.1` hat. Worker werden an `[::1]` gesendet, wenn dieser Host es zuweist, und andernfalls an `127.0.0.1`. Ein bedienendes Zertifikat für eine IPv6-Wildcard-Bindung sollte beide Loopbacks in seinen SANs tragen (`mkcert localhost 127.0.0.1 ::1` deckt es ab); die Boot-Trust-Diagnose untersucht die exakte URL, die Worker anwählen werden, und benennt die Lücke. `--hostname 0.0.0.0` ist unverändert und benötigt weiterhin `127.0.0.1`.
- **Das Rotieren von `--tls-cert` an Ort und Stelle erfordert einen Daemon-Neustart** — der Daemon bedient die Bytes, die er beim Boot gelesen hat, daher können bis zum Neustart neu gestartete Worker neuere Inhalte laden als der Daemon präsentiert, und ihre Handshakes schlagen fehl.

## Eingebauter Drittanbieter-OAuth-Login (GitHub / OIDC)

Um langlebige statische Bearer-Token in Remote-Browsern durch kurzlebige, widerrufbare `HttpOnly`-Session-Cookies (`__Host-qwen_session` über HTTPS) zu ersetzen, konfigurieren Sie eingebautes OAuth für **GitHub** und/oder jeden Standard-**OpenID Connect (OIDC)**-Identitätsanbieter, der Authorization Code + PKCE und asymmetrische JWKS-ID-Token unterstützt.

Konfigurieren Sie es entweder in Operator-eigenen Einstellungen (`~/.qwen/settings.json`, unter `serve.oauth` — Workspace-Einstellungen werden aus Sicherheit ignoriert) oder über eine eigenständige JSON-Datei, die an `--oauth-config <path>` (oder `QWEN_SERVE_OAUTH_CONFIG`) übergeben wird:

```json
{
  "enabled": true,
  "publicOrigin": "https://daemon.example.com",
  "allowBearer": true,
  "sessionTtlSeconds": 86400,
  "sessionIdleTtlSeconds": 28800,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "label": "GitHub",
      "clientId": "Ov23li...",
      "clientSecretEnv": "QWEN_SERVE_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["123456"]
    },
    {
      "id": "corp",
      "type": "oidc",
      "label": "Company SSO",
      "issuer": "https://idp.example.com",
      "clientId": "qwen-daemon",
      "clientSecretEnv": "QWEN_SERVE_OIDC_CLIENT_SECRET",
      "allowedSubjects": ["user-sub-1"],
      "allowedEmails": ["alice@example.com"]
    }
  ]
}
```

Registrieren Sie die Provider-Callback-URL als `<publicOrigin>/auth/oauth/callback/<provider-id>` (zum Beispiel `https://daemon.example.com/auth/oauth/callback/github`), exportieren Sie die Geheimnis-Umgebungsvariable und starten Sie:

```bash
export QWEN_SERVE_GITHUB_CLIENT_SECRET="..."
qwen serve --hostname 0.0.0.0 --oauth-config /etc/qwen/oauth.json
```

Sicherheitslage und Optionen:

- **Fail-closed-Autorisierungs-Allowlist** — OAuth-Authentifizierung beweist Identität, nicht Host-Berechtigung. Jeder Provider muss mindestens einen Eintrag in `allowedSubjects` (bevorzugt: unveränderliche numerische GitHub-Benutzer-ID oder OIDC-`sub`), `allowedLogins` (GitHub) oder `allowedEmails` (OIDC, strikt mit `email_verified: true`) auflisten. Der Boot schlägt fehl, wenn eine Allowlist leer ist.
- **HTTPS erforderlich für Remote-Origin** — Non-Loopback-`publicOrigin`- und OIDC-`issuer`-Werte müssen `https://` verwenden. Redirect-URIs werden immer aus `publicOrigin` aufgebaut, niemals aus weitergeleiteten Anfrage-Headern.
- **Same-Origin-`HttpOnly`-Sessions + CSRF/CSWSH-Schutz** — Browser-Sessions verwenden `HttpOnly; SameSite=Lax`-Cookies (`Secure` über HTTPS). Cookie-authentifizierte Mutationen erfordern exakten Same-Origin-`Origin` / `Sec-Fetch-Site: same-origin`, und Cookie-authentifizierte WebSocket-Upgrades erfordern einen verifizierten Same-Origin-`Origin`. Nur SHA-256-Session-Hashes werden persistiert (`0600`) unter `$RUNTIME_DIR/daemon/oauth-sessions.json`; persistierte Sessions werden ignoriert, wenn sich die `publicOrigin` oder Provider-Allowlist/Client-Konfiguration ändert.
- **Koexistenz mit Bearer-Token** — `allowBearer` ist standardmäßig `true`, damit CLI, SDK und Channel-Worker weiterhin `QWEN_SERVER_TOKEN` verwenden, während Browser sich über OAuth anmelden (mit einem einklappbaren Bearer-Fallback auf dem Anmeldebildschirm). Setzen Sie `allowBearer: false`, um die Bearer-Authentifizierung auf dem primären Listener zu deaktivieren; die WebShell-Pairing-QR/Invitation- und Austausch-Endpunkte sind in diesem Modus absichtlich nicht verfügbar, daher kann **Mobile access**-Pairing keine Gerätetoken prägen — melden Sie sich stattdessen auf dem Telefon mit OAuth an.
- **Session-Verwaltung** — öffnen Sie **Daemon Status** in der WebShell, um aktive Browser-Sessions anzuzeigen, verlorene Geräte zu widerrufen oder sich abzumelden.

## Standard-Bedrohungsmodell des Deployments

- **Nur Loopback** — `127.0.0.0/8`, `localhost` oder `::1`; keine Auth erforderlich.
- **`localhost` wird einmal aufgelöst, gepinnt und nach dem Lauschen verifiziert** — wenn seine tatsächliche Listener-Adresse außerhalb von `127.0.0.0/8` oder `::1` liegt, schließt der Token-lose Start den Listener und schlägt fehl.
- **`--hostname 0.0.0.0` erfordert ein Token** — eines wird generiert, wenn keine Token-Quelle angegeben wird; explizit leere Quellen schlagen weiterhin fail-closed fehl.
- **`LOOPBACK_BINDS` beinhaltet IPv6** — `::1` und `[::1]` zählen als Loopback für die Token-los-Regel.
- **Host-Header-Allowlist** — bei **Loopback**-Bindungen prüft der Daemon, dass `Host:` mit `localhost:port` / `127.0.0.1:port` / `[::1]:port` / `host.docker.internal:port` oder der exakten gebundenen Loopback-Adresse und -Port übereinstimmt (case-insensitive gemäß RFC 7230 §5.4), um sich gegen DNS-Rebinding zu verteidigen. Beim Lauschen auf Port 80 oder 443 werden auch die entsprechenden Port-losen Formen akzeptiert, da Browser Schema-Standard-Ports weglassen. Dies unterstützt den vollständigen IPv4-Loopback-Bereich (`127.0.0.0/8`), ohne fremde Hosts zuzulassen. **Non-Loopback-Bindungen (`--hostname 0.0.0.0`) umgehen absichtlich die Host-Allowlist** — der Operator hat die Angriffsfläche gewählt, daher ist das Bearer-Token-Gate die einzige Authentifizierungsebene für normale API-Routen; Reverse-Proxies / SNI / Client-Cert-Pinning liegen in der Verantwortung des Operators, nicht des Daemons. Wenn Sie Host-basierte Isolierung bei einer Non-Loopback-Bindung benötigen, terminieren Sie TLS + prüfen Host an einem Front-Proxy.
- **CORS verweigert jeden Browser-Origin standardmäßig** — gibt `403`-JSON zurück. Übergeben Sie **`--allow-origin <pattern>`** (wiederholbar), um bestimmte Browser-Origin zuzulassen. Jeder Wert ist entweder das Literal `*` (jeder Origin — bei einer **Loopback**-Bindung verweigert der Boot, wenn kein Bearer-Token konfiguriert ist, während eine Non-Loopback-Bindung bootet, weil die Token-Generierung eines bereitstellt; `--require-auth` bei Loopback wird für vollständige Härtung empfohlen, da `/health` bei Loopback standardmäßig pre-auth bleibt — beachten Sie, dass die statischen WebShell-Assets (`/`, `/assets/*`, `/manifest.webmanifest`, `/sw.js`, `/session/:id`, `/plugins`, `/channels`, `/channel-events`, `/live`, `/scheduled-tasks`, `/pr-watches`, `/goals`, `/artifacts` und `/settings`-Dokument-Navigationen) vor dem Bearer in jedem Modus eingehängt werden und auch unter `--require-auth` pre-auth bleiben, verwenden Sie also `--no-web`, wenn die verbleibende Browser-Oberfläche relevant ist) oder ein kanonischer URL-Origin (`<scheme>://<host>[:<port>]`, kein abschließender Schrägstrich / Pfad / Userinfo). Ein Loopback-Host darf stattdessen einen Port-Wildcard verwenden (`<scheme>://<loopback-host>:*`); er erfordert ein konfiguriertes Bearer-Token (der Boot verweigert ohne eines), stimmt exakt in Schema und Host überein (`127.0.0.1`, `localhost` und `[::1]` sind unterschiedliche Einträge) und ist die einzige Wildcard-Form neben dem REST-only `*`. Bei einer **Loopback**-Bindung ohne Token müssen HTTP(S)-Einträge einen Loopback-Host verwenden; eine Non-Loopback-Bindung trägt immer ein Token — bereitgestellt oder generiert — gerade weil remote gehostete Browser-Origin Code durch die Operator-API als Daemon-Benutzer ausführen können. Explizite Browser-Erweiterungs-Origin behalten ihren Token-losen lokalen Automatisierungspfad. Gematchte Origin erhalten ordnungsgemäße CORS-Antwort-Header (`Access-Control-Allow-Origin: <echoed>`, `Vary: Origin`, plus Standard-Methoden / Header / Max-Age und exponiertes `Retry-After`); nicht gematchte Origin erhalten weiterhin eine 403 mit demselben Envelope wie die Standardmauer. `caps.features.allow_origin` wird bedingt angekündigt, damit SDK-/Webui-Clients vorab prüfen können, ob der Daemon Cross-Origin-Treffer ehrt, bevor sie sie ausstellen. Beispiel: `qwen serve --allow-origin http://localhost:3000 --allow-origin http://localhost:5173`. Loopback-Self-Origin-Treffer (z. B. die WebShell-UI) sind unberührt — ein separater Origin-Strip-Shim behandelt sie unabhängig von `--allow-origin`. Die Same-Origin-**HTTP**-Anfragen der eingebauten Remote-WebShell funktionieren ebenfalls ohne `--allow-origin`: bei einem Non-Loopback-primären Listener ist ein `Origin` gleich dem direkten Socket-Schema plus der normalisierten `Host`-Authority Bearer-authentifiziert und wird dann vor der CORS-Mauer gestrippt, während seine bestehenden öffentlichen statischen Routen unauthentifiziert bleiben. Zwei Ausschlüsse benötigen weiterhin `--allow-origin` — weitergeleitete Header stellen niemals Same-Origin-Trust her, daher ist der `https`-Browser-Origin eines TLS-terminierenden Reverse-Proxys nicht Same-Origin (ebenso wenig ein Plain-HTTP-Intermediär, der den `Host`-Header umschreibt, wie nginx' Standard-`proxy_set_header Host $proxy_host` oder k8s Ingress; die Abhilfe dort ist `--allow-origin <origin>` für den Origin, den Ihr Browser sieht, oder ein Proxy, der `Host` wortgetreu weiterleitet — reine Port-Übersetzung benötigt nichts, da nur der weitergeleitete `Host` verglichen wird, wobei nur die Schema-Standard-`:80`/`:443` gestrippt werden), und die WebSocket-Upgrade-Routen (Terminal, Voice) behalten ein separates CSWSH-Gate, das nur Same-Port-Loopback-Origin, explizit erlaubte Origin (einschließlich Loopback-Port-Wildcards) und den eigenen Origin des Local-Control-Listeners zulässt; das `*`-Literal gilt dort nicht.
- **Chrome-Erweiterungs-Browser-Automatisierung ist getrennt vom Framing.** `qwen serve --allow-origin chrome-extension://<id>` lässt die Erweiterung die WebShell framen und sich mit dem Daemon verbinden. Console/Network/Screenshot/Click-Tools erfordern einen externen CDP-MCP-Adapter-Befehl: `QWEN_CDP_MCP_COMMAND=/path/to/cdp-mcp-adapter qwen serve --allow-origin chrome-extension://<id>`. Das Haupt-CLI-Paket bündelt keinen Browser-Automatisierungs-Adapter; Clients können `caps.features.includes('browser_automation_mcp')` prüfen, bevor sie diese Tools als verfügbar präsentieren.
- **Ein erzeugtes `qwen --acp`-Kind empfängt die effektive Umgebung seiner besitzenden Runtime.** Der Daemon friert eine Prozess-Env-Basis ein, wendet die Settings/Env-File-Überlagerung dieses Workspaces auf einen Runtime-lokalen Snapshot an und schreibt die Überlagerung niemals zurück in `process.env`; gleichnamige Schlüssel in einer anderen Runtime übergreifen nicht. `QWEN_SERVER_TOKEN` wird vor dem Spawn bereinigt, da der Agent das Daemon-Bearer nicht benötigt. Loader-beeinflussende Variablen (`NODE_OPTIONS`, `npm_config_node_options` und npm's Config-File-Weiterleitungen, `NODE_PATH`, `OPENSSL_CONF`, `NODE_REPL_EXTERNAL_MODULE`, `npm_config_node_gyp`, `npm_config_init_module`, `LD_PRELOAD`, `LD_AUDIT`, `DYLD_INSERT_LIBRARIES`, `BASH_ENV`, `ZDOTDIR`, exportierte Bash-Funktionsdefinitionen `BASH_FUNC_*`) werden ebenfalls niemals an Session-Subprozesse übergeben — der Daemon bereinigt sie aus seiner eigenen `process.env` und aus der eingefrorenen Basis-Env, mit der Session-hostende Kinder spawnen (die Basis-Env behält sie nur unter dem `DEV=true`-Harness, dessen `.ts`-Einträge den tsx-Loader weiterhin benötigen), und `.env` / `settings.json` `env`-Quellen weisen sie ab (siehe [settings](./configuration/settings.md)); dies gilt für jede Session, die der Daemon hostet. Basis-Anmeldeinformationen wie `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `QWEN_*` und `DASHSCOPE_API_KEY` werden andernfalls durchgereicht, außer die Runtime-Überlagerung ändert sie. **Dies ist absichtlich, keine Sandbox.** Der Agent läuft mit derselben UID mit Shell-Tool-Zugriff, daher ist alles in `~/.bashrc`, `~/.aws/credentials` oder `~/.npmrc` unabhängig von Prompt-Injection erreichbar. Umgebungs-Isolierung zwischen Runtimes ist keine Betriebssystem-Sicherheitsgrenze; führen Sie `qwen serve` nicht unter einer Identität aus, die Anmeldeinformationen hat, die Sie dem Agent nicht anvertrauen würden.
- **Agent-Text-Lesevorgänge sind Kind-lokal und folgen den regulären CLI-Berechtigungsregeln, nicht der Workspace-Dateisystem-Grenze.** Direktes `read_file` kann Host-Text-Pfade außerhalb jedes registrierten Workspaces erreichen: externe Pfade sind standardmäßig auf Bestätigung gesetzt, und Allow-Regeln oder Genehmigungsmodi können sie automatisch genehmigen. Genehmigte Lesevorgänge verwenden die konfigurierbaren CLI-Ausgabelimits anstatt der Workspace-Dateisystem-Returned-Output-, Full-Snapshot- und Large-Text-Scan-Caps. Dies gilt für jeden gemeinsamen Text-Lese-Consumer, daher verlieren die Pre-Reads, die von Write-, Edit-, Notebook-, Sed- und Artifact-Operationen durchgeführt werden, diese Caps zusammen mit dem Workspace-Dateisystem-Read-Audit, Symlink-Rejection und Read-Side-TOCTOU-Schutz — siehe [das Read-Design](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-local-text-reads.md) für die exakte Liste. Da eine Bestätigungs-Payload durch Lesen der Datei erstellt wird, wird ein Out-of-Workspace-Diff an **jeden** angehängten SSE-Subscriber verteilt, bevor jemand ihn genehmigt — im interaktiven CLI sieht diesen Inhalt nur die Person am Terminal. Behandeln Sie authentifizierte Daemon-Clients als denselben Sicherheitsprinzipal. HTTP-Dateisystem-Routen bleiben Workspace-scoped und das Verhalten des Agent-Discovery-Tools bleibt unverändert.
- **Genehmigte finale Writes von eingebauten Text-Tools haben eine schmale Same-Host-Route.** `write_file`, `edit`, `notebook_edit` und der simulierte Sed-Editor des Shell-Tools heften interne Provenienz erst an, nachdem die bestehende Berechtigungsrichtlinie die Ausführung erlaubt. Ihr finales ACP-Text-Write kann daher auf einen absoluten Pfad außerhalb des besitzenden Workspaces ohne zweite Bestätigung abzielen; Allow-Regeln, AUTO/AUTO_EDIT und YOLO verhalten sich wie das CLI, während Ablehnung, Plan, Hook/Guard-Verweigerung und Pre-Execution-Abbruch das finale Write nicht senden. Abbruch nach dem Eintritt eines Tools in eine nicht-abbrechbare Dateisystem-Operation behält das bestehende Verhalten dieses Tools. Workspace-Ziele verwenden weiterhin WFS. Externe Ziele verwenden einen Daemon-Host-Writer mit demselben Trust-Snapshot, 5-MiB-codiertem Limit, Leaf-Symlink-Rejection, Canonical-Path-Lock, Atomic-Rename, Mode-Erhaltung, `0600`-New-File-Modus standardmäßig (konfigurierbar — siehe [New-file mode for agent text writes](./qwen-serve-config.md#new-file-mode-for-agent-text-writes)), Generation-Guard und Dateisystem-Audit. HTTP-Writes, generische oder nicht markierte ACP-Writes, injizierte Bridge/Workspace-Registry/Factory-Integrationen und beliebige Shell-Weiterleitungen erhalten diese Ausnahme nicht. Siehe [das External-Write-Design](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-external-tool-text-writes.md).
- **Pro-Subscriber-begrenzte SSE-Warteschlangen** — ein langsamer Client, der seine Warteschlange überläuft, erhält einen `client_evicted`-Terminal-Frame und wird geschlossen; ein steckender Consumer kann den Daemon nicht festhalten.
- **Pro-Session-Prompt-Admission-Cap** — standardmäßig 5 akzeptierte, aber nicht abgerechnete Prompts pro Session. Ein fehlerhafter Client kann keine unbegrenzten Prompt-Promises oder temporäre SSE-Waits für eine Session in die Warteschlange stellen.
- **Graceful Shutdown** — SIGINT/SIGTERM drainen die Agent-Kinder vor dem Schließen des Listeners (10s-Frist pro Kind).

> ⚠️ **Permission-Votes sind Session-scoped — plus ein stehender Shared-Bearer-Vorbehalt.** Bevorzugen Sie `POST /session/:id/permission/:requestId`: es leitet an die Runtime, die die genannte Live-Session besitzt, und fällt niemals auf die primäre Bridge zurück — neue Multi-Workspace-Integrationen sollten immer diese Route verwenden (Pre-Flight `caps.features.session_permission_vote`). Die legacy prozess-globale `POST /permission/:requestId` bleibt für ältere Single-Workspace-Clients: sie ist primär-gebunden und gibt `404` für eine Session, die einer anderen registrierten Runtime gehört — derselbe Body wie eine verlorene Vote unter der Standard-`first-responder`-Richtlinie — daher bedeutet eine `404` dort nicht für sich allein, dass die Anfrage bereits beantwortet wurde. Routen-Tabelle: [Daemon-REST-API-Referenz](../developers/daemon-rest-api-reference.md#permissions). Stehender Vorbehalt: jeder Client, der das Bearer-Token hält, ist derselbe Sicherheitsprinzipal — führen Sie `qwen serve` nicht hinter einem Bearer aus, das mit nicht vertrauenswürdigen Parteien geteilt wird.
>
> ⚠️ **Bekannte Grenze — `POST /session/:id/prompt`-Body auf 10 MB begrenzt.** Multimodale Prompts mit Bildern / PDFs / Audio, die 10 MB überschreiten, schlagen beim Body-Parse fehl, bevor die Routen-Logik läuft (kein Streaming, kein Mid-Upload-Abort). Workaround: verkleinern Sie den Inhalt clientseitig, oder übergeben Sie eine Pfad-Referenz und lassen Sie den Agent die Datei über `readTextFile` lesen.
>
> **Phantom-SSE-Verbindungen hinter NAT — standardmäßig begrenzt.** Ein Client,
> der OHNE TCP RST verschwindet (z. B. eine NAT-Box, die stille idle
> Flows verwirft) oder einfach aufhört zu lesen, hält seinen Socket auf Kernel-Ebene
> "alive". Drei standardmäßig aktive Ebenen begrenzen den Schaden:
>
> 1. **Writer-Stall-Reaper** — auf dem REST-Session-Event-Stream
>    (`GET /session/:id/events`) versucht das 15s-Heartbeat weiterhin
>    Writes; sobald der Kernel-Send-Buffer voll ist, stallt der Write auf
>    `drain`, und ein Stream, der länger als das Budget stallt (Standard 60s,
>    [`--writer-idle-timeout-ms <n>`](./qwen-serve-config.md#deadlines-and-writer-idle-timeout)
>    zum Überschreiben), erhält einen terminalen `client_evicted`-Frame mit
>    `reason: 'writer_idle_timeout'` und wird zwangsgeschlossen (RST, damit
>    der Listener-Slot freigegeben wird, auch gegen einen Zero-Window-Peer). Gesunde
>    Idle-Streams, deren Heartbeats weiterhin flushen, werden niemals evicted,
>    bei jedem Budget.
> 2. **TCP-Keepalive** — jeder akzeptierte Socket auf dem Primary-,
>    Local-Control- und Remote-Access-Listener aktiviert Keepalive mit einer
>    30s-Idle-Verzögerung, sodass der Kernel Half-Open-Verbindungen ernten kann, deren
>    Peer verschwunden ist, während der Socket idle sitzt.
> 3. **SSE-Admission-Cap** — `--max-sse-connections` (Standard 80% des
>    Listener-Caps) weist Überlauf-Streams mit `503` + `Retry-After`
>    ab, BEVOR sie jeden `server.maxConnections`-Slot belegen können, sodass
>    `/health` und die WebShell auch unter Sättigung erreichbar bleiben.
>    Das Cap deckt jede langlebige Stream-Oberfläche: den REST-Session-
>    Event-Stream, Agent-Session-Events, Session/Workspace-Generation,
>    Artifact-Library- und Side-Question-Streams, den Hosted-Harness-
>    Event-Handler und die ACP-SSE/WebSocket-Transporte. Jeder Pairing-
>    Listener (Local-Control / Remote-Access) wird zusätzlich auf
>    80% seines eigenen 64-Socket-Budgets geklemmt (51 Streams), sodass eine LAN-Flotte
>    auch nicht die Pairing-Oberfläche herunterfahren kann.
>
> Geltungsbereich: der Writer-Stall-Reaper (Ebene 1) deckt nur den REST-Session-Event-
> Stream ab; die anderen Oberflächen enden mit ihren eigenen Lifecycles (der
> Generator schließt ab, ACP-Idle-TTL erntet, Heartbeats halten am Flushen) und
> sind meanwhile durch das gemeinsame Cap begrenzt. Ein Peer, der aufhört zu lesen,
> stallt Writes auf diesen Oberflächen ohne Reaper, um den Slot zurückzufordern: der
> Stream hält seinen Anteil am Cap, bis sein Lifecycle endet oder Shutdown
> ihn zwangsschließt, sodass eine gestallte Nicht-REST-Flotte Headroom verbrauchen kann, den
> der Reaper auf REST zurückfordern würde; das gemeinsame Cap begrenzt, wie viele solche Slots
> gleichzeitig existieren können. Belegung wird zweimal berichtet:
> `restSseActive` bleibt nur der REST-Event-Oberfläche, während
> `runtime.transport.streamOccupancy` (gesamt, nach Oberfläche, nach Listener)
> und Deep-Health-`connectedClients` jede Oberfläche gegen dasselbe
> Cap abdecken (`limits.maxSseConnections`,
> `limits.maxSseConnectionsPerListener`, `connectedClientsMax`). Das
> Pro-Session-EventBus-Subscriber-Cap (64) und das Pro-Mount-ACP-
> Connection-Cap bleiben als zusätzliche Protokoll-Ebene-Grenzen.
>
> Operator in Netzwerken, die RSTs verschlucken, können das Reaper-Budget
> straffen (z. B. `30000`); der Capability-Tag `writer_idle_timeout` wird angekündigt,
> wenn ein expliziter Flag-Wert gesetzt ist.