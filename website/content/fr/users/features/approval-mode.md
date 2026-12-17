# Mode d'approbation

Qwen Code propose cinq modes d'autorisation distincts qui vous permettent de contrôler de manière flexible la façon dont l'IA interagit avec votre code et votre système, en fonction de la complexité de la tâche et du niveau de risque.

## Comparaison des modes d'autorisation

| Mode                 | Modification de fichiers    | Commandes Shell             | Idéal pour                                                                                             | Niveau de risque |
| -------------------- | --------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------- |
| **Plan**             | ❌ Analyse en lecture seule uniquement | ❌ Non exécutées            | • Exploration de code <br>• Planification de modifications complexes <br>• Revue de code sécurisée     | Le plus bas      |
| **Ask Permissions**  | ✅ Approbation manuelle requise | ✅ Approbation manuelle requise | • Codebases nouveaux/inconnus <br>• Systèmes critiques <br>• Collaboration en équipe <br>• Apprentissage et enseignement | Bas              |
| **Auto-Edit**        | ✅ Approuvé automatiquement | ❌ Approbation manuelle requise | • Tâches de développement quotidiennes <br>• Refactoring et améliorations de code <br>• Automatisation sécurisée | Moyen            |
| **Auto**             | ✅ Évalué par le classificateur | ✅ Évalué par le classificateur | • Longues sessions autonomes <br>• Lorsque Auto-Edit est trop prudent mais YOLO est trop risqué        | Moyen            |
| **YOLO**             | ✅ Approuvé automatiquement | ✅ Approuvé automatiquement | • Projets personnels de confiance <br>• Scripts automatisés/CI/CD <br>• Tâches de traitement par lots  | Le plus élevé    |

> [!NOTE]
>
> Le mode précédemment nommé **Default** a été renommé **Ask Permissions** pour mieux décrire son comportement. La valeur de configuration sous-jacente (`tools.approvalMode: "default"`) et la commande `/approval-mode default` restent inchangées pour des raisons de rétrocompatibilité.

### Guide de référence rapide

- **Commencer en mode Plan** : Idéal pour comprendre avant d'apporter des modifications
- **Mode Auto (par défaut)** : L'expérience par défaut — un classificateur LLM approuve automatiquement les actions sûres et bloque les actions risquées, minimisant les interruptions tout en conservant une sécurité
- **Passer en mode Ask Permissions** : Lorsque vous souhaitez une approbation manuelle pour chaque modification de fichier et chaque commande shell
- **Passer en mode Auto-Edit** : Lorsque vous apportez de nombreuses modifications de code sûres
- **Utiliser YOLO avec parcimonie** : Uniquement pour l'automatisation de confiance dans des environnements contrôlés

> [!tip]
>
> Vous pouvez rapidement passer d'un mode à l'autre pendant une session en utilisant **Shift+Tab** (ou **Tab** sur Windows). La barre d'état du terminal affiche votre mode actuel, vous savez donc toujours de quelles autorisations Qwen Code dispose.

> L'ordre du cycle est : **plan → default → auto-edit → auto → yolo → plan → ...**

## 1. Utiliser le mode Plan pour une analyse de code sécurisée

Le mode Plan demande à Qwen Code de créer un plan en analysant le code avec des opérations en **lecture seule**, ce qui est parfait pour explorer des codebases, planifier des modifications complexes ou réviser du code en toute sécurité.

### Quand utiliser le mode Plan

- **Implémentation en plusieurs étapes** : Lorsque votre fonctionnalité nécessite des modifications dans de nombreux fichiers
- **Exploration de code** : Lorsque vous souhaitez étudier le code en profondeur avant de modifier quoi que ce soit
- **Développement interactif** : Lorsque vous souhaitez itérer sur la direction avec Qwen Code

Dans les modes `default`, `auto-edit` et `auto`, Qwen Code peut entrer en mode Plan de lui-même lorsque choisir la mauvaise approche pourrait entraîner un travail substantiel. Par exemple, une migration peut avoir plusieurs stratégies de basculement viables. Qwen Code peut faire une pause pour planifier le travail restant si ce choix émerge pendant l'implémentation. Un seul détail manquant appelle généralement une question. En mode `yolo`, le passage en mode Plan nécessite votre demande ou confirmation explicite.

