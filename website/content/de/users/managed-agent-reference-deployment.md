# Referenz-Deployment für Managed Agents


Dieser Leitfaden richtet sich an Operatoren, die die experimentelle eigenständige Managed-Agent-Referenzdistribution auf einem vertrauenswürdigen Linux-Host installieren, betreiben und aktualisieren. Er umfasst den Betrieb der Komponenten als systemd-Services. Die initiale Abnahme deckt eine Java-Control-Plane-Instanz mit ihrem eingebetteten Runtime-Broker, eine MySQL-Datenbank und ein kompatibles Qwen Hosted Harness ab. Das Kompatibilitätsmanifest jedes Releases definiert seinen Abnahmeumfang.

## Tier auswählen

Tier 2 fügt der Tier-1-Deployment Workspace-Tools hinzu. Tier 3 verweist auf das separate Kubernetes-Helm-Deployment.

| Tier                         | Was läuft                                                                                | Was es hinzufügt                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Text-only Hosted Sessions | Die Java-Control-Plane, ein Hosted Harness und MySQL auf einem vertrauenswürdigen Linux-Host | —                                                                                                                                                 |
| 2. Local-process tools       | Hosted Tools im Workspace, wie Dateizugriff und, wenn aktiviert, eine Foreground Shell | Der eingebettete Runtime-Broker, Runtime-Worker auf demselben Host, der Runtime-Credential-Key, ein Runtime-Zustandsverzeichnis und ein registrierter Workspace |
| 3. Kubernetes                | Die API und zwei Harness-Instanzen im Anwendungs-Pod, mit MySQL im Cluster               | Container-Images aus dem Quellcode gebaut, installiert mit einem Helm-Chart, außerhalb des Abnahmeumfangs dieser Distribution                       |

Jedes Tier plant Sessions über den Hosted-Harness-Work-Poll: jedes Harness pollt die Control-Plane mit seiner eigenen `QWEN_HOSTED_HARNESS_INSTANCE_ID` und `QWEN_MANAGED_HARNESS_WORK_URL`, sodass der Betrieb mehrerer Harness-Instanzen keine Control-Plane-Endpunktliste erfordert.

Beginnen Sie bei Tier 1, auch wenn Tools das Ziel sind. Eine Session, die einen No-Tool-Turn abschließt, beweist die Control-Plane, das Harness, das Modell und die Datenbank zusammen, und Tier 2 aktiviert dann Tools auf demselben Deployment.

## Tier 1: Text-only Hosted Sessions

Eine Control-Plane, ein Harness und MySQL auf einem Host. Die Schritte laufen in Reihenfolge: Archiv überprüfen, Credentials generieren, Harness starten, Konfiguration prüfen, Control-Plane starten und eine erste Session abschließen.

### Überprüfen und entpacken

Laden Sie das Archiv, das abgetrennte Manifest und `SHA256SUMS.txt` aus demselben GitHub-Prerelease herunter. Überprüfen Sie diese vor dem Entpacken:

```bash
sha256sum --check SHA256SUMS.txt
tar -xzf qwen-managed-agent-reference-<version>.tar.gz
cd qwen-managed-agent-reference-<version>
sha256sum --check SHA256SUMS
```

Prüfen Sie `manifest.json`. Stellen Sie sicher, dass `source.revision` der überprüften Revision entspricht, `compatibility.qwenCodeVersion` mit der CLI/Harness-Installation übereinstimmt und `compatibility.databaseSchema.latestMigrationVersion` für die Zieldatenbank akzeptabel ist. Das Release ist ungültig, wenn eine Checksummen- oder Kompatibilitätsprüfung fehlschlägt.

### Voraussetzungen

- Linux auf dem vertrauenswürdigen Anwendungs-Host.
- JDK 21 oder höher.
- Node.js passend zu `compatibility.node` und Qwen Code passend zu `compatibility.qwenCodeVersion`.
- MySQL 8 mit einer leeren Datenbank oder einer Datenbank, die zuvor von einer älteren kompatiblen Referenzdistribution verwaltet wurde.
- Ein Modell-Endpunkt für das Harness, wie ein OpenAI-kompatibler mit seiner Modell-ID und seinem API-Key.
- Ein privates, persistentes Workspace-Verzeichnis und für Tier 2 ein Runtime-Zustandsverzeichnis.
- Stabile Datenbank-Zugangsdaten und Harness-Token, und für Tier 2 der Runtime-Credential-Key-Ring, außerhalb des Archivs gespeichert.

Das Java-Archiv enthält nicht die npm-CLI. Installieren oder bauen Sie die exakte kompatible Qwen-Code-Revision separat: das Harness führt sie als `qwen serve` aus, und Tier 2s Runtime-Worker führen ihre `dist/cli.js` aus.

### Bootstrap-Credentials

