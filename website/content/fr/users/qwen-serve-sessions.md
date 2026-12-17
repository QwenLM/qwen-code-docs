# Sessions et workspaces


Comment un [démon](./qwen-serve.md) héberge plusieurs sessions et workspaces, comment les clients chargent et reprennent les sessions persistées, ce qui survit à un crash ou un redémarrage, et comment se connecter à un fournisseur de modèle sur un démon distant.

## Profondeur de sous-session

Par défaut, seule une session de niveau supérieur peut appeler `create_sub_session`. Pour permettre à un enfant de créer un petit-enfant dans le même workspace de projet, définissez `"serve": { "maxSubSessionDepth": 2 }` dans `~/.qwen/settings.json` et redémarrez `qwen serve`. La racine est le niveau 0. Les valeurs doivent être des entiers de 1 à 100. Les paramètres de projet ne peuvent pas modifier cette limite. Si le démon ne peut pas vérifier localement la chaîne parente, il refuse toute délégation supplémentaire. Les limites de concurrence existantes s'appliquent toujours. Les conversations live et autonomes restent limitées à un seul niveau.

## Déploiement multi-session et multi-workspace

Passez `--workspace` plus d'une fois pour enregistrer plusieurs workspaces non chevauchants dans un seul processus `qwen serve`. Le premier chemin est primaire. Chaque workspace enregistré possède une frontière d'exécution isolée, tandis que l'écouteur à l'échelle du démon, la politique d'authentification et la limite totale de sessions sont partagés. La production tente de préchauffer l'enfant ACP primaire pour la compatibilité et réessaie à la première utilisation après un échec ; les secondaires fiables démarrent leur propre enfant à la demande, et les secondaires non fiables ne démarrent pas ACP. Les requêtes peuvent sélectionner un workspace enregistré par `cwd` canonique ; les requêtes qui omettent `cwd` utilisent le workspace primaire. Utilisez un démon par utilisateur ou principal de sécurité ; la confiance du workspace est une porte d'exécution, pas une ACL.

Un workspace secondaire non fiable est visible dans Web Shell comme `untrusted` et `read-only`. Il peut être développé pour inspecter le catalogue de sessions persistées, mais il ne peut pas encore être sélectionné ou ouvert dans Web Shell, repris, utilisé pour créer des sessions, ou entièrement exporté. L'API REST suit la politique de lecture de système de fichiers borné existante et expose également son catalogue de groupes de sessions persistées et, lorsque `workspace_persisted_transcript` est annoncé, son transcript persisté actif via le pager borné qualifié par workspace. Les lectures forward et cursor ne démarrent pas d'enfant ACP ; une première page backward pour une session live vide simplement l'enregistreur déjà live pour vider la queue persistée. L'export complet qualifié par workspace nécessite un workspace fiable et la capacité séparée `workspace_session_export`. Faites confiance au workspace et redémarrez le démon avant d'utiliser les fonctionnalités d'exécution, de mutation ou d'export. Un workspace primaire non fiable reste désactivé dans Web Shell.

