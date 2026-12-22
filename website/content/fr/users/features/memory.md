# Mémoire

Chaque session Qwen Code démarre avec une fenêtre de contexte vierge. Trois mécanismes transmettent les connaissances d'une session à l'autre pour que vous n'ayez pas à tout réexpliquer à chaque fois :

- **QWEN.md** — des instructions que _vous_ rédigez une seule fois et que Qwen lit à chaque session
- **Auto-memory** — des notes que Qwen rédige lui-même en fonction de ce qu'il apprend de vous
- **External memory (`context_search`)** — un outil MCP optionnel que Qwen appelle à la demande pour rechercher dans Mem0 ou un index de session local

> **La mémoire est un contexte consultatif, pas une porte d'enforcement.** `QWEN.md` et l'auto-memory guident le modèle via le contexte de prompt, mais elles ne bloquent ni n'interceptent les appels d'outils. Si le modèle ignore une règle stockée, les actions suivent toujours le flux d'approbation normal. Pour les restrictions permanentes qui doivent s'appliquer de manière déterministe (comme bloquer des commandes shell ou exiger une confirmation explicite avant certains appels d'outils), utilisez [`permissions.deny` / `permissions.ask`](../configuration/settings.md#permissions) (ou `/permissions`). Un [`PreToolUse` hook](./hooks.md) peut également bloquer un appel, mais il est plus faible qu'une règle de permission : un hook qui échoue ou expire laisse passer l'appel sauf s'il définit [`"onFailure": "block"`](./hooks.md#block-the-action-when-a-hook-fails), et un hook désactivé dans les paramètres ou auto-muet après des échecs répétés ne s'exécute jamais du tout.

---

## QWEN.md : vos instructions pour Qwen

QWEN.md est un fichier texte brut dans lequel vous indiquez ce que Qwen doit toujours savoir sur votre projet ou vos préférences. Considérez-le comme un briefing permanent qui se charge au début de chaque conversation.

### Que mettre dans QWEN.md

Ajoutez les éléments que vous seriez autrement obligé de répéter à chaque session :

- Les commandes de build et de test (`npm run test`, `make build`)
- Les conventions de code suivies par votre équipe (« tous les nouveaux fichiers doivent avoir des commentaires JSDoc »)
- Les décisions architecturales (« nous utilisons le pattern repository, ne jamais appeler la base de données directement depuis les contrôleurs »)
- Les préférences personnelles (« toujours utiliser pnpm, pas npm »)
- Une politique de vérification pour les travaux à enjeux élevés — par exemple « vérifier dans la base de données avant de conclure » (voir [Enforce evidence-based conclusions](../common-workflow.md#enforce-evidence-based-conclusions) pour un modèle prêt à l'emploi)

N'incluez pas les choses que Qwen peut déduire en lisant votre code. QWEN.md fonctionne mieux lorsqu'il est court et précis : plus il est long, moins Qwen le suit de manière fiable.

### Où créer QWEN.md

| Fichier | À qui il s'applique |
| ----------------------------- | ------------------------------------------------ |
| `~/.qwen/QWEN.md`             | Vous, pour tous vos projets                    |
| `QWEN.md` à la racine du projet | Toute votre équipe (à commiter dans le dépôt)    |
| `.qwen/QWEN.local.md`         | Vous uniquement, pour ce projet seulement (à exclure de git) |

Vous pouvez utiliser n'importe quelle combinaison de ces fichiers. Qwen les charge tous au démarrage d'une session.

Si votre dépôt contient déjà un fichier `AGENTS.md` pour d'autres outils d'IA, Qwen le lira également. Inutile de dupliquer les instructions.

#### Quand utiliser `.qwen/QWEN.local.md`

Utilisez-le pour des instructions **spécifiques au projet mais personnelles** — des choses qui appartiennent à ce projet mais ne doivent pas être partagées avec l'équipe :

- Votre propre ID de cluster, namespace de registre de conteneurs ou compte cloud
- Une commande de debug personnelle qui hardcode votre environnement local
- Des notes que vous voulez que Qwen connaisse sur votre travail en cours, mais sans les commiter

Il est chargé **après** le `QWEN.md` partagé du projet, ainsi vos instructions locales peuvent compléter ou écraser celles de l'équipe.

**Vous devez l'ajouter vous-même au `.gitignore`.** Bien que `.qwen/` soit souvent traité comme un répertoire local, qwen-code ne génère pas de `.gitignore` pour vous, et certains projets committent `.qwen/settings.json`. Ajoutez cette ligne à votre `.gitignore` (ou à votre git ignore global) :

```
.qwen/QWEN.local.md
```

### En générer un automatiquement avec `/init`

Exécutez `/init` et Qwen analysera votre codebase pour créer un QWEN.md de base avec les commandes de build, les instructions de test et les conventions qu'il trouve. Si un fichier existe déjà, il suggère des ajouts au lieu de l'écraser.

### Référencer d'autres fichiers

Vous pouvez pointer QWEN.md vers d'autres fichiers afin que Qwen les lise également :

```markdown
Voir @README.md pour une vue d'ensemble du projet.

# Conventions

- Workflow Git : @docs/git-workflow.md
```

Utilisez `@path/to/file` n'importe où dans QWEN.md. Les chemins relatifs sont résolus depuis le fichier QWEN.md lui-même.

---

## Auto-memory : ce que Qwen apprend sur vous

L'Auto-memory s'exécute en arrière-plan. Après chacune de vos conversations, Qwen enregistre discrètement les informations utiles qu'il a apprises — vos préférences, les retours que vous avez donnés, le contexte du projet — afin de pouvoir les utiliser dans les sessions futures sans que vous ayez à vous répéter.

C'est différent de QWEN.md : vous ne le rédigez pas, c'est Qwen qui le fait.

Lorsqu'un tour qui répond à un message relayé par un [channel](./channels/overview) — GitHub, Telegram, DingTalk et les autres — se termine, Qwen n'exécute aucune extraction et ne planifie aucun [nettoyage périodique](#nettoyage-périodique) : l'expéditeur n'est souvent pas vous, et extraire après chaque message relayé ajouterait des appels de modèle à chacun. Dans une session qui prend également vos propres prompts, comme celle liée à une pull request, l'extraction après votre prochain prompt lit toujours la conversation récente, donc les messages relayés qui s'y trouvent encore peuvent être appris. Le rappel de mémoire n'est pas affecté : une réponse à un message de channel peut s'appuyer sur ce qui est déjà enregistré. Un chat de channel conserve le contexte durable dans [channel memory](./channels/overview#channel-memory) à la place.

### Ce que Qwen enregistre

Qwen recherche quatre types d'informations qu'il vaut la peine de mémoriser :

| Quoi                    | Exemples                                                 |
| ----------------------- | -------------------------------------------------------- |
| **À propos de vous**           | Votre rôle, votre background, votre façon de travailler              |
| **Vos retours**       | Les corrections que vous avez apportées, les approches que vous avez validées           |
| **Contexte du projet**     | Le travail en cours, les décisions, les objectifs qui ne sont pas évidents dans le code |
| **Références externes** | Les dashboards, les trackers de tickets, les liens de documentation que vous avez mentionnés    |

Qwen n'enregistre pas tout — seulement les choses qui seront réellement utiles la prochaine fois.

### Où ces données sont stockées

L'auto-memory de projet se trouve dans `~/.qwen/projects/<encoded-workspace-path>/memory/` par défaut. Qwen utilise le répertoire où la session démarre ou le workspace enregistré dans `qwen serve`. Un worktree de tâche créé depuis ce workspace utilise la même mémoire de projet privée. Lorsque vous ouvrez une nouvelle session directement dans un worktree lié, son propre chemin de checkout sélectionne le dossier de mémoire.

Les fichiers de sujet sont en Markdown brut. Modifiez les sujets pour mettre à jour la mémoire de projet et laissez Qwen générer l'index de projet.

`MEMORY.md` est un index compact de liens vers les fichiers de sujet. Qwen limite l'index de projet généré et son contenu chargé à 200 lignes et 25 000 unités de code UTF-16. Un modèle avec une fenêtre de contexte inférieure à 128K charge jusqu'à 100 lignes et 12 500 unités de code. Les fins de ligne sont normalisées avant le calcul du budget. Sous pression de taille, les entrées ordinaires complètes jusqu'à 150 unités de code obtiennent de l'espace avant les entrées plus longues. Les entrées conservées gardent leur ordre original et chaque lien Markdown reste intact.

Lorsqu'une reconstruction omet des entrées, l'avertissement sauvegardé rapporte le nombre supprimé et jusqu'à trois noms pour chaque limite, y compris la limite de scan de fichiers de sujet le cas échéant. Les comptes restent séparés car une entrée d'équipe groupée peut représenter plusieurs fichiers. Les fichiers de sujet liés restent disponibles pour le rappel à la demande. Fusionnez les sujets redondants, supprimez les obsolètes, ou raccourcissez les noms et descriptions de frontmatter pour faire tenir plus de sujets sauvegardés dans l'index.

L'avertissement pour un index partiellement chargé distingue les budgets de lignes et de caractères. Raccourcir les descriptions peut aider avec le budget total de caractères même lorsqu'aucune entrée ne dépasse la longueur de ligne ordinaire. Pour les entrées correspondant au format généré, ce conseil prend en compte les noms et les liens, y compris les liens groupés ; supprimez ou fusionnez les entrées lorsque ces liens seuls consomment le budget. Les formats édités manuellement ou les suffixes groupés qui pourraient plutôt être du texte de description reçoivent des remèdes possibles sans promesse que le raccourcissement suffira. Si la limite du nombre d'entrées est dépassée, les entrées doivent quand même être supprimées ou fusionnées : raccourcir une description ne réduit pas le nombre d'entrées. Lorsque les deux budgets sont dépassés, réduire l'index à 200 entrées peut encore nécessiter des descriptions plus courtes ou moins d'entrées pour respecter le budget de caractères ; l'avertissement rapporte le nombre réel de candidats. Raccourcir à 150 unités par entrée n'est pas toujours suffisant pour respecter le total de 25 000 unités.

Le budget du projet inclut ses avis de fin. Les index utilisateur et d'équipe peuvent afficher un avis de writer borné en plus de leur budget d'entrées. Régénérer un index saturé peut remplir l'espace libéré par des descriptions plus courtes. Modifiez le frontmatter `description` des fichiers de sujet et vérifiez l'index régénéré. Une description vide peut revenir au type de mémoire. Raccourcissez les métadonnées d'affichage ou fusionnez les sujets pour préserver les liens complets.

#### Importer de la mémoire depuis un worktree plus ancien

Exécutez `/memory migrate-worktree <old path>` dans une session interactive pour examiner les sujets utiles d'une seule bibliothèque plus ancienne. Utilisez l'ancien chemin de checkout ou son répertoire de mémoire sous la base de mémoire active. Qwen affiche la source, la destination, les modifications proposées et les conflits avant de demander une confirmation. L'approbation applique les modifications à la mémoire de projet du workspace actuel. La bibliothèque originale reste disponible. Les deux bibliothèques doivent tenir dans la fenêtre de contexte du modèle et la limite d'entrée de migration de 512 KiB. Le modèle peut retourner jusqu'à 8 192 tokens de sortie par proposition.

#### Mémoire épinglée

Placez les documents rédigés manuellement que la maintenance automatique de la mémoire
doit préserver dans `pinned/` sous un répertoire de mémoire gérée, par exemple
`~/.qwen/projects/<project>/memory/pinned/architecture.md` ou
`~/.qwen/memories/pinned/preferences.md`. Utilisez le même frontmatter que les
autres documents de mémoire. Les fichiers épinglés valides sont lisibles par Qwen
et sont inclus lors de la prochaine reconstruction de `MEMORY.md`, dans les mêmes
limites de taille et de nombre de fichiers que les autres documents de mémoire.

Seul le répertoire `pinned/` de premier niveau directement à l'intérieur d'une
racine de mémoire gérée est protégé ; les répertoires imbriqués tels que
`memory/project/pinned/` sont de la mémoire writable ordinaire. L'extraction
automatique et les workers Dream correspondent au nom de répertoire réservé de
manière insensible à la casse.

L'extraction automatique est instruite de laisser les enregistrements épinglés
et leurs entrées d'index valides inchangés, tandis que Dream est instruit de
passer `pinned/` lors de la consolidation. L'extraction automatique, le Dream
en arrière-plan et la slash command `/dream` manuelle s'exécutent tous via des
workers scopés qui appliquent la limite des fichiers épinglés sur leurs outils
d'écriture et de modification, y compris les chemins qui se résolvent via un
lien symbolique vers `pinned/`. La suppression en ligne de commande est
également fermée : seul le worker Dream de projet détient un shell, et sa
politique est en lecture seule, tandis que l'extraction automatique et le
worker Dream de mémoire utilisateur ne détiennent aucun shell. Vous contrôlez
toujours ces fichiers directement et pouvez les supprimer avec une requête
`/forget` explicite.

#### Archiver et élaguer la mémoire

`MEMORY.md` est généré à partir des fichiers de sujet actifs dans chaque
répertoire de mémoire gérée, donc supprimer des lignes uniquement dans
`MEMORY.md` ne survivra pas à la prochaine reconstruction de l'index. Pour
supprimer définitivement les mémoires obsolètes et reconstruire `MEMORY.md`
en une seule étape, exécutez `/forget <text>`.

Pour retirer les fichiers de sujet obsolètes sans les supprimer, déplacez-les
sous le répertoire `archive/` de premier niveau à l'intérieur d'une racine de
mémoire gérée — par exemple
`~/.qwen/projects/<project>/memory/archive/`, `~/.qwen/memories/archive/`, ou
`.qwen/team-memory/archive/`. Les fichiers sous `archive/` de premier niveau
restent sur disque et sont exclus des reconstructions de l'index `MEMORY.md`,
du rappel automatique, de `search_memory`, de `/forget`, de la consolidation
Dream, et de la migration de métadonnées ou de worktree.

Seul le répertoire `archive/` de premier niveau directement à l'intérieur d'une
racine de mémoire gérée est exclu (correspondance insensible à la casse) ; les
répertoires imbriqués tels que `memory/project/archive/` restent de la mémoire
active ordinaire. L'extraction automatique, `/remember`, et les workers Dream
forkés appliquent une limite en lecture seule sur `archive/` de premier niveau,
donc la maintenance en arrière-plan ne remplacera, ne modifiera ni ne supprimera
les fichiers archivés.

Déplacer des fichiers dans ou hors de `archive/` à la main ne réécrit pas le
`MEMORY.md` généré ; l'index est régénéré la prochaine fois que Qwen écrit de
la mémoire dans ce scope (extraction automatique, `/remember`, `/forget`, ou
une exécution de `/dream` qui a modifié quelque chose). `/forget` ne scanne pas
`archive/` — pour supprimer définitivement une mémoire archivée, supprimez le
fichier lui-même, et pour en restaurer une, déplacez-la à nouveau dehors.
L'archivage n'est pas non plus une pierre tombale : l'extraction automatique et
`/remember` ne consultent pas les fichiers archivés, donc un fait encore en
discussion peut être sauvegardé à nouveau comme nouveau sujet actif.

Si un grand catalogue `MEMORY.md` déclenche l'avertissement de contexte
always-on, vous pouvez également activer le [rappel structuré](#rappel-structuré-opt-in)
(`memory.enableStructuredRecall: true`) pour que le catalogue plat ne soit plus
chargé dans le contexte de session always-on.

### Nettoyage périodique

Qwen parcourt périodiquement ses mémoires enregistrées pour supprimer les doublons et nettoyer les entrées obsolètes. Cela s'exécute automatiquement en arrière-plan une fois par jour après qu'un nombre suffisant de sessions a été accumulé. Vous pouvez le déclencher manuellement avec `/dream` si vous souhaitez l'exécuter maintenant.

Votre session continue normalement pendant que le nettoyage s'exécute en arrière-plan.

### L'activer ou la désactiver

L'Auto-memory est activée par défaut. Pour la basculer, ouvrez `/memory` et utilisez les interrupteurs en haut. Vous pouvez désactiver uniquement l'enregistrement automatique, uniquement le nettoyage périodique, ou les deux.

Vous pouvez également les configurer dans `~/.qwen/settings.json` (s'applique à tous les projets) ou `.qwen/settings.json` (ce projet uniquement) :

```json
{
  "memory": {
    "enableManagedAutoMemory": true,
    "enableManagedAutoDream": true
  }
}
```

### Traitement lent des prompts avec llama.cpp ou Ollama

Certaines configurations de llama.cpp et Ollama exécutant des modèles hybrides ou récurrents ne peuvent reprendre le traitement des prompts qu'à partir de checkpoints sauvegardés. Si le premier token modifié est antérieur à tous les checkpoints utilisables, le serveur peut retraiter l'intégralité du prompt au lieu des seuls nouveaux tokens.

Dans Qwen Code 0.25.1, le catalogue plat `MEMORY.md` a été déplacé à la fin de chaque requête de chat principale, même entre les appels d'outils dans le même tour. Un catalogue volumineux pouvait placer le premier token modifié avant les checkpoints sauvegardés, comme observé dans [#14203](https://github.com/QwenLM/qwen-code/issues/14203). Les versions plus récentes maintiennent un catalogue inchangé en place lors des continuations d'outils normales, il ne se déplace donc plus à chaque étape. D'autres modifications du prompt, telles que la compaction de contexte, peuvent toujours limiter la réutilisation du cache.

Si les logs de votre serveur signalent de manière répétée `forcing full prompt re-processing`, commencez par mettre à jour Qwen Code. Pour vérifier si le catalogue est en cause, définissez `memory.enableManagedAutoMemory` à `false` dans `settings.json`, redémarrez Qwen Code (ou le démon `qwen serve`), et comparez les logs du serveur pour le même modèle et le même prompt multi-étapes dans une nouvelle session. Cela désactive l'enregistrement automatique et omet le catalogue des nouvelles requêtes sans supprimer les notes enregistrées ni affecter `QWEN.md`. Cela ne garantit pas la réutilisation du cache.

### Rappel structuré (opt-in)

Par défaut, Qwen lit la mémoire comme un index `MEMORY.md` plat. Le protocole structuré remplace cela par un arbre de mémoire hiérarchique, injecte uniquement le sous-arbre pertinent à votre demande actuelle, et donne à Qwen un outil `search_memory` pour extraire les entrées complètes à la demande — ce qui coûte moins de tokens une fois qu'une collection de mémoire dépasse une poignée de fichiers.

Il est désactivé par défaut. Activez-le dans `settings.json` (redémarrage requis) :

```json
{
  "memory": {
    "enableStructuredRecall": true
  }
}
```

ou pour une seule exécution avec `QWEN_CODE_MEMORY_STRUCTURED_RECALL=1`.

L'activer démarre une migration de métadonnées en arrière-plan : chaque fichier de mémoire gagne le frontmatter (catégorie, mots-clés, scénarios d'utilisation) dont le rappel a besoin. Il s'exécute par petits lots d'au plus 10 fichiers par tour et ne réécrit que le frontmatter, jamais le corps d'une note. Tant que le paramètre est désactivé, la migration n'est jamais planifiée, donc rien n'est réécrit et aucun appel de modèle en arrière-plan n'est effectué.

### Mémoire d'équipe (partagée avec les collaborateurs)

Par défaut, l'auto-memory est **privée pour vous** — elle se trouve dans votre répertoire home et n'est jamais partagée. La mémoire d'équipe est un niveau optionnel que toute l'équipe partage **via git**.

Lorsqu'elle est activée, Qwen dispose d'un troisième répertoire de mémoire dans `.qwen/team-memory/` **à l'intérieur du dépôt**. Il utilise la même structure d'un fichier par mémoire et le même index `MEMORY.md` que les niveaux privés. Étant donné qu'il est committé dans le dépôt, il est partagé avec chaque collaborateur de manière normale : vous faites un `git pull` pour recevoir les mémoires de vos coéquipiers et un commit/push pour partager les vôtres. Qwen y achemine les connaissances durables et globales au projet — les conventions que chaque contributeur doit suivre, les pointeurs de référence partagés (trackers, dashboards) — tandis que les notes personnelles et éphémères restent privées.

Activez-la par projet (ou globalement) dans `settings.json` :

```json
{
  "memory": {
    "enableTeamMemory": true
  }
}
```

Elle est **désactivée par défaut**. Gardez ces mises en garde à l'esprit :

- **Elle est sous contrôle de source et visible par toute personne ayant accès au dépôt.** Traitez la mémoire d'équipe comme un commit dans le dépôt.
- **Les secrets sont bloqués.** Les écritures dans `.qwen/team-memory/` sont analysées pour détecter les identifiants (clés API, tokens, clés privées) ; un secret détecté est rejeté et jamais écrit. L'analyse est une sécurité supplémentaire, pas une garantie — n'y mettez pas de données sensibles.
- **Les modifications sont vérifiables.** Les écritures de la mémoire d'équipe apparaissent dans `git status` / le diff de la PR comme n'importe quel autre fichier, elles peuvent donc être vérifiées avant d'être committées. En mode d'approbation par défaut, Qwen demande également une confirmation avant chaque écriture d'équipe ; en mode `AUTO_EDIT`/YOLO (où vous avez opté pour l'approbation automatique), elles sont appliquées sans invite mais apparaissent toujours dans le diff.
- **Le répertoire doit être suivi par git.** Si le `.gitignore` de votre projet exclut `.qwen/*`, réincluez le chemin pour qu'il puisse être partagé :

  ```gitignore
  !.qwen/team-memory/
  !.qwen/team-memory/**
  ```

  Mise en garde : utilisez la forme d'ignore par glob de fichier (`.qwen/*`), et non une forme de répertoire avec un slash final (`.qwen/`). Un ignore sous forme de répertoire fait que git ignore complètement le dossier, donc une réinclusion avec `!` en dessous est une opération nulle et le niveau d'équipe reste silencieusement vide dans git. Qwen avertit une fois au démarrage lorsque le niveau est activé mais que son répertoire est ignoré par git ou en dehors de tout dépôt git, afin que cette mauvaise configuration ne passe pas inaperçue.

`QWEN_CODE_MEMORY_TEAM=1` / `=0` remplace le paramètre pour une seule exécution.

### Synchronisation git automatique (optionnelle)

Par défaut, vous partagez la mémoire d'équipe avec le workflow git normal (`pull` pour recevoir, `commit`/`push` pour partager). Pour que Qwen le fasse pour vous, activez la synchronisation :

```json
{
  "memory": {
    "enableTeamMemory": true,
    "enableTeamMemorySync": true
  }
}
```

Lorsqu'elle est activée, au démarrage de la session, Qwen synchronise au mieux le répertoire `.qwen/team-memory/` : il reconstruit l'index partagé `MEMORY.md`, récupère en fast-forward les mises à jour des collaborateurs **en premier**, puis commite vos modifications de mémoire d'équipe par-dessus, et push **uniquement ce commit de synchronisation** (via un refspec de branche unique explicite) — ainsi l'index que vous chargez reflète le dernier état. Il **stage** uniquement le répertoire d'équipe (vos autres modifications en cours ne sont jamais committées), et ne bloque jamais la session en cas d'échec git. Désactivé par défaut. `QWEN_CODE_MEMORY_TEAM_SYNC=1` / `=0` remplace le paramètre pour une seule exécution.

Deux choses à savoir avant de l'activer :

- **Le pull en fast-forward agit sur l'ensemble de votre branche actuelle, pas seulement sur `.qwen/team-memory/`** (git n'a pas de pull limité à un chemin). La synchronisation va donc faire avancer votre branche en fast-forward jusqu'au tip distant. Le push, en revanche, est limité : il publie **uniquement le commit que cette synchronisation vient de créer**, il ne push donc jamais les autres commits non pushés que vous avez — si votre branche est déjà en avance sur l'upstream, la synchronisation commite localement et ignore le push. Activez-la sur les branches où le pull en fast-forward est acceptable — ou exécutez-la sur un checkout dédié.
- **Une branche divergente est laissée intacte** (`--ff-only` ne fusionne jamais). Lorsque cela se produit, la synchronisation ne fait simplement rien pour cette session ; résolvez la divergence (`git pull`) et elle reprend. Une branche sans upstream (pas de configuration de tracking) commite toujours localement mais ignore le push — il n'y a nulle part où pusher.

---

## Commandes

### `/memory`

Ouvre le panneau Memory. Dans Web Shell, les fichiers restent en lecture seule lorsque leur texte complet n'est pas disponible, y compris les fichiers qui dépassent la limite de contenu, les fichiers qui changent pendant une lecture, et les fichiers avec un byte-order mark ou un UTF-8 invalide. Si un fichier a changé pendant une lecture, sélectionnez à nouveau son onglet de mémoire pour réessayer.

De là, vous pouvez :

- Activer ou désactiver l'enregistrement de l'auto-memory
- Activer ou désactiver le nettoyage périodique (dream)
- Ouvrir votre QWEN.md personnel (`~/.qwen/QWEN.md`)
- Ouvrir le QWEN.md du projet
- Parcourir le dossier de l'auto-memory

Dans Web Shell, utilisez **Refresh** dans le panneau Memory pour recharger la liste de fichiers et le contenu du fichier sélectionné. Si une erreur de lecture temporaire a rendu le fichier en lecture seule, résolvez le problème et cliquez sur **Refresh** pour réessayer sans fermer le panneau. L'édition n'est restaurée qu'après une lecture complète ; le contenu tronqué reste en lecture seule. Un rafraîchissement est confirmé après que le fichier sélectionné est chargé complètement ou confirmé absent. Si le rafraîchissement de la liste de fichiers échoue, le panneau affiche une erreur. Si la mémoire change pendant le rafraîchissement de la liste de fichiers, le panneau vous demande de rafraîchir à nouveau avec un message de statut ; rien n'est écrit sur le disque. Votre brouillon non sauvegardé reste en place lorsque le rafraîchissement échoue ou est remplacé avant de recharger le fichier sélectionné. Un rafraîchissement qui recharge le fichier sélectionné remplace le brouillon. Pour utiliser `/memory refresh` depuis le composer, fermez d'abord le panneau ; la commande le rouvre et le chargement initial normal lit le contenu.

### `/memory migrate-team`

Migre le niveau **mémoire d'équipe** (`.qwen/team-memory/`) vers le format de métadonnées structuré : chaque fichier gagne le frontmatter (nom, description, catégorie, mots-clés, scénarios d'utilisation) dont le rappel de mémoire a besoin. La mémoire personnelle et de projet est migrée automatiquement en arrière-plan une fois le [rappel structuré](#rappel-structuré-opt-in) activé ; la mémoire d'équipe est partagée via git, donc la réécriture s'exécute uniquement sur demande explicite et apparaît comme un commit vérifiable. Exécutez-le une fois par dépôt dans un workspace de confiance avec la mémoire d'équipe activée.

### `/init`

Génère un QWEN.md de base pour votre projet. Qwen lit votre codebase et remplit les commandes de build, les instructions de test et les conventions qu'il découvre.

### `/remember <text>`

Enregistre immédiatement quelque chose dans l'auto-memory sans attendre que Qwen le récupère automatiquement :

```
/remember toujours utiliser snake_case pour les noms de variables Python
/remember l'environnement de staging est sur staging.example.com
```

Les entrées sauvegardées avec `/remember` sont un contexte consultatif, pas des règles appliquées. Pour les restrictions qui doivent être appliquées avant l'exécution d'un outil, utilisez `/permissions` ([`permissions.deny`](../configuration/settings.md#permissions)) ; un [`PreToolUse` hook](./hooks.md) bloque également, mais seulement tant qu'il s'exécute réellement — voir la note en haut de cette page.

### `/forget <text>`

Supprime les entrées de l'auto-memory qui correspondent à votre description :

```
/forget ancien workaround pour le bug de login
```

### `/dream`

Exécute le nettoyage de la mémoire maintenant au lieu d'attendre la planification automatique :

```
/dream
```

---

## External Memory (`context_search`)

En plus de `QWEN.md` et de l'auto-memory, Qwen Code peut interroger des services de mémoire externes et des index de session locaux via l'outil MCP `context_search`. Contrairement à `QWEN.md` et à l'auto-memory, `context_search` est appelé par le modèle à la demande — rien n'est rappelé ou envoyé automatiquement à chaque tour :

- **Mem0 (adaptateur intégré) :** Configurez `memory.mem0` dans `~/.qwen/settings.json` pour vous connecter à Mem0 Platform V3, PolarDB, ou Mem0 OSS auto-hébergé. Voir [Mem0](./mem0.md) pour la configuration et la confirmation d'écriture optionnelle.
- **Serveurs External Context MCP Profile v1 :** Tout serveur MCP stdio ou HTTP implémentant le contrat `context_search({ query })` peut être enregistré avec `qwen mcp add` ou `mcpServers` dans `settings.json` (définissez `"includeTools": ["context_search"]` pour que seul `context_search` soit exposé pour un serveur Profile v1).

Chaque entrée enregistre son propre serveur, et plus d'un peut être actif à la fois — Qwen expose le `context_search` de chaque serveur séparément (par exemple, `mcp__external-context__context_search` et `mcp__deja-context__context_search`) et le modèle choisit entre eux, donc activez uniquement le corpus que vous voulez voir recherché, ou nommez le backend dans votre requête.

Quel que soit le backend que vous utilisez, les correspondances que `context_search` retourne sont ajoutées au contexte de Qwen et envoyées au fournisseur de modèle configuré pour la session, et les appels sont soumis à l'approbation sauf si vous les autorisez — un index local maintient la recherche locale, pas les résultats. En Auto Mode, la requête et une copie bornée des arguments vont également au modèle classifieur.

### deja-vu

Un CLI local et serveur MCP qui indexe les transcriptions de session que les agents de codage (Qwen Code, Claude Code, Codex, Cursor, et d'autres) écrivent déjà sur disque en utilisant la recherche BM25 locale, sans appels de modèle ni clés API requis pour construire ou interroger l'index.

- **Dépôt :** https://github.com/vshulcz/deja-vu
- **Coût :** Gratuit et open source (MIT)
- **Idéal pour :** Rechercher les sessions passées à travers Qwen Code et d'autres agents de codage locaux sur la même machine

#### Outils disponibles

- `context_search` — Rechercher les transcriptions de session locales indexées (`deja mcp --context-search`)

#### Configuration

1. Installez le binaire `deja` (par exemple, `brew install deja-vu`, `npm install -g @vshulcz/deja-vu`, ou depuis les [releases GitHub](https://github.com/vshulcz/deja-vu/releases)) et construisez l'index initial (`deja index`).
2. Enregistrez le serveur en utilisant l'une des méthodes ci-dessous :

**Méthode 1 : Commande CLI**

```bash
qwen mcp add deja-context deja mcp --context-search --timeout 8000 --include-tools context_search
```

**Méthode 2 : `settings.json`**

```json
{
  "mcpServers": {
    "deja-context": {
      "command": "deja",
      "args": ["mcp", "--context-search"],
      "timeout": 8000,
      "includeTools": ["context_search"]
    }
  }
}
```

3. Exécutez `/mcp` pour confirmer que `deja-context` est connecté. Une session interactive normale prend en compte la nouvelle entrée sans redémarrage. Si le serveur est absent, vérifiez les [restrictions d'approbation et de session du serveur MCP](./mcp.md#server-approval-and-session-restrictions).

Pour supprimer le serveur plus tard, exécutez `qwen mcp remove deja-context` (ou supprimez l'entrée `deja-context` de `mcpServers` dans `~/.qwen/settings.json`) ; une session interactive en cours prend en compte la suppression sans redémarrage.

---

## Dépannage

### Qwen ne suit pas mon QWEN.md

Ouvrez `/memory` pour voir quels fichiers sont chargés. Si votre fichier n'est pas listé, Qwen ne peut pas le voir — assurez-vous qu'il se trouve à la racine du projet ou dans `~/.qwen/`.

Les instructions fonctionnent mieux lorsqu'elles sont spécifiques :

- ✓ `Utiliser une indentation de 2 espaces pour les fichiers TypeScript`
- ✗ `Formater le code correctement`

Si vous avez plusieurs fichiers QWEN.md avec des instructions contradictoires, Qwen peut avoir un comportement incohérent. Vérifiez-les et supprimez toute contradiction.

### Je veux voir ce que Qwen a enregistré

Exécutez `/memory` et sélectionnez **Open auto-memory folder**. Toutes les mémoires enregistrées sont des fichiers markdown lisibles que vous pouvez parcourir, modifier ou supprimer.

### Qwen continue d'oublier des choses

Si l'auto-memory est activée mais que Qwen ne semble pas se souvenir des choses d'une session à l'autre, essayez d'exécuter `/dream` pour forcer un passage de nettoyage. Vérifiez également `/memory` pour confirmer que les deux interrupteurs sont activés.

Pour les directives que vous voulez toujours chargées dans le contexte, ajoutez-les plutôt à QWEN.md — le rappel de l'auto-memory est best-effort, alors que QWEN.md est toujours chargé. Les deux restent un contexte consultatif plutôt que des règles appliquées ; pour les restrictions qui doivent tenir même si le modèle ignore les instructions, configurez les [permissions](../configuration/settings.md#permissions) — les [hooks](./hooks.md) peuvent également bloquer, mais seulement tant qu'ils s'exécutent réellement.