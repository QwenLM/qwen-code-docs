# Exécuter des sessions Managed en local


Managed local utilise une base de données H2 intégrée et persistante par défaut, et prend également en charge la connexion à une base de données MySQL 8+ locale ou distante existante lorsqu'elle est configurée explicitement. Avec Java 21 installé en local,
le premier lancement de Managed télécharge automatiquement le JAR serveur Java correspondant.
Il réutilise l'exécutable Node qui exécute Qwen,
son Hosted Harness, le point d'entrée worker natif et le WebShell de production. Par défaut, les utilisateurs n'ont pas besoin d'installer
MySQL, Docker, Maven ou systemd. Un runtime groupé préinstallé en option inclut
Java ; le téléchargement par défaut et l'édition légère nécessitent Java 21 en local.

Ce mode est expérimental. L'implémentation supporte nativement macOS et Linux
sur arm64 et x64. Les résultats d'acceptation par plateforme sont enregistrés séparément ; fournir
une cible de packaging n'établit pas que cette plateforme a passé la validation E2E.
Les archives runtime Managed sont construites explicitement comme décrit ci-dessous ; les packages CLI
ordinaires ne contiennent pas la charge utile Java. Une archive Managed standalone complète en option regroupe tous les composants.

## Démarrage et arrêt

Utilisez une version de Qwen qui inclut le support Managed local. Les versions plus anciennes nécessitent une
mise à jour du CLI ; installer le runtime seul ne peut pas ajouter le lanceur. Installez Java 21
et définissez `JAVA_HOME` sur son répertoire, ou ajoutez son exécutable au PATH, puis exécutez :

```sh
qwen serve --managed --open
```

Avant de créer des données d'application ou de démarrer des services, Qwen vérifie Java 21 et
télécharge `qwen-managed-agent-server-<cli-version>.jar` ainsi que sa somme de contrôle depuis
le miroir de release officiel Aliyun OSS, avec la même GitHub Release comme fallback.
Il vérifie la somme de contrôle et installe un runtime complet de manière atomique sous
`<Qwen home>/managed-runtime/<cli-version>/<platform>-<arch>/`. Les lancements ultérieurs
réutilisent ce cache sans réseau. Les commandes Qwen ordinaires ne le téléchargent pas.
Seul le JAR de service est téléchargé ; Qwen n'installe pas Java ni n'exécute Maven.
Si la release correspondante est indisponible ou si un téléchargement échoue, aucune donnée d'application
ni processus enfant n'est créé. Réessayez plus tard ou préinstallez un runtime correspondant.

Pour une utilisation hors ligne ou avec Java groupé, obtenez un
`qwen-code-managed-runtime-<platform>-<arch>.tar.gz` correspondant et son fichier `.sha256` depuis
votre distributeur. Vérifiez et extrayez-le avant de démarrer :

```sh
shasum -a 256 -c qwen-code-managed-runtime-darwin-arm64.tar.gz.sha256
mkdir -p "${QWEN_HOME:-$HOME/.qwen}"
tar -xzf qwen-code-managed-runtime-darwin-arm64.tar.gz -C "${QWEN_HOME:-$HOME/.qwen}"
qwen serve --managed --open
```

L'archive s'installe sous
`<Qwen home>/managed-runtime/<cli-version>/<platform>-<arch>/`. Qwen découvre
le répertoire pour sa version et sa plateforme exactes automatiquement. Le runtime
n'inclut pas d'autre installation Node, CLI, Harness, worker ou WebShell.

Pour une charge utile hors ligne plus petite, choisissez `qwen-code-managed-runtime-lite-<platform>-<arch>.tar.gz`
et vérifiez/extrayez-le de la même manière. Il contient uniquement le JAR serveur et le
manifeste. Installez une édition dans un répertoire version/cible vierge ; ne superposez pas
les archives légère et groupée. Le lanceur léger utilise
`JAVA_HOME/bin/java` quand JAVA_HOME est non vide, sinon le premier exécutable
`java` trouvé sur le PATH. Il nécessite Java 21 spécifiquement et vérifie l'exécutable
avant de créer l'état d'application. Un JAVA_HOME incorrect est une erreur même si
le PATH contient un autre Java fonctionnel. Par exemple :

```sh
JAVA_HOME=/absolute/java-21-home qwen serve --managed --open
```

Sur macOS, JAVA_HOME se termine généralement par `Contents/Home`. Un Java manquant ou incompatible
produit une erreur d'installation/configuration avant le téléchargement du JAR ; Qwen ne télécharge pas Java.
L'édition groupée utilise toujours son propre Java et ne revient pas au
Java de la machine si sa charge utile est endommagée.

### Mode pur Managed local (`--managed-only`)

Si vous souhaitez que Managed Local remplace le démon Node hérité au lieu d'exécuter
les deux tracks côte à côte, passez `--managed-only` avec `--managed` :

```sh
qwen serve --managed --managed-only --open
```

