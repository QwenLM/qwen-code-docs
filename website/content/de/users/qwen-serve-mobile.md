# Qwen Code auf einem Smartphone oder Tablet verwenden


Starte Qwen Code auf deinem Computer und arbeite auf deinem Smartphone weiter. Sende Aufgaben, prüfe den Fortschritt und genehmige Änderungen im Browser. Dein Computer führt die Tools aus und verwaltet die Projektdateien.

## Bevor du beginnst

1. Verbinde beide Geräte mit demselben vertrauenswürdigen privaten WLAN-Netzwerk.
2. [Richte Qwen Code](./quickstart.md) auf dem Computer ein. Führe `qwen` in deinem Projekt aus, prüfe ob ein Modell antwortet, und beende die interaktive Session. Das Pairing konfiguriert kein Modell.
3. Wähle **eine** der folgenden Optionen. Wenn dein Smartphone die WebShell bereits ohne Warnung über HTTPS öffnet, [füge es deinem Home-Bildschirm hinzu](#qwen-code-zum-home-bildschirm-hinzufügen).

| Im WLAN          | [HTTP ausprobieren](#http-ausprobieren) | [HTTPS einrichten](#https-einrichten) |
| ---------------- | --------------------------------------- | ------------------------------------- |
| QR-Pairing       | Ja                                      | Ja                                    |
| Verschlüsselung  | Nein                                    | Ja                                    |
| Mikrofon         | Blockiert                               | Mit Berechtigung                      |
| Service Worker   | Blockiert                               | Unterstützt                           |
| Zertifikat       | Keines                                  | Vom Smartphone vertraut               |

> Halte den QR-Code und den Pairing-Link geheim. Jeder, der sie besitzt, kann Befehle auf deinem Computer ausführen. Teile keine Screenshots oder Logs, die sie enthalten. Leite den Port nicht ins Internet weiter.

## HTTP ausprobieren

HTTP sendet das Token und deine Daten ohne Verschlüsselung. Für einen kurzen Test in einem vertrauenswürdigen Netzwerk, führe dies im Projektverzeichnis aus:

```sh
qwen serve --local-control
```

Wenn du aufgefordert wirst, ein Netzwerk auszuwählen, führe `qwen serve --local-control --local-control-address 192.168.1.42` mit der WLAN-IPv4-Adresse deines Computers aus. Füge nicht `--hostname 0.0.0.0` hinzu. Local Control öffnet seinen eigenen Listener.

[Verbindung scannen und prüfen](#verbindung-scannen-und-prufen). Für die regelmäßige Nutzung, wechsle zu HTTPS.

## HTTPS einrichten

Du kannst hier beginnen, ohne vorher HTTP auszuführen. Die WebShell enthält eine Progressive Web App (PWA). Du brauchst keinen separaten Server.

### Ein Zertifikat auf dem Computer erstellen

Finde deine WLAN-IPv4-Adresse in den Netzwerkdetails unter macOS, mit `ipconfig` unter Windows oder mit `ip -4 addr` unter Linux. Vermeide VPN-Adressen. Reserviere die Adresse wenn möglich in deinem Router.

[Installiere mkcert](https://github.com/FiloSottile/mkcert#installation). Unter macOS mit Homebrew, führe `brew install mkcert` aus. Öffne ein Terminal in deinem Projekt. Setze `LAN_IP` auf deine Adresse mit **einem** dieser Befehle:

- Bash oder Zsh: `LAN_IP=192.168.1.42`
- PowerShell: `$LAN_IP = '192.168.1.42'`

Verwende dasselbe Terminal für den Rest der Einrichtung. Bewahre die Schlüssel außerhalb deines Projekts auf.

```sh
mkdir "$HOME/qwen-mobile"
mkcert -install
mkcert -cert-file "$HOME/qwen-mobile/serve.pem" -key-file "$HOME/qwen-mobile/serve-key.pem" localhost 127.0.0.1 "$LAN_IP"
mkcert -CAROOT
```

`mkcert -install` fordert Vertrauen für eine lokale Certificate Authority (CA) auf dem Computer an. Dies erfordert möglicherweise eine Administratorgenehmigung. Der letzte Befehl gibt das CA-Verzeichnis aus.

### Das Zertifikat auf dem Smartphone vertrauen

Das Smartphone braucht seine eigene Vertrauenseinstellung. Eine vertrauenswürdige CA kann auch Zertifikate für andere Websites ausstellen. Installiere nur eine CA, die du selbst kontrollierst. Übertrage **nur `rootCA.pem`** aus dem CA-Verzeichnis über einen vertrauenswürdigen Kanal wie ein USB-Kabel oder AirDrop. Teile niemals `rootCA-key.pem` oder `serve-key.pem`.

- **iPhone oder iPad:** Öffne das Zertifikat und erlaube den Profil-Download. Gehe zu **Einstellungen → Allgemein → VPN & Geräteverwaltung**, wähle das heruntergeladene Profil und installiere es. Gehe dann zu **Einstellungen → Allgemein → Info → Zertifikatvertrauenseinstellungen**. Aktiviere volles Vertrauen für dieses Stammzertifikat.
- **Android:** Suche in den Einstellungen nach **Zertifikat installieren**. Wähle **CA-Zertifikat**, bestätige deine Identität und wähle die Datei aus. Wenn der Dateiauswahldialog `.pem`-Dateien ausblendet, benenne eine Kopie in `rootCA.crt` um. Die Menünamen variieren je nach Gerät.

Wenn deine Organisation die CA-Installation blockiert, bitte deinen Administrator um einen vertrauenswürdigen HTTPS-Endpunkt. Umgehe keine Zertifikatwarnungen.

### HTTPS starten

Wenn du den HTTP-Test ausgeführt hast, warte bis die Aufgaben abgeschlossen sind und drücke `Strg+C` in diesem Test-Terminal. Führe im Terminal, in dem du `LAN_IP` gesetzt hast, folgendes aus:

```sh
qwen serve --local-control --local-control-address "$LAN_IP" --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem"
```

## Verbindung scannen und prüfen

1. Halte das Terminal offen. Scanne den aktuellen **Local Control** QR-Code mit der Smartphone-Kamera. Öffne den Link in Safari oder Chrome. Verwende die angezeigte Adresse und den Port, nicht `localhost` (das Smartphone selbst).
2. **Für HTTPS**, prüfe ob die Adresse mit `https://` beginnt und der Browser keine Zertifikatwarnung anzeigt.
3. **Verbindung prüfen:** Überprüfe das ausgewählte Projekt im Nachrichtenfeld.
4. **Modell prüfen:** Sende **Antworte mit OK. Verwende keine Tools.** Suche die Antwort unter deiner Nachricht.

![Testmodell antwortet mit OK in einem simulierten Smartphone-Viewport](../assets/qwen-serve-mobile/phone.png)

## Qwen Code zum Home-Bildschirm hinzufügen

Verwende die vertrauenswürdige HTTPS-Seite. Wenn du HTTP ausprobiert hast, [richte zuerst HTTPS ein](#https-einrichten).

- **iPhone oder iPad:** Tippe in Safari auf **Teilen → Zum Home-Bildschirm**. Falls angezeigt, aktiviere **Als Web-App öffnen**. Tippe auf **Hinzufügen**.
- **Android:** Tippe in Chrome auf **⋮ → Zum Startbildschirm hinzufügen → Installieren** oder **App installieren**, je nach Version.

Öffne **Qwen Code** vom Home-Bildschirm. Die App startet bei `/`, nicht beim Pairing-Link. Wenn nach einem Local-Control-Token gefragt wird, gib den Wert nach `#token=` im aktuellen Terminal-Link ein. Gib nicht deinen Modell-API-Key ein.

**App prüfen:** Öffne eine Session aus der Seitenleiste. Wenn du die Testnachricht gesendet hast, suche die Antwort. Sende andernfalls jetzt eine Nachricht und prüfe ob du eine Antwort erhältst.

## Weiterarbeiten und trennen

Wähle eine Session oder wähle **Neue Session** und prüfe den Workspace. Erweitere die Tool-Zusammenfassung um zu sehen was ausgeführt wurde. Wenn um Genehmigung gebeten wird, prüfe zuerst den Befehl und die Zieldateien. Ein anderer verbundener Client kann zuerst antworten.

![Erweiterter WriteFile-Eintrag in einem simulierten Smartphone-Viewport mit einem lokalen Testmodell](../assets/qwen-serve-mobile/task.png)

Um den Zugriff zu widerrufen ohne den Daemon zu stoppen, öffne die lokale WebShell des Computers. Gehe zu **Einstellungen → Daemon → Local Control → Smartphone-Zugriff trennen**. Prüfe ob die Karte **Aus** anzeigt.

![Local-Control-Karte in der Desktop-WebShell mit Zugriff aus](../assets/qwen-serve-mobile/control.png)

Dies trennt alle Clients, die diesen Listener verwenden. Das Löschen des Icons widerruft den Zugriff nicht. Wenn du die CA stilllegst, entferne auch ihr Profil oder Zertifikat vom Smartphone.

## Über die installierte App

Jeder unterstützte Browser kann die WebShell installieren, auch auf einem Desktop: verwende die **App installieren**- oder **Zum Home-Bildschirm hinzufügen**-Aktion des Browsers. Die installierte App öffnet denselben Server in einem eigenständigen Fenster mit dem Namen und Icon von Qwen Code. Die Verfügbarkeit hängt vom Browser und Gerät ab.

Verwende eine vertrauenswürdige HTTPS-Verbindung für ein Smartphone oder anderes Remote-Gerät; HTTP auf `localhost` oder einer Loopback-Adresse wird für die lokale Entwicklung unterstützt. Plain HTTP auf einer LAN-IP aktiviert den Service Worker nicht, und die Installation umgeht keine Zertifikats- oder Authentifizierungsprüfungen.

Die Installation startet immer beim Server-Root. Ein Token, Session-Link oder Workspace in der aktuellen Adresse wird niemals in die Start-URL der App aufgenommen. Möglicherweise musst du das Token in der installierten App erneut eingeben: sie verwendet den bestehenden WebShell-Authentifizierungsfluss und fügt keinen persistenten Anmeldedatenspeicher hinzu.

Der Server muss laufend und erreichbar bleiben. Der Service Worker cachet nur Content-gehashte Build-Assets; API-Anfragen, Event-Streams und authentifizierte Anfragen gehen immer ans Netzwerk. Keine Konversationen, Dateien, API-Antworten oder Anmeldedaten werden in seinem Cache gespeichert. Sobald der Worker eine Seite kontrolliert, zeigt das Öffnen des Roots oder eines Session-Links bei Verbindungsfehler eine Retry-Seite an. Die App bietet keine Offline-Arbeit, Web-Push oder Benachrichtigungen während sie geschlossen ist. Ein neuer Worker ersetzt den alten für offene Tabs ohne ein Neuladen der Seite zu erzwingen.

Die Installationsmetadaten verwenden die eingebaute Qwen-Code-Identität; das benutzerdefinierte Branding zur Laufzeit gilt weiterhin innerhalb der WebShell. Eingebettete Bibliotheksnutzer registrieren den Worker nicht. Um die Installation zu entfernen, verwende die App-Verwaltung deines Browsers oder Betriebssystems; um den Service Worker und gespeicherten Website-Daten zu entfernen, verwende die Website-Einstellungen des Browsers.

## Fehlerbehebung

- **Was passiert wenn ich mein Smartphone sperre?** Das Sperren des Smartphones oder das Schließen der Seite stoppt den Daemon nicht. Aufgaben können weiterlaufen solange der Computer wach bleibt. Öffne die Session erneut um ausstehende Genehmigungen zu prüfen.
- **Kann ich den Computer ausschalten?** Nein. Die App cachet statische Assets, kann aber keine Aufgaben offline ausführen. Für den Start nach einem Neustart, siehe [lokale Startvorlagen](./qwen-serve-deploy-local.md). Sie aktivieren standardmäßig keinen Smartphone-Zugriff. Schütze Logs die Pairing-Links enthalten.
- **Kann ich zu Mobilfunkdaten wechseln?** Nicht mit diesem Setup allein. Dein Smartphone braucht eine Netzwerkroute zum Computer.
- **Der QR-Link läuft ab:** Prüfe den aktuellen Port, den Ruhezustand des Computers, Firewall-Regeln und die Gast-WLAN-Isolation. Deaktiviere nicht die Firewall.
- **Die Zertifikatwarnung erscheint erneut:** Prüfe das Smartphone-Vertrauen. Wenn sich die IP geändert hat, setze `LAN_IP` erneut, wiederhole den `mkcert -cert-file`-Befehl, starte HTTPS neu, scanne erneut und ersetze das alte Icon.
- **Keine Installationsaktion:** Öffne die vertrauenswürdige HTTPS-Seite im vollständigen Browser, nicht in einer Scanner-Vorschau. Der Browser entscheidet ob er die Installation anbietet. Eine Verknüpfung allein beweist nicht dass der Service Worker aktiv ist.
- **Die App fragt nach einem Token nach dem Neustart:** Verwende den neuesten Pairing-Link. Wenn sich die Adresse geändert hat, installiere von der neuen Adresse neu.
- **Chat funktioniert aber Sprache nicht:** Prüfe HTTPS und die Mikrofonberechtigung. Für einen anderen Listener oder Proxy, prüfe die [Browser-Origin-Anforderungen](./qwen-serve-security.md#bind-to-a-network-interface).