`bin/qwen-managed-agent-bootstrap` generiert das gemeinsame Harness-Token und Capability-Digest, den Session-Store-Binding-Key, das Broker-Token, den Runtime-Credential-Key und das Datenbank-Passwort. Es schreibt `config/harness.env`, `config/server.env`, `config/application.yml` und `config/mysql-setup.sql` mit Modus 0600, verweigert das Überschreiben bestehender Dateien außer wenn `--force` angegeben wird, und gibt nur Pfade aus:

```bash
bin/qwen-managed-agent-bootstrap
```

Das Token und Digest sowie die Broker-URL und das Token für den Tool-Pfad werden nur in `harness.env` geschrieben: `server.env` benennt diese Datei über `QWEN_MANAGED_AGENT_HARNESS_CREDENTIALS_FILE`, und die Control-Plane liest sie daraus. Sie verweigert den Start, wenn die Datei zusammen mit `QWEN_MANAGED_AGENT_HARNESS_TOKEN` oder `QWEN_MANAGED_AGENT_CAPABILITY_DIGEST` gesetzt ist, oder wenn das Broker-Token der Datei zusammen mit `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` gesetzt ist, sodass eine Rotation eine Datei ändert. Die generierten `harness.env` und `server.env` sind shell-sourcebar und auch gültige systemd-`EnvironmentFile`s.

`server.env` benennt `/srv/qwen-workspace` als Workspace-Verzeichnis in `QWEN_MANAGED_AGENT_WORKSPACE_CWD`; erstellen Sie es, oder zeigen Sie die Variable auf ein bestehendes Verzeichnis. Der Session Store leitet seine Workspace-ID von diesem Verzeichnis ab, also behalten Sie es, sobald Sessions existieren.

`mysql-setup.sql` erstellt die `qwen_managed_agent`-Datenbank und den `qwen`-Account, den `server.env` benennt, sowohl für `localhost` als auch `127.0.0.1`, mit dem `performance_schema`-Grant, das Flyway benötigt. Führen Sie es einmal als MySQL-Administrator aus, zum Beispiel `mysql -u root < config/mysql-setup.sql`, und löschen Sie es dann; `server.env` behält das Passwort. Es stoppt beim ersten fehlgeschlagenen Statement, sodass es niemals eine bestehende Datenbank oder einen bestehenden Account ändert. Eine MySQL in einem Container sieht die Gateway-Adresse statt `127.0.0.1`; erstellen Sie den Account für diesen Host stattdessen.

Für das systemd-Layout führen Sie es als root mit `--directory /etc/qwen-managed-agent --service-user qwen-managed-agent` aus. Der Account besitzt dann `harness.env` und `application.yml`, `server.env` ist `0640 root:qwen-managed-agent`, ein neues Verzeichnis ist `0750 root:qwen-managed-agent`, und `mysql-setup.sql` bleibt roots. Der Bootstrap verweigert einen Account, der nicht existiert, oder ein Verzeichnis, das der Account nicht betreten kann. `server.env` zeichnet auch `QWEN_MANAGED_AGENT_SERVICE_USER` auf, sodass die Preflight-Checks den Dateizugriff als dieser Account prüfen, auch wenn es als root läuft.

### Hosted Harness starten

Starten Sie das Harness mit `config/harness.env`, das sein Token, Capability-Digest, Instanz-Identität, Work-Poll-URL und Broker-Paar enthält, und mit dem Modell, das es aufruft. Qwen Code liest einen OpenAI-kompatiblen Provider aus `OPENAI_API_KEY`, `OPENAI_BASE_URL` und `OPENAI_MODEL`; der [Authentifizierungsleitfaden](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md) behandelt die anderen.

```bash
set -a; . config/harness.env; set +a
export OPENAI_API_KEY='<model-api-key>'
export OPENAI_BASE_URL='https://<openai-compatible-endpoint>/v1'
export OPENAI_MODEL='<model-id>'
qwen serve --profile hosted-harness --no-web
```

Im systemd-Layout schreiben Sie die drei Modell-Variablen stattdessen als einfache `KEY=value`-Zeilen in `harness.env`.

Im Pull-Modus (`QWEN_MANAGED_HARNESS_WORK_URL` gesetzt) bindet das Hosted Harness keinen HTTP-Listener und lehnt `--port`, `-p`, `--hostname`, `--tls-cert` und `--tls-key` ab. Es schreibt seinen Liveness- und Readiness-Status in `$QWEN_RUNTIME_DIR/hosted-harness-health.json` (oder `QWEN_HOSTED_HARNESS_HEALTH_FILE`) und drainet gehaltene Sessions bei `SIGTERM` geordnet.