- **Quand l'utiliser** : Recommandé lorsque vous souhaitez un WebShell Managed uniquement
à track unique avec une empreinte mémoire plus faible, aucun `WorkspaceRegistry` hérité,
aucun bridge ACP hérité et aucun scan JSONL de `~/.qwen/projects`.
- **Différence par rapport à `--managed` dual-track** :
  - Démarre une passerelle pure Managed local légère au lieu du démon Local Node
    complet (`Mode: managed-only (no legacy local daemon)`).
  - WebShell affiche la surface de navigation Managed-only et inclut un bouton icône compact
    **Statut du service Local** dans la barre latérale pour inspecter l'état de préparation Java,
    la santé du Hosted Harness, le stockage H2/MySQL, les workers durables,
    la prise de contrôle de bail et les journaux tail expurgés (les passerelles externes
    `--managed-web-config` n'exposent pas les diagnostics locaux).
  - Conserve la compatibilité de découverte et de sonde de santé/statut de `qwen daemon`
    (`/health`, `/daemon/status` et `managedLocal.managedOnly: true` dans
    l'enregistrement de découverte).
- **Flags supportés** : `--managed`, `--managed-only`, `--managed-data-dir`,
  `--managed-approval-mode`, `--managed-db-url`, `--managed-db-username`,
  `--managed-db-password`, `--managed-db-password-file`, `--port`,
  `--hostname`, `--tls-cert`, `--tls-key`,
  `--allow-origin`, `--token`, `--require-auth`, `--web`, `--open`,
  `--no-open`, `--open-with-auth`, `--no-open-with-auth`, `--token-qr` et
  `--no-token-qr`. Passer `--managed-only` sans `--managed` échoue
  immédiatement, et les flags du démon Local hérité (`--workspace`,
  `--conversations-dir`, `--openai-logging-dir`, `--max-sessions`,
  `--event-ring-*`, `--memory-budget-mb`, `--rate-limit*`, etc.) sont rejetés
  fail-closed car aucun démon Local hérité n'est démarré.

Cette commande unique démarre à la fois le démon ordinaire et Managed Agent. Le même
WebShell liste les workspaces et sessions ordinaires et Managed ensemble sous Workspaces, avec un label Managed sur les workspaces Managed et sans onglets de mode d'exécution. Nouvelle session suit le workspace ou la conversation sélectionnée. Les sessions locales utilisent
les répertoires `--workspace` configurés (ou le répertoire de lancement si omis), tandis que les sessions Managed utilisent leurs
Workspaces créés par l'application ou des projets locaux explicitement importés. Les deux utilisent
la même origine navigateur authentifiée ;
vous n'avez pas besoin d'une deuxième commande démon ou page navigateur.

Dans **Ajouter un workspace**, choisissez **Local (daemon)** ou **Managed (Managed Agent)**
avant de soumettre. Le choix par défaut est le service de la conversation en cours.
Les lignes de workspace et **Nouvelle session** affichent ce service, et les nouvelles sessions héritent du
workspace sélectionné. Le support SSH workspace existant du démon reste
disponible ; l'enregistrement SSH Managed n'est pas intégré dans cette boîte de dialogue partagée.

Le terminal affiche une URL navigateur avec un fragment token. Traitez-le comme un
mot de passe pour la porte d'entrée. Le navigateur utilise le token pour authentifier chaque requête API ; les
clés de signature Java et les identifiants internes n'atteignent jamais le navigateur. Pour les
binds distants (`--hostname 0.0.0.0`), associez avec `--tls-cert` et `--tls-key` pour HTTPS /
WSS afin que les identifiants restent chiffrés sur le wire et que les API de contexte sécurisé du navigateur
fonctionnent. Pour une machine headless, omettez `--open` et ouvrez l'URL affichée manuellement
(ou passez `--open-with-auth` pour afficher l'URL avec fragment).

Le listener d'appairage Mobile access / Local Control du shell complet (`--local-control`)
n'est pas intégré au démarrage Managed et reste rejeté avec `--managed`. Pour
atteindre la page unifiée depuis un autre appareil, liez la porte d'entrée principale directement
avec `--hostname` et `--tls-cert`/`--tls-key` ; le démon ordinaire conserve son
comportement Local Control existant.

Le Harness utilise la configuration de modèle Qwen normale et les identifiants fournisseur.
Configurez un modèle en utilisant la configuration CLI Qwen habituelle avant d'envoyer votre premier
prompt. Files et Shell utilisent le mode d'approbation `default` (configurable en
`auto-edit` via `--managed-approval-mode auto-edit`) ; l'UI Managed demande
l'approbation avant une action qui la nécessite.

Une Managed Session avec capacité shell propose également **Terminal**. Le navigateur obtient
un ticket à usage unique et se connecte par la même porte d'entrée locale authentifiée.
C'est un shell humain, pas un outil de modèle : un opérateur autorisé peut exécuter
des commandes arbitraires en tant que compte OS du serveur sans approbation modèle
par commande. Le worker local n'a pas d'isolation conteneur, donc le lanceur est
réservé aux opérateurs auxquels vous faites confiance avec ce compte. Ce lanceur local active
toujours Terminal et ne fournit aucun opt-out. Le contrôle local restant est qui peut atteindre
la page affichée et son bearer token, pas si Terminal est activé. L'approbation shell
pour les actions de modèle n'est pas une autorisation de terminal.

Après un redémarrage, continuer une Session existante peut attendre que son bail
d'écriture SQL précédent expire (60 secondes par défaut). Conservez le répertoire de données original
et réessayez après cet intervalle ; redémarrer les processus n'efface pas la propriété.

### Cycle de vie en arrière-plan avec `qwen daemon`

Au lieu de garder un terminal au premier plan ouvert, vous pouvez exécuter et gérer une instance
Managed Agent locale en arrière-plan avec `qwen daemon` :

```sh
# Démarrer en arrière-plan et attendre jusqu'à prêt (loopback utilise le token state.json par défaut)
qwen daemon start --managed --wait

# Répertoire de données personnalisé optionnel, mode d'approbation et configuration MySQL externe
qwen daemon start --managed \
  --managed-data-dir /absolute/private/data \
  --managed-approval-mode auto-edit \
  --managed-db-url 'jdbc:mysql://127.0.0.1:3306/qwen_managed_agent?useSSL=false&allowPublicKeyRetrieval=true' \
  --managed-db-username qwen_managed \
  --managed-db-password-file /absolute/path/mysql.pw \
  --port 4170 \
  --wait

# Inspecter les démons en cours ([managed-local] ou [managed-local:only], --detail affiche db=h2|mysql(...), métadonnées complètes dans --json)
qwen daemon status
qwen daemon status --detail
qwen daemon status --json

# Suivre les journaux front-door, serveur Java ou Hosted Harness
qwen daemon logs --port 4170 --source daemon --follow
qwen daemon logs --port 4170 --source server --lines 100
qwen daemon logs --port 4170 --source harness --follow

# Arrêt gracieux (fenêtre de 75s couvrant la porte d'entrée + arrêt séquentiel Harness & Java)
qwen daemon stop --port 4170

# Redémarrer sur place, rejouer le port enregistré, hostname, répertoire de données, mode d'approbation et workspaces
# (les instances MySQL nécessitent les flags --managed-db-*, QWEN_MANAGED_LOCAL_DB_* ou les paramètres managed.database correspondant à la cible liée)
qwen daemon restart --port 4170
```

- **Authentification** : Sur loopback (`127.0.0.1`, `::1`, `localhost`), `qwen daemon start --managed`
  et `qwen daemon restart` permettent d'omettre `--token` / `QWEN_SERVER_TOKEN` et
  réutilisent le `publicToken` persisté dans `state.json`. Sur les binds non-loopback
  (`--hostname 0.0.0.0`, etc.), un `--token` ou `QWEN_SERVER_TOKEN` explicite est
  toujours requis. Passer `--save-token` nécessite toujours un token explicite.
- **Configuration et hygiène de la base de données** : `qwen daemon start --managed`
  et `qwen daemon restart` acceptent `--managed-db-url`, `--managed-db-username`,
  `--managed-db-password` et `--managed-db-password-file` (les chemins de fichier de mot de passe
  relatifs sont résolus par rapport au répertoire de travail de l'appelant, et le CLI
  `--managed-db-password` est transmis au processus enfant détaché via
  `QWEN_MANAGED_LOCAL_DB_PASSWORD` au lieu de l'`argv` enfant tout en émettant un
  avertissement dans la liste des processus). Un `managed.database.passwordFile` relatif dans les paramètres
  se résout par rapport au répertoire de travail de l'instance détachée (le primaire
  `--workspace` pour dual-track, ou le répertoire de l'appelant pour `--managed-only`) ;
  privilégiez les chemins absolus. Les variables hôte `QWEN_MANAGED_LOCAL_DB_*` sont préservées
  dans le processus Managed détaché, tandis que les marqueurs de session parent et d'attribution
  privée sont supprimés.
- **Gardes de sécurité** : Les enregistrements de découverte stockent uniquement les métadonnées
  de base de données non secrètes (`databaseEngine`, `databaseTarget` assaini et si un mot de passe
  a été défini) et ne stockent jamais de tokens, clés de signature ou identifiants de base de données.
  `daemon start --managed` valide la configuration MySQL avant de lancer et refuse de lancer
  une deuxième instance contre un `dataDirectory` déjà actif. `daemon restart` vérifie
  la configuration MySQL, la compatibilité de cible, la protection par mot de passe et la compatibilité
  des métadonnées/répertoire de stockage en lecture seule avant d'arrêter le démon actif
  (ainsi un démon MySQL n'est jamais arrêté lorsque les identifiants de remplacement sont manquants,
  pointent vers un catalogue différent, un mot de passe vide remplacerait une instance protégée par mot de passe,
  un enregistrement pré-upgrade dont la liaison MySQL est uniquement sur disque redémarrerait avec un mot de passe omis
  plutôt qu'une source de mot de passe vide explicite, le répertoire de données enregistré est un lien symbolique
  ou non-répertoire, le mot de passe résolu contient des octets NUL, ou ses métadonnées de stockage enregistrées
  sont corrompues ou appartiennent à H2), refuse les instances HTTPS et refuse les redémarrages auto-terminants
  invoqués depuis un shell hébergé par ce démon. `daemon logs --source server|harness` rejette
  les répertoires ou fichiers de journal liés par symlink.

## Workspaces et données persistantes
fonctionne également : extrayez-le et exécutez `./qwen-code/bin/qwen serve --managed --open`.

Le démon de porte d'entrée se lie à `127.0.0.1:4170` par défaut. Utilisez `--port 0` pour
un port disponible, ou sélectionnez un port fixe. Gardez le terminal ouvert ; Ctrl+C arrête
le démon ordinaire, le service Java et le Harness. systemd est optionnel pour
les déploiements gérés par l'opérateur et n'est pas utilisé par cette commande.
Un port public occupé suit la tentative de port proche bornée du démon ordinaire ;
utilisez l'adresse navigateur imprimée par le lanceur.

### Options du démon de porte d'entrée (bind distant, HTTPS, auth, workspaces, réglage)

Les invocations front-door existantes de `qwen serve` peuvent ajouter `--managed` directement sans
proxy inverse externe. Par exemple :

```sh
QWEN_SERVER_TOKEN=your-frontdoor-token \
qwen serve --managed \
  --hostname 0.0.0.0 \
  --port 4170 \
  --tls-cert /path/to/cert.pem \
  --tls-key /path/to/key.pem \
  --allow-origin https://app.example \
  --workspace /path/to/primary-repo \
  --workspace /path/to/secondary-repo \
  --max-sessions 64 \
  --memory-budget-mb 8192 \
  --managed-approval-mode auto-edit
```

- **Réseau & TLS** : `--hostname` (y compris le non-loopback `0.0.0.0`, les IPs LAN, ou
  `::`), `--tls-cert`, `--tls-key` et `--allow-origin` s'appliquent **uniquement** au
  listener front-door fusionné. Le plan de contrôle Java, le Hosted Harness et le
  Runtime Broker intégré restent toujours épinglés sur le loopback `127.0.0.1`.
- **Authentification** : La précédence du bearer token front-door est `--token` >
  `QWEN_SERVER_TOKEN` non vide > `publicToken` persisté dans `state.json`.
  Remplacer le token front-door ne modifie jamais `state.json`. Qu'il soit lié au
  loopback ou à une interface distante, la porte d'entrée fusionnée applique toujours
  `requireAuth: true` (`--no-require-auth` est rejeté). Les clés de signature Java et
  les identifiants internes ne quittent jamais la porte d'entrée.
- **Multi-workspace** : `--workspace` (répétable ; le premier est primaire, par défaut
  `process.cwd()`) enregistre uniquement les workspaces Local Daemon. Les Workspaces Managed
  n'importent jamais automatiquement `--workspace` ; ajoutez les répertoires existants à Managed explicitement
  depuis l'UI.
- **Réglage front-door** : Les options démon courantes telles que `--event-ring-size`,
  `--event-ring-max-bytes`, `--compacted-replay-max-bytes`,
  `--max-journal-events`, `--max-journal-bytes`, `--max-sessions`,
  `--max-total-sessions`, `--max-sessions-per-child`,
  `--max-pending-prompts-per-session`, `--max-connections`,
  `--max-sse-connections`, `--load-admission` / `--no-load-admission`,
  `--memory-budget-mb`, `--memory-pressure-mode`, `--child-heap-mode`,
  `--initialize-timeout-ms`, `--session-restore-timeout-ms`,
  `--session-reap-interval-ms`, `--session-idle-timeout-ms`,
  `--session-prompt-settled-close-grace-ms`, `--writer-idle-timeout-ms`,
  `--channel-idle-timeout-ms`, `--prompt-deadline-ms`,
  `--permission-response-timeout-ms`, `--openai-logging-dir`,
  `--conversations-dir`, `--mcp-client-budget`, `--mcp-budget-mode`,
  `--rate-limit*` et `--token-qr` / `--no-token-qr` sont transmises au démon
  front-door. Les limites de réglage, la syntaxe du hostname et la lisibilité des certificats/clés TLS sont
  validées avant que le répertoire d'état ne soit verrouillé ou que les services privés ne soient lancés.
- **Mode d'approbation** : `--managed-approval-mode` configure le défaut de déploiement
  pour les Sessions Hosted Managed (`default` ou `auto-edit`, défaut `default`).
  Parce que Managed local active le Hosted Workspace Shell, `yolo` est rejeté comme
  défaut de déploiement ; sélectionnez Full Access (`yolo`) par session dans WebShell lorsque
  nécessaire.
- **Modes conflictuels rejetés** : `--profile`, `--no-web`, `--no-require-auth`,
  `--no-http-bridge`, `--managed-web-config`, `--oauth-config`,
  `--experimental-paired-engines`, `--managed-runtime-broker-*`, `--local-control`,
  `--join`, `--agent-host-*`, `--channel` et `--enable-session-shell` ne peuvent pas être
  combinés avec `--managed`.

Cette commande unique démarre à la fois le démon ordinaire et Managed Agent. Le même
WebShell liste les workspaces et sessions ordinaires et Managed ensemble sous Workspaces, avec un label Managed sur les workspaces Managed et sans onglets de mode d'exécution. Nouvelle session suit le workspace ou la conversation sélectionnée. Les sessions locales utilisent
les répertoires `--workspace` configurés (ou le répertoire de lancement si omis), tandis que les sessions Managed utilisent leurs
Workspaces créés par l'application ou des projets locaux explicitement importés. Les deux utilisent
la même origine navigateur authentifiée ;
vous n'avez pas besoin d'une deuxième commande démon ou page navigateur.

Dans **Ajouter un workspace**, choisissez **Local (daemon)** ou **Managed (Managed Agent)**
avant de soumettre. Le choix par défaut est le service de la conversation en cours.
Les lignes de workspace et **Nouvelle session** affichent ce service, et les nouvelles sessions héritent du
workspace sélectionné. Le support SSH workspace existant du démon reste
disponible ; l'enregistrement SSH Managed n'est pas intégré dans cette boîte de dialogue partagée.

Le terminal affiche une URL navigateur avec un fragment token. Traitez-le comme un
mot de passe pour la porte d'entrée. Le navigateur utilise le token pour authentifier chaque requête API ; les
clés de signature Java et les identifiants internes n'atteignent jamais le navigateur. Pour les
binds distants (`--hostname 0.0.0.0`), associez avec `--tls-cert` et `--tls-key` pour HTTPS /
WSS afin que les identifiants restent chiffrés sur le wire et que les API de contexte sécurisé du navigateur
fonctionnent. Pour une machine headless, omettez `--open` et ouvrez l'URL affichée manuellement
(ou passez `--open-with-auth` pour afficher l'URL avec fragment).

Le listener d'appairage Mobile access / Local Control du shell complet (`--local-control`)
n'est pas intégré au démarrage Managed et reste rejeté avec `--managed`. Pour
atteindre la page unifiée depuis un autre appareil, liez la porte d'entrée principale directement
avec `--hostname` et `--tls-cert`/`--tls-key` ; le démon ordinaire conserve son
comportement Local Control existant.

Le Harness utilise la configuration de modèle Qwen normale et les identifiants fournisseur.
Configurez un modèle en utilisant la configuration CLI Qwen habituelle avant d'envoyer votre premier
prompt. Files et Shell utilisent le mode d'approbation `default` (configurable en
`auto-edit` via `--managed-approval-mode auto-edit`) ; l'UI Managed demande
l'approbation avant une action qui la nécessite.

Une Managed Session avec capacité shell propose également **Terminal**. Le navigateur obtient
un ticket à usage unique et se connecte par la même porte d'entrée locale authentifiée.
C'est un shell humain, pas un outil de modèle : un opérateur autorisé peut exécuter
des commandes arbitraires en tant que compte OS du serveur sans approbation modèle
par commande. Le worker local n'a pas d'isolation conteneur, donc le lanceur est
réservé aux opérateurs auxquels vous faites confiance avec ce compte. Ce lanceur local active
toujours Terminal et ne fournit aucun opt-out. Le contrôle local restant est qui peut atteindre
la page affichée et son bearer token, pas si Terminal est activé. L'approbation shell
pour les actions de modèle n'est pas une autorisation de terminal.

Après un redémarrage, continuer une Session existante peut attendre que son bail
d'écriture SQL précédent expire (60 secondes par défaut). Conservez le répertoire de données original
et réessayez après cet intervalle ; redémarrer les processus n'efface pas la propriété.

## Workspaces et données persistantes

Le répertoire de données privé par défaut est `<Qwen home>/managed-local`, normalement
`~/.qwen/managed-local`. Remplacez avec :

```sh
qwen serve --managed --managed-data-dir /absolute/private/data --open
```

Le répertoire doit être en dehors de chaque worktree Git de projet (les chemins `~/` sont
développés par rapport à votre répertoire home), ne peut pas être votre répertoire home ou
Qwen home lui-même, ne peut pas être à l'intérieur d'un répertoire de métadonnées `.git`, et ne
doit pas contenir le séparateur de liste de chemins de la plateforme (`:` sur POSIX, `;` sur
Windows). Si votre répertoire home lui-même (`~/.git`) ou un `~/.qwen` non-symlink
(`~/.qwen/.git`) contient des métadonnées Git — par exemple un dépôt de dotfiles — un
répertoire de données non suivi en dessous est autorisé et automatiquement isolé avec un
`.gitignore` privé (`*`) et `GIT_CEILING_DIRECTORIES` ; les données suivies dans l'index,
`HEAD`, toute branche, tag ou ref distante, l'historique accessible, ou les pseudo-refs (par
exemple, un chemin que `git reset --hard` pourrait restaurer) et les dépôts de projet
restent rejetés. Supprimer le suivi courant n'efface pas l'historique accessible ;
si le chemin a déjà été commité ici, réécrivez cet historique ou choisissez un
répertoire de données différent. Un seul lanceur peut l'utiliser à
la fois ; Java détient également un verrou de fichier de base de données exclusif. Les ports de service privés
et les identifiants restent stables à travers les redémarrages. Un port privé occupé par
une autre application provoque l'échec du démarrage ; choisissez un répertoire de données frais différent
ou arrêtez le service en conflit plutôt que de modifier les faits persistés.

Le démarrage crée un Workspace par défaut possédé par l'application et son OWNER grant
via l'API Workspace idempotente existante. Pour utiliser un projet local existant,
ouvrez **Workspace → Choisir un répertoire existant**, parcourez ou entrez son chemin
absolu, puis ajoutez le dossier. Le service accorde l'accès OWNER et conserve les fichiers existants en place. Les nouvelles tâches démarrent dans le projet sélectionné. Les nouveaux imports sont des répertoires externes partagés : des installations locales indépendantes peuvent importer le même projet sans transférer son parent ni remplacer un marqueur de stockage global existant. Le parent reste la limite partagée de navigation et de disposition worktree dans chaque installation. Vous pouvez également créer un Workspace vide.

Le répertoire de lancement (ou tout répertoire `--workspace` passé sur la ligne de
commande) reste disponible pour les sessions Local uniquement et n'est jamais importé
dans le stockage Managed automatiquement ; sélectionnez les projets locaux pour Managed explicitement dans l'UI. Les nouvelles métadonnées d'import sont privées à l'installation sous `runtime/imported-projects/<storage ID>/.qwen-managed-storage.json` ; préservez-les avec le répertoire de données Managed complet. Les imports existants et le stockage possédé par l'application conservent leur contrat de marqueur antérieur ; ne modifiez pas, ne supprimez pas, ne stash ou ne commitez pas ces marqueurs. Les fichiers de projet importés restent en dehors du répertoire de données Managed privé et nécessitent leur propre sauvegarde.

Les projets partagés permettent les mêmes conflits d'édition que des terminaux indépendants. Utilisez des worktrees indépendants pour isoler les modifications. La migration de stockage entier, la récupération physique et le rewind exclusif d'historique de fichiers ne sont pas disponibles pour les nouveaux imports partagés ; la récupération des propres processus Runtime de cette installation reste disponible. Les imports antérieurs ne sont pas convertis automatiquement. Voir la [conception des projets partagés](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-28-managed-local-shared-projects.md).

L'historique de session Local continue d'utiliser le stockage Qwen ordinaire. Il est séparé
du répertoire de données Managed et n'est pas inclus dans une sauvegarde Managed uniquement.

Préservez le répertoire de données complet ensemble, y compris `state.json`,
`database/`, `runtime/`, `worker-home/` et `workspaces/`. Soldez ou annulez
le travail actif, fermez ses Sessions, puis arrêtez l'application avant de faire une
sauvegarde du système de fichiers. Les workers durables originaux peuvent survivre à une sortie du plan de contrôle ;
confirmez que tous les writers de Workspace se sont arrêtés. Une exécution inconnue nécessite
la procédure de récupération original-owner existante avant une sauvegarde hors ligne.
Les identifiants, la base de données, l'historique worker et l'identité Workspace appartiennent à la même
installation. Restaurer uniquement un sous-ensemble
peut fermer l'admission de récupération. Le démarrage ne recrée pas un marqueur manquant ni
ne remplace des identifiants corrompus. Les diagnostics de service sont dans `logs/`.

macOS supporte les workers natifs et l'adoption durable au même boot. La récupération de reboot
whole-host de confiance reste désactivée dans le lanceur local. Les résultats d'outils inconnus
conservent les règles de récupération original-owner existantes et ne sont jamais rejoués aveuglément.
Ce mode n'ajoute pas de démarrage automatique au login ni n'empêche la mise en veille du portable.

## Construire une distribution

Ces commandes sont pour les builders de release, pas les utilisateurs finaux. Construisez le CLI et le serveur Java
depuis le même checkout avec Node 22+, Java 21 et Maven 3.8.9+ :

```sh
corepack pnpm install --frozen-lockfile
npm run build
npm run typecheck
npm run bundle
npm run prepare:package
mvn -f packages/sdk-java/qwencode/pom.xml -DskipTests -Dgpg.skip=true install
mvn -f packages/managed-agent-server/pom.xml verify
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --jre-home /verified/java-21-home \
  --out-dir /output/managed-runtime
```

Le builder de runtime a uniquement besoin du JAR serveur correspondant, du runtime Java et de la version CLI
de ce checkout. Il ne nécessite pas d'assets CLI construits ni d'archive Node.
Par défaut il écrit dans
`packages/managed-agent-server/server/target/managed-runtime`, en dehors des assets CLI
`dist/`. Il émet l'archive runtime et un fichier `.sha256` par archive. Le
CLI normal est construit/publié séparément.

Construisez le runtime léger en utilisant le même JAR serveur avec `--without-jre`
au lieu de `--jre-home` :

```sh
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --without-jre \
  --out-dir /output/managed-runtime
```

Cela émet `qwen-code-managed-runtime-lite-darwin-arm64.tar.gz` et sa somme de contrôle.
Le builder léger n'a besoin d'aucune entrée Java. Pour une distribution complète en option :

```sh
npm run package:standalone -- \
  --target darwin-arm64 \
  --node-archive /verified/node-v22-darwin-arm64.tar.gz \
  --managed-server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --managed-jre-home /verified/java-21-home \
  --out-dir /output/managed-local
```

Utilisez le runtime home extrait complet contenant `bin/java`, `lib/modules`,
`release` et `legal/`. Un JRE macOS peut placer cela sous `Contents/Home`.
Le builder vérifie la version majeure Java, l'OS et l'architecture, inclut ses
licences, et enregistre le SHA-256 du serveur et la version CLI correspondante dans
le manifeste de charge utile. Le standalone complet utilise `lib/managed-runtime/` et
émet `SHA256SUMS`. Vérifiez les sommes de contrôle de l'éditeur des entrées runtime avant de construire.
L'exécution managed Windows et Bun est refusée ; le lanceur nécessite Node 22+.

Pour un emplacement de runtime explicite,
`QWEN_MANAGED_LOCAL_RUNTIME_DIR=/absolute/managed-runtime` pointe le CLI local
directement vers un répertoire contenant `manifest.json` et `server.jar`
(plus `jre/` pour l'édition groupée).
Il prend le pas sur la charge utile colocalisée et l'installation Qwen-home versionnée.
Une charge utile colocalisée existante prend le pas sur l'installation Qwen-home.
Une charge utile sélectionnée invalide ou incomplète n'est jamais remplacée par une autre.
Une charge utile explicitement sélectionnée manquante, une mauvaise version CLI, cible,
version majeure Java ou somme de contrôle serveur échoue avant que les enfants ne démarrent. Seul un cache
par défaut manquant déclenche l'installation du JAR ; les charges utiles endommagées existantes ne sont pas remplacées.
Maven n'est jamais exécuté pendant le démarrage de l'application.

## Publier le JAR de première utilisation

Le workflow `Release Managed server runtime` construit depuis un tag de release CLI
déjà publié, en utilisant le SDK et le serveur depuis cette révision source exacte. Une
exécution manuelle doit être dispatchée depuis `main` et par défaut en dry run. Il vérifie
le module CLI et Java, construit le profil `central-release`, et conserve le
JAR et la somme de contrôle comme artifacts de workflow sans modifier les dépôts publics.
Le workflow sélectionne le build `-exec.jar` lorsqu'il est présent et revient au
JAR principal pour les tags plus anciens ; le nom public versionné du JAR reste inchangé.

Après avoir vérifié le dry run, les opérateurs de release peuvent exécuter le même tag avec
`dry_run=false` via l'environnement protégé `production-release`. Le
workflow définit la version d'artifact serveur à la version CLI, publie
le JAR exécutable vérifié plus son `.sha256` via cette GitHub Release et le
miroir OSS versionné existant, et vérifie les deux canaux de téléchargement publics par rapport
aux bytes stagés. Les assets existants sont comparés octet par octet et ne sont jamais remplacés
par du contenu différent.
Les événements de release CLI publiés exécutent également ce workflow automatiquement.

La distribution runtime nécessite les identifiants d'upload OSS existants et l'accès
aux releases GitHub. Elle n'a pas besoin des identifiants de publication Central ni d'une clé
privée GPG, et ne vérifie, ne publie ni n'attend la coordonnée serveur sur Central.
Maven construit et vérifie entièrement le SDK et le serveur, y compris la résolution
de dépendances normale. Le profil `central-release` existant peut
être utilisé séparément pour la publication Maven signée lorsque nécessaire ; cette opération
ne bloque pas la livraison runtime.

Le CLI télécharge depuis OSS/GitHub, pas Maven Central. Il ne résout pas le
SDK comme une dépendance utilisateur séparée : le JAR serveur exécutable inclut ses dépendances
Java. Les assets runtime doivent exister pour la release CLI exacte avant que le
téléchargement de première utilisation ne réussisse. La validation locale de cette PR ne publie pas ces
assets ni ne contourne l'environnement de release de production.

## Utiliser une base de données MySQL externe ou locale (optionnel)

Par défaut `qwen serve --managed` stocke l'état du plan de contrôle dans la base de données
fichier H2 intégrée sous `<dataDir>/database/managed.mv.db`. Pour utiliser une instance
MySQL 8+ locale, Docker, LAN ou cloud existante à la place, préparez d'abord une base de données
application dédiée vide et un utilisateur :

```sql
CREATE DATABASE qwen_managed_agent
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'qwen_managed' @'%' IDENTIFIED BY 'replace-with-strong-password';
GRANT ALL PRIVILEGES ON qwen_managed_agent.* TO 'qwen_managed' @'%';
GRANT SELECT ON performance_schema.user_variables_by_thread TO 'qwen_managed' @'%';
FLUSH PRIVILEGES;
```

Puis démarrez `qwen serve --managed` avec un **`--managed-data-dir` dédié** (ne
réutilisez pas un répertoire de données précédemment initialisé pour H2 ou un catalogue MySQL
différent). Les URLs loopback et distantes `jdbc:mysql://` / `jdbc:mysql+srv://` sont
supportées ; le plan de contrôle Java se lie toujours uniquement à `127.0.0.1` avec
authentification signée et workers de processus local, et configure automatiquement
`STRICT_TRANS_TABLES`, `READ COMMITTED`, des timeouts bornés et le cache de statements Connector/J.

### Sources de configuration et précédence

La précédence est **flags CLI > variables d'environnement dédiées > `~/.qwen/settings.json` (`managed.database`) > H2 intégré**.
Les variables d'environnement ambiantes `SPRING_DATASOURCE_*` sur l'hôte continuent d'être
nettoyées afin que les projets Spring non liés ne redirigent jamais le stockage Managed local.

1. **Flags CLI + variable d'environnement (recommandé pour les exécutions ponctuelles ou scriptées)** :

   ```sh
   QWEN_MANAGED_LOCAL_DB_PASSWORD='replace-with-strong-password' \
   qwen serve --managed \
     --managed-data-dir ~/.qwen/managed-local-mysql \
     --managed-db-url 'jdbc:mysql://127.0.0.1:3306/qwen_managed_agent?useSSL=false&allowPublicKeyRetrieval=true' \
     --managed-db-username qwen_managed \
     --open
   ```

   Ou chargez le mot de passe depuis un fichier owner-only (`chmod 600`) avec
   `--managed-db-password-file /path/to/mysql.pw` (ou
   `QWEN_MANAGED_LOCAL_DB_PASSWORD_FILE`). `--managed-db-password` est aussi
   supporté, mais émet un avertissement stderr car les arguments CLI sont visibles dans
   les listes de processus.

2. **Variables d'environnement dédiées** :
   - `QWEN_MANAGED_LOCAL_DB_URL`
   - `QWEN_MANAGED_LOCAL_DB_USERNAME`
   - `QWEN_MANAGED_LOCAL_DB_PASSWORD` (mutuellement exclusif avec `*_FILE`)
   - `QWEN_MANAGED_LOCAL_DB_PASSWORD_FILE`

3. **Paramètres opérateur (`~/.qwen/settings.json`)** :

   ```json
   {
     "managed": {
       "database": {
         "url": "jdbc:mysql://127.0.0.1:3306/qwen_managed_agent",
         "username": "qwen_managed",
         "passwordEnv": "MY_MYSQL_PASSWORD"
       }
     }
   }
   ```

   `managed.database` supporte `url`, `username` et une source de mot de passe mutuellement exclusive
   (`passwordEnv`, `passwordFile` ou `password`). Comme
   `managed.javaHome`, `managed.database` est restreint aux scopes User/System
   et ignoré lorsqu'il est défini dans le `.qwen/settings.json` d'un dépôt.

### Gardes-fous et sauvegardes en mode MySQL

- **Les identifiants ne doivent pas être intégrés dans l'URL JDBC** : `userinfo @host` et
  les paramètres de requête `user=`/`password=` sont rejetés ; passez les identifiants via les
  options username/password dédiées à la place.
- **Pas de mélange H2/MySQL dans un seul répertoire de données** : `storage-meta.json` enregistre le
  moteur de base de données lié et la cible assainie (`mysql://host:port/database`).
  Tenter de rouvrir un répertoire H2 en mode MySQL, rouvrir un répertoire MySQL
  en mode H2, ou changer de catalogues MySQL dans le même `--managed-data-dir` échoue
  fail closed afin que les workspaces, `state.json` et les workers durables restent cohérents.
- **Sauvegardes et mises à niveau de schéma** : Flyway initialise automatiquement un catalogue
  vide et applique les mises à niveau incrémentales de schéma au démarrage (les rétrogradations ne sont
  pas supportées). Les snapshots automatiques de fichier H2 sont sautés en mode MySQL ; sauvegardez
  le catalogue MySQL avec `mysqldump` à côté du répertoire de données Managed.
- **Pas de migration automatique H2 → MySQL** : Les données H2 existantes restent intactes dans
  leur propre répertoire de données ; MySQL démarre contre son propre catalogue et répertoire de données.

macOS supporte les workers natifs et l'adoption durable au même boot. La récupération de reboot
whole-host de confiance reste désactivée dans le lanceur local. Les résultats d'outils inconnus
conservent les règles de récupération original-owner existantes et ne sont jamais rejoués aveuglément.
Ce mode n'ajoute pas de démarrage automatique au login ni n'empêche la mise en veille du portable.

## Construire une distribution

Ces commandes sont pour les builders de release, pas les utilisateurs finaux. Construisez le CLI et le serveur Java
depuis le même checkout avec Node 22+, Java 21 et Maven 3.8.9+ :

```sh
corepack pnpm install --frozen-lockfile
npm run build
npm run typecheck
npm run bundle
npm run prepare:package
mvn -f packages/sdk-java/qwencode/pom.xml -DskipTests -Dgpg.skip=true install
mvn -f packages/managed-agent-server/pom.xml verify
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server-local/target/qwen-managed-agent-server-local-0.1.0-alpha-exec.jar \
  --jre-home /verified/java-21-home \
  --out-dir /output/managed-runtime
```

Le builder de runtime a uniquement besoin du JAR serveur correspondant, du runtime Java et de la version CLI
de ce checkout. Il ne nécessite pas d'assets CLI construits ni d'archive Node.
Par défaut il écrit dans
`packages/managed-agent-server/server/target/managed-runtime`, en dehors des assets CLI
`dist/`. Il émet l'archive runtime et un fichier `.sha256` par archive. Le
CLI normal est construit/publié séparément.

Construisez le runtime léger en utilisant le même JAR serveur avec `--without-jre`
au lieu de `--jre-home` :

```sh
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server-local/target/qwen-managed-agent-server-local-0.1.0-alpha-exec.jar \
  --without-jre \
  --out-dir /output/managed-runtime
```

Cela émet `qwen-code-managed-runtime-lite-darwin-arm64.tar.gz` et sa somme de contrôle.
Le builder léger n'a besoin d'aucune entrée Java. Pour une distribution complète en option :

```sh
npm run package:standalone -- \
  --target darwin-arm64 \
  --node-archive /verified/node-v22-darwin-arm64.tar.gz \
  --managed-server-jar packages/managed-agent-server/server-local/target/qwen-managed-agent-server-local-0.1.0-alpha-exec.jar \
  --managed-jre-home /verified/java-21-home \
  --out-dir /output/managed-local
```

Utilisez le runtime home extrait complet contenant `bin/java`, `lib/modules`,
`release` et `legal/`. Un JRE macOS peut placer cela sous `Contents/Home`.
Le builder vérifie la version majeure Java, l'OS et l'architecture, inclut ses
licences, et enregistre le SHA-256 du serveur et la version CLI correspondante dans
le manifeste de charge utile. Le standalone complet utilise `lib/managed-runtime/` et
émet `SHA256SUMS`. Vérifiez les sommes de contrôle de l'éditeur des entrées runtime avant de construire.
L'exécution managed Windows et Bun est refusée ; le lanceur nécessite Node 22+.

Pour un emplacement de runtime explicite,
`QWEN_MANAGED_LOCAL_RUNTIME_DIR=/absolute/managed-runtime` pointe le CLI local
directement vers un répertoire contenant `manifest.json` et `server.jar`
(plus `jre/` pour l'édition groupée).
Il prend le pas sur la charge utile colocalisée et l'installation Qwen-home versionnée.
Une charge utile colocalisée existante prend le pas sur l'installation Qwen-home.
Une charge utile sélectionnée invalide ou incomplète n'est jamais remplacée par une autre.
Une charge utile explicitement sélectionnée manquante, une mauvaise version CLI, cible,
version majeure Java ou somme de contrôle serveur échoue avant que les enfants ne démarrent. Seul un cache
par défaut manquant déclenche l'installation du JAR ; les charges utiles endommagées existantes ne sont pas remplacées.
Maven n'est jamais exécuté pendant le démarrage de l'application.

## Publier le JAR de première utilisation

Le workflow `Release Managed server runtime` construit depuis un tag de release CLI
déjà publié, en utilisant le SDK et le serveur depuis cette révision source exacte. Une
exécution manuelle doit être dispatchée depuis `main` et par défaut en dry run. Il vérifie
le module CLI et Java, construit le profil `central-release`, et conserve le
JAR et la somme de contrôle comme artifacts de workflow sans modifier les dépôts publics.
Le workflow sélectionne le build `-exec.jar` lorsqu'il est présent et revient au
JAR principal pour les tags plus anciens ; le nom public versionné du JAR reste inchangé.

Après avoir vérifié le dry run, les opérateurs de release peuvent exécuter le même tag avec
`dry_run=false` via l'environnement protégé `production-release`. Le
workflow définit la version d'artifact serveur à la version CLI, publie
le JAR exécutable vérifié plus son `.sha256` via cette GitHub Release et le
miroir OSS versionné existant, et vérifie les deux canaux de téléchargement publics par rapport
aux bytes stagés. Les assets existants sont comparés octet par octet et ne sont jamais remplacés
par du contenu différent. Les événements de release CLI publiés exécutent également ce workflow
automatiquement.

La distribution runtime nécessite les identifiants d'upload OSS existants et l'accès
aux releases GitHub. Elle n'a pas besoin des identifiants de publication Central ni d'une clé
privée GPG, et ne vérifie, ne publie ni n'attend la coordonnée serveur sur Central.
Maven construit et vérifie entièrement le SDK et le serveur, y compris la résolution
de dépendances normale. Le profil `central-release` existant peut
être utilisé séparément pour la publication Maven signée lorsque nécessaire ; cette opération
ne bloque pas la livraison runtime.

Le CLI télécharge depuis OSS/GitHub, pas Maven Central. Il ne résout pas le
SDK comme une dépendance utilisateur séparée : le JAR serveur exécutable inclut ses dépendances
Java. Les assets runtime doivent exister pour la release CLI exacte avant que le
téléchargement de première utilisation ne réussisse. La validation locale de cette PR ne publie pas ces
assets ni ne contourne l'environnement de release de production.

Voir le [design](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-20-managed-local-serve.md) bilingue et le
[design du mode pur Managed local](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-12-18-managed-local-managed-only.md)
pour les limites de propriété et les critères de validation, et la
[référence serveur Java](https://github.com/QwenLM/qwen-code/blob/main/packages/managed-agent-server/README.md) pour
les déploiements MySQL orientés opérateur.