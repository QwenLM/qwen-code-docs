# Déploiement de référence pour les agents managés


Ce guide s'adresse aux opérateurs qui installent, exécutent et mettent à niveau la distribution de référence expérimentale Managed Agent autonome sur un hôte Linux de confiance. Il inclut l'exécution des composants en tant que services systemd. L'acceptation initiale couvre une instance de plan de contrôle Java avec son Runtime Broker intégré, une base de données MySQL, et un Qwen Hosted Harness compatible. Le manifeste de compatibilité de chaque version définit son périmètre d'acceptation.

## Choisir un niveau

Le niveau 2 ajoute les outils de Workspace au déploiement de niveau 1. Le niveau 3 renvoie au déploiement Kubernetes Helm séparé.

| Niveau                       | Ce qui s'exécute                                                                       | Ce qu'il ajoute                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Sessions hébergées texte uniquement | Le plan de contrôle Java, un Hosted Harness et MySQL sur un hôte Linux de confiance          | —                                                                                                                                                 |
| 2. Outils de processus locaux | Outils hébergés sur le Workspace, tels que l'accès aux fichiers et, lorsqu'il est activé, un Shell au premier plan | Le Runtime Broker intégré, les workers Runtime sur le même hôte, la clé d'identification Runtime, un répertoire d'état Runtime et un Workspace enregistré |
| 3. Kubernetes                | L'API et deux instances Harness dans le Pod applicatif, avec MySQL dans le cluster     | Images de conteneur construites à partir des sources, installées avec un chart Helm, hors du périmètre d'acceptation de cette distribution        |

Chaque niveau planifie les Sessions via le work poll du Hosted Harness : chaque Harness interroge le plan de contrôle avec son propre `QWEN_HOSTED_HARNESS_INSTANCE_ID` et `QWEN_MANAGED_HARNESS_WORK_URL`, donc exécuter plusieurs instances Harness ne nécessite aucune liste de points de terminaison de plan de contrôle.

Commencez au niveau 1 même si les outils sont l'objectif. Une Session qui complète un tour sans outil prouve le plan de contrôle, le Harness, le modèle et la base de données ensemble, puis le niveau 2 active les outils sur le même déploiement.

## Niveau 1 : Sessions hébergées texte uniquement

Un plan de contrôle, un Harness et MySQL sur un hôte. Les étapes s'exécutent dans l'ordre : vérifier l'archive, générer les identifiants, démarrer le Harness, vérifier la configuration, démarrer le plan de contrôle, et compléter une première Session.

### Vérifier et extraire

Téléchargez l'archive, son manifeste détaché, et `SHA256SUMS.txt` depuis la même prerelease GitHub. Vérifiez-les avant extraction :

```bash
sha256sum --check SHA256SUMS.txt
tar -xzf qwen-managed-agent-reference-<version>.tar.gz
cd qwen-managed-agent-reference-<version>
sha256sum --check SHA256SUMS
```

Inspectez `manifest.json`. Confirmez que `source.revision` correspond à la révision vérifiée, que `compatibility.qwenCodeVersion` correspond à l'installation CLI/Harness, et que `compatibility.databaseSchema.latestMigrationVersion` est acceptable pour la base de données cible. La version est invalide si une vérification de somme de contrôle ou de compatibilité échoue.

### Prérequis

- Linux sur l'hôte d'application de confiance.
- JDK 21 ou ultérieur.
- Node.js correspondant à `compatibility.node` et Qwen Code correspondant à `compatibility.qwenCodeVersion`.
- MySQL 8 avec une base de données vide ou une base de données précédemment gérée par une distribution de référence compatible plus ancienne.
- Un point de terminaison de modèle pour le Harness, tel qu'un compatible OpenAI avec son ID de modèle et sa clé API.
- Un répertoire Workspace privé et persistant, et pour le niveau 2 un répertoire d'état Runtime.
- Des identifiants de base de données stables et un token Harness, et pour le niveau 2 l'anneau de clés d'identification Runtime, stockés en dehors de l'archive.

L'archive Java ne contient pas le CLI npm. Installez ou construisez séparément la révision exacte compatible de Qwen Code : le Harness l'exécute comme `qwen serve`, et les workers Runtime du niveau 2 exécutent son `dist/cli.js`.

### Amorcer les identifiants

`bin/qwen-managed-agent-bootstrap` génère le token Harness partagé et le digest de capacité, la clé de liaison du Session Store, le token du broker, la clé d'identification Runtime et le mot de passe de la base de données. Il écrit `config/harness.env`, `config/server.env`, `config/application.yml` et `config/mysql-setup.sql` avec le mode 0600, refuse d'écraser les fichiers existants sauf si `--force` est fourni, et affiche uniquement les chemins :

```bash
bin/qwen-managed-agent-bootstrap
```

Le token et le digest, ainsi que l'URL du Broker et le token pour le chemin d'outils, sont écrits uniquement dans `harness.env` : `server.env` nomme ce fichier via `QWEN_MANAGED_AGENT_HARNESS_CREDENTIALS_FILE`, et le plan de contrôle les lit à partir de celui-ci. Il refuse de démarrer lorsque le fichier est défini avec `QWEN_MANAGED_AGENT_HARNESS_TOKEN` ou `QWEN_MANAGED_AGENT_CAPABILITY_DIGEST`, ou lorsque le token Broker du fichier est défini avec `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN`, donc une rotation modifie un seul fichier. Les `harness.env` et `server.env` générés sont sourçables par le shell et sont également des `EnvironmentFile` systemd valides.

`server.env` nomme `/srv/qwen-workspace` comme répertoire Workspace dans `QWEN_MANAGED_AGENT_WORKSPACE_CWD` ; créez-le, ou pointez la variable vers un répertoire existant. Le Session Store dérive son ID de workspace de ce répertoire, donc conservez-le une fois que des Sessions existent.

`mysql-setup.sql` crée la base de données `qwen_managed_agent` et le compte `qwen` que `server.env` nomme, pour `localhost` et `127.0.0.1`, avec la grant `performance_schema` dont Flyway a besoin. Exécutez-le une fois en tant qu'administrateur MySQL, par exemple `mysql -u root < config/mysql-setup.sql`, puis supprimez-le ; `server.env` conserve le mot de passe. Il s'arrête à la première instruction qui échoue, donc il ne modifie jamais une base de données ou un compte existant. Un MySQL dans un conteneur voit l'adresse de la passerelle plutôt que `127.0.0.1` ; créez le compte pour cet hôte à la place.

Pour la disposition systemd, exécutez-le en tant que root avec `--directory /etc/qwen-managed-agent --service-user qwen-managed-agent`. Le compte possède alors `harness.env` et `application.yml`, `server.env` est `0640 root:qwen-managed-agent`, un nouveau répertoire est `0750 root:qwen-managed-agent`, et `mysql-setup.sql` reste à root. Le bootstrap refuse un compte qui n'existe pas, ou un répertoire que le compte ne peut pas accéder. `server.env` enregistre également `QWEN_MANAGED_AGENT_SERVICE_USER`, donc les vérifications préalables testent l'accès aux fichiers en tant que ce compte même lorsqu'il s'exécute en tant que root.