Setzen Sie `QWEN_HOSTED_HARNESS_MESSAGE_BODY_CACHE_MIB` auf dem Hosted-Harness-Prozess, um das Speicherbudget für das Caching verifizierter Nachrichten-Bodys zu ändern. Das Budget wird über Sessions in diesem Prozess geteilt und umfasst den Accounting-Overhead jedes Cache-Eintrags. Das Harness liest es beim Start als positive ganze Zahl in MiB. Der Standard ist `256`, auch wenn der Wert leer, ungültig oder zu groß ist, um exakt in Bytes dargestellt zu werden.

Ohne die Bootstrap-Dateien wählen Sie ein Token und einen Capability-Digest, übergeben dieselben Werte an Harness und Java-Control-Plane und richten den Harness-Work-Poll auf die Control-Plane:

```bash
export QWEN_MANAGED_AGENT_HARNESS_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_CAPABILITY_DIGEST='sha256:<64-hex-digest>'

QWEN_SERVER_TOKEN="$QWEN_MANAGED_AGENT_HARNESS_TOKEN" \
QWEN_HOSTED_HARNESS_CAPABILITY_DIGEST="$QWEN_MANAGED_AGENT_CAPABILITY_DIGEST" \
QWEN_HOSTED_HARNESS_INSTANCE_ID='harness' \
QWEN_MANAGED_HARNESS_WORK_URL='http://127.0.0.1:8080' \
qwen serve --profile hosted-harness --no-web
```

### Preflight-Check

Laden Sie in einem zweiten Terminal `config/server.env`, oder exportieren Sie ohne die Bootstrap-Dateien die unter der Control-Plane unten aufgeführten Variablen. Führen Sie bei laufendem Harness den mitgelieferten Launcher mit `--check` vor dem ersten Start und nach der Installation jedes neuen Artefakts aus. Er liest die Konfiguration so wie der Server, also führen Sie ihn vom Distributions-Root aus, dem Arbeitsverzeichnis des Servers: die Datei, die `SPRING_CONFIG_ADDITIONAL_LOCATION` benennt, `application.yml` und `config/application.yml` im Arbeitsverzeichnis, die Dateien, die sie importieren, und ihre Profil-Varianten, und die Umgebung. Wo systemd den Server ausführt, führen Sie ihn stattdessen wie in `systemd/README.md` gezeigt aus, innerhalb der Sandbox der Unit, die `/home`, `/root`, `/run/user` und das `/tmp` und `/var/tmp` des Hosts vor dem Server verbirgt. Der Check startet keinen Listener und gibt eine Zeile pro Eingabe aus, mit einer `config`-Zeile für jede gelesene Datei, oder einer einzelnen, warum der Server damit nicht starten würde:

```bash
set -a; . config/server.env; set +a
bin/qwen-managed-agent-server --check
```

Er deckt ab: das JDK, den Service-Account, jede Konfigurationsdatei und ihre Berechtigungen, oder warum der Server damit nicht starten würde (eine benannte Datei, die nicht existiert, eine Datei, die der Service-Account nicht lesen kann, ein YAML-Fehler mit seiner Zeile und seiner Datei, außer ein Import in einer anderen Datei hat sie benannt), eine Datei oder ein Verzeichnis, das der Check nicht lesen oder durchsuchen kann, wo der Service-Account es kann, was dann sagt, ihn als dieser Account oder als root auszuführen, den Credential-Key-Ring, die Startup-Property-Validierung, die Auth/Bind-Kombination, das Harness, die Workspace-Dateien und Shell-Cross-Settings (einschließlich der Mount-, Creation-Root- oder SSH-Node-Anforderung), Broker-Credentials und -Verzeichnisse, das Workspace-`cwd`, freie Ports, Runtime-Worker, die ein früherer Lauf am Leben gelassen hat, und MySQL-Konnektivität, das `performance_schema`-Grant und die Flyway-Version gegen `manifest.json`. Eine Konfigurationsdatei, die ein Secret enthält und die group oder others lesen können, ist ein `WARN`. `WARN` und `SKIP` schlagen nicht fehl; jedes `FAIL` beendet mit 1.

Die `harness`-Zeile prüft die Harness-Credentials-Datei, das Token, den Capability-Digest, und dass der Session Store mit einem Binding-Key für Pull-Mode-Harnesses aktiviert ist; die Control-Plane wählt das Harness während des Preflights nicht an und verifiziert den Vertrag und die Fähigkeiten jedes Harness, wenn es sich beim Work-Poll verbindet. Der `server-port`-Check bindet die konfigurierte Server-Adresse so wie der Server; der Broker fügt keinen Listener oder Port hinzu. Ein Port, den der gestoppte Server in `TIME_WAIT` belassen hat, zählt als frei, und die `workers`-Zeile warnt vor Workern, die noch im Runtime-Zustandsverzeichnis laufen, also stoppen Sie den Service zuerst. Während er läuft, fügen Sie `--online` hinzu: die `server-port`-Zeile prüft dann diesen Listener, und die `workers`-Zeile meldet nur Worker, die ein gestoppter Server zurückgelassen hat, oder wird für einen durable Broker übersprungen, der sie adoptiert. Der Befehl verifiziert nicht die native Workspace-Storage-Registrierung.

