# Modèles de lancement locaux pour `qwen serve`

Modèles de référence pour exécuter `qwen serve` en tant que processus d'arrière-plan persistant sur un poste de développeur. Pour une utilisation locale en arrière-plan ordinaire, commencez par les commandes de cycle de vie intégrées `qwen daemon start` dans le [guide de gestion du démon](./qwen-serve-manage.md#inspect-and-control-a-local-daemon). Utilisez ces modèles lorsque vous avez besoin de la supervision d'un gestionnaire de services, d'un démarrage après redémarrage, ou d'une configuration de journalisation personnalisée. Consultez les [notes de déploiement et de sécurité](./qwen-serve.md#before-you-expose-it) avant d'exposer le listener au-delà du loopback.

> **Public cible** : développeurs qui veulent que le démon fonctionne même après un redémarrage, avec des journaux stockés de manière durable, et une gestion propre du `restart-on-failure`. Si vous n'avez besoin du démon que pour la durée d'une session shell unique, un simple `qwen serve` (au premier plan, Ctrl-C pour arrêter) suffit ; si vous avez seulement besoin d'un processus local détaché, `qwen daemon start` est plus simple.

Pour l'accès depuis un téléphone, testez d'abord [Contrôle local et HTTPS](./qwen-serve-mobile.md) au premier plan. Les modèles ci-dessous n'activent pas le Contrôle local.

## Générer un jeton porteur (une fois)

```bash
openssl rand -hex 32 > ~/.qwen-serve-token  # exemple de chemin géré par l'utilisateur
chmod 600 ~/.qwen-serve-token
export QWEN_SERVER_TOKEN="$(cat ~/.qwen-serve-token)"
```

Le chemin et le nom de fichier ci-dessus sont des exemples pour ces modèles de gestionnaire de services, pas un emplacement intégré que Qwen Code découvre automatiquement. Les démons démarrés via `qwen daemon start` peuvent à la place activer le sidecar intégré `--save-token` et la commande `qwen daemon token` ; consultez [Inspecter et contrôler un démon local](./qwen-serve-manage.md#inspect-and-control-a-local-daemon). Les modèles systemd et launchd ci-dessous passent toujours le jeton explicitement car ils invoquent `qwen serve` directement. Consultez [Authentification](./qwen-serve-security.md#authentication) pour les règles de sélection du jeton.

> **Limitez cet `export` à la session shell en cours uniquement.** Ne l'ajoutez pas à `~/.bashrc` / `~/.zshrc` — un export au niveau du profil expose le jeton d'authentification à chaque processus lancé depuis ce shell (sous-processus IDE, débogueurs navigateur, scripts `npm` de projets non liés). Pour les configurations persistantes, utilisez les mécanismes `EnvironmentFile=` de systemd / `EnvironmentVariables` de launchd ci-dessous — les deux limitent le jeton au seul processus démon.

Le démon lit le jeton d'authentification soit depuis `--token <valeur>` en ligne de commande, soit depuis la variable d'environnement `QWEN_SERVER_TOKEN` (les espaces sont supprimés dans les deux cas). Le constructeur `DaemonClient` du SDK TypeScript utilise `QWEN_SERVER_TOKEN` comme solution de repli lorsqu'aucune option `token` n'est passée (repli PR 27 — les clients avec la variable d'environnement définie n'ont jamais besoin de transmettre la valeur dans leur script).

Un seul `export` au niveau du shell couvre à la fois le démarrage du serveur et la construction du client SDK (gardez-le simplement limité à la session, comme indiqué ci-dessus).

## Cycle de vie des espaces de travail et limites de processus

Un seul démon peut héberger plusieurs environnements d'exécution isolés sous le même listener.
Répétez `--workspace` avec des répertoires absolus pour créer des environnements
d'exécution explicites au démarrage ; le premier est primaire. Les environnements
primaires et autres environnements statiques/explicites au démarrage ne peuvent pas
être retirés sans redémarrer le processus.

Des espaces de travail supplémentaires peuvent également être enregistrés pendant
que le démon fonctionne via `POST /workspaces`. Passez `persist: true` pour
conserver un secondaire dynamique dans le magasin d'enregistrements au niveau
utilisateur afin qu'il soit restauré au prochain démarrage. Les enregistrements
non fiables restent visibles pour le diagnostic, les lectures de fichiers limitées
et les lectures persistantes déclarées, mais ne peuvent pas démarrer ACP. Les
secondaires dynamiques et restaurés depuis la persistance sont supprimables : une
suppression normale refuse tant que l'environnement d'exécution est occupé, tandis
qu'une suppression forcée demande la terminaison des ressources actives et acte la
suppression logique avant que le même cwd puisse être réajouté. Le nettoyage est
limité et best-effort après le point de validation de la persistance ; les échecs
sont journalisés plutôt que de restaurer l'environnement d'exécution supprimé.

L'isolation des environnements d'exécution couvre le cwd, la surcouche
d'environnement, la limite de système de fichiers/confiance, les services
d'espace de travail, le bridge, l'état de lease Voice, le worker de canal, et la
frontière de ressources ACP/MCP. La production tente de préchauffer l'enfant ACP
primaire fiable pour compatibilité ; les secondaires
de confiance démarrent à leur première commande ou Session supportée par
l'environnement d'exécution, et les secondaires non fiables ne démarrent pas ACP. L'authentification, les limites de débit HTTP, les plafonds
d'admission du listener et de Voice, l'admission totale de sessions, les métriques,
l'arrêt et le rayon de défaut du processus restent au niveau global du démon.
Lancez des démons séparés lorsque ces limites au niveau du processus doivent
être indépendantes.

## Linux : unité utilisateur systemd

> **Trouvez d'abord votre binaire `qwen` et les répertoires d'outils fiables.** Le `ExecStart=` du fichier d'unité doit contenir un **chemin absolu**, et le `PATH` explicite doit inclure les répertoires fiables pour les outils dont les sessions du démon ont besoin, comme `gh`, `git`, `npm`, et l'interpréteur `node` utilisé par un lanceur `qwen` basé sur un script. Les gestionnaires de services ne lisent pas votre profil shell. Exécutez `which qwen gh git npm node` dans votre shell normal, puis remplacez les exécutables et répertoires réels partout où le modèle ci-dessous indique `/PATH/TO/qwen` et `/PATH/TO/USER/BIN`.

`~/.config/systemd/user/qwen-serve.service` :

```ini
[Unit]
Description=Démon Qwen Code (boucle HTTP + SSE)
After=network.target

[Service]
Type=simple
# Remplacez par votre projet ; %h est développé en $HOME sous les unités utilisateur.
WorkingDirectory=%h/project-a
# Exécutez `which qwen` pour trouver le chemin absolu. systemd ne lit PAS $PATH.
ExecStart=/PATH/TO/qwen serve --hostname 127.0.0.1 --port 4170 --workspace %h/project-a --workspace %h/project-b
# Remplacez la première entrée par les répertoires fiables contenant l'interpréteur de qwen
# et les outils installés par l'utilisateur. systemd ne lit pas les profils shell.
Environment=PATH=/PATH/TO/USER/BIN:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Lisez le jeton d'authentification depuis un fichier chmod 600 plutôt que de l'inclure
# dans l'unité. `Environment=` exposerait le jeton dans le fichier d'unité
# (généralement 644 = lisible par tout le monde). EnvironmentFile conserve le jeton dans
# le fichier secret appartenant à l'utilisateur que vous avez déjà créé avec `chmod 600`.
EnvironmentFile=%h/.qwen-serve-token-env
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

Créez le fichier d'environnement une fois (le fichier de jeton de l'étape de configuration contient la valeur brute ; cela l'enveloppe sous forme `KEY=valeur` pour que systemd le lise comme une affectation d'environnement) :

```bash
echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
chmod 600 ~/.qwen-serve-token-env
```

Gestion :

```bash
systemctl --user daemon-reload
systemctl --user enable --now qwen-serve.service
loginctl enable-linger "$(whoami)"               # maintient le gestionnaire utilisateur actif après déconnexion / redémarrage
journalctl --user -u qwen-serve -f               # consulter les journaux en continu
systemctl --user restart qwen-serve.service     # après rotation du jeton
systemctl --user disable --now qwen-serve.service
```

Sans `loginctl enable-linger`, l'instance systemd au niveau utilisateur s'arrête lorsque l'utilisateur se déconnecte et ne redémarre qu'à la prochaine connexion — sur une machine de développement sans tête, le démon ne survivrait pas à la fin d'une session SSH. `enable-linger` est ce qui permet de fonctionner "même après un redémarrage".

**Alternative système entier** (machines de développement partagées, moins courante) : placez l'unité dans `/etc/systemd/system/qwen-serve@.service` avec `User=%i`, gérez via `sudo systemctl enable --now qwen-serve@<nom-utilisateur>.service`. Même corps `[Service]` par ailleurs — mais l'exposition `Environment=` lisible par tous est encore plus problématique à ce niveau, utilisez donc toujours `EnvironmentFile=` pointant vers le fichier `chmod 600` de l'utilisateur. Privilégiez le niveau utilisateur + linger pour les postes de travail mono-utilisateur.

## macOS : agent utilisateur launchd

> **Trouvez d'abord votre binaire `qwen` et les répertoires d'outils fiables.** Même contrainte que systemd : `ProgramArguments` doit contenir un **chemin absolu**, tandis que `EnvironmentVariables.PATH` doit inclure les répertoires fiables contenant les outils dont les sessions du démon ont besoin. Exécutez `which qwen gh git npm node` dans votre shell normal. Les emplacements courants sur macOS incluent `/opt/homebrew/bin` (Homebrew sur Apple Silicon), `/usr/local/bin` (Homebrew sur Intel et installations manuelles), `~/.nvm/versions/node/vX.Y.Z/bin` (nvm), et `~/.volta/bin` (Volta). Remplacez les chemins absolus réels ci-dessous ; launchd ne développe pas `~` ni les variables shell.

`~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist` :

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.qwenlm.qwen-serve</string>
  <key>ProgramArguments</key>
  <array>
    <!-- Exécutez `which qwen` pour trouver le chemin absolu ; launchd ne lit PAS $PATH. -->
    <string>/PATH/TO/qwen</string>
    <string>serve</string>
    <string>--hostname</string>
    <string>127.0.0.1</string>
    <string>--port</string>
    <string>4170</string>
    <string>--workspace</string>
    <string>/Users/VOTRE-NOM-UTILISATEUR/project-a</string>
    <string>--workspace</string>
    <string>/Users/VOTRE-NOM-UTILISATEUR/project-b</string>
  </array>
  <!-- launchd ne développe PAS `~` ni `$HOME` — utilisez des chemins absolus. -->
  <key>WorkingDirectory</key>
  <string>/Users/VOTRE-NOM-UTILISATEUR/project-a</string>
  <key>EnvironmentVariables</key>
  <dict>
    <!-- launchd ne lit pas les profils shell. Remplacez la première entrée par
         des répertoires fiables contenant l'interpréteur de qwen et les outils utilisateur. -->
    <key>PATH</key>
    <string>/PATH/TO/USER/BIN:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <!-- NE COMMITEZ PAS ce fichier avec un vrai jeton. Aussi, chmod 600 le
         plist lui-même pour que le jeton intégré ne soit pas lisible par tous. -->
    <key>QWEN_SERVER_TOKEN</key>
    <string>COLLEZ-VOTRE-JETON-ICI</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <!-- Redémarrage uniquement en cas de sortie non nulle (correspond à Restart=on-failure
       de systemd). Un simple `<true/>` ferait redémarrer même après un SIGTERM propre,
       rendant `kill <pid>` impossible comme signal d'arrêt — l'opérateur devrait
       `launchctl unload`. SuccessfulExit=false corrige cela. -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <!-- Limite les tempêtes de redémarrage en cas d'échecs persistants (correspond à
       RestartSec=5 de systemd ; la valeur par défaut de launchd redémarrerait toutes les <1s). -->
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <!-- Journalisation dans le répertoire Library de l'utilisateur, pas dans /tmp. /tmp est
       accessible en écriture par tous (risque d'attaque par lien symbolique sur les
       postes partagés) et est nettoyé par periodic-daily après 3 jours ; 
       `~/Library/Logs/qwen-serve/` est limité à l'utilisateur et persiste. launchd
       tronque ces fichiers à chaque `load`, donc le cycle unload→load de rotation du jeton
       efface les journaux de diagnostic précédents — sauvegardez-les si vous avez besoin
       d'une inspection post-incident. -->
  <key>StandardOutPath</key>
  <string>/Users/VOTRE-NOM-UTILISATEUR/Library/Logs/qwen-serve/out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/VOTRE-NOM-UTILISATEUR/Library/Logs/qwen-serve/err.log</string>
</dict>
</plist>
```

Gestion :

```bash
mkdir -p ~/Library/Logs/qwen-serve                                       # première fois seulement
chmod 600 ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist             # le plist contient le jeton intégré
launchctl load   ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist
launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist      # pour arrêter
tail -f ~/Library/Logs/qwen-serve/out.log ~/Library/Logs/qwen-serve/err.log
```

Après avoir modifié le plist (par exemple, rotation du jeton), vous devez faire `unload` puis `load` à nouveau — `launchctl` ne recharge pas automatiquement les modifications du plist comme le fait `systemd daemon-reload`. Notez : chaque `load` tronque les fichiers journaux, donc sauvegardez-les si vous enquêtez sur un incident avant la rotation.

## Session tmux (supervision interactive)

Suppose que `QWEN_SERVER_TOKEN` est déjà exporté dans votre shell (voir la section de configuration ci-dessus) :

```bash
tmux new -d -s qwen-serve "qwen serve --hostname 127.0.0.1 --workspace /absolute/path/project-a --workspace /absolute/path/project-b"
tmux attach -t qwen-serve   # voir les journaux en direct ; Ctrl-b d pour détacher
tmux kill-session -t qwen-serve
```

`tmux new -d` hérite de l'environnement du shell parent, donc `QWEN_SERVER_TOKEN` est transmis automatiquement. Idéal lorsque vous voulez occasionnellement voir la sortie standard du démon (avertissements d'authentification, progression de la découverte MCP, avertissements de clients lents) sans vous engager dans une unité de service. Survit à la fermeture du terminal mais pas au redémarrage de la machine.

## Ligne unique nohup (rapide et sale)

Suppose que `QWEN_SERVER_TOKEN` est déjà exporté dans votre shell :

```bash
nohup qwen serve --hostname 127.0.0.1 \
  --workspace /absolute/path/project-a \
  --workspace /absolute/path/project-b \
  > qwen-serve.log 2>&1 &
echo $!  # PID du démon ; capturez-le si vous voulez faire un `kill` propre plus tard
```

Des valeurs `--workspace` absolues explicites gardent le démon indépendant du répertoire courant du shell. Un client devrait sélectionner l'une des entrées `capabilities.workspaces[]` annoncées et passer son cwd lors de la création d'une session.

OK pour des flux de travail ponctuels du type "laissez-moi exécuter ceci en arrière-plan pendant que je teste l'API". **Non recommandé** pour quoi que ce soit au-delà d'une session unique — pas de redémarrage en cas de plantage, le fichier journal croît sans limite, pas de moyen propre de retrouver le démon si vous oubliez le PID. Préférez tmux pour une supervision interactive, ou systemd / launchd pour tout ce que vous voulez faire survivre à un redémarrage.

## Vérifier que le démon est actif

```bash
curl http://127.0.0.1:4170/health                                   # → {"status":"ok"}
curl -H "Authorization: Bearer $QWEN_SERVER_TOKEN" \
  http://127.0.0.1:4170/capabilities | jq .protocolVersions         # fonctionnalités du démon
```

Lorsque l'authentification est configurée (`--token` ou `QWEN_SERVER_TOKEN`), chaque route API normale sauf `/health` sur une liaison loopback ordinaire nécessite `Authorization: Bearer <jeton>` ; l'entrée webhook de canal utilise toujours son `x-qwen-webhook-secret` configuré, et les routes de documents et assets du Web Shell restent pré-authentification. `--require-auth=true` exige un jeton au démarrage et place également le `/health` loopback derrière la porte du jeton sans modifier l'authentification webhook. Si vous avez démarré le démon sans jeton sur le loopback par défaut (le chemin sans configuration de `qwen serve`), aucun appel ne nécessite d'en-tête et tout processus local pouvant atteindre le listener principal reçoit l'autorité complète de l'API opérateur, y compris l'exécution de code en tant qu'utilisateur du démon. Les modèles ci-dessus configurent tous un jeton, donc l'en-tête `Authorization` est nécessaire en pratique. Si `/capabilities` renvoie `401`, le jeton de l'unité / plist ne correspond pas au jeton exporté dans l'environnement utilisé par votre `curl`.

## Rotation du jeton

1. Générez un nouveau jeton et écrivez le fichier d'environnement référencé par l'unité :
   ```bash
   openssl rand -hex 32 > ~/.qwen-serve-token
   chmod 600 ~/.qwen-serve-token
   echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
   chmod 600 ~/.qwen-serve-token-env
   ```
   (Pour les modèles launchd / nohup / tmux : modifiez la valeur `<string>` du plist ou réexportez `QWEN_SERVER_TOKEN`. N'oubliez pas `chmod 600` sur le plist si vous le régénérez.)
2. Redémarrez le démon :
   - **systemd** : `systemctl --user restart qwen-serve.service`
   - **launchd** : `launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist && launchctl load ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`
   - **tmux / nohup** : `kill <pid>` puis relancez avec le nouveau jeton dans l'environnement
3. Mettez à jour les SDK / scripts des clients. Le `DaemonClient` du SDK TypeScript lit `QWEN_SERVER_TOKEN` automatiquement (repli PR 27) — réexportez la nouvelle valeur dans tout shell client et reconstruisez le client.

## Comportement de redémarrage et de plantage

Les sémantiques de redémarrage du gestionnaire de services diffèrent selon les modèles :

- **systemd `Restart=on-failure`** — redémarrage uniquement en cas de sortie non nulle / signal. Un SIGTERM propre (`systemctl stop`) ne déclenche **pas** une boucle de redémarrage.
- **launchd `KeepAlive` avec `SuccessfulExit=false`** (le modèle ci-dessus) — correspond au comportement de systemd. Un simple `<true/>` aurait redémarré même après une sortie propre. `ThrottleInterval=10` limite les tempêtes de redémarrage sur les échecs persistants, reflétant le `RestartSec=5` de systemd.
- **tmux / nohup** — pas de redémarrage automatique. Un plantage du démon vous laisse avec un PID mort jusqu'à ce que vous relanciez.

Au cours de la **durée de vie d'un seul processus démon**, les déconnexions des clients sont récupérées via la reprise SSE `Last-Event-ID` conformément à la section [Modèle de durabilité](./qwen-serve-sessions.md#durability-model) du guide utilisateur — l'anneau de relecture est en mémoire.

Un **redémarrage** du démon interrompt toutes les sessions live en cours et vide l'anneau de relecture en mémoire. Le contenu des sessions persistées reste sur disque et peut être chargé dans le nouveau processus démon, sous réserve des mêmes règles de liaison de workspace. Consultez [Chargement et reprise d'une session persistée](./qwen-serve-sessions.md#loading-and-resuming-a-persisted-session) pour les routes de récupération disponibles.

## Périmètre et conseils de déploiement connexes

- **Conteneurs et proxies inverses** — cette page fournit uniquement des modèles de gestionnaire de services locaux. Pour les exigences de listener, d'origine navigateur et de certificat, consultez [Liaison à une interface réseau](./qwen-serve-security.md#bind-to-a-network-interface) et [HTTPS / TLS](./qwen-serve-security.md#https--tls). Les déploiements multi-locataires nécessitent un orchestrateur externe avec des démons séparés pour chaque principal de sécurité indépendant.
- **Fédération inter-hôtes / coordination multi-démons** — un démon peut héberger plusieurs runtimes de workspace enregistrés, mais les démons ne coordonnent pas l'état de session entre eux.
- **Service natif Windows** (`nssm`, wrapper Service Control Manager) — pour l'instant, utilisez [WSL2](https://learn.microsoft.com/en-us/windows/wsl/) et suivez la section systemd ci-dessus.

Consultez [Avant d'exposer le service](./qwen-serve.md#before-you-expose-it) et [Authentification](./qwen-serve-security.md#authentication) pour le modèle de sécurité actuel et les options de jeton.