Une session peut transmettre du travail à un autre workspace enregistré. Passez le chemin absolu ou l'ID de workspace de la cible à `create_sub_session`. Nommer le workspace actuel de l'appelant suit le même flux de permissions que l'omission du sélecteur. Un workspace explicitement nommé reste bloqué en mode Plan. Pour un autre workspace, `default` et `auto-edit` nécessitent une approbation humaine unique ; la confirmation affiche le chemin de workspace résolu et le prompt complet. `auto` utilise son classificateur même lorsqu'une règle d'autorisation legacy correspond, tandis que `yolo` auto-approuve l'appel sous réserve des vérifications de waiver existantes. Les règles de demande explicites et les hooks de permission peuvent toujours nécessiter une confirmation. La confirmation automatique enregistre son mode live. Une décision AUTO peut être promue en `yolo` pendant le flux d'approbation et est alors transmise avec `requiresYolo` ; sinon la décision AUTO enregistrée nécessite `auto`. Le mode enregistré doit toujours être en vigueur au dispatch. Le perdre, ou passer à `default` ou `auto-edit`, nécessite une nouvelle décision sous le nouveau mode. Si le runtime cible change avant le lancement, demandez à nouveau l'approbation. Les concessions permanentes existantes s'appliquent lorsque le workspace est omis. Les règles de refus s'appliquent au sélecteur fourni, au chemin enregistré et à l'ID de workspace. L'enfant utilise le répertoire du workspace cible, `QWEN.md`, les skills et les paramètres. Son parent est la session appelante. Avec `completion: "first-turn"`, l'appelant attend le texte du premier tour. Avec `completion: "sent"`, l'outil signale le succès après que le bridge a dispatché le prompt. Les appels cross-workspace dans ce mode nécessitent l'enregistrement du chat activé et retournent le résultat dans une notification de tâche, ou une annulation si le runtime cible s'arrête d'abord. Les liens de session ouvrent l'enfant dans le workspace cible.

Les deux workspaces doivent être fiables. Un sélecteur inconnu ou non fiable retourne la liste des workspaces pouvant être nommés. Le démon lit les modes d'approbation des deux sessions live et applique un mode compatible à l'enfant. Une cible qui démarre en `auto` accepte les appelants en `auto` ou `yolo`. Un appelant `auto` peut déléguer à une cible qui démarre en `default` ou `yolo`. Une cible `auto-edit` refuse cette combinaison. Si le mode de l'une des sessions change pendant le démarrage, l'appelant peut réessayer sous le nouveau mode. La délégation cross-workspace et vers les démons liés et les suivis d'outils sont limités aux appelants de niveau supérieur. Les lancements comptent contre `serve.maxConcurrentSubSessionsPerCaller` et `serve.maxConcurrentSubSessionsTotal` du workspace cible. La cible libère le slot d'exécution lorsque le tour se termine. Le workspace de l'appelant utilise son propre `serve.maxConcurrentSubSessionsTotal` pour plafonner les complétions `sent` distantes en attente.

Pour envoyer un prompt à une session existante au lieu d'en démarrer une nouvelle, passez son ID en tant que `sessionId`, avec `workspace` lorsqu'elle se trouve dans un autre workspace. Sur le même démon, toute session active autre que la session appelante peut être nommée, y compris les tâches secondaires, les exécutions de tâches planifiées et les sessions démarrées ailleurs. Elle conserve son propre parent et sa propre source. La session est restaurée si le démon l'a déjà fermée, conserve son contexte antérieur et son nom, et reçoit le prompt après tout tour en cours d'exécution. Un suivi qui nomme un workspace nécessite les mêmes vérifications d'approbation et de mode qu'un nouveau lancement là-bas. Dans le workspace de l'appelant, le mode actuel de la cible doit déjà être compatible et reste en vigueur. Les workspaces utilisant `consensus` refusent les suivis d'outils. Chaque suivi envoyé avec `completion: "sent"` retourne une fois le prompt mis en file d'attente, signale quand il se termine (ou échoue si les vérifications le refusent lorsque son tour arrive), et nécessite l'enregistrement du chat chez l'appelant. `model` et `name` ne peuvent pas être combinés avec `sessionId`.

Pour un démon lié, donnez à `create_sub_session` le même nom de lien `daemon` et le `workspace` distant avec le `sessionId` complet du lancement original. La cible vérifie la concession de lien et l'ID de session appelant par rapport au parent enregistré de l'enfant. Elle authentifie la concession et s'appuie sur le démon envoyant pour identifier l'appelant. Chaque suivi a son propre ID de tâche. Les deux démons doivent prendre en charge les suivis. Une cible plus ancienne peut encore démarrer de nouvelles sessions, mais un suivi refusé ne démarre jamais de remplacement. Si le contact est perdu, vérifiez la session distante avant de renvoyer.