L'approbation d'un plan restaure votre mode d'approbation précédent par défaut. Si vous choisissez une autre permission d'exécution pendant la planification, Qwen Code utilise votre sélection.

### Comment utiliser le mode Plan

**Activer le mode Plan pendant une session**

Vous pouvez passer en mode Plan pendant une session en utilisant **Shift+Tab** (ou **Tab** sur Windows) pour parcourir les modes d'autorisation.

Si vous êtes en mode normal, **Shift+Tab** (ou **Tab** sur Windows) passe d'abord en mode `auto-edits`, indiqué par `⏵⏵ accept edits on` en bas du terminal. Un second appui sur **Shift+Tab** (ou **Tab** sur Windows) passera en mode Plan, indiqué par `⏸ plan mode`.

**Utiliser la commande `/plan`**

La commande `/plan` fournit un raccourci rapide pour entrer et sortir du mode Plan :

Les requêtes de planification régulières ne changent pas de mode par elles-mêmes. Si vous souhaitez le workflow du mode Plan en lecture seule, utilisez `/plan`, le raccourci clavier, ou définissez explicitement le mode d'approbation sur `plan`.

```bash
/plan                          # Enter plan mode
/plan refactor the auth module # Enter plan mode and start planning
/plan exit                     # Exit plan mode, restore previous mode
```

Lorsque vous quittez le mode Plan avec `/plan exit`, votre mode d'approbation précédent est automatiquement restauré (par exemple, si vous étiez en mode Auto-Edit avant d'entrer en mode Plan, vous retournerez en mode Auto-Edit).

Les commandes Shell et Monitor conservent la politique d'approbation d'exécution sélectionnée tant que le mode Plan reste actif. Les commandes classifiées comme modifiant l'état sont toujours bloquées. Pour les commandes dont le statut en lecture seule est inconnu, YOLO ignore la confirmation supplémentaire et Auto utilise son classificateur normal et son fallback manuel. Les modes Default et Auto-Edit nécessitent toujours une confirmation unique. Les règles deny explicites et les requêtes nécessitant une décision utilisateur restent appliquées ; l'approbation finale du plan n'est pas automatiquement acceptée.

**Démarrer une nouvelle session en mode Plan**

Pour démarrer une nouvelle session en mode Plan, utilisez `/approval-mode` puis sélectionnez `plan`

```bash
/approval-mode
```

**Exécuter des requêtes "headless" en mode Plan**

Vous pouvez également exécuter une requête en mode Plan directement avec `-p` ou `prompt` :

```bash
qwen --prompt "What is machine learning?"
```

### Exemple : Planifier un refactoring complexe

```bash
/plan I need to refactor our authentication system to use OAuth2. Create a detailed migration plan.
```

Qwen Code entre en mode Plan et analyse l'implémentation actuelle pour créer un plan complet. Affinez avec des suivis :

```
What about backward compatibility?
How should we handle database migration?
```

### Configurer le mode Plan par défaut

```json
// .qwen/settings.json
{
  "tools": {
    "approvalMode": "plan"
  }
}
```

## 2. Utiliser le mode Ask Permissions pour une interaction contrôlée

Le mode Ask Permissions est la méthode standard pour travailler avec Qwen Code. Dans ce mode, vous gardez le contrôle total sur toutes les opérations potentiellement risquées : Qwen Code vous demandera votre approbation avant d'apporter des modifications aux fichiers ou d'exécuter des commandes shell.

### Quand utiliser le mode Ask Permissions

- **Nouveau sur une codebase** : Lorsque vous explorez un projet inconnu et souhaitez être particulièrement prudent
- **Systèmes critiques** : Lorsque vous travaillez sur du code de production, de l'infrastructure ou des données sensibles
- **Apprentissage et enseignement** : Lorsque vous souhaitez comprendre chaque étape effectuée par Qwen Code
- **Collaboration en équipe** : Lorsque plusieurs personnes travaillent sur la même codebase
- **Opérations complexes** : Lorsque les modifications impliquent plusieurs fichiers ou une logique complexe

### Comment utiliser le mode Ask Permissions

**Activer le mode Ask Permissions pendant une session**