Vor dem ersten Start ist die Datenbank leer: die `database`-Zeile meldet ihr Schema als noch nicht migriert, und die `capacity`-Zeile warnt, dass ihre Tabellen nicht existieren. Der erste Start erstellt sie, und beide Zeilen bestehen dann.

Die `database`-Zeile warnt, wenn die Flyway-Version der Datenbank älter ist als `manifest.json` benennt: das ist eine aktualisierte Datenbank vor dem ersten Start des neuen Releases, das sie migriert. Sie schlägt fehl, wenn die Datenbank neuer ist. Bei der Version, die `manifest.json` benennt, validiert sie das Schema so wie der Server beim Start und schlägt fehl, wenn die Datenbank nicht übereinstimmt, wie wenn ein experimentelles Release seine Schema-Baseline inplace geändert hat.

### Java-Control-Plane starten

Starten Sie im selben Terminal die Control-Plane:

```bash
bin/qwen-managed-agent-server
```

Ohne die Bootstrap-Dateien konfigurieren Sie dasselbe Harness, die Datenbank und ein bestehendes Workspace-Verzeichnis:

```bash
export SPRING_DATASOURCE_URL='jdbc:mysql://127.0.0.1:3306/qwen_managed_agent'
export SPRING_DATASOURCE_USERNAME='qwen'
export SPRING_DATASOURCE_PASSWORD='<private-password>'
export QWEN_MANAGED_AGENT_HARNESS_ENABLED='true'
export QWEN_MANAGED_AGENT_HARNESS_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_CAPABILITY_DIGEST='sha256:<64-hex-digest>'
export QWEN_MANAGED_AGENT_SESSION_STORE_BINDING_KEY='<base64-encoded-32-byte-key>'
export QWEN_MANAGED_AGENT_WORKSPACE_CWD='/srv/qwen-workspace'

bin/qwen-managed-agent-server
```

Einstellungen, die nicht als Umgebungsvariablen ausgedrückt werden können, wie der Runtime-Credential-Key-Ring, gehören in `config/application.yml`. Der Bootstrap schreibt sie; andernfalls starten Sie mit der mitgelieferten Vorlage und halten die Datei privat:

```bash
cp config/application.example.yml config/application.yml
chmod 600 config/application.yml
```

Beide Launcher laden diese Datei automatisch, wenn sie existiert. Der Launcher verwendet das Server-JAR in diesem Archiv. Spring Flyway wendet Vorwärts-Datenbankmigrationen an, bevor der Service bereit ist. Warten Sie auf:

```bash
curl --fail http://127.0.0.1:8080/actuator/health
```

Das aktivierte Harness schaltet den Managed Session Store ein. Die Basis-URL des Stores ist standardmäßig der Plaintext-Loopback-Listener dieses Servers. Seine Workspace-ID ist standardmäßig die, die der Runtime-Broker aus `QWEN_MANAGED_AGENT_WORKSPACE_CWD` ableitet, sodass die Identität gleich bleibt, wenn Tier 2 den Tool-Pfad aktiviert. Ein Deployment, das bereits `QWEN_MANAGED_AGENT_WORKSPACE_ID` gesetzt hat, muss es beibehalten: ungebundene Sessions lösen ihren Store-Scope aus dieser ID auf. Setzen Sie `QWEN_MANAGED_AGENT_SESSION_STORE_BASE_URL` nur, wenn das Harness diesen Server über eine andere Adresse erreicht, oder wenn der Listener TLS bereitstellt.

Diese Basiskonfiguration unterstützt Text-only Hosted Sessions ohne einen Runtime-Broker-Service oder -Routen. Tier 1 erfordert nicht `QWEN_MANAGED_RUNTIME_BROKER_URL` oder `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` in der Harness-Umgebung; beide nicht gesetzt zu lassen wird unterstützt, während `QWEN_MANAGED_AGENT_RUNTIME_BROKER_ENABLED` false bleibt. Der Bootstrap schreibt das Paar nur, damit dieselben Dateien später Tier 2 aktivieren können; er aktiviert nicht den Broker. Behalten Sie den Listener auf Loopback, außer ein signierter oder authentifizierter Ingress ist konfiguriert. Jede Einstellung mit ihrer Variable und ihrem Standard ist in der [Konfigurationsreferenz](./managed-agent-configuration-reference.md) aufgeführt, gebündelt als `docs/configuration.md`. Die vollständige Authentifizierungs-, API- und Capability-Konfiguration ist gebündelt als `docs/server-reference.md`.