Ouvrez une session worktree fermée et attendez que son répertoire de travail soit restauré avant d'envoyer un suivi. Si le worktree change pendant qu'un suivi est en file d'attente, le suivi peut échouer et peut être réessayé. Si un suivi `first-turn` dépasse le délai, son prompt peut encore être en file d'attente ou en cours d'exécution. Le résultat de timeout inclut toute sortie partielle.

Dans Web Shell, un lancement `first-turn` s'affiche dans le chip au-dessus du composer de l'appelant. Le chip peut rester après que l'outil arrête d'attendre. Il disparaît lorsque le tour se termine ou que la limite d'observation de 30 minutes expire, et la cible peut continuer à s'exécuter après cette limite. L'horloge d'observation fait une pause pendant que la cible attend une entrée. Cliquez sur le chip pour ouvrir la cible dans le panneau latéral. Approuvez ou répondez là-bas uniquement si la politique de permissions du workspace cible permet à ce client de voter. Avec `designated`, une requête liée au client qui a lancé le prompt ne peut être répondue ou approuvée que par ce client. Avec `local-only`, les requêtes d'approbation et de réponse doivent atteindre le démon via une connexion loopback. Sous `consensus`, un client de panneau qui rejoint après qu'une requête a été émise ne peut ni l'approuver ni répondre à la question.

Dans Web Shell, utilisez `/send [--workspace <name>] [--session-id <id>] <message>` pour envoyer un message à une autre session sur ce démon. Sans `--workspace`, il va au workspace actuel. Sans `--session-id`, il démarre une nouvelle session. Le composer suggère les workspaces fiables et leurs sessions. Sélectionner un workspace approuve un envoi local, la cible conserve son propre mode d'approbation, et vous pouvez envoyer depuis la page d'une sous-session aussi. Le chip au-dessus du composer ouvre la session locale dans le panneau latéral et indique quand la session nécessite une réponse ou une approbation.

Pour envoyer à un démon lié, nommez le lien et un chemin ou ID de workspace sur ce démon. Pour continuer la conversation, utilisez l'ID de session complet retourné par le démon lié.

```text
/send --daemon devbox --workspace "/work/my project" Summarize the failing tests
/send --daemon devbox --workspace "/work/my project" --session-id <id> Explain the first failure
```

Le démon distant applique les mêmes permissions qu'un appel d'outil lié. Seuls les enfants créés sous la même concession et la même session appelante peuvent recevoir des suivis. La tâche s'ouvre via une connexion existante au démon distant. Le composer ne suggère pas de workspaces ou sessions locaux pour une cible distante. Mettez à jour Web Shell et le démon envoyant avant d'utiliser `--daemon`. Un Web Shell plus ancien peut traiter cette option comme du texte de message et l'envoyer localement.

Pour les deux types d'envoi, la session ouverte nécessite l'enregistrement du chat activé. Il affiche le message sortant et signale la réponse lorsque la cible se termine.

Le panneau en lecture seule affiche la sortie de carte MCP enregistrée ou un résumé. Si le workspace de destination utilise la politique de permissions `consensus`, ouvrez la session de destination et envoyez le message là-bas.

Avec Agent Collaboration activé, le même chip compte également les exécutions en file d'attente et actives sur un Host géré. Sélectionnez une exécution pour focaliser sa carte dans la conversation actuelle. La carte affiche la progression et vous permet de répondre à son approbation en attente. L'exécution quitte le chip lorsqu'elle se termine.

Utilisez des processus démon séparés lorsque vous avez besoin d'une frontière de panne ou de sécurité plus petite, de bearer tokens indépendants, de quotas, de frontières d'audit, d'isolation de système d'exploitation, ou de supervision de ressources indépendante. Le mode multi-workspace est destiné à un opérateur hébergeant plusieurs repos ; ce n'est pas une frontière d'isolation multi-tenant. Un seul token de démon autorise chaque route API à porte bearer que le démon expose, y compris le catalogue en lecture seule autorisé pour tous les workspaces enregistrés.