Vous pouvez passer en mode Ask Permissions pendant une session en utilisant **Shift+Tab** (ou **Tab** sur Windows) pour parcourir les modes d'autorisation. Si vous êtes dans n'importe quel autre mode, appuyer sur **Shift+Tab** (ou **Tab** sur Windows) finira par revenir au mode Ask Permissions, indiqué par `⏸ Ask permissions` en bas du terminal.

**Démarrer une nouvelle session en mode Ask Permissions**

Les sessions standard dans les dossiers fiables utilisent le mode Auto par défaut. Le mode intégré par défaut est Ask Permissions dans les dossiers non fiables et lors de l'utilisation de `--bare` ou `--safe-mode`.

Pour [définir le mode Ask Permissions comme mode par défaut](#configure-ask-permissions-mode-as-default), définissez `tools.approvalMode` sur `"default"` dans `~/.qwen/settings.json` pour votre compte utilisateur ou dans `.qwen/settings.json` pour le projet actuel. Pour le sélectionner pour un seul lancement, passez `--approval-mode default`. Pour changer la session actuelle, utilisez :

```
/approval-mode default
```

**Exécuter des requêtes "headless" en mode Ask Permissions**

Les exécutions headless utilisent les mêmes valeurs par défaut de démarrage. Dans les exécutions headless standard avec entrée texte, Auto et Ask Permissions excluent par défaut les outils shell, monitor, `edit` et `write_file`.

Une règle allow explicite dans `permissions.allow` ou `--allowed-tools` peut maintenir un outil disponible. Le mode d'approbation sélectionné et les règles de permission déterminent ensuite quels appels peuvent s'exécuter. Par exemple, une règle allow limitée à un chemin peut maintenir `edit` disponible, et le mode Auto peut toujours approuver les modifications ordinaires dans le workspace en dehors de cette règle.

Avec `--input-format stream-json` et `--output-format stream-json` ensemble, l'hôte peut répondre aux demandes d'approbation via le protocole.

Pour exécuter explicitement en mode Ask Permissions :

```
qwen --approval-mode default --prompt "Analyze this code for potential bugs"
```

### Exemple : Implémenter une fonctionnalité en toute sécurité

```
/approval-mode default
```

```
I need to add user profile pictures to our application. The pictures should be stored in an S3 bucket and the URLs saved in the database.
```

Qwen Code analysera votre codebase et proposera un plan. Il demandera ensuite une approbation avant de :

1. Créer de nouveaux fichiers (contrôleurs, modèles, migrations)
2. Modifier des fichiers existants (ajout de nouvelles colonnes, mise à jour des API)
3. Exécuter des commandes shell (migrations de base de données, installation de dépendances)

Vous pouvez examiner chaque modification proposée et l'approuver ou la rejeter individuellement.

### Configurer le mode Ask Permissions par défaut

Ajoutez ceci à `~/.qwen/settings.json` pour votre valeur par défaut utilisateur ou à `.qwen/settings.json` pour le projet actuel.

```json
{
  "tools": {
    "approvalMode": "default"
  }
}
```

## 3. Mode Auto-Edit

Le mode Auto-Edit demande à Qwen Code d'approuver automatiquement les modifications de fichiers tout en exigeant une approbation manuelle pour les commandes shell, ce qui est idéal pour accélérer les workflows de développement tout en maintenant la sécurité du système.

Les outils d'édition approuvés automatiquement incluent `edit`, `write_file`, et `notebook_edit`.

Un appel qui correspond à une règle [`permissions.ask`](../configuration/settings.md#permissions) demande toujours une confirmation dans ce mode, comme en mode Auto. Cela s'applique également aux sous-agents, qui s'exécutent en mode Auto-Edit par défaut lorsque la session est en mode Ask Permissions dans un dossier fiable : un sous-agent au premier plan demande en ligne, et un sous-agent en arrière-plan, qui ne peut pas demander, voit son appel refusé.

### Quand utiliser le mode Auto-Accept Edits

- **Développement quotidien** : Idéal pour la plupart des tâches de codage
- **Automatisation sécurisée** : Permet à l'IA de modifier le code tout en empêchant l'exécution accidentelle de commandes dangereuses
- **Collaboration en équipe** : À utiliser dans les projets partagés pour éviter les impacts involontaires sur les autres

### Comment passer à ce mode

```
# Switch via command
/approval-mode auto-edit

# Or use keyboard shortcut
Shift+Tab (or Tab on Windows) # Switch from other modes
```

### Exemple de workflow

1. Vous demandez à Qwen Code de refactoriser une fonction
2. L'IA analyse le code et propose des modifications
3. Applique **automatiquement** toutes les modifications de fichiers sans confirmation
4. Si des tests doivent être exécutés, il **demandera l'approbation** pour exécuter `npm test`

## 4. Mode Auto - Approbation pilotée par classificateur

Le mode Auto se situe entre Auto-Edit et YOLO. Un classificateur LLM évalue chaque commande shell, appel réseau et modification hors de l'espace de travail, et approuve automatiquement ceux qu'il juge sûrs tout en bloquant les autres. La plupart des opérations en lecture seule et des modifications dans l'espace de travail contournent le classificateur pour plus de rapidité.

Consultez [auto-mode.md](./auto-mode.md) pour la référence complète (configuration des hints, dépannage, FAQ).

### Quand utiliser le mode Auto

- **Longues sessions autonomes** : Lorsque le mode Ask Permissions interrompt trop souvent mais que YOLO est trop risqué.
- **Projets de confiance** : Codebases internes où l'agent doit continuer à avancer, mais où vous souhaitez toujours un garde-fou sur les commandes shell destructrices et les appels réseau sortants.
- **Exécutions headless / planifiées** : Pour les exécutions avec entrée texte qui nécessitent des commandes shell, maintenez explicitement l'outil shell disponible, par exemple avec une règle allow limitée à une commande. Le mode Auto applique ensuite ses règles d'approbation normales à chaque appel.

### Comment utiliser le mode Auto

**Activer le mode Auto pendant une session**

Appuyez sur **Shift+Tab** (ou **Tab** sur Windows) pour passer en mode Auto. La barre d'état affiche le mode actif.

**Utiliser la commande `/approval-mode`**

```
/approval-mode auto
```

La première fois que vous entrez en mode Auto, un message d'information explique son fonctionnement. Cette notification n'apparaît plus ensuite.

**Démarrer une nouvelle session en mode Auto**

```jsonc
// .qwen/settings.json
{
  "tools": {
    "approvalMode": "auto",
  },
}
```

### Ce que le mode Auto approuve automatiquement par rapport à ce qu'il bloque

Le classificateur a tendance à bloquer en cas d'incertitude. Valeurs par défaut :

- **Approuvé automatiquement** : commandes en lecture seule (ls, cat, git status, grep, find), installation de paquets dans le cwd, commandes de build/test, modifications de fichiers dans l'espace de travail, opérations locales uniquement.
- **Bloqué** : destruction irréversible (rm -rf /, fdisk, mkfs), exécution de code externe (curl | sh, eval de contenu distant), exfiltration d'identifiants, persistance non autorisée (modifications de .bashrc, crontab), affaiblissement de la sécurité, force-push vers main/master.

Vous pouvez personnaliser le jugement du classificateur via des hints en langage naturel dans settings.json. Consultez [auto-mode.md](./auto-mode.md#configuring-hints).

### Garde-fous de sécurité

- **Les règles strictes restent en vigueur** : les règles `permissions.deny` bloquent les actions avant même que le classificateur ne s'exécute.
- **Les règles allow trop larges sont désactivées en mode Auto** : par exemple, `permissions.allow: ["Bash"]` (autoriser toutes les commandes shell) contourne le classificateur ; l'entrée en mode Auto désactive temporairement ces règles pour que le classificateur puisse faire son travail. Les règles sont restaurées lorsque vous quittez le mode Auto. Les paramètres sur le disque ne sont jamais modifiés.
- **Échec fermé (Fail-closed)** : lorsque l'API du classificateur est inaccessible, l'action est bloquée plutôt qu'autorisée. Après deux appels consécutifs indisponibles, l'appel d'outil suivant revient à une approbation manuelle.
- **Garde de boucle (Loop guard)** : après trois blocages consécutifs — les blocages par la politique du classificateur et les blocages déterministes de commandes destructrices comptent tous deux — l'appel qui atteint le troisième blocage revient également à une approbation manuelle afin que l'agent ne reste pas bloqué dans une approche sans issue.

### Exemple

```
/approval-mode auto
Refactor the auth module to use OAuth2. Run the full test suite afterwards.
```

Qwen Code effectue les modifications de fichiers (les modifications dans l'espace de travail contournent le classificateur), exécute `npm test` (le classificateur juge cela sûr), et affiche un blocage s'il tente quelque chose de risqué comme `rm -rf /Users/me/.aws`. Vous pouvez examiner la raison en ligne et décider si vous devez passer en mode Ask Permissions pour cette étape.

### Configurer le mode Auto par défaut

```jsonc
// .qwen/settings.json
{
  "tools": {
    "approvalMode": "auto",
  },
  "permissions": {
    "autoMode": {
      "hints": {
        "allow": ["Running pytest, mypy, and ruff on this Python repo"],
        "deny": ["Any network call to intranet.example.com"],
      },
      "environment": ["Open-source monorepo; commits are signed"],
      // Optional: route ALL shell commands (including read-only ones like
      // ls, cat) through the classifier for defense-in-depth.
      // "classifyAllShell": true,
      // Optional: send MCP tool calls to the classifier by name only
      // (arguments are forwarded by default).
      // "mcp": { "forwardArguments": false },
    },
  },
}
```

## 5. Mode YOLO - Automatisation complète

Le mode YOLO accorde à Qwen Code les autorisations les plus élevées, approuvant automatiquement tous les appels d'outils, y compris la modification de fichiers et les commandes shell.

### Quand utiliser le mode YOLO

- **Scripts automatisés** : Exécution de tâches automatisées prédéfinies
- **Pipelines CI/CD** : Exécution automatisée dans des environnements contrôlés
- **Projets personnels** : Itération rapide dans des environnements entièrement de confiance
- **Traitement par lots** : Tâches nécessitant des chaînes de commandes en plusieurs étapes

> [!warning]
>
> **Utilisez le mode YOLO avec prudence** : l'IA peut exécuter n'importe quelle commande avec les autorisations de votre terminal. Assurez-vous :
>
> 1. Que vous faites confiance au code actuel
> 2. Que vous comprenez toutes les actions que l'IA va effectuer
> 3. Que les fichiers importants sont sauvegardés ou commités dans le contrôle de version

### Comment activer le mode YOLO

```
# Temporarily enable (current session only)
/approval-mode yolo

# Set as project default
/approval-mode yolo --project

# Set as user global default
/approval-mode yolo --user
```

### Exemple de configuration

```bash
// .qwen/settings.json
{
  "tools": {
    "approvalMode": "yolo"
  }
}
```

### Exemple de workflow automatisé

```bash
# Fully automated refactoring task
qwen --prompt "Run the test suite, fix all failing tests, then commit changes"

# Without human intervention, AI will:
# 1. Run test commands (auto-approved)
# 2. Fix failed test cases (auto-edit files)
# 3. Execute git commit (auto-approved)
```

## Changement de mode et configuration

### Changement de mode par raccourci clavier

Pendant une session Qwen Code, utilisez **Shift+Tab** (ou **Tab** sur Windows) pour passer rapidement en revue les cinq modes :

```
Plan Mode → Ask Permissions Mode → Auto-Edit Mode → Auto Mode → YOLO Mode → Plan Mode
```

### Configuration persistante

```
// Project-level: ./.qwen/settings.json
// User-level: ~/.qwen/settings.json
{
  "tools": {
    "approvalMode": "auto-edit"  // or "plan", "default", "auto", "yolo"
  }
}
```

### Recommandations d'utilisation des modes

1. **Nouveau sur une codebase** : Commencez par le **mode Plan** pour une exploration sécurisée
2. **Tâches de développement quotidiennes** : Utilisez **Auto-Accept Edits**, efficace et sûr
3. **Scripts automatisés** : Utilisez le **mode YOLO** dans des environnements contrôlés pour une automatisation complète
4. **Refactoring complexe** : Utilisez d'abord le **mode Plan** pour une planification détaillée, puis passez au mode approprié pour l'exécution