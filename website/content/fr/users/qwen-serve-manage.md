# Exécuter et gérer le démon


Ces commandes permettent de trouver, inspecter et contrôler les processus du [démon](./qwen-serve.md) en cours d'exécution sur cette machine. Pour la supervision par un gestionnaire de services et le démarrage après redémarrage, utilisez plutôt les [modèles de lancement local](./qwen-serve-deploy-local.md).

## Inspecter et contrôler un démon local

`qwen serve` publie un enregistrement de découverte local pour chaque écouteur actif, ce qui évite à un second terminal d'analyser stdout ou de chercher dans `ps` :

```bash
qwen daemon start --port 4170      # détaché ; attend l'enregistrement de découverte
qwen daemon status                 # ports, PIDs, workspaces et état de santé
qwen daemon status --json          # un objet JSON par démon
qwen daemon status --detail        # version, uptime, sessions et problèmes
qwen daemon logs --port 4170 -f    # suivre le fichier de log enregistré
qwen daemon stop --port 4170       # SIGTERM au processus enregistré
qwen daemon restart --port 4170    # stop, puis start avec les paramètres enregistrés
qwen daemon cleanup --dry-run      # prévisualiser ce que le nettoyage en arrière-plan récupérerait
qwen daemon cleanup                # exécuter un passage de nettoyage maintenant
```

Les enregistrements résident dans le répertoire runtime (`$QWEN_RUNTIME_DIR`, `$QWEN_HOME` ou `~/.qwen`) sous `daemon/daemon-<port>.json`. Ils sont en `0600` sur POSIX et ne contiennent jamais le bearer token. Un enregistrement laissé par un démon crashé est signalé comme `stale` ; `status --prune` ou `stop` le supprime. `stop` envoie `SIGTERM` uniquement après que l'écouteur répond à `/health` ou que son PID est toujours actif ; `--force` ajoute `SIGKILL` après le délai de grâce. Lorsque plusieurs démons sont enregistrés, passez `--port` ; `stop` accepte aussi `--all`.

`qwen daemon cleanup` exécute un passage de la récupération de disque en arrière-plan du démon (payloads de résultats d'outils expirés, versions de mises à jour npm gérées non référencées, et worktrees d'agents éphémères obsolètes) sans attendre l'intervalle planifié. `--dry-run` rapporte les comptes et les octets récupérables sans rien supprimer ; `--category tool-results,updates` limite le passage ; `--json` affiche le rapport complet. Il utilise les mêmes règles de découverte, de vérification d'identité d'écouteur et de token que `status --detail`, et sort avec `1` lorsque le rapport contient des erreurs ou lorsque chaque catégorie demandée a été ignorée — une catégorie ignorée signifie que la récupération ne s'est pas exécutée, elle n'est donc jamais rapportée comme un passage terminé. La cadence planifiée et la rétention sont configurées par [`serve.cleanup.*`](./configuration/settings.md) ; les balayages liés aux sessions appartiennent au moteur de maintenance piloté par `general.cleanupPeriodDays`.

`status --detail` demande au démon son propre état : version, uptime, sessions actives et nombre de problèmes. Il envoie `QWEN_SERVER_TOKEN` uniquement lorsque l'enregistrement indique que le démon utilise un bearer et que le processus enregistré est actif, adressable, et démarré quand l'enregistrement le dit ; un enregistrement dont l'espace de noms PID enregistré ne peut pas être adressé par ce processus ne reçoit jamais le bearer. Sans token, un démon qui exige un bearer signale que l'authentification est requise.

Avec `status --detail --json`, le `detail` de chaque démon préserve également les diagnostics disponibles `runtime.process`, `runtime.memory` et `limits.memory` de `/daemon/status`. Les valeurs conservent leurs unités originales et leurs nulls ; les champs indisponibles sur les anciens démons sont omis. `runtime.process` décrit le processus du démon, pas son arbre de processus. Le RSS des enfants est une somme échantillonnée : vérifiez `children.sampled` et `oldestReadingAgeMs`, car l'échantillonnage nécessite un watcher SSE/WS actif et zéro échantillons ne signifient pas zéro utilisation de mémoire des enfants.