> **Abonnez-vous AVANT de poster `modelServiceId` lors de l'attachement.** Lorsqu'un client fait `POST /session` avec un `modelServiceId` et que le workspace a déjà une session exécutant un modèle différent, le démon émet un appel interne `setSessionModel` — les échecs ne sont PAS propagés comme une erreur HTTP (la session reste opérationnelle sur son modèle actuel). Le signal de défaillance visible est un événement `model_switch_failed` sur le flux SSE de la session. Si vous appelez `POST /session` et ouvrez ENSUITE seulement `GET /session/:id/events`, vous manquerez l'événement de défaillance et continuerez silencieusement à parler au mauvais modèle. Ouvrez d'abord le flux SSE, ou passez `Last-Event-ID: 0` à l'abonnement pour rejouer l'événement le plus ancien disponible dans le ring.

Pour gérer plusieurs **utilisateurs ou principaux de sécurité** (chacun avec un token indépendant, un quota, un journal d'audit, une sandbox, ou une frontière de panne de processus) ou pour passer à l'échelle au-delà de la portée d'un seul processus (budget de cold-start, nombre de FD, RSS), démarrez un démon par principal derrière un orchestrateur externe. Chaque démon peut toujours héberger plusieurs workspaces pour ce principal. L'orchestrateur (multi-tenancy / OIDC / Quota / Audit / k8s) est **hors du périmètre** du projet qwen-code — voir l'issue [#3803](https://github.com/QwenLM/qwen-code/issues/3803) « External Reference Architecture » pour les pointers de conception.

## Chargement et reprise d'une session persistée

Le démon expose le flux `session/load` et de reprise d'ACP via HTTP, plus un pager de transcript en lecture seule séparé :

| Route                                                   | Utiliser lorsque                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /session/:id/load`                                | Le client n'a **aucun** historique local utile affiché (reconnexion à froid, sélecteur puis ouverture). Pour une session live, le démon retourne et injecte la fenêtre de snapshot de relecture borné actuelle ; si une relecture plus ancienne a été supprimée, le snapshot commence par `history_truncated`. Tag de capacité : `session_load`.                                                                                             |
| `POST /session/:id/resume`                              | Le client a déjà les tours à l'écran et a seulement besoin du handle côté démon. Le contexte de modèle est restauré côté agent sans relecture UI — le flux SSE reste propre. Tag de capacité : `session_resume` (`unstable_session_resume` reste un alias déprécié pour les anciens clients).                                                                                                 |
| `GET /session/:id/transcript`                           | Le client a besoin du transcript persisté actif complet. Il retourne des frames de relecture sans id en pages par cursor et n'appelle pas `/load`, n'attache pas un client, n'initialise pas l'EventBus live, ne crée pas de session live, ni ne modifie la fenêtre de relecture live. Tag de capacité : `session_transcript`.                                                                                                                |
| `GET /workspaces/:workspace/session/:id/transcript`     | Le client a besoin d'un transcript persisté actif d'un workspace sélectionné. Le lecteur reste local au démon ; une première page backward pour une session live vide la queue persistée via l'enregistreur déjà live, sans démarrer ACP ni charger les paramètres du workspace. Les workspaces secondaires non fiables enregistrés peuvent utiliser ce chemin en lecture seule. Tag de capacité : `workspace_persisted_transcript`. |
| `GET /workspaces/:workspace/session/:id/export`         | Le client a besoin d'un attachement complet `html`, `md`, `json`, ou `jsonl` d'un workspace fiable sélectionné. Il lit le stockage persisté actif sans démarrer ACP ni revenir au primaire. Tag de capacité : `workspace_session_export`.                                                                                                                                                     |
| `GET /workspaces/:workspace/session/:id/archive/export` | Le client a besoin des mêmes formats d'attachement depuis le stockage persisté archivé dans un workspace fiable sélectionné. Il ne désarchive pas, ne démarre pas ACP, ni ne revient à une session active ou primaire. Tag de capacité : `workspace_archived_session_export`.                                                                                                                                            |

Pour le chargement et la reprise, le SDK TypeScript expose des fabriques statiques sur
`DaemonSessionClient` :

```ts
import { DaemonClient, DaemonSessionClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl: 'http://127.0.0.1:4170' });