### Erste Session ausführen

Mit dem Standard-Loopback-Listener nimmt die API den Mandanten aus dem `X-Qwen-Tenant-Id`-Header. Eine ungebundene Session, eine ohne Workspace erstellte, gehört dem Akteur, der im `X-Qwen-Actor-Id`-Header genannt wird, den `QWEN_MANAGED_AGENT_TRUSTED_ACTOR_HEADER` auswählt, und ihre Erstellung schlägt mit `401 actor_required` fehl, wenn dieser Header fehlt; `server.env.example` lässt die Einstellung leer, also setzen Sie sie in `server.env` im systemd-Layout. Erstellen Sie eine Session, deren erster Turn dem Modell eine Frage stellt:

```bash
key="first-session-$(date +%s)"
curl --fail -X POST http://127.0.0.1:8080/v1/agents/sessions \
  -H 'X-Qwen-Tenant-Id: default' -H 'X-Qwen-Actor-Id: default' -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $key" \
  -d '{"agent_id":"qwen-code","input":[{"type":"input_text","text":"Say hello."}]}'
```

Der `Idempotency-Key`-Header ist erforderlich. Verwenden Sie einen neuen Key für jeden Check, und senden Sie denselben nur erneut, um diese Anfrage wiederzuholen: derselbe Key gibt dieselbe Session zurück, anstatt eine weitere zu erstellen, sodass ein späterer Check mit einem alten Key die alte Session und ihr altes Ergebnis wiedergibt. Die Session ist nur für diesen Akteur lesbar, auflistbar und replaybar; ein anderer Akteur erhält `404 session_not_found` für denselben Key. Die Antwort trägt die `id` der Session. Lesen Sie ihre Events, beginnend mit `after=0`:

```bash
curl --fail -H 'X-Qwen-Tenant-Id: default' -H 'X-Qwen-Actor-Id: default' \
  'http://127.0.0.1:8080/v1/agents/sessions/<id>/events?after=<after>&limit=100'
```

Eine Seite enthält höchstens `limit` Events in `sequence`-Reihenfolge. Setzen Sie `after` auf die `sequence` des letzten empfangenen Events, behalten Sie ihn, wenn eine Seite leer zurückkommt, und pollen Sie erneut, bis ein Event `"terminal": true` hat.

Ein erfolgreicher Turn endet mit `turn.completed`, und die Antwort des Modells ist der `text` der `item.output_text.delta`-Events davor. Ein terminaler `turn.failed` oder keiner vor der Turn-Frist weist auf das Harness oder das Modell hin: das Harness-Log benennt die Ursache. Wiederholen Sie diese Prüfung nach jedem Upgrade. Im systemd-Layout mit offener Authentifizierung führt `verify --tenant <tenant> --actor <id> --turn` sie aus. Mit signierter Authentifizierung führen Sie sie durch den Ingress aus.

### systemd

Die Distribution enthält `systemd/`-Unit- und Umgebungsvorlagen für die akzeptierte Single-Host-Topologie. Die Control-Plane-Unit verwendet `KillMode=process`, damit Runtime-Worker einen Broker-Neustart überleben; die Harness-Unit verwendet `KillMode=mixed`, damit ihre Tool-Prozesse mit ihr terminieren. Folgen Sie `systemd/README.md`, um sie zu installieren.

## Tier 2: Local-process tools

Tier 2 fügt einem funktionierenden Tier-1-Deployment Hosted Tools hinzu. Der eingebettete Runtime-Broker platziert Runtime-Worker, Node.js-Prozesse auf demselben Host, die die Tools im Workspace ausführen. Die Tool-Ausführung erfordert das bestehende fail-closed Runtime- und Workspace-Setup. Zusätzlich zur Tier-1-Konfiguration konfigurieren Sie mindestens:

```bash
export QWEN_MANAGED_AGENT_RUNTIME_BROKER_ENABLED='true'
# Weglassen, wenn harness.env QWEN_MANAGED_RUNTIME_BROKER_TOKEN trägt, wie das Bootstrap es tut.
export QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_RUNTIME_CREDENTIAL_KEY_ID='reference-v1'
export QWEN_MANAGED_AGENT_RUNTIME_CREDENTIAL_KEY='<base64-encoded-32-byte-key>'
export QWEN_MANAGED_AGENT_RUNTIME_STATE_DIRECTORY='/var/lib/qwen-managed-agent/runtime'
export QWEN_MANAGED_AGENT_NODE_EXECUTABLE='/usr/bin/node'
export QWEN_MANAGED_AGENT_RUNTIME_WORKER_ENTRY='/opt/qwen-code/dist/cli.js'
export QWEN_MANAGED_AGENT_RUNTIME_VERIFIED_WORKSPACE_RECOVERY_ENABLED='true'
```