`qwen daemon start` lance `qwen serve` détaché, attend son enregistrement de découverte, et affiche l'URL liée, le PID, le chemin du log et la commande stop. Il abandonne les identifiants de la session de lancement et les bindings de capacités privées pour que l'enfant soit un nouveau démon, conserve l'environnement modèle/auth de l'opérateur, et passe `--no-token-qr` pour que le log de démarrage ne contienne pas de token. Les workspaces sont canonicalisés, les répertoires runtime relatifs sont épinglés au répertoire de lancement avant le spawn, et les racines relatives aux lecteurs Windows sont résolues par rapport au lecteur de lancement. Une liaison non-loopback exige `QWEN_SERVER_TOKEN` ; utilisez `qwen serve` directement si vous voulez un token éphémère. Le log de démarrage est en `0600` et est supprimé après un démarrage réussi. Sans `--wait`, un enregistrement publié est re-sondé pendant une courte fenêtre de grâce : si le démon se termine ou signale une erreur de démarrage runtime, la commande affiche la fin du log de démarrage et sort avec un code non-nul ; un runtime encore en cours de démarrage lorsque la fenêtre se ferme est signalé comme démarré. `--wait` attend que le runtime soit en service (pas de problème `daemon_runtime_starting` et pas `error`) ; un timeout conserve le log de démarrage et sort avec un code non-nul.

