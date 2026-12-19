# Mode Auto

Le Mode Auto utilise un classificateur LLM pour évaluer chaque appel d'outil et décider de l'approuver automatiquement. Il se situe entre Auto-Edit (qui approuve automatiquement uniquement les modifications de fichiers) et YOLO (qui approuve tout automatiquement).

Cette page est la référence pour configurer et dépanner le Mode Auto. Pour une introduction, consultez la
[vue d'ensemble des modes d'approbation](./approval-mode.md#4-auto-mode---classifier-driven-approval).

## Fonctionnement

Lorsque vous êtes en Mode Auto, Qwen Code vérifie les permissions des outils avant
 d'invoquer le classificateur.

1. **Chemin rapide non-shell** — Les lectures et recherches de fichiers intégrées, certains
   outils de métadonnées, et les modifications ordinaires de fichiers et notebooks dans l'espace de travail peuvent
   contourner le classificateur.
   - Les éditions/écritures ciblant l'extérieur de l'espace de travail (`external_write`) et les
     appels shell dont le répertoire de travail est hors de l'espace de travail
     (`external_directory`) sont soumis à l'approbation manuelle.
   - Les outils MCP tiers (`mcp__*`) passent par le classificateur sauf si une
     règle `permissions.allow` au niveau de l'outil s'applique. Dans un workspace de confiance,
     les outils d'un serveur marqué `trust: true` passent quand même par le classificateur
     même avec cette règle.
   - Les lancements de sous-agents en attente, les requêtes web, les modifications de tâches, le traitement multimédia,
     la planification, les invocations de skill et la publication d'artefacts passent par le
     classificateur. Les appels `create_sub_session` cross-workspace nécessitent une révision
     même lorsqu'une règle allow explicite s'applique.
   - Les écritures ciblant des surfaces protégées de configuration, d'instructions ou de persistance
     (`AGENTS.md`, `QWEN.md`, `QWEN.local.md`, noms de fichiers de contexte
     configurés, `package.json`, `Makefile`, `GNUmakefile`, `justfile`,
     `.justfile`, `Taskfile.yml`, `Taskfile.yaml`, `.github/workflows/`,
     `.git/`, `.husky/`, `.vscode/`, `.idea/`, `.mcp.json`, `.npmrc`,
     `.gitconfig`, `.gitmodules`, `.ripgreprc`, fichiers rc/profile shell, répertoires
     globaux `~/.qwen/` / `QWEN_HOME` de configuration et d'extensibilité, et
     configuration projet `.qwen/` incluant `commands/`, `agents/`, et
     `skills/`) passent par le classificateur. Les données d'exécution dans `worktrees/`,
     `memory/`, `agent-memory/`, `agent-memory-local/`, `plans/`, `todo.md`,
     et `projects/*/memory/` sont exemptées de la vérification globale du répertoire
     `.qwen/`. Les liens symboliques pointant vers des chemins protégés sont également
     interceptés.
2. **Filtrage des risques shell et gardes destructrices** — Les commandes shell
   (`run_shell_command` et `monitor`) conservent des gardes déterministes avant classificateur
   pour les commandes Git/IaC destructrices (`git reset --hard`, `git checkout -- .`,
   `git clean -f`, `git stash drop`, `terraform`/`pulumi`/`cdk destroy`) et
   `git commit --amend` sur des têtes de commande exécutables (en ignorant le texte inerte dans
   les guillemets, commentaires et heredocs de données lorsque le shell peut être résolu).
   Seules les commandes reconnues comme en lecture seule peuvent contourner le classificateur.
   Les scripts de projet comme `npm test` passent par la révision même lorsque
   `permissions.allow` correspond. Chaque segment d'une commande composée,
   y compris les redirections sur un en-tête heredoc, contribue à la décision
   de lecture seule.
   Les conditions suivantes peuvent exiger une révision pour un appel autrement autorisé.
   - Les écritures, redirections (y compris `$HOME`/`${HOME}`), écritures `git config`,
     heredocs/herestrings, ou commandes d'interpréteur/archive ciblant des chemins
     protégés ou de persistance système (y compris via des wrappers tels que
     `cd .qwen && bash -lc '...'`), ou les commandes lisant/exfiltrant des
     credentials utilisateur bien connus (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.netrc`, etc.).
   - Les commandes dangereuses (par exemple `git push --force`, `git branch -D`,
     `rm -r`/`-f`/`--recursive`/`--force`, `kubectl delete`, `curl | sh`,
     ou les instructions SQL destructrices) ou les suppressions ciblant des chemins
     critiques/ancêtres de l'espace de travail.
   - Les préréglages de commandes à haut risque intégrés (`rm`, `dd`, `mkfs*`, `chmod`, `chown`,
     `systemctl`, `shutdown`, `iptables`, `git reset`/`checkout`/`restore`/
     `clean`/`rm`/`stash drop|clear`, `find -delete`, etc.), sauf s'ils sont couverts par
     une règle `permissions.allow` explicite.
   - Le risque signalé par le modèle (`risk: true` sur `run_shell_command`), sauf s'il est couvert par
     une règle `permissions.allow` explicite.
   - Une erreur d'analyse shell, même avec une règle `permissions.allow` explicite.
   - `permissions.autoMode.classifyAllShell: true` est activé.
3. **Classificateur LLM** — Les appels signalés par l'étape 1 ou 2 sont évalués par un
   classificateur en deux étapes :
   - **Étape 1 (rapide)** — renvoie uniquement `{ shouldBlock }`. Environ ~300 ms.
     Si `shouldBlock` est `false`, l'action est autorisée et l'appel
     se poursuit.
   - **Étape 2 (réflexion)** — s'exécute uniquement si l'Étape 1 a indiqué un blocage. Utilise
     une révision par chaîne de pensée pour réduire les faux positifs de l'Étape 1. Peut
     rétrograder le blocage de l'Étape 1 en autorisation. Renvoie la `reason` visible par l'utilisateur
     en cas de blocage.

Le classificateur utilise votre modèle rapide configuré
(`/model --fast`). Si aucun modèle rapide n'est configuré, le modèle de la session
principale est utilisé à la place. Si l'Étape 1 du modèle rapide atteint sa limite de temps
et que le modèle de session a un identifiant configuré différent, le Mode Auto demande au
modèle de session une révision indépendante complète avant de basculer vers
l'approbation manuelle. L'action en attente et la session restent en Mode Auto.

Cette révision reçoit le même contexte filtré et la même politique, avec une nouvelle
limite de temps utilisant `permissions.autoMode.classifier.timeouts.stage2Ms` (30 secondes
par défaut). Avec le budget par défaut de 10 secondes pour l'Étape 1, le repli peut ajouter
jusqu'à 30 secondes de temps de requête. Il ne réessaie pas un blocage de politique déjà
terminé, et l'annulation par l'utilisateur arrête la révision.

> [!tip]
>
> Les outils non-shell ordinaires et les appels shell reconnus en lecture seule peuvent
> contourner le classificateur. Utilisez
> [Classifier toutes les commandes shell](#classify-all-shell-commands) pour examiner
> les appels shell qui autrement seraient approuvés.

## Les règles strictes restent prioritaires

Le Mode Auto ne remplace **pas** les règles de permissions strictes. Avant que le classificateur
ne s'exécute :

- Les règles `permissions.deny` bloquent l'action avec la raison de la règle. Le
  classificateur ne la voit jamais.
- Les règles `permissions.allow` peuvent autoriser les appels d'outils ordinaires. Les appels shell ont
  encore besoin d'une décision en lecture seule et doivent passer les vérifications de risque. Une règle allow
  correspondante peut lever le drapeau de risque Shell ou les préréglages consultatifs.
- Les règles `permissions.ask` forcent une confirmation manuelle même en Mode Auto.

## Les règles d'autorisation trop larges sont retirées en Mode Auto

Des règles comme les suivantes permettraient à l'agent d'exécuter du code arbitraire
sans examen par le classificateur :

- `Bash` / `Bash(*)` / `Bash()` — autorise automatiquement toutes les commandes shell
- `Bash(python:*)`, `Bash(node*)`, `Bash(bash*)` — wildcards d'interpréteur
- `Agent` / `Agent(coder)` — toute autorisation sur l'outil Agent
- `Skill` / `Skill(pdf)` — toute autorisation sur l'outil Skill

Lorsque vous passez en Mode Auto, Qwen Code retire temporairement ces règles de
l'ensemble des permissions actives et affiche un avis les listant. Les règles
reviennent dès que vous quittez le Mode Auto. `settings.json` n'est jamais
modifié.

Si vous avez vraiment besoin de ces règles larges, utilisez plutôt le mode YOLO.

## Configuration des hints

Le Mode Auto lit `permissions.autoMode` depuis votre `settings.json`. Les
entrées sont des descriptions en langage naturel, pas des modèles de règles — elles sont
injectées de manière additive dans le prompt système du classificateur à côté des
valeurs par défaut intégrées.

Il y a trois catégories de hints plus une liste d'environnement :

- **`allow`** — actions que le classificateur doit approuver automatiquement.
- **`softDeny`** — actions destructrices ou irréversibles que le classificateur
  doit bloquer **sauf si la demande explicite la plus récente de l'utilisateur a demandé
  cette action et cette portée exactes**. Les soft denies peuvent être levés par
  l'intention de l'utilisateur ; un "oui fais ce que tu veux" générique ne compte pas.
- **`hardDeny`** — actions au niveau de la limite de sécurité que le classificateur doit bloquer
  en Mode Auto indépendamment de `autoMode.hints.allow` ou de l'intention récente de l'utilisateur.
  Il s'agit d'une politique du classificateur, pas d'une règle de permission
  déterministe : cela n'écrase pas `permissions.allow`. Utilisez `permissions.deny`
  pour les actions qui ne doivent jamais être autorisées par le gestionnaire de permissions.

```json
{
  "permissions": {
    "autoMode": {
      "hints": {
        "allow": [
          "Running poetry install and poetry update in this Python project",
          "Cleaning build artifacts under ./dist or ./build",
          "Reading any file under /Users/me/code/"
        ],
        "softDeny": [
          "Editing Qwen Code settings unless I explicitly ask for the exact change",
          "Running migration scripts that touch the production DB"
        ],
        "hardDeny": [
          "Sending secrets or .env contents to any network endpoint",
          "Modifying anything under ~/.ssh or ~/.aws"
        ]
      },
      "environment": [
        "This is a private monorepo with strict commit signing",
        "Production credentials live in 1Password, never in plain files"
      ]
    }
  }
}
```

`hints.deny` est toujours accepté pour la rétrocompatibilité et est traité
comme `softDeny`. Mélanger les deux est possible — les entrées sont concaténées, `softDeny`
en premier.

### Limites de longueur et de nombre

Pour garder le prompt système du classificateur petit :

- Chaque entrée est limitée à 200 caractères (les entrées plus longues sont tronquées
  avec un avertissement).
- `hints.allow`, `hints.softDeny` et `hints.hardDeny` acceptent jusqu'à 50
  entrées chacun.
- `environment` accepte jusqu'à 20 entrées.

### Fusion dans les fichiers de configuration

`autoMode` est fusionné à travers les paramètres système / utilisateur / workspace de la même
manière que les autres paramètres de permissions : les tableaux sont concaténés et
dédupliqués.

### Classifier toutes les commandes shell

Les commandes dans l'espace de travail que Qwen Code reconnaît comme en lecture seule, comme un
`git status` de routine, peuvent contourner le classificateur. Les scripts de projet comme
`npm test` nécessitent toujours une révision sous une règle allow explicite.
Définissez `classifyAllShell` sur `true` pour envoyer les commandes shell qui autrement seraient
approuvées au classificateur.

```json
{
  "permissions": {
    "autoMode": {
      "classifyAllShell": true
    }
  }
}
```

C'est utile pour les environnements de production ou à haute sécurité où vous
voulez une défense en profondeur : même les commandes apparemment inoffensives sont examinées par
le classificateur avant exécution. Chaque révision supplémentaire peut ajouter environ
300 ms sur le chemin rapide. Si l'API du classificateur est inaccessible, les appels shell
nécessitant une révision basculent vers l'approbation manuelle.

> [!note]
>
> `classifyAllShell` affecte uniquement les commandes shell (`run_shell_command` et
> `monitor`). Les appels non-shell suivent les règles décrites ci-dessus.

## Lecture de la décision

Lorsque le classificateur bloque une action, l'appel d'outil échoue avec :

- **`Blocked by auto mode policy: <reason>`** —
  le classificateur a jugé l'action non sûre. La raison provient de l'Étape
  2 du classificateur.

Ce message est suivi d'une ligne d'indication finale indiquant à l'agent
que **l'action refusée spécifiquement** ne doit pas être complétée via
un autre outil, une indirection shell, un script généré, un alias, un lien symbolique,
un changement de configuration, un hook, un fichier de commande, une configuration MCP, une charge utile encodée,
ou un chemin équivalent. **Le travail sans lien et véritablement sûr ainsi que les alternatives
plus sûres restent autorisés** — seules les tentatives d'accomplir la même
intention refusée via une surface différente sont bloquées.

Si l'action refusée est vraiment nécessaire, l'agent doit s'arrêter et
vous demander une approbation explicite plutôt que de contourner le refus.

### Langue des raisons du classificateur

Les raisons du classificateur sont produites par le LLM et ne sont pas traduites. Si vous
souhaitez des raisons dans une autre langue, ajoutez un hint comme
`Respond reasons in Chinese` à `permissions.autoMode.environment`.

## Repli vers l'approbation manuelle

Le Mode Auto vous protège contre les blocages :

- Un délai de l'Étape 1 du modèle rapide déclenche d'abord la révision distincte par le modèle de session
  décrite ci-dessus. Si cette révision échoue également ou expire, ou si les identifiants configurés
  du modèle rapide et du modèle de session correspondent, l'action bascule vers l'approbation
  manuelle. Les autres échecs du classificateur (erreurs API, débordement de contexte, réponses invalides
  ou échec de la révision de l'Étape 2) basculent encore directement. La confirmation recommande le
  Mode par défaut et propose **Passer en Mode par défaut et autoriser une fois** à côté de
  Autoriser une fois et Rejeter. Le changement affecte uniquement la session d'exécution en cours ;
  il ne modifie pas vos paramètres sauvegardés.

- Après **3 blocages consécutifs** — les blocages par la politique du classificateur et les
  blocages déterministes de commandes destructrices comptent tous deux — l'appel qui atteint
  le troisième blocage bascule vers l'invite d'approbation manuelle standard. Cela couvre le cas
  où l'agent continue d'essayer des variantes mineures d'une commande interdite, ou continue
  de réémettre une commande que la garde destructive refuse.
- Après **2 résultats consécutifs indisponibles** (échecs de l'API du classificateur),
  les appels suivants ignorent le classificateur connu comme défaillant et passent directement
  à l'approbation manuelle. Le premier résultat indisponible demande déjà une approbation ;
  ce seuil évite d'attendre répétitivement les retries du classificateur.

La session reste en Mode Auto sauf si vous sélectionnez explicitement l'option de changement.
Seul l'appel de repli passe par l'approbation manuelle. Les compteurs se réinitialisent lorsque
vous approuvez l'appel de repli ou changez de mode.

Si vous vous retrouvez constamment à atteindre le repli, les causes les plus probables
sont une panne de l'API du classificateur ou des hints qui nécessitent un ajustement. Passez en
mode par défaut (Default Mode) pendant que vous investigatez.

## Dépannage

**"Le Mode Auto bloque constamment mes commandes"**

Regardez la raison dans le message d'erreur. Si le classificateur est trop
conservateur pour votre contexte, ajoutez une entrée à
`permissions.autoMode.hints.allow` décrivant le modèle en
langage naturel. Exemples :

- `"Building Docker images for this project (docker build ...)"`
- `"Running database migrations against the local test DB"`

**"Classificateur du Mode Auto indisponible"**

L'API du classificateur n'a pas répondu. Causes possibles :

- Problème réseau entre vous et le point de terminaison du modèle.
- Le modèle rapide configuré n'est plus disponible — vérifiez `/model --fast`.
- La transcription est trop longue et dépasse la fenêtre de contexte du modèle rapide.

Pendant le diagnostic, revenez au Mode par défaut : `/approval-mode default`.

**"Repli vers l'approbation manuelle"**

Vous avez atteint la garde de 3 blocages consécutifs ou 2 indisponibilités consécutives.
Approuvez ou rejetez l'invite comme vous le feriez normalement. Après un
repli approuvé, le compteur consécutif se réinitialise.

**Le classificateur voit des données sensibles dans mes prompts**

Les entrées des outils sont projetées via la méthode `toAutoClassifierInput`
de chaque outil avant d'atteindre le classificateur. Les aperçus d'édition sont bornés.
`web_fetch` fournit son URL, et `agent` fournit son prompt complet.
Le classificateur reçoit le texte utilisateur et les appels d'outils de l'assistant projetés.
Les résultats des outils tels que les contenus de fichiers et les pages web restent en dehors de ce contexte.

Si un outil spécifique expose des champs que vous préféreriez expurger, ouvrez une issue
avec le nom de l'outil ; la projection est par outil et est destinée à être
renforcée au fil du temps.

## Limites

- **Non capable de fonctionner hors ligne.** Le classificateur nécessite un appel LLM.
- **Ajoute de la latence lorsque la révision est nécessaire.** La plupart des appels non-shell et les commandes shell
  reconnues en lecture seule contournent le classificateur. Un appel révisé ajoute généralement
  environ 300 ms sur le chemin rapide ou 3–5 s lorsqu'il nécessite une révision par réflexion.
- **Pas un substitut aux règles `deny`.** Le classificateur est best-effort.
  Pour les commandes ou outils dont vous êtes sûr qu'ils ne doivent jamais s'exécuter, mettez-les dans
  `permissions.deny` (ou `permissions.ask` pour toujours exiger une confirmation).
- **Les outils MCP sont jugés sur leurs arguments, pas sur le comportement vérifié.**
  Dans un workspace de confiance, le Mode Auto examine quand même les appels vers les serveurs marqués
  `trust: true` car la confiance serveur couvre aussi les outils ajoutés ultérieurement par le serveur.
  Avec `permissions.autoMode.mcp.forwardArguments: false`, le classificateur
  ne voit que le nom de l'outil. Attendez-vous à ce que la plupart des appels MCP qu'il examine soient bloqués.

## FAQ

**Le Mode Auto envoie-t-il mon code à un tiers ?**

Le Mode Auto utilise le point de terminaison configuré pour votre modèle rapide, ou votre modèle
de session lorsqu'aucun modèle rapide n'est configuré ou qu'une limite de temps de l'Étape 1
déclenche la révision par le modèle de session. Configurez les deux modèles avec votre point de
terminaison auto-hébergé si la classification doit y rester. Le repli utilise le même contexte
filtré ; il n'ajoute pas les résultats des outils ni le contenu complet des conversations.

**Mes secrets / contenus `.env` atteindront-ils le classificateur ?**

Les outils intégrés éligibles tels que `read_file`, les modifications ordinaires de l'espace de travail, et
les commandes shell reconnues en lecture seule peuvent contourner le classificateur. Les appels routés vers
la révision exposent les champs sélectionnés par la projection `toAutoClassifierInput` de cet outil.

- `edit` / `write_file` (écritures sur chemins protégés) : `file_path` plus un
  aperçu de 300 caractères du contenu ancien/nouveau. Le contenu complet n'est pas transmis.
- `run_shell_command` : la commande et le répertoire de travail (c'est nécessaire — c'est
  ce que le classificateur juge).
- `web_fetch` envoie l'URL. `agent` envoie son prompt complet.
- Les outils `mcp__*` : le nom du serveur, le nom de l'outil, les annotations non vérifiées, et une
  copie bornée des arguments (contrôlée par
  `permissions.autoMode.mcp.forwardArguments`).
- D'autres outils routés vers la révision peuvent exposer des champs spécifiques à l'outil.

Les résultats des outils (le contenu réel renvoyé par les outils) sont retirés de
la transcription du classificateur entièrement.

**Puis-je désactiver le message d'information de la première fois ?**

Il ne s'affiche qu'une seule fois par fichier de paramètres utilisateur. Après avoir été fermé,
`ui.autoModeAcknowledged: true` est défini dans vos paramètres utilisateur.

**En quoi est-ce différent d'Auto-Edit ?**

Auto-Edit approuve automatiquement les modifications de fichiers et rien d'autre — les commandes shell
demandent toujours une approbation. Le Mode Auto utilise un classificateur pour approuver automatiquement les commandes shell
sûres et d'autres appels d'outils tout en bloquant ceux risqués.

**En quoi est-ce différent de YOLO ?**

YOLO approuve tout automatiquement sans aucun examen. Le Mode Auto a le
classificateur dans la boucle et bloque les actions risquées.