Das Hosted Harness erreicht denselben Broker über seine eigene Umgebung, nicht über seine Befehlszeile und nicht über die Variablen der Control-Plane oben: setzen Sie `QWEN_MANAGED_RUNTIME_BROKER_URL='http://127.0.0.1:8080'` und `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` auf das Broker-Token in `harness.env`, oder in welcher Umgebung auch immer das Harness startet. Diese URL ist der Ursprung des Managed-Agent-Spring-Listeners. Dieser Listener bedient sowohl den Session Store als auch die `/internal/runtime-broker/v1/**`-Routen des Brokers, und die Harness hängt den Protokollpfad selbst an; es gibt keinen unabhängigen Broker-Listener oder -Port. Verwenden Sie bei einem separaten internen Konnektor seinen Ursprung sowohl für die Broker-URL als auch für `QWEN_MANAGED_AGENT_SESSION_STORE_BASE_URL`. Ein eigenständiger Hauptkonnektor, der über Loopback hinaus gebunden ist, erfordert einen separaten internen Konnektor, wenn der Broker aktiviert ist. Remote-Harness-Aufrufe verwenden den TLS-geschützten internen Ingress des Deployments, wobei beide URL-Einstellungen diesen Ingress-Ursprung benennen, wenn er beide Oberflächen bedient. `qwen serve` entfernt beide aus seiner Umgebung, sobald sie gelesen wurden, sodass kein Prozess, den das Harness startet, das Token erbt, und die Control-Plane hält die `QWEN_MANAGED_RUNTIME_BROKER_`-Variablen aus den Runtime-Workern heraus. Mit den Bootstrap-Dateien enthält `harness.env` bereits beide, und die Control-Plane nimmt ihr Broker-Token aus dieser Datei, also lassen Sie `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` nicht gesetzt; beide zu setzen verweigert den Start. Setzen Sie die beiden Harness-Zeilen zusammen oder gar nicht, jede als einfache `KEY=value`-Zeile: der Start verweigert eine Datei mit nur einer davon oder mit einer leeren, was die Harness auch verweigert, und eine Zeile wie `export KEY=value`, die systemd ignoriert. Die Preflight-`broker-url`-Zeile liest die URL der Datei mit demselben Canonical-Shape-Gate wie der Harness-Resolver, also muss die Schreibweise kanonisch sein: `http://127.1:8080`, oktales oder hexadezimales IPv4, ein Host mit trailing dot, oder ein Nicht-Root-Pfad werden abgelehnt, anstatt in `http://127.0.0.1:8080` gefaltet zu werden. Sie besteht, wenn diese URL den gemeinsamen Spring-Listener mit dem Schema benennt, das dieser Listener bedient. Sie schlägt fehl, wenn das Harness die URL ablehnen würde, die ein `http`- oder `https`-Ursprung sein muss und nur auf dem Loopback-Interface einfaches `http` verwenden darf. Sie warnt, wenn die URL eine andere Adresse, einen anderen Port oder ein anderes Schema verwendet, was nur ein Proxy weiterleiten könnte. Die alten `qwen.managed-agent.runtime-broker.host`-, `qwen.managed-agent.runtime-broker.port`- und `qwen.managed-agent.runtime-broker.allow-non-loopback`-Einstellungen existieren nicht mehr. Sie warnt auch, wenn die Datei keine Broker-URL hat, was wie ein Harness aussieht, dem das Paar über seine eigene Umgebung oder Befehlszeile gegeben wurde; dort ist die Warnung erwartet, und das Verschieben des Paares in die Datei bedeutet, `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` aus `server.env` zu löschen.

Bevor Sie Datei-, Shell- oder untergeordnete Git-Arbeit zulassen, schließen Sie die native Storage-Registrierung und Mount-Identity-Verifizierung ab, wie unter „Verified physical Workspace recovery" in `docs/server-reference.md` beschrieben. Ein nicht registrierter oder mehrdeutiger Mount muss unverfügbar bleiben. Öffentliche Shell-Ausführung bleibt standardmäßig deaktiviert. Shell-Lifecycle-v2 wird standardmäßig angezeigt; eine explizite Lifecycle-Liste ersetzt den Standard, und eine leere Liste deaktiviert ihn. MCP-Lifecycle erfordert weiterhin explizite Aufnahme. Capability-Anzeige begründet keine Deployment-Qualifizierung.

## Tier 3: Kubernetes