### Démarrer le Hosted Harness

Démarrez le Harness avec `config/harness.env`, qui contient son token, le digest de capacité, l'identité d'instance, l'URL de work poll et la paire Broker, et avec le modèle qu'il appelle. Qwen Code lit un fournisseur compatible OpenAI depuis `OPENAI_API_KEY`, `OPENAI_BASE_URL` et `OPENAI_MODEL` ; le [guide d'authentification](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md) couvre les autres.

```bash
set -a; . config/harness.env; set +a
export OPENAI_API_KEY='<model-api-key>'
export OPENAI_BASE_URL='https://<openai-compatible-endpoint>/v1'
export OPENAI_MODEL='<model-id>'
qwen serve --profile hosted-harness --no-web
```

Sur la disposition systemd, placez les trois variables de modèle dans `harness.env` comme des lignes `KEY=value` simples à la place.

En mode pull (`QWEN_MANAGED_HARNESS_WORK_URL` défini), le Hosted Harness ne lie aucun écouteur HTTP et rejette `--port`, `-p`, `--hostname`, `--tls-cert`, et `--tls-key`. Il écrit son statut de liveness et readiness dans `$QWEN_RUNTIME_DIR/hosted-harness-health.json` (ou `QWEN_HOSTED_HARNESS_HEALTH_FILE`) et draine gracieusement les Sessions détenues sur `SIGTERM`.

Définissez `QWEN_HOSTED_HARNESS_MESSAGE_BODY_CACHE_MIB` sur le processus Hosted Harness pour modifier le budget mémoire pour la mise en cache des corps de messages vérifiés. Le budget est partagé entre les Sessions dans ce processus et inclut la surcharge de comptabilité de chaque entrée de cache. Le Harness le lit au démarrage comme un entier positif en MiB. La valeur par défaut est `256`, y compris lorsque la valeur est vide, invalide, ou trop grande pour être représentée exactement en octets.

Sans les fichiers du bootstrap, choisissez un token et un digest de capacité, donnez les mêmes valeurs au Harness et au plan de contrôle Java, et pointez le work poll du Harness vers le plan de contrôle :

```bash
export QWEN_MANAGED_AGENT_HARNESS_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_CAPABILITY_DIGEST='sha256:<64-hex-digest>'

QWEN_SERVER_TOKEN="$QWEN_MANAGED_AGENT_HARNESS_TOKEN" \
QWEN_HOSTED_HARNESS_CAPABILITY_DIGEST="$QWEN_MANAGED_AGENT_CAPABILITY_DIGEST" \
QWEN_HOSTED_HARNESS_INSTANCE_ID='harness' \
QWEN_MANAGED_HARNESS_WORK_URL='http://127.0.0.1:8080' \
qwen serve --profile hosted-harness --no-web
```

### Vérification préalable

Dans un deuxième terminal, chargez `config/server.env`, ou sans les fichiers du bootstrap exportez les variables listées sous le plan de contrôle ci-dessous. Avec le Harness en cours d'exécution, exécutez le lanceur bundled avec `--check` avant le premier démarrage et après avoir installé chaque nouvel artefact. Il lit la configuration comme le serveur le fait, donc exécutez-le depuis la racine de la distribution, le répertoire de travail du serveur : le fichier que `SPRING_CONFIG_ADDITIONAL_LOCATION` nomme, `application.yml` et `config/application.yml` dans le répertoire de travail, les fichiers qu'ils importent et leurs variantes de profil, et l'environnement. Là où systemd exécute le serveur, exécutez-le comme `systemd/README.md` le montre à la place, à l'intérieur de la sandbox de l'unité, qui cache `/home`, `/root`, `/run/user`, et les `/tmp` et `/var/tmp` de l'hôte du serveur. La vérification ne démarre aucun écouteur, et affiche une ligne par entrée, avec une ligne `config` pour chaque fichier qu'il a lu, ou une seule pour expliquer pourquoi le serveur ne démarrerait pas avec eux :

```bash
set -a; . config/server.env; set +a
bin/qwen-managed-agent-server --check
```

Elle couvre le JDK, le compte de service, chaque fichier de configuration et ses permissions, ou pourquoi le serveur ne démarrerait pas avec eux (un fichier nommé qui n'existe pas, un fichier que le compte de service ne peut pas lire, une erreur YAML avec sa ligne, et son fichier sauf si un import dans un autre fichier l'a nommé), un fichier ou répertoire que la vérification ne peut pas lire ou dans lequel elle ne peut pas chercher mais que le compte de service peut, ce qui indique alors de l'exécuter en tant que ce compte ou en tant que root, l'anneau de clés d'identification, la validation des propriétés de démarrage, la combinaison auth/bind, le Harness, les fichiers Workspace et les paramètres croisés Shell (y compris l'exigence de montage, de répertoire de création ou de nœud SSH), les identifiants et répertoires du broker, le `cwd` du Workspace, les ports libres, les workers Runtime qu'une exécution antérieure a laissés en vie, et la connectivité MySQL, la grant `performance_schema` et la version Flyway par rapport à `manifest.json`. Un fichier de configuration qui contient un secret et que le groupe ou d'autres peuvent lire est un `WARN`. `WARN` et `SKIP` n'échouent pas ; tout `FAIL` sort avec 1.

La ligne `harness` vérifie le fichier d'identifiants du Harness, le token, le digest de capacité, et que le Session Store est activé avec une clé de liaison pour les Harness en mode pull ; le plan de contrôle ne compose pas le Harness lors de la vérification préalable, et vérifie le contrat et les capacités de chaque Harness lorsqu'il se connecte sur le work poll. La vérification `server-port` lie l'adresse de serveur configurée comme le serveur le fait ; le Broker n'ajoute aucun écouteur ou port. Un port que le serveur arrêté a laissé dans `TIME_WAIT` compte comme libre, et la ligne `workers` avertit des workers encore en cours d'exécution dans le répertoire d'état Runtime, donc arrêtez le service d'abord. Pendant qu'elle s'exécute, ajoutez `--online` : la ligne `server-port` vérifie alors cet écouteur, et la ligne `workers` signale uniquement les workers qu'un serveur arrêté a laissés, ou est ignorée pour un Broker durable, qui les adopte. La commande ne vérifie pas l'enregistrement du stockage Workspace natif.

Avant le premier démarrage, la base de données est vide : la ligne `database` signale son schéma comme non encore migré, et la ligne `capacity` avertit que ses tables n'existent pas. Le premier démarrage les crée, et les deux lignes passent alors.