// Reconnexion à froid — le démon va rejouer la fenêtre de snapshot borné via SSE.
const session = await DaemonSessionClient.load(client, 'persisted-id');

// Ou, si votre UI a déjà l'historique, passez la relecture :
// const session = await DaemonSessionClient.resume(client, 'persisted-id');

for await (const event of session.events()) {
  // D'abord les frames `session_update` rejouées (load uniquement),
  // puis les événements live.
}
```

Vérifiez en pré-flight `caps.features.session_load`, `caps.features.session_resume`, ou `caps.features.session_transcript` avant d'appeler la route correspondante — les anciens démons retournent `404`. `unstable_session_resume` est toujours annoncé comme un alias de compatibilité déprécié. Les requêtes concurrentes de même action pour le même id sont fusionnées ; les courses entre actions (un `load` en compétition avec un `resume`) et les spawns avec id fourni par l'appelant en compétition avec une restauration reçoivent `409 restore_in_progress` avec `Retry-After: 5`. Une restauration qui dépasse `limits.sessionRestoreTimeoutMs` reçoit `504 session_restore_timeout` réessayable avec un `Retry-After` dérivé du budget (limité à 5-120s) ; la requête enfant toujours en cours reste clôturée jusqu'à ce que le nettoyage se règle, et les nouvelles tentatives du même id pendant cette fenêtre reçoivent `409 restore_in_progress` avec `reason: awaiting_abandoned_cleanup` et un `Retry-After` dérivé du budget limité à 5-120 secondes au lieu d'un délai fixe de 5 secondes. Si le nettoyage est incertain, ou si la restauration abandonnée n'a toujours pas réglé un budget complet de restauration après son délai, le travail de session frais reçoit temporairement `503 acp_channel_unavailable` avec `reason: restore_cleanup_failed` ou `restore_settlement_overdue`. Une initialisation de session qui dépasse le délai mais ne se règle pas rapidement peut de même retourner `reason: new_session_cleanup_failed` lorsque le nettoyage tardif est incertain ou `new_session_settlement_overdue` lorsque la requête enfant reste en attente pour un autre budget d'initialisation. Les sessions déjà live restent utilisables pour les quatre raisons. Voir la [référence du protocole](../developers/qwen-serve-protocol.md) pour l'enveloppe d'erreur complète.

Pour une relecture persistée complète, pagez avec `DaemonClient.getSessionTranscriptPage(sessionId, { cursor, limit })` ou la route REST brute :

```bash
curl "http://127.0.0.1:4170/session/$SESSION_ID/transcript?limit=100"
```

Pour un workspace enregistré, utilisez `client.workspaceById(workspaceId).getSessionTranscriptPage(sessionId, { cursor, limit })` ou `/workspaces/:workspace/session/:id/transcript`. La méthode qualifiée par workspace utilise toujours REST natif même lorsque le client SDK a un transport ACP remplaçable. Ses curseurs sont limités à la durée de vie du démon et doivent être redémarrés à la page un après un redémarrage du démon. Une première page backward pour une session live vide la queue persistée via l'enregistreur de l'enfant déjà live avant de la lire (pas de démarrage d'enfant ni de chargement de paramètres).

Pour un attachement complet d'un workspace enregistré fiable, vérifiez en pré-flight `workspace_session_export` et appelez `client.workspaceById(workspaceId).exportSession(sessionId, { format: 'html' })` ou la route brute `/workspaces/:workspace/session/:id/export`. Ne déduisez pas la prise en charge de `session_export` ou `workspace_qualified_rest_core` : les anciens démons peuvent annoncer les deux tout en conservant l'export primaire uniquement. L'action d'export Web Shell actuelle reste primaire uniquement ; utilisez le SDK ou la route REST pour un autre workspace.

Pour un attachement archivé, vérifiez en pré-flight `workspace_archived_session_export` et appelez `client.workspaceById(workspaceId).exportArchivedSession(sessionId, { format: 'html' })` ou `/workspaces/:workspace/session/:id/archive/export`. Ce chemin lit le stockage archivé en place et retourne `409 session_not_archived` pour un id actif uniquement ; il ne désarchive pas la session. Web Shell expose le même export pour les lignes archivées dans les workspaces primaires et secondaires fiables lorsque la capacité est présente.

`limit` est le nombre cible d'enregistrements de chat actifs, pas de frames de relecture émises ; un enregistrement peut produire plusieurs événements `session_update`. Une page backward peut s'étendre à au plus `3 * limit` enregistrements pour préserver les frontières de tour et d'appel/résultat d'outil. La première réponse gèle la taille du snapshot JSONL et retourne `nextCursor` tant que `hasMore` est vrai. Les pages ultérieures ignorent les ajouts après la page 1, mais retournent `409` si le fichier est supprimé, tronqué, remplacé, archivé, ou autrement en conflit avec le curseur gelé. Les snapshots très volumineux retournent `413 transcript_too_large` avant l'indexation pour que le démon ne scanne pas des fichiers transcript non bornés sur le chemin de la requête.

La route singulière (`GET /session/:id/transcript`) et sa sœur `GET /session/:id/turn-index` lisent désormais en local du démon, partageant le cache d'index de transcript en processus du démon avec la route qualifiée par workspace. Le cache survit à la sortie de l'enfant ACP (changement de session, TTL d'inactivité, respawn d'enfant), de sorte que la pagination répétée ne relance plus un enfant ni ne reconstruit l'index par page, et `--channel-idle-timeout-ms` n'affecte plus le coût de pagination des transcripts. Le cache est une Map en mémoire, donc un redémarrage du démon le reconstruit une fois. Seule une première page backward pour une session live traverse la barrière de vidage live, qui vide un enregistreur déjà live sans démarrer d'enfant. Comme la relecture locale au démon ne passe pas de `Config` complet, les appels d'outils relus reviennent au nom d'outil persisté avec `kind: "other"` et des `locations` vides (les icônes d'outils résolues et les liens de fichiers ne sont pas disponibles sur ce chemin).

Note : la relecture de l'historique de session live est bornée deux fois : par les limites de nombre et d'octets du ring SSE pour les reconnexions `Last-Event-ID` et par `--compacted-replay-max-bytes` pour le snapshot retourné par `POST /session/:id/load`. Les longs historiques avec des tours verbeux peuvent dépasser l'une ou l'autre borne. Le démon signale la troncature du snapshot avec `history_truncated` ; utilisez `/transcript` lorsque vous avez besoin de l'historique persisté actif complet.

## Modèle de durabilité

**Les sessions live sont interrompues par les redémarrages du démon, mais les sessions persistées restent sur disque et peuvent être rechargées :**

- Un crash de processus enfant publie `session_died` et supprime la session live des maps du démon. La session persistée sur disque **peut** être rechargée via `POST /session/:id/load` si un enfant agent frais peut être engendré.
- Un redémarrage du démon perd chaque session live en cours. Les sessions persistées restent sur disque et peuvent être chargées contre un nouveau processus démon, sous réserve des mêmes règles de liaison de workspace.
- Les longues déconnexions client (>5 min sur un tour verbeux) peuvent dépasser le ring de relecture SSE (8000 frames par défaut) — la reconnexion `Last-Event-ID` déclenche `state_resync_required`. Pour les clients mobiles / réseau instable, prévoyez de rouvrir SSE sur les longues coupures ou appelez `POST /session/:id/load` pour récupérer le snapshot de relecture borné actuel ; ne supposez pas que cette route retourne le transcript complet.
- Les opérations de fichier (`writeTextFile`) sont atomiques à travers les crashes (écriture puis renommage) ; elles ne sont pas atomiques à travers les redémarrages du démon au sens de la relecture — l'écriture de fichier a abouti ou non.

Si votre intégration a besoin de durabilité côté serveur au-delà des redémarrages que `session/load` couvre (par ex. des files de retry gérées par le serveur), vous avez toujours besoin d'une récupération d'état au niveau applicatif. Ne maintenez pas d'état à long terme sensible aux redémarrages à l'intérieur de la session du démon.

## Limites connues

### Les sessions dans un workspace partagent un seul enfant `qwen --acp`

Plusieurs sessions sur le même workspace fiable **partagent le processus enfant `qwen --acp` de ce runtime** via le support multi-session natif de l'agent. Le bridge appelle `connection.newSession({cwd, mcpServers})` pour chaque session — l'agent les stocke dans sa map de sessions et démultiplexe le sessionId par appel. La production peut posséder jusqu'à un enfant primaire (préchauffage tenté par défaut) plus un enfant à la demande par secondaire fiable ; les secondaires non fiables n'en possèdent aucun.

Coût concret à N=5 sessions sur le même workspace :

| Ressource                              | Par session                                           | À N=5                                                            |
| -------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| Processus Node du démon                | un                                                    | **30–50 MB** (un démon)                                          |
| Enfant `qwen --acp`                    | partagé                                               | **60–100 MB** (un enfant)                                        |
| Enfants de serveur MCP                 | pool de workspace lorsqu'annoncé ; sinon par session  | partagés par les entrées de pool correspondantes, ou jusqu'à 3×N en fallback legacy |
| `FileReadCache` (heap enfant)          | partagé                                               | analysé une fois                                                 |
| Analyse mémoire `CLAUDE.md` / hiérarchie | partagé                                             | analysée une fois                                                |
| État du refresh-token OAuth            | partagé                                               | **un seul chemin de refresh**                                    |
| Faits appris par l'auto-memory         | partagé                                               | une base de connaissances par enfant                             |
| Cold start                             | premier seulement                                     | <200 ms après la première session                                |

Chaque runtime de workspace actif maintient **une seule frontière de bridge**. La production tente de préchauffer le canal primaire et réessaie à la première utilisation après un échec ; un secondaire fiable ouvre son canal et son enfant à la demande, tandis qu'un secondaire non fiable ne le fait jamais. Un canal reste actif tant qu'au moins une session est live. Après le dernier `killSession`, le runtime tue son enfant immédiatement par défaut ou après la grâce d'inactivité de canal configurée ; un crash au niveau du canal le démonte également sans sélectionner un autre runtime.

**Les enfants de serveur MCP** utilisent le pool de transport par workspace lorsque `mcp_workspace_pool` est annoncé : les entrées `(runtime de workspace, nom de serveur, empreinte de configuration)` correspondantes sont comptées par référence entre les sessions. Si la capacité est absente, le gestionnaire legacy par session les engendre indépendamment.

### Les corps de prompt sont plafonnés à 10 Mo

Voir [Accès et sécurité](./qwen-serve-security.md#default-deployment-threat-model) pour la limite et son contournement.

## Connexion à un démon distant

Lorsque le démon s'exécute sur un pod distant (pas d'affichage partagé avec vous), un client peut
déclencher un flux de périphérique OAuth via HTTP. Le démon interroge l'IdP lui-même ; votre travail
consiste simplement à ouvrir une URL sur n'importe quel appareil disposant d'un navigateur.

Pour les nouvelles configurations, utilisez [**Compte Qwen avec abonnement**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) avec un abonnement Plus ou Pro. Utilisez le même compte Qwen pour l'abonnement et l'autorisation par navigateur.

1. Démarrez la connexion avec `POST /auth/subscription/flows?paywallScene=cli`. Conservez l'`id` de la réponse.
2. Interrogez `GET /auth/subscription/flows/:id`. Ouvrez `authorizationUrl` lorsqu'elle apparaît et terminez la connexion dans le navigateur.
3. Lorsque le flux atteint `ready`, appelez `POST /workspaces/:workspace/auth/subscription` pour le workspace qui utilisera l'abonnement.

> [!note]
>
> Le niveau gratuit Qwen OAuth a été arrêté le 2026-04-15. Les exemples `qwen-oauth` ci-dessous sont une référence pour le protocole legacy de flux de périphérique.

```bash
# 1. Démarrez un flux. Le démon contacte l'IdP, retourne un code + une URL.
curl -X POST http://127.0.0.1:4170/workspace/auth/device-flow \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"providerId":"qwen-oauth"}'
# → 201 {
#     "deviceFlowId": "fa07c61b-…",
#     "userCode": "USER-1",
#     "verificationUri": "https://chat.qwen.ai/api/v1/oauth2/device?entry=qwen_code&paywallScene=cli",
#     "verificationUriComplete": "https://chat.qwen.ai/...?user_code=USER-1&entry=qwen_code&paywallScene=cli",
#     "expiresAt": 1700000600000,
#     "intervalMs": 5000,
#     "attached": false
#   }