Pour un démon authentifié en arrière-plan avec un identifiant local réutilisable, fournissez un token stable via l'environnement et optez pour le sidecar de token :

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen daemon start --require-auth --save-token --wait
qwen daemon token --port 4170          # affiche le bearer enregistré ; traitez la sortie comme un secret
qwen daemon token --port 4170 --remove # supprime uniquement le sidecar local
```

Préférez `QWEN_SERVER_TOKEN` à `--token`, qui est visible dans la liste des processus du shell. `--save-token` exige un token fourni explicitement et refuse de spawn sans token. Le sidecar est `daemon/daemon-<port>-<pid>.token` dans le même répertoire runtime que l'enregistrement de découverte ; il est en `0600` sur POSIX et n'est jamais inclus dans l'enregistrement de découverte ou le log du démon. `qwen daemon stop` le supprime, tandis que `qwen daemon restart` le transmet à l'instance de remplacement. `qwen daemon token --remove` supprime la copie locale mais ne modifie ni ne révoque l'identifiant du démon en cours d'exécution ; arrêtez et redémarrez le démon avec un nouveau token pour le faire tourner. `qwen serve` ordinaire, y compris `--open-with-auth`, n'écrit pas ce sidecar.

`qwen daemon restart` arrête un démon enregistré via `daemon stop` et le redémarre via `daemon start --wait` sur son port et hostname enregistrés, avec ses workspaces de démarrage enregistrés, la racine du répertoire de travail Conversations, le mode Web Shell, et le paramètre `--require-auth` ; `--web`/`--no-web` et `--require-auth`/`--no-require-auth` override l'enregistrement. Les enregistrements de workspace persistés sont restaurés par le nouveau démon lui-même, pas rejoués comme `--workspace`. Toute autre option `qwen serve` (par exemple `--profile`, `--channel`, `--allow-origin` ou les limites de débit) est réinitialisée à sa valeur par défaut, donc relancez un démon configuré avec celles-ci via `qwen serve`. Avant d'arrêter quoi que ce soit, restart refuse un démon HTTPS, un workspace de démarrage qui n'existe plus, une exécution depuis un shell hébergé par le démon (comme son terminal Web Shell), et un démon bearer sans `--token` ou `QWEN_SERVER_TOKEN` ; un démon bearer en cours d'exécution doit accepter le token, donc restart ne fait jamais tourner l'identifiant. Un token conservé uniquement dans un `.env` de workspace ou un fichier de paramètres n'est pas lu par `qwen daemon`. `--force` est transmis à `daemon stop` uniquement si vous le passez. Si le port enregistré est pris, le démon démarre sur le prochain port libre et restart sort avec un code non-nul.

La racine Conversations enregistrée par un démon actuel est préservée par `daemon restart`, même si `QWEN_CONVERSATIONS_DIR` dans le shell de redémarrage a changé. Les anciens enregistrements de découverte sans ce champ utilisent l'environnement de lancement ou la valeur par défaut à nouveau ; ils ne peuvent pas garantir la sélection précédente. Pour choisir une racine différente, arrêtez le démon et démarrez-le avec la nouvelle valeur. Voir [Répertoire de travail Conversations](./qwen-serve-config.md#conversations-working-directory) pour les exigences de persistance et de récupération.

## Fichier de log du démon

`qwen serve` ajoute des enregistrements de diagnostic à travers les redémarrages normaux au chemin stable
actif :

```
${QWEN_RUNTIME_DIR or ~/.qwen}/debug/daemon/daemon.log
```

Chaque enregistrement de fichier inclut un `runId` aléatoire par démarrage et le PID du démon, et
une fois l'écouteur actif, le `port=` réel également. L'en-tête de chaque enregistrement stderr
commence par `pid=` et, après l'écoute, `port=` (les stack frames d'une erreur
suivent comme lignes de continuation indentées sous cet en-tête), donc les démons
qui partagent un même sink de log restent attribuables par enregistrement lorsque vous filtrez par PID.
Un propriétaire stable réussi met également à jour
`debug/daemon/latest` vers `daemon.log` sur les plateformes qui supportent les symlinks. Sur
macOS/Linux, suivez la rotation avec :

```bash
tail -F ~/.qwen/debug/daemon/daemon.log
```

Sur les autres plateformes, configurez le viewer pour rouvrir le pathname après son
remplacement. Un viewer qui ne conserve que l'ancien file handle restera sur l'archive après la rotation.

Le log capture les messages de cycle de vie, les erreurs de route (avec le contexte `route=` et `sessionId=`), le stderr des enfants ACP, et — lorsque `QWEN_SERVE_DEBUG=1` est défini — des breadcrumbs bridge supplémentaires. Les messages de cycle de vie, warnings et erreurs enregistrés via `info` / `warn` / `error` vont toujours vers stderr ; pour eux, le log fichier est **additif**, pas un remplacement. L'enregistrement de boot est fichier uniquement. Le stderr des enfants ACP ne l'est pas : le bridge écrit chaque ligne enfant vers stderr à mesure qu'elle arrive, préfixée avec le pid et le workspace de l'enfant, et l'enregistre également dans le fichier. Un enfant bavard fait donc toujours grossir une capture externe, et ce changement n'y change rien.

Les exceptions sont l'enregistrement d'accès par requête de routine (`INFO ... request completed`) et le résumé agrégé `access polls aggregated` décrit ci-dessous ; les deux portent le même opt-in. Tant que le log fichier stable est sain, cet enregistrement est écrit dans le fichier uniquement, donc le polling UI en état stable ne peut pas faire grossir une capture externe qui n'a pas sa propre rotation (`launchd`, `systemd` ou redirection shell). Lisez ces enregistrements avec `tail -F ~/.qwen/debug/daemon/daemon.log`. Les enregistrements d'accès pour les statuts 400 et supérieurs sont WARN et atteignent toujours stderr, tout comme chaque enregistrement d'accès lorsque le log fichier est dégradé, lorsque ce démon écrit vers une famille fallback, ou lorsque la journalisation fichier est désactivée avec `QWEN_DAEMON_LOG_FILE=0`. Un enregistrement dont la copie fichier est refusée ou perdue pendant que le démon s'exécute — pression de file, écriture échouée, rotation échouée — atteint également stderr. Un enregistrement encore en file lorsque le processus se termine peut être perdu comme toute écriture fichier bufferisée, donc les dernières requêtes avant un kill peuvent être absentes des deux destinations ; il en va de même si l'écriture stderr elle-même échoue, par exemple lorsque le volume de la capture est plein. Une fois qu'un problème de log est signalé, ce démon remet en miroir les enregistrements d'accès vers stderr pour le reste de son exécution.

Le polling `304 Not Modified` en état stable est agrégé plutôt qu'enregistré par requête. Chaque revalidation est comptée par route, et environ une fois par minute le log reçoit une ligne `INFO ... access polls aggregated` par route suivie portant `polls=` et `windowMs=` (mesuré depuis le premier `304` compté dans cette fenêtre). Au plus 32 routes distinctes sont suivies par fenêtre ; au-delà, les comptes des routes les moins pollées sont repliés dans une seule ligne `route=(other routes)` et ne sont plus visibles individuellement. Seules les revalidations `304` sont agrégées ; tout autre statut que le log d'accès enregistre est toujours écrit par requête, à part les exclusions `GET /health`, `POST */heartbeat` et `GET */events` réussis, et la limite de 60 enregistrements / 2 par seconde du log d'accès, qui fusionne les lignes excédentaires en un warning `access logs suppressed`. La fenêtre en attente est également écrite pendant l'arrêt gracieux.

La création de session standalone échouée ajoute `Standalone session creation failed.` avec le `sessionId` cible validé, `phase` échouée, `reason` sûre, `dispatchState` et `cleanupOutcome`. La création d'enfant conserve l'ID enfant et enregistre le parent validé séparément comme `relatedSessionId`. Corréléz les lignes `source_persistence_failed` par ID de session pour l'acknowledgement de source privée ou les détails de transport ; `write_not_confirmed` n'identifie pas une cause filesystem. Une quarantaine terminée est distincte du rollback, et `unknown` n'établit pas le succès du nettoyage. Les codes d'erreur publics et le comportement de retry restent inchangés. Ces diagnostics omettent les causes brutes, les prompts et les payloads source.

Le fichier actif tourne avant de dépasser 10 MiB. Chaque famille conserve
quatre archives sous `archive/`, et chaque enregistrement fichier est plafonné à 256 KiB. La
file en mémoire accepte au plus 4 MiB de payload fichier non réglé. La pression de file,
les échecs de rotation ou les échecs filesystem peuvent donc faire perdre des copies fichier ;
`GET /daemon/status?detail=full` expose la santé du logger, les problèmes, et les compteurs
d'enregistrements/octets perdus.

Un seul démon peut posséder la famille stable dans un namespace de log. Un démon
concurrent écrit dans `debug/daemon/runs/run-<runId>/daemon.log` ; la bannière de démarrage
et le statut complet contiennent le chemin faisant autorité. `runs/recent-fallback` est un
localisateur best-effort pour une famille fallback récente et peut pointer vers une famille
encore active. Un namespace sain converge vers environ 100 MiB : environ 50 MiB pour
stable plus une famille fallback inactive. Les familles fallback actives ou pas encore obsolètes
sont conservées, donc des démons concurrents ou des tempêtes de crash/restart peuvent
temporairement utiliser plus.

Un répertoire runtime est un namespace de propriété et de rétention. Utilisez des valeurs `QWEN_RUNTIME_DIR`
distinctes lorsque les démons ont besoin d'un historique indépendant. Les nouveaux répertoires de log
démon sont privés à l'utilisateur (`0700`) et les nouveaux fichiers utilisent `0600` sur POSIX.
Il n'y a pas d'expiration basée sur l'âge.

### Désactivation

Définissez `QWEN_DAEMON_LOG_FILE=0` (ou `false`/`off`/`no`) pour ignorer entièrement la journalisation fichier. Chaque enregistrement qui atteignait stderr avant l'atteint toujours, et les enregistrements d'accès de routine retournent vers stderr également, car il n'y a plus de fichier pour les contenir. Ce paramètre ne réduit donc pas la croissance d'une capture externe ; il l'augmente.

### Relation avec les logs de debug de session

Les logs de debug par session (`~/.qwen/debug/<sessionId>.txt` et le symlink `~/.qwen/debug/latest`) sont indépendants. Le log du démon vit dans un sous-répertoire `daemon/` sibling ; la sémantique de debug par session n'est pas modifiée par cette fonctionnalité.

### Rotation externe

Ne pointez pas une règle logrotate externe vers le `daemon.log` actif. Le démon
est le seul writer et rotator supporté ; le renommage, la suppression ou la
troncature externe invalide son modèle de taille. Copier ou expédier les enregistrements sans
muter la famille est sûr. Les anciens fichiers `serve-<pid>.log` et
`serve-<pid>-<workspaceHash>.log` sont laissés intacts et ne sont pas comptés
par la nouvelle politique de rétention.