La ligne `database` avertit lorsque la version Flyway de la base de données est plus ancienne que ce que `manifest.json` nomme : c'est une base de données mise à niveau avant le premier démarrage de la nouvelle version, qui la migre. Elle échoue lorsque la base de données est plus récente. À la version que `manifest.json` nomme, elle valide le schéma comme le serveur le fait au démarrage, et échoue lorsque la base de données ne correspond pas, comme lorsqu'une version expérimentale a changé sa base de schéma en place.

### Démarrer le plan de contrôle Java

Dans le même terminal, démarrez le plan de contrôle :

```bash
bin/qwen-managed-agent-server
```

Sans les fichiers du bootstrap, configurez le même Harness, la base de données et un répertoire Workspace existant :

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

Les paramètres qui ne peuvent pas être exprimés comme des variables d'environnement, tels que l'anneau de clés d'identification Runtime, appartiennent dans `config/application.yml`. Le bootstrap l'écrit ; sinon partez du template bundled et gardez le fichier privé :

```bash
cp config/application.example.yml config/application.yml
chmod 600 config/application.yml
```

Les deux lanceurs chargent ce fichier automatiquement lorsqu'il existe. Le lanceur utilise le JAR serveur de cette archive. Spring Flyway applique les migrations de base de données vers l'avant avant que le service ne soit prêt. Attendez :

```bash
curl --fail http://127.0.0.1:8080/actuator/health
```

Le Harness activé active le Managed Session Store. L'URL de base du Store prend par défaut l'écouteur loopback en clair de ce serveur. Son ID de workspace prend par défaut celui que le Runtime Broker dérive de `QWEN_MANAGED_AGENT_WORKSPACE_CWD`, donc l'identité reste la même lorsque le niveau 2 active le chemin d'outils. Un déploiement qui a déjà défini `QWEN_MANAGED_AGENT_WORKSPACE_ID` doit le conserver : les Sessions non liées résolvent leur portée de Store à partir de cet ID. Définissez `QWEN_MANAGED_AGENT_SESSION_STORE_BASE_URL` uniquement lorsque le Harness atteint ce serveur via une autre adresse, ou lorsque l'écouteur sert TLS.

Cette configuration de base prend en charge les Hosted Sessions texte uniquement sans service ni routes Runtime Broker. Le niveau 1 ne nécessite pas `QWEN_MANAGED_RUNTIME_BROKER_URL` ou `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` dans l'environnement du Harness ; laisser les deux non définis est pris en charge tandis que `QWEN_MANAGED_AGENT_RUNTIME_BROKER_ENABLED` reste faux. Le bootstrap écrit la paire uniquement pour que les mêmes fichiers puissent ensuite activer le niveau 2 ; il n'active pas le Broker. Gardez l'écouteur en loopback sauf si une entrée signée ou authentifiée est configurée. Chaque paramètre, avec sa variable et sa valeur par défaut, est listé dans la [référence de configuration](./managed-agent-configuration-reference.md), bundled comme `docs/configuration.md`. La configuration complète d'authentification, d'API et de capacité est bundled comme `docs/server-reference.md`.

### Exécuter une première Session

Avec l'écouteur loopback par défaut, l'API prend le tenant de l'en-tête `X-Qwen-Tenant-Id`. Une Session non liée, une créée sans Workspace, appartient à l'acteur nommé dans l'en-tête `X-Qwen-Actor-Id` que `QWEN_MANAGED_AGENT_TRUSTED_ACTOR_HEADER` sélectionne, et sa création échoue avec `401 actor_required` lorsque cet en-tête est manquant ; `server.env.example` laisse le paramètre vide, donc définissez-le dans `server.env` sur la disposition systemd. Créez une Session dont le premier tour pose une question au modèle :

```bash
key="first-session-$(date +%s)"
curl --fail -X POST http://127.0.0.1:8080/v1/agents/sessions \
  -H 'X-Qwen-Tenant-Id: default' -H 'X-Qwen-Actor-Id: default' -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $key" \
  -d '{"agent_id":"qwen-code","input":[{"type":"input_text","text":"Say hello."}]}'
```

L'en-tête `Idempotency-Key` est requis. Utilisez une nouvelle clé pour chaque vérification, et renvoyez la même uniquement pour réessayer cette requête : la même clé retourne la même Session au lieu d'en créer une autre, donc une vérification ultérieure avec une ancienne clé rejoue l'ancienne Session et son ancien résultat. La Session est lisible, listable et rejouable uniquement pour cet acteur ; un autre acteur obtient `404 session_not_found` pour la même clé. La réponse porte l'`id` de la Session. Lisez ses événements, en commençant par `after=0` :

```bash
curl --fail -H 'X-Qwen-Tenant-Id: default' -H 'X-Qwen-Actor-Id: default' \
  'http://127.0.0.1:8080/v1/agents/sessions/<id>/events?after=<after>&limit=100'
```

Une page contient au plus `limit` événements, dans l'ordre `sequence`. Définissez `after` à la `sequence` du dernier événement reçu, conservez-la lorsqu'une page revient vide, et interrogez à nouveau jusqu'à ce qu'un événement ait `"terminal": true`.

Un tour qui réussit se termine par `turn.completed`, et la réponse du modèle est le `text` des événements `item.output_text.delta` avant celui-ci. Un `turn.failed` terminal, ou aucun avant la date limite du tour, pointe vers le Harness ou le modèle : le log du Harness nomme la cause. Répétez cette sonde après chaque mise à niveau. Sur la disposition systemd avec une authentification ouverte, `verify --tenant <tenant> --actor <id> --turn` l'exécute. Avec une authentification signée, exécutez-la via l'entrée.

### systemd

La distribution inclut des templates d'unité et d'environnement `systemd/` pour la topologie mono-hôte acceptée. L'unité de plan de contrôle utilise `KillMode=process` pour que les workers Runtime survivent à un redémarrage du Broker ; l'unité Harness utilise `KillMode=mixed` pour que ses processus d'outils se terminent avec lui. Suivez `systemd/README.md` pour les installer.

## Niveau 2 : outils de processus locaux

Le niveau 2 ajoute les outils hébergés à un déploiement de niveau 1 fonctionnel. Le Runtime Broker intégré place les workers Runtime, des processus Node.js sur le même hôte qui exécutent les outils sur le Workspace. L'exécution des outils nécessite la configuration existante du Runtime et du Workspace en mode fail closed. En plus de la configuration du niveau 1, au minimum, configurez :

```bash
export QWEN_MANAGED_AGENT_RUNTIME_BROKER_ENABLED='true'
# Omettez lorsque harness.env porte QWEN_MANAGED_RUNTIME_BROKER_TOKEN, comme le fait celui du bootstrap.
export QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_RUNTIME_CREDENTIAL_KEY_ID='reference-v1'
export QWEN_MANAGED_AGENT_RUNTIME_CREDENTIAL_KEY='<base64-encoded-32-byte-key>'
export QWEN_MANAGED_AGENT_RUNTIME_STATE_DIRECTORY='/var/lib/qwen-managed-agent/runtime'
export QWEN_MANAGED_AGENT_NODE_EXECUTABLE='/usr/bin/node'
export QWEN_MANAGED_AGENT_RUNTIME_WORKER_ENTRY='/opt/qwen-code/dist/cli.js'
export QWEN_MANAGED_AGENT_RUNTIME_VERIFIED_WORKSPACE_RECOVERY_ENABLED='true'
```