# 2. Visitez l'URL sur votre téléphone / ordinateur, entrez le code utilisateur.
# 3. Interrogez pour la complétion (ou abonnez-vous au SSE pour l'événement auth_device_flow_authorized) :
curl http://127.0.0.1:4170/workspace/auth/device-flow/fa07c61b-… \
  -H "Authorization: Bearer $TOKEN"
# → transitions de statut : pending → authorized
```

Le SDK TypeScript enveloppe les deux étapes en un seul assistant :

```ts
import { DaemonClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl, token });
const flow = await client.auth.start({ providerId: 'qwen-oauth' });
console.log(`Ouvrez ${flow.verificationUri}\nCode : ${flow.userCode}`);
const result = await flow.awaitCompletion({ signal: abortCtrl.signal });
// result.status === 'authorized'
```

**Le démon n'ouvre jamais de navigateur en votre nom.** Même en exécution locale, le démon reste passif — il retourne l'URL et laisse le SDK / l'utilisateur choisir où l'ouvrir. C'est intentionnel : un démon sur un pod headless qui appellerait `xdg-open` échouerait silencieusement, masquant la surface d'authentification réelle. Reproduisez l'UX « Press Enter to open browser » de `gh auth login` dans votre client.

**`--require-auth` et commodité de développement.** Les routes de flux de périphérique utilisent la porte de mutation stricte. Le défaut loopback fiable sans token peut démarrer et gérer un flux directement ; un embed non fiable sans identifiants retourne `401 token_required`. Définissez un `QWEN_SERVER_TOKEN` géré et passez `--require-auth` sur les hôtes partagés, les runners CI, les machines de développement distantes, ou partout où les processus locaux ne sont pas mutuellement fiables.

**Limitation cross-démon.** `oauth_creds.json` est partagé entre les démons (`~/.qwen/oauth_creds.json`), donc une connexion réussie dans le démon A est automatiquement récupérée par le prochain refresh de token du démon B — mais les clients SDK du démon B ne recevront pas l'événement `auth_device_flow_authorized` (les événements sont par démon).

**Prise de contrôle cross-client.** Deux clients SDK sur le même démon qui font tous les deux `POST /workspace/auth/device-flow` pour le même fournisseur obtiennent le singleton par fournisseur : le premier appel démarre une nouvelle requête IdP et retourne `attached: false` ; le second appel retourne l'entrée existante en cours avec `attached: true`. La prise de contrôle est enregistrée dans la piste d'audit (sous le `X-Qwen-Client-Id` du second client) mais n'émet PAS d'événement séparé — les deux clients observent éventuellement le MÊME `auth_device_flow_authorized` une fois que l'utilisateur a terminé la page IdP. Si votre UI distingue « J'ai démarré ceci » de « Le flux de quelqu'un d'autre que j'ai rejoint », branchez-vous sur le champ `attached` retourné par `start()`.