Das [Helm-Chart](https://github.com/QwenLM/qwen-code/tree/main/deploy/kubernetes) installiert die signierte Managed-Agent-API und einen privaten zweiteiligen Hosted-Harness-Pool in einem Anwendungs-Pod, mit MySQL 8.4 auf einem persistenten Volume, aus Images, die Sie bei einer überprüften Quell-Revision bauen. Sein Standard führt Text-Sessions aus; optionale Einstellungen fügen vertrauenswürdige Single-Node-Workspace-Dateien und eine Foreground Shell sowie ein Managed WebShell-Gateway hinzu. Es wird aus dem Quellcode installiert, nicht aus diesem Archiv, folgt seinem eigenen Leitfaden und erweitert nicht den Abnahmeumfang dieser Distribution. K2-CSI-Resident-Workspaces waren ein separates Deployment, das jetzt aus `managed-agent-server` entfernt und unter [`packages/sdk-java/managed-kubernetes-archive/deploy/k2-resident`](https://github.com/QwenLM/qwen-code/tree/main/packages/sdk-java/managed-kubernetes-archive/deploy/k2-resident) archiviert wurde.

## Upgrade

1. Laden Sie das neue Archiv herunter, überprüfen Sie es und lesen Sie beide Manifeste. Bestätigen Sie die neuen Qwen-Code/Harness-, Java-, Protokoll- und Datenbankanforderungen, bevor Sie das laufende Deployment antasten.
2. Stoppen Sie neuen Ingress. Warten Sie, bis zugelassene Arbeit gemäß dem bestehenden Drain-Verfahren des Deployments abgeschlossen ist.
3. Sichern Sie MySQL, `QWEN_MANAGED_AGENT_RUNTIME_STATE_DIRECTORY`, den vollständigen Runtime-Credential-Key-Ring und die exakte alte Distribution. Rotieren Sie den Credential-Key nicht während des Upgrades.
4. Stoppen Sie den Java-Service und den Hosted Harness. Bewahren Sie den Workspace und den persistenten Runtime-Zustand auf.
5. Installieren Sie die manifestkompatible Qwen-Code/Harness-Version und starten Sie sie mit dem bestehenden Token und Capability-Digest.
6. Starten Sie den neuen `bin/qwen-managed-agent-server` mit denselben Datenbank- und persistenten Einstellungen. Flyway migriert das Schema vorwärts.
7. Verifizieren Sie eine gesunde Actuator-Antwort, lesen Sie eine bestehende Session und Historie, und schließen Sie einen neuen No-Tool-Turn ab, bevor Sie den Ingress wieder öffnen. Qualifizieren Sie jede optionale Tool-Capability erneut, bevor Sie sie aktivieren.

Ein Datenbank-Downgrade wird nicht unterstützt. Wenn der Start oder die Validierung vor der Wiederaufnahme des Traffics fehlschlägt, korrigieren Sie die Konfiguration und wiederholen Sie dasselbe Artefakt. Um zu einer Version zurückzukehren, deren Manifest einen älteren Schema-Bereich aufweist, stellen Sie das Pre-Upgrade-Datenbank- und Runtime-Zustands-Backup gemeinsam wieder her, bevor Sie neue Writes akzeptieren; führen Sie niemals einen älteren Server gegen eine migrierte Datenbank aus, nur aufgrund einer Annahme.

## Runtime-Credential-Key rotieren

Rotieren Sie den Credential-Key separat von einem Distributions-Upgrade. Sichern Sie die Datenbank und die aktuellen Keys, konfigurieren Sie dann das neue aktive Paar und behalten Sie das alte Paar unter `previous-credential-keys`:

```yaml
qwen:
  managed-agent:
    runtime-broker:
      credential-key-id: reference-v2
      credential-key: <base64-encoded-32-byte-v2-key>
      previous-credential-keys:
        '[reference-v1]': <base64-encoded-32-byte-v1-key>
```

Umschließen Sie jeden Map-Key in `[ ... ]`. Springs Relaxed Binder normalisiert einfache Keys – eine ID wie `legacy/v1`, `legacy:v1` oder `legacy v1` wird als `legacyv1` gebunden, unabhängig davon, ob sie im YAML gequoted ist oder nicht – sodass der Ring dann niemals mit der persistierten Key-ID übereinstimmt und Zeilen, die unter dieser ID geschrieben wurden, nicht lesbar bleiben, obwohl der Key konfiguriert ist. Die Klammerform bewahrt die exakte ID.

Starten Sie die einzelne Java-Control-Plane neu, verifizieren Sie, dass bestehende Bindungen geladen werden, und verifizieren Sie, dass neue Bindungszeilen `reference-v2` aufzeichnen. Neue Secrets verwenden nur den aktiven Key; alte Zeilen bleiben unter ihrer aufgezeichneten Key-ID verschlüsselt. Der Server verschlüsselt alte Zeilen beim Lesen nicht neu, und das Entfernen eines noch referenzierten Keys macht diese Zeilen nicht lesbar.

Ziehen Sie `reference-v1` nur zurück, wenn keine persistierte Zeile darauf verweist. `ma_runtime_binding.credential_key_id` und `ma_runtime_binding.runtime_credential_key_id` sind die einzigen persistierten Referenzen; beide speichern UTF-8-Bytes. Selektieren Sie sie ohne `CONVERT`, sodass die Deduplizierung byte-exakt bleibt, genauso wie die Key-Selektion: ein konvertierter Wert trägt die Standard-Collation des Zeichensatzes und würde zwei IDs zusammenführen, die sich nur in Groß-/Kleinschreibung oder Akzent unterscheiden, wodurch ein Key verborgen wird, auf den Zeilen noch verweisen.

```sql
SELECT DISTINCT credential_key_id AS key_id
FROM ma_runtime_binding WHERE credential_key_id IS NOT NULL
UNION
SELECT DISTINCT runtime_credential_key_id AS key_id
FROM ma_runtime_binding WHERE runtime_credential_key_id IS NOT NULL;
```

Das Ergebnis listet die Key-IDs auf, die persistierte Zeilen noch benötigen: erwarten Sie nur die aktive ID (`reference-v2`). Solange `reference-v1` erscheint, muss dieser Key konfiguriert bleiben.

Der Key-Ring ist eine Map und kann nicht über eine `QWEN_MANAGED_AGENT_*`-Umgebungsvariable bereitgestellt werden: Relaxed Binding löst eine Env-Var-Form still zu einem leeren oder falsch-gekeyten Ring auf, ohne Startfehler. Konfigurieren Sie `previous-credential-keys` in einer `application.yml`, die der Serverprozess tatsächlich lädt. Die Referenz-Distribution liefert keine Konfigurationsdatei aus, und Spring löst eine externe `application.yml` gegen das Prozess-Arbeitsverzeichnis auf (`./` und `./config/`), nicht gegen das Distributions-Root; `bin/qwen-managed-agent-server` leitet seine Argumente an die JVM weiter, sodass `--spring.config.additional-location=file:<absolute-path>` den Ort festlegt. Ein Deployment, das sich nur auf Umgebungsvariablen verlässt, startet mit einem leeren Ring, sodass das Rotieren von `credential-key-id` ohne Konfiguration des vorherigen Keys Zeilen, die darunter geschrieben wurden, nicht lesbar macht.

Der Operator-Recovery-Entry liest dasselbe aktive Paar und dieselbe `previous-credential-keys`-Map wie der Server. Laden Sie dieselbe externe YAML für die Recovery, zum Beispiel mit `SPRING_CONFIG_ADDITIONAL_LOCATION=file:<absolute-path>/application.yml`, und halten Sie den neuen Key aktiv, während Sie jeden Key behalten, der noch von einer Bindung referenziert wird. Die CSI/Migration-Maintenance-Mains, einschließlich der CSI Hosted Probe, lesen weiterhin ein einzelnes Credential-Key-Paar; starten Sie diese Entries mit dem Key, der ihre Zielbindung verschlüsselt hat, als aktives Paar.

Nach erfolgreicher Key-Ring-Konfiguration loggen der Server und der Recovery-Entry die aufgelöste aktive ID und die konfigurierten IDs einmal pro Protector-Instanz. Diese IDs sind nicht-geheime Identifikatoren, die bereits neben dem Ciphertext gespeichert sind; Diagnosen JSON-escapen Steuerzeichen und Nicht-ASCII-Zeichen, bewahren Leerzeichen und Groß-/Kleinschreibung, und schließen niemals Key-Material, Ciphertext oder Token ein. Vergleichen Sie die konfigurierten IDs mit den exakten IDs, die von der Retirement-Abfrage zurückgegeben werden, bevor Sie das rotierte Deployment verwenden. Ein Fehler wegen eines nicht verfügbaren Keys nennt die angefragte, aktive und konfigurierte ID, sodass eine still normalisierte oder falsch geschriebene Zuordnung gefunden werden kann, ohne Secrets preiszugeben. Diese Diagnose beweist nicht, dass jede gespeicherte Zeile entschlüsselt werden kann.

## Operator-Recovery

`bin/qwen-managed-agent-operator-recovery` startet den separat verpackten Recovery-Entry-Point. Er ist deaktiviert, sofern nicht die Recovery-spezifische Umgebung gesetzt ist, und startet weder den HTTP-Service noch den Worker. Folgen Sie `docs/hosted-workspace-recovery.md`; leiten Sie niemals physische Stopps ab oder löschen Sie persistente Zeilen, um eine Sicherheitsbarriere zu umgehen.

## Scope-Grenze

Diese Distribution zertifiziert keine mehreren Java-Control-Planes, Cross-Host-Übernahme, öffentliche CSI, Kubernetes-Retirement, öffentliche Shell, v2-Advertisement oder stabilen Produktions-Support. Diese Fähigkeiten erfordern separate Release-Nachweise.