Le Hosted Harness atteint le même Broker via son propre environnement, pas sa ligne de commande et pas les variables du plan de contrôle ci-dessus : définissez `QWEN_MANAGED_RUNTIME_BROKER_URL='http://127.0.0.1:8080'` et `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` au token Broker dans `harness.env`, ou dans quel que soit l'environnement qui démarre le Harness. Cette URL est l'origine de l'écouteur Spring Managed Agent. Cet écouteur sert à la fois le Session Store et les routes `/internal/runtime-broker/v1/**` du Broker, et l'application Harness ajoute le chemin de protocole lui-même ; il n'y a pas d'écouteur ou port Broker indépendant. Avec un connecteur interne séparé, utilisez son origine pour à la fois l'URL Broker et `QWEN_MANAGED_AGENT_SESSION_STORE_BASE_URL`. Un connecteur principal autonome lié au-delà du loopback nécessite un connecteur interne séparé lorsque le Broker est activé. Les appels Harness distants utilisent l'entrée interne protégée par TLS du déploiement, les deux paramètres d'URL nommant cette origine d'entrée lorsqu'elle sert les deux surfaces. `qwen serve` retire les deux de son environnement une fois lus, donc aucun processus que le Harness démarre n'hérite du token, et le plan de contrôle garde les variables `QWEN_MANAGED_RUNTIME_BROKER_` hors des workers Runtime. Avec les fichiers du bootstrap, `harness.env` contient déjà les deux, et le plan de contrôle prend son token Broker de ce fichier, donc laissez `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` non défini ; définir les deux refuse le démarrage. Définissez les deux lignes Harness ensemble ou pas du tout, chacune comme une ligne `KEY=value` simple : le démarrage refuse un fichier avec seulement l'une d'elles ou avec l'une vide, ce que le Harness refuse également, et une ligne telle que `export KEY=value`, que systemd ignore. La ligne `broker-url` de la vérification préalable lit l'URL du fichier avec la même porte de forme canonique que le résolveur Harness, donc l'orthographe doit être canonique : `http://127.1:8080`, IPv4 octal ou hex, un hôte avec point final, ou un chemin non-racine sont refusés plutôt que repliés dans `http://127.0.0.1:8080`. Elle passe lorsque cette URL nomme l'écouteur Spring partagé avec le schéma que cet écouteur sert. Elle échoue lorsque le Harness refuserait l'URL, qui doit être une origine `http` ou `https` et ne peut utiliser `http` simple que sur l'interface loopback. Elle avertit lorsque l'URL utilise une autre adresse, port ou schéma, qu'un proxy pourrait uniquement transmettre. Les anciens paramètres `qwen.managed-agent.runtime-broker.host`, `qwen.managed-agent.runtime-broker.port` et `qwen.managed-agent.runtime-broker.allow-non-loopback` n'existent plus. Elle avertit également lorsque le fichier n'a pas d'URL Broker, ce à quoi ressemble un Harness auquel on a donné la paire via son propre environnement ou ligne de commande pour la vérification préalable ; là l'avertissement est attendu, et déplacer la paire dans le fichier signifie supprimer `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` de `server.env`.

Avant d'admettre du travail fichier, Shell, ou Git enfant, complétez l'enregistrement du stockage natif et la vérification d'identité de montage décrite sous « Verified physical Workspace recovery » dans `docs/server-reference.md`. Un montage non enregistré ou ambigu doit rester indisponible. L'exécution Shell publique reste désactivée par défaut. Le cycle de vie Shell v2 est annoncé par défaut ; une liste de cycles de vie explicite remplace la valeur par défaut, et une liste vide la désactive. Le cycle de vie MCP nécessite toujours une inclusion explicite. La publicité de capacité n'établit pas la qualification de déploiement.

## Niveau 3 : Kubernetes

Le [chart Helm](https://github.com/QwenLM/qwen-code/tree/main/deploy/kubernetes) installe l'API Managed Agent signée et un pool privé de deux membres Hosted Harness dans un Pod applicatif, avec MySQL 8.4 sur un volume persistant, à partir d'images que vous construisez à une révision source vérifiée. Son exécution par défaut lance des Sessions texte ; des paramètres optionnels ajoutent les fichiers Workspace de nœud unique fiable et un Shell au premier plan, et une passerelle Managed WebShell. Il est installé à partir des sources plutôt que de cette archive, suit son propre guide, et n'étend pas le périmètre d'acceptation de cette distribution. Les Workspaces résidents K2 CSI étaient un déploiement séparé, maintenant supprimé de `managed-agent-server` et archivé à [`packages/sdk-java/managed-kubernetes-archive/deploy/k2-resident`](https://github.com/QwenLM/qwen-code/tree/main/packages/sdk-java/managed-kubernetes-archive/deploy/k2-resident).

## Exploiter le déploiement

### Commandes de maintenance

`bin/qwen-managed-agent-admin <command> [arguments]` exécute les points d'entrée de maintenance hors ligne — `storage-registration`, `workspace-recovery`, `workspace-migration`, `maintenance-recovery`, `operator-recovery`, `resolved-configuration` et `workspace-identity-reattest` — depuis le jar serveur via le `PropertiesLauncher` de Spring Boot. Exécutez-le sans arguments pour lister les commandes, et exécutez une commande sans arguments pour voir son usage. Comme le lanceur de serveur, il utilise `config/application.yml` lorsque ce fichier existe et que `SPRING_CONFIG_ADDITIONAL_LOCATION` n'est pas défini. La plupart des commandes qui ouvrent la base de données prennent leurs propres identifiants plutôt que les `SPRING_DATASOURCE_*` de `server.env` : les commandes Workspace lisent `W1_JDBC_URL`, `W1_JDBC_USER` et `W1_JDBC_PASSWORD`. Une fait exception : `operator-recovery` démarre la configuration Spring du serveur et utilise sa datasource, donc elle lit `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` et `SPRING_DATASOURCE_PASSWORD`, ainsi que les autres paramètres du plan de contrôle, depuis l'environnement et `config/application.yml` ; exécutez-la avec `server.env` chargé. `resolved-configuration` n'ouvre aucune base de données ; elle affiche le répertoire d'état Runtime, le mode d'authentification et l'en-tête d'acteur fiable vers lesquels la configuration du serveur résout dans l'environnement où elle s'exécute, ainsi que les URL du plan de contrôle et de son point de terminaison de santé ; la commande de mise à niveau l'exécute de la même manière pour trouver l'état Runtime et ces URL. Chaque commande est une procédure hors ligne avec ses propres préconditions, documentées avec elle ; respectez-les avant de l'exécuter. `workspace-identity-reattest` met à niveau un enregistrement de stockage macOS legacy inchangé après qu'un redémarrage de l'hôte entier a changé son périphérique numérique : elle a besoin des identités de démarrage originale et actuelle, clôture chaque alias, et retire les liaisons Runtime originales via la preuve d'arrêt du Broker, donc suivez la procédure de récupération après redémarrage macOS du README du package avant de l'exécuter. `bin/qwen-managed-agent-admin operator-recovery` est le point d'entrée de la procédure de récupération du Hosted Shell.

### Mise à niveau

Sur la disposition systemd, le `bin/qwen-managed-agent-upgrade` de la nouvelle distribution exécute la mise à niveau en phases. Exécutez chacune en tant que root depuis l'archive extraite et vérifiée :

```bash
cd qwen-managed-agent-reference-<new-version>
# Passez les options que check transmet à backup, comme --skip-database.
bin/qwen-managed-agent-upgrade check
# Arrêtez les nouvelles entrées et laissez le travail admis se terminer.
bin/qwen-managed-agent-upgrade stop
bin/qwen-managed-agent-upgrade backup --to /var/backups/qwen-managed-agent/<date>
bin/qwen-managed-agent-upgrade install --backup /var/backups/qwen-managed-agent/<date>
# Les étapes manuelles que check a affichées, comme installer Qwen Code pour le Harness.
bin/qwen-managed-agent-upgrade start
# En authentification ouverte, nommez l'acteur : --turn refuse sans --actor.
bin/qwen-managed-agent-upgrade verify --tenant <tenant> --actor <id> --turn
# Rouvrez l'entrée.
```

Chaque phase relit les unités, leurs fichiers d'environnement et la version installée, et refuse sauf si la phase précédente les a laissés comme elle l'attend, donc une mise à niveau interrompue reprend à la phase qui a échoué. `--server-unit` et `--harness-unit` nomment des unités autres que `qwen-managed-agent-server` et `qwen-hosted-harness` ; la commande trouve la version installée, les fichiers d'environnement et le compte de service à travers eux.

- `check` ne modifie rien. Il vérifie la nouvelle distribution par rapport à son `SHA256SUMS`, compare les deux versions (version, les scripts Flyway dans les jars serveur, Java, Node.js et Qwen Code), et lit les paramètres du Broker du Harness, les templates d'unité, les fichiers d'opérateur dans le `config/` installé et la disposition de la version. Ses lignes `backup-tools` et `runtime-state` indiquent si `backup` s'exécutera avec les options données, donc passez à `check` les options de backup aussi ; le plan qu'il affiche les répète. Un caractère de contrôle dans une valeur répétée est affiché entre `
...'`, que bash, ksh et zsh relisent mais pas le `/bin/sh` POSIX ; utilisez un de ces shells pour un plan contenant cette orthographe. Il affiche une ligne par entrée et un plan avec les étapes manuelles là où elles tombent, et sort avec 1 en cas de FAIL. La ligne `database` échoue lorsque la nouvelle version a changé ou supprimé un script que la base de données installée a exécuté : jusqu'à la première version officielle, une version peut réécrire sa base de schéma en place, et une telle version ne peut pas démarrer sur la base de données existante. Elle échoue également lorsque la version ajoute un script versionné qui ne se trie pas après le plus récent que la base de données installée a exécuté, ce que Flyway refuse d'appliquer.
- `stop` répète les vérifications au-dessus de `backup-tools` et n'arrête rien sauf si elles passent. Les lignes `backup-tools` et `runtime-state` ne conditionnent que `backup`, donc résolvez-les avec `check` avant `stop`. Il arrête le plan de contrôle, arrête les workers Runtime que `KillMode=process` laisse dans son cgroup et les attend (`--timeout`, 60 secondes par défaut), puis arrête le Harness. Il compte les workers dans les noms systemd du cgroup, dans la hiérarchie unifiée ou sur cgroup v1 dans celui de systemd, et refuse lorsqu'il ne peut pas lire ce cgroup. Une fois la nouvelle version installée, `stop` passe les vérifications, donc il arrête aussi un plan de contrôle que `start` a laissé en cours d'exécution. La JVM sort avec 143 sur `SIGTERM`, donc une unité de plan de contrôle installée sans le `SuccessExitStatus=143` du template apparaît comme `failed` après l'arrêt ; `stop` le dit, et une fois le changement du template reporté, `systemctl reset-failed` efface l'état.
- `backup --to <nouveau répertoire vide>` a besoin que les deux unités soient arrêtées et qu'aucun worker ne reste, et refuse une fois que la nouvelle version est installée, car son `from.release` nommerait alors la nouvelle version. Un répertoire qui existe déjà doit être vide et appartenir à root. Il écrit `database.sql` avec `mysqldump`, passant les identifiants `SPRING_DATASOURCE_*` de l'unité via un fichier d'options dans un répertoire temporaire hors du backup plutôt que sur la ligne de commande ; `mysqldump` ne lit aucun autre fichier d'options, donc le `~/.my.cnf` de root ne peut pas les remplacer. Il écrit `runtime-state.tar` du répertoire d'état Runtime, `configuration.tar` des fichiers d'unité, leurs fichiers d'environnement, le fichier d'identifiants du Harness et les fichiers `SPRING_CONFIG_ADDITIONAL_LOCATION`, et `release-config.tar` du `config/` installé et de tous ces fichiers qui vivent dans la version, enregistrés par leur chemin dans la version. Un fichier qui est un lien symbolique entre comme le lien et comme le fichier qu'il nomme. Chaque fichier est `0600` dans un répertoire `0700`, et `backup.json`, écrit en dernier, enregistre leurs sommes de contrôle, la base de données dont le dump provient, et où `install` laisse la version précédente. `--mysqldump <path>` nomme un autre client, et `--skip-database` passe le dump lorsque la base de données est sauvegardée autrement. Un backup qui échoue, ou que `SIGINT`, `SIGTERM` ou `SIGHUP` termine, supprime ce qu'il a écrit et le fichier d'options. Un `SIGKILL` ne supprime rien ; supprimez le répertoire `${TMPDIR:-/tmp}/qwen-managed-agent-upgrade-*` qu'il laisse, qui contient les identifiants.
  - `check` et `backup` prennent le répertoire d'état Runtime depuis la configuration propre du serveur. Ils exécutent le jar serveur de la nouvelle version comme l'unité de plan de contrôle exécute le serveur : avec son compte, son répertoire de travail et son environnement, et le `config/application.yml` par défaut du lanceur lorsque `SPRING_CONFIG_ADDITIONAL_LOCATION` n'est pas défini ou est vide. Le jar prépare l'environnement Spring comme le serveur le fait, donc chaque fichier de configuration, import et profil compte, ainsi que `SPRING_APPLICATION_JSON`, les propriétés système de `JAVA_TOOL_OPTIONS` et les noms relâchés, et un répertoire relatif est résolu dans le répertoire de travail de l'unité. Il ne démarre rien et n'ouvre aucune connexion. Lorsqu'il ne peut pas résoudre la configuration, ou que l'unité passe les arguments du lanceur, que `systemctl` n'affiche pas exactement, `backup` refuse jusqu'à ce que `--runtime-state <directory>` nomme le répertoire que le serveur utilise, ou que `--runtime-state none` dise qu'il n'en garde aucun. Sans répertoire configuré, comme sur un déploiement sans le chemin d'outils, `backup` n'archive aucun état Runtime et le dit.
- `install --backup <répertoire>` refuse un backup d'une autre version, un fichier de backup qui a changé, un backup que le plan de contrôle a démarré depuis, et un backup d'une autre base de données que celle que `SPRING_DATASOURCE_URL` de l'unité nomme. Il copie la version vers `<distribution>-releases/<version>`, comme `/opt/qwen-managed-agent-releases/<version>` (`--releases` nomme un autre répertoire ; passez le même à chaque phase), copie les fichiers d'opérateur depuis le `config/` installé avec leur propriétaire et mode, et pointe le chemin de distribution vers la nouvelle version avec un seul renommage. Les fichiers propres de la copie, ceux que `SHA256SUMS` liste, sont rendus lisibles par chaque compte, donc le compte de service peut exécuter une version extraite avec un umask restrictif. La première exécution déplace le répertoire installé vers `<releases>/<old version>` et met un lien à sa place, donc les unités gardent leurs chemins. La version précédente reste là où elle est. Un `<releases>/<version>` existant, comme l'archive extraite là, n'est utilisé que lorsque son `SHA256SUMS` est celui de la nouvelle distribution et que ses fichiers correspondent, et ses fichiers listés sont rendus lisibles de la même manière ; une copie qui échoue est supprimée. Un crash entre les deux renommages de la première exécution laisse `<distribution>.upgrade-<suffix>` à côté du chemin de distribution manquant ; chaque phase nomme alors le `mv -T` qui termine l'installation. Une installation tuée à une autre étape peut laisser une copie partielle `.<version>.partial-<suffix>` dans le répertoire des versions, un lien `<distribution>.upgrade-<suffix>` à côté du chemin de distribution, ou une copie `.tmp-<suffix>` d'un fichier d'opérateur dans le `config/` de la nouvelle version ; la ligne `layout` les liste, et le prochain `install` les supprime. Le suffixe est les huit chiffres hexadécimaux que `install` génère, donc un `<distribution>.upgrade-backup` propre à l'opérateur est laissé tranquille. Exécuté à nouveau une fois la version installée, comme après une session interrompue, `install` le dit et pointe vers `start`.
- `start` refuse avant `install`, et tant que les paramètres du Broker du Harness ont encore besoin de l'étape 5 ci-dessous. Il démarre le Harness, ou redémarre un qu'un `start` précédent a laissé en cours d'exécution pour qu'il lise ce qui a été corrigé depuis, exécute `bin/qwen-managed-agent-server --check` comme le compte de service avec l'environnement de l'unité, démarre le plan de contrôle uniquement si cela passe, et attend un actuator sain (`--timeout`, 300 secondes par défaut ; une sonde attend au plus 5 secondes). Flyway migre le schéma pendant ce démarrage. Un plan de contrôle qui sort avant d'être sain est arrêté et signalé, même un que le `Restart=on-failure` de systemd ramènerait lorsqu'il le relance : une sortie pendant le démarrage qui migre le schéma vaut la peine d'être lue dans le journal avant que `start` ne s'exécute à nouveau. Un qui n'est toujours pas sain au timeout continue de tourner ; lisez son journal, puis exécutez `verify`, ou `stop` et `start` à nouveau.
  - `start` et `verify` trouvent le plan de contrôle et son point de terminaison de santé de la même manière, donc un port ou une adresse défini là où `server.env` ne le montre pas compte : dans un fichier de configuration, sur la ligne de commande ou dans `SPRING_APPLICATION_JSON`. Le plan de contrôle est là où `server.port`, `server.address` et `server.ssl` le lient, avec une adresse wildcard atteignable sur l'interface loopback, et le point de terminaison de santé suit les paramètres de management de Spring Boot : un `management.server.port` propre le déplace vers ce port, sur `management.server.address` et sous `management.server.base-path`. `--server-url <url>` nomme le plan de contrôle à la place, par exemple derrière un proxy, et le point de terminaison de santé est alors `<url>/actuator/health`. Une phase vérifie uniquement les URL qu'elle compose : les deux sondent le point de terminaison de santé, et `verify --tenant` lit aussi l'API lorsque le mode d'authentification est `open` et, avec `--actor`, le serveur nomme un en-tête d'acteur fiable. Un port de 0 ou moins ne donne aucune URL sur laquelle attendre, donc la phase refuse jusqu'à ce que `--server-url` en nomme une ; elle refuse aussi une URL que `fetch` refuse de composer : une adresse IPv6 link-local avec sa zone, un port que le standard Fetch bloque (6000, par exemple), ou un `--server-url` sans `http://` ou `https://`, avec un nom d'utilisateur ou mot de passe, que le refus affiche comme `***` jusqu'au dernier ` @`, avec une requête ou un fragment, là où les chemins ajoutés atterriraient, ou avec tout autre ` @`, qui peut être le reste d'un mot de passe qui commence par des chiffres (écrivez un ` @` dans un chemin comme `%40`), et `check` juge `--server-url` de la même manière. Lorsque le point de terminaison de santé ne signale pas UP, `start` et `verify` disent ce qu'il a répondu en dernier ; pour un certificat que cet hôte ne fait pas confiance, pointez `NODE_EXTRA_CA_CERTS` vers son CA lorsque vous exécutez la commande. Lorsque la configuration ne résout pas, ou que l'unité passe les arguments du lanceur, elles utilisent les URL que `server.env` nomme et affichent une ligne qui le dit.
- `verify` exécute `--check --online` et lit l'actuator, attendant jusqu'à `--timeout` (300 secondes par défaut). En mode ouvert, `--tenant <id>` lit la Session visible la plus récente et ses Items. Avec `--turn`, la commande nécessite `--actor <id>` et le `QWEN_MANAGED_AGENT_TRUSTED_ACTOR_HEADER` configuré du serveur. Elle crée une Session, appelle le modèle et attend un événement Turn terminal, réessayant sur `5xx` ou une connexion tombée. Sans acteur, seules les Sessions partagées non liées existantes sont visibles. En mode signé, la commande signale `SKIP` pour les vérifications d'API et vérifie encore preflight et santé. Exécutez la sonde de Turn signé via l'entrée.

La commande démarre et arrête uniquement les unités. Elle n'arrête jamais l'entrée, n'installe pas Qwen Code, ne modifie pas les fichiers d'environnement ou d'unité, ni ne supprime une version. Lorsque `check` avertit qu'un template d'unité a changé, reportez le changement sur l'unité installée et exécutez `systemctl daemon-reload` avant `start`.

#### Procédure manuelle

Les autres dispositions suivent ces étapes. Sur la disposition systemd, la commande exécute `stop`, `backup`, `install`, `start` et `verify`, et `check` affiche les étapes qu'il laisse à l'opérateur là où elles tombent : arrêter et rouvrir l'entrée, installer Qwen Code et modifier `harness.env` à l'étape 5, et reporter les templates d'unité changés.

1. Téléchargez et vérifiez la nouvelle archive et lisez les deux manifestes. Confirmez les nouvelles exigences Qwen Code/Harness, Java, protocole et base de données avant de toucher au déploiement en cours d'exécution.
2. Arrêtez les nouvelles entrées. Attendez que le travail admis se termine selon la procédure de drain existante du déploiement.
3. Sauvegardez MySQL, le répertoire d'état Runtime, l'anneau de clés d'identification Runtime complet, les `server.env` et `harness.env` appartenant à l'opérateur, et la distribution ancienne exacte. Ne faites pas tourner la clé d'identification pendant la mise à niveau de la distribution. Avec `server.env` chargé, `bin/qwen-managed-agent-admin resolved-configuration` affiche le répertoire d'état Runtime vers lequel la configuration résout.
4. Arrêtez le service Java et le Hosted Harness. Préservez le Workspace et l'état Runtime durable. L'unité de plan de contrôle fournie utilise `KillMode=process`, donc `systemctl stop` laisse les workers Runtime en cours d'exécution ; récoltez-les avec `systemctl kill --kill-whom=all -s TERM qwen-managed-agent-server` avant de démarrer la nouvelle version.
5. Installez le Qwen Code/Harness compatible avec le manifeste et démarrez-le avec le token et le digest de capacité existants. Sur un hôte avec chemin d'outils, remplacez d'abord toute ligne `QWEN_HOSTED_HARNESS_BROKER_ARGS` dans `harness.env` par `QWEN_MANAGED_RUNTIME_BROKER_URL` et `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` : rien ne lit plus cette ligne, donc sans elles le Harness démarre sans Broker. Lorsque `server.env` active le Harness et nomme `harness.env` comme son fichier d'identifiants, comme le font les fichiers du bootstrap, supprimez aussi `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` de `server.env` ; le plan de contrôle prend alors le token depuis `harness.env`, et garder les deux copies refuse le démarrage. La distribution précédente ne lit aucune des nouvelles lignes et refuse de démarrer son Broker sans le token supprimé, donc un retour arrière vers elle restaure les deux fichiers depuis le backup de l'étape 3. Le `--check` de la nouvelle version liste maintenant tout worker survivant dans sa ligne `workers` ; exécutez-le ici, hors ligne, avec le service encore arrêté et le Harness en haut, car en ligne un Broker durable fait sauter cette ligne. Pour une mise à niveau depuis une version avec écouteur Broker dédié, remplacez aussi `QWEN_MANAGED_RUNTIME_BROKER_URL` (ancien défaut `http://127.0.0.1:4182`) avec l'origine Managed Agent partagée (défaut autonome `http://127.0.0.1:8080`, ou l'origine interne/d'entrée réelle partagée avec le Session Store), en gardant le même token Broker. Supprimez `QWEN_MANAGED_AGENT_RUNTIME_BROKER_HOST`, `QWEN_MANAGED_AGENT_RUNTIME_BROKER_PORT` et `QWEN_MANAGED_AGENT_RUNTIME_BROKER_ALLOW_NON_LOOPBACK`, ainsi que les clés YAML correspondantes `runtime-broker.host`, `runtime-broker.port` et `runtime-broker.allow-non-loopback`. Si le `server.address` principal est non-loopback, configurez le connecteur interne séparé avant de démarrer et pointez à la fois l'URL Broker du Harness et l'URL de base du Session Store vers l'entrée interne protégée par TLS. Un retour arrière vers un binaire à écouteur dédié doit restaurer son ancienne URL et ses anciens paramètres d'écouteur ensemble depuis le backup de l'étape 3 ; ne combinez pas la nouvelle URL d'écouteur partagé avec cet ancien binaire.
6. Démarrez le nouveau `bin/qwen-managed-agent-server` avec la même base de données et les mêmes paramètres durables. Flyway migre le schéma vers l'avant.
7. Exigez une réponse saine de l'actuator, lisez une Session existante et son historique, puis complétez un nouveau Tour sans outil avant de rouvrir l'entrée. Requalifiez toute capacité d'outil optionnelle avant de l'activer.

La rétrogradation de base de données n'est pas prise en charge. Si le démarrage ou la validation échoue avant que le trafic ne reprenne, corrigez la configuration et réessayez le même artefact. Pour revenir à une version dont le manifeste a une plage de schéma plus ancienne, restaurez le backup de base de données et d'état Runtime d'avant mise à niveau ensemble avant d'accepter toute nouvelle écriture ; n'exécutez jamais un ancien serveur sur une base de données migrée par supposition. Tout retour à la distribution précédente restaure aussi `server.env` et `harness.env` depuis le même backup, car l'étape 5 les réécrit pour la nouvelle version.

Avec le backup de la commande, revenez à la version précédente avec les deux unités arrêtées. Les noms entre chevrons sont des champs de `<backup>/backup.json`. Exécutez les lignes `mysql` en tant qu'administrateur qui a appliqué `config/mysql-setup.sql` : sur l'hôte de base de données tel qu'affiché, ou pour une base de données distante avec `-h <datasource.host> -P <datasource.port>` et les identifiants de ce compte. Passez la ligne d'une archive que sa liste `files` ne nomme pas, et les deux lignes `mysql` lorsque son `database` est `skipped` ; puis restaurez la base de données comme elle a été sauvegardée.

```bash
mysql -u root -e 'DROP DATABASE <datasource.database>'
mysql -u root < <backup>/database.sql   # recrée la base de données
tar -C <runtimeState> --numeric-owner -xpf <backup>/runtime-state.tar
tar -C / --numeric-owner -xpf <backup>/configuration.tar
tar -C <from.release> --numeric-owner -xpf <backup>/release-config.tar
ln -sfn <from.release> <distribution>
systemctl daemon-reload
systemctl start <harness.unit> <server.unit>
```

Videz le répertoire d'état Runtime avant d'extraire dedans. `release-config.tar` va dans la version précédente elle-même plutôt que via `<distribution>`, qui pointe encore vers la nouvelle version jusqu'à la ligne `ln`. Lorsque le nouveau plan de contrôle a refusé de démarrer parce que la base de données ne correspondait pas à son schéma, il n'a rien migré, et le lien et les fichiers seuls retournent en arrière.

### Tourner la clé d'identification Runtime

Tournez la clé d'identification séparément d'une mise à niveau de distribution. Sauvegardez la base de données et les clés actuelles, puis configurez la nouvelle paire active et conservez l'ancienne paire sous `previous-credential-keys` :

```yaml
qwen:
  managed-agent:
    runtime-broker:
      credential-key-id: reference-v2
      credential-key: <base64-encoded-32-byte-v2-key>
      previous-credential-keys:
        '[reference-v1]': <base64-encoded-32-byte-v1-key>
```

Entourez chaque clé de map de `[ ... ]`. Le binder relâché de Spring normalise les clés simples — un ID comme `legacy/v1`, `legacy:v1` ou `legacy v1` se lie comme `legacyv1` qu'il soit cité dans le YAML ou non — donc l'anneau ne correspond alors jamais à l'ID de clé persisté et les lignes écrites sous cet ID restent illisibles même si la clé est configurée. La forme entre crochets préserve l'ID exact.

Redémarrez le plan de contrôle Java unique, vérifiez que les liaisons existantes se chargent, et vérifiez que les nouvelles lignes de liaison enregistrent `reference-v2`. Les nouveaux secrets utilisent uniquement la clé active ; les anciennes lignes restent chiffrées sous leur ID de clé enregistré. Le serveur ne rechiffre pas les anciennes lignes à la lecture, et supprimer une clé encore référencée rend ces lignes illisibles.

Retirez `reference-v1` uniquement lorsqu'aucune ligne persistée ne le référence. Les liaisons Runtime,
les configurations complètes de modèle de Session et les paramètres d'extension conservent les ID de clé.
Comparez-les comme des octets pour que les différences de casse ou d'accents ne puissent pas cacher une clé
encore requise :

```sql
SELECT DISTINCT credential_key_id AS key_id
FROM ma_runtime_binding WHERE credential_key_id IS NOT NULL
UNION
SELECT DISTINCT runtime_credential_key_id AS key_id
FROM ma_runtime_binding WHERE runtime_credential_key_id IS NOT NULL
UNION
SELECT DISTINCT CAST(model_config_key_id AS BINARY) AS key_id
FROM ma_session WHERE model_config_key_id IS NOT NULL
UNION
SELECT DISTINCT CAST(encryption_key_id AS BINARY) AS key_id
FROM ma_extension_settings WHERE encryption_key_id IS NOT NULL;
```

Le résultat liste les ID de clé que les lignes persistées requièrent encore. Gardez chaque clé retournée configurée ; `reference-v1` ne peut être retiré que lorsqu'il est absent du résultat.

Les configurations de modèle de Session sont écrites une fois ; fermer ou supprimer une Session conserve leurs lignes. Les paramètres d'extension conservent les révisions antérieures. Tourner la clé active ne rechiffre ni ne supprime ces enregistrements, donc leurs anciens ID de clé restent dans le résultat tant que les enregistrements restent. Cette procédure ne fournit aucune étape de rechiffrement ou de purge physique ; gardez les clés requises configurées et ne supprimez pas des lignes juste pour dégager la vérification.

L'anneau de clés est une map et ne peut pas être fourni via une variable d'environnement `QWEN_MANAGED_AGENT_*` : le binding relâché résout silencieusement une forme variable d'environnement vers un anneau vide ou mal-clé, sans erreur de démarrage. Configurez `previous-credential-keys` dans `config/application.yml`. La distribution livre `config/application.example.yml`, et les deux lanceurs exportent `SPRING_CONFIG_ADDITIONAL_LOCATION=file:<distribution-root>/config/application.yml` lorsque ce fichier existe, donc l'emplacement ne dépend plus du répertoire de travail du processus et aucune option n'est ajoutée aux arguments positionnels de la commande. Lorsque la variable est déjà définie, les lanceurs la laissent en vigueur à la place. Un déploiement qui repose uniquement sur les variables d'environnement démarre avec un anneau vide, donc tourner `credential-key-id` sans configuration de la clé précédente rend les lignes écrites sous celle-ci illisibles. Un argument de ligne de commande explicite `--spring.config.additional-location` surpasse ce défaut d'environnement ; lorsque les deux sont présents, la valeur de ligne de commande gagne et le `config/application.yml` bundled n'est pas chargé.

Le point d'entrée operator-recovery lit la même paire active et la même map `previous-credential-keys` que le serveur. Son lanceur charge `config/application.yml` de la même manière ; lorsque le fichier vit ailleurs, définissez `SPRING_CONFIG_ADDITIONAL_LOCATION=file:<absolute-path>/application.yml`. Gardez la nouvelle clé active tout en conservant chaque clé encore référencée par une ligne persistée. Le main de maintenance de migration lit toujours une seule paire de clés d'identification ; lancez ce point d'entrée avec la clé qui a chiffré sa liaison cible comme paire active.

Après une configuration réussie de l'anneau de clés, le serveur et le point d'entrée de récupération journalisent l'ID actif résolu et les ID configurés une fois par instance de protecteur. Ces ID sont des identifiants non-secrets déjà stockés à côté du texte chiffré ; les diagnostics échappent en JSON les contrôles et les caractères non-ASCII, préservent les espaces et la casse, et n'incluent jamais de matériel de clé, de texte chiffré ou de tokens. Comparez les ID configurés avec les ID exacts retournés par la requête de retrait avant d'utiliser le déploiement tourné. Une erreur de clé indisponible nomme les ID demandés, actifs et configurés, donc un mapping silencieusement normalisé ou mal tapé peut être localisé sans exposer de secrets. Ce diagnostic ne prouve pas que chaque ligne stockée peut être déchiffrée.

### Récupération opérateur

`bin/qwen-managed-agent-admin operator-recovery` exécute le point d'entrée de récupération depuis le jar serveur exécutable. Il est désactivé sauf si l'environnement spécifique à la récupération est défini et ne démarre pas le service HTTP ni le worker. Suivez `docs/hosted-workspace-recovery.md` ; ne déduisez jamais d'arrêt physique ou ne supprimez de lignes durables pour franchir une clôture de sécurité.

## Limite de périmètre

Les tests d'intégration MySQL avec deux instances de plan de contrôle Java partageant le même Session Store et Hosted Harness couvrent la réutilisation d'une attachment existante pour le premier Tour, l'annulation du Tour original, et la livraison des décisions d'approbation Shell depuis une réplique sans attachment locale. Voir [cross-instance attachment recovery](https://github.com/QwenLM/qwen-code/pull/18433).

Un déploiement multi-répliques nécessite une acceptation de version pour son routage dans la topologie prévue. Lorsque les outils de Workspace sont activés, l'acceptation couvre aussi le Runtime Broker et la propriété de Workspace. La prise en charge cross-host, le CSI public, le retrait Kubernetes, le Shell public, la publicité v2 et le support de production stable nécessitent des preuves de version séparées.

