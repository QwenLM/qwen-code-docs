# Processus d'automatisation et de triage

Ce document fournit un aperçu détaillé des processus automatisés que nous utilisons pour gérer et trier les issues et les pull requests. Notre objectif est d'offrir des retours rapides et de garantir que les contributions sont examinées et intégrées efficacement. Comprendre cette automatisation vous aidera, en tant que contributeur, à savoir à quoi vous attendre et comment interagir au mieux avec les bots de notre dépôt.

## Principe directeur : Issues et Pull Requests

Avant toute chose, presque chaque Pull Request (PR) doit être liée à un Issue correspondant. L'Issue décrit le « quoi » et le « pourquoi » (le bug ou la fonctionnalité), tandis que la PR est le « comment » (l'implémentation). Cette séparation nous aide à suivre le travail, hiérarchiser les fonctionnalités et conserver un contexte historique clair. Notre automatisation est construite autour de ce principe.

---

## Workflows d'automatisation détaillés

Voici une description des workflows d'automatisation spécifiques exécutés dans notre dépôt.

### 1. Lorsque vous ouvrez un Issue : `Qwen Triage`

C'est le premier bot avec lequel vous interagirez lorsque vous créez un issue. Son rôle est d'effectuer une analyse initiale et d'appliquer les labels corrects.

- **Fichier du workflow** : `.github/workflows/qwen-triage.yml`
- **Quand il s'exécute** : Immédiatement après la création, la modification ou la réouverture d'un issue, ou lorsqu'un mainteneur demande manuellement le triage.
- **Ce qu'il fait** :
  - Il utilise un modèle Qwen pour analyser le titre et le corps de l'issue par rapport à un ensemble détaillé de directives.
  - **Applique un label `area/*`** : Catégorise l'issue dans un domaine fonctionnel du projet (ex. `area/ux`, `area/models`, `area/platform`).
  - **Applique un label `kind/*`** : Identifie le type d'issue (ex. `kind/bug`, `kind/enhancement`, `kind/question`).
  - **Applique un label `priority/*`** : Assigne une priorité de P0 (critique) à P3 (faible) en fonction de l'impact décrit.
  - **Peut appliquer `status/need-information`** : Si l'issue manque de détails essentiels (comme des logs ou des étapes de reproduction), il sera marqué pour demander plus d'informations.
  - **Peut appliquer `status/need-retesting`** : Si l'issue fait référence à une version de CLI datant de plus de six versions, il sera marqué pour un nouveau test sur une version actuelle.
- **Ce que vous devez faire** :
  - Remplissez le modèle d'issue aussi complètement que possible. Plus vous fournissez de détails, plus le triage sera précis.
  - Si le label `status/need-information` est ajouté, veuillez fournir les informations demandées dans un commentaire.
  - Les mainteneurs peuvent commenter `@qwen-code /triage` pour relancer le triage.

### 2. Lorsque vous ouvrez une Pull Request : `Continuous Integration (CI)`

Ce workflow garantit que toutes les modifications respectent nos normes de qualité avant de pouvoir être fusionnées.

- **Fichier du workflow** : `.github/workflows/ci.yml`
- **Quand il s'exécute** : À chaque push sur une pull request.
- **Ce qu'il fait** :
  - **Lint** : Vérifie que votre code respecte les règles de formatage et de style de notre projet.
  - **Test** : Exécute l'ensemble de nos tests automatisés sur macOS, Windows et Linux, et sur plusieurs versions de Node.js. C'est la partie la plus longue du processus CI.
  - **Post Coverage Comment** : Une fois tous les tests réussis, un bot publie un commentaire sur votre PR. Ce commentaire fournit un résumé de la couverture de vos modifications par les tests.
- **Ce que vous devez faire** :
  - Assurez-vous que toutes les vérifications CI passent. Une coche verte ✅ apparaîtra à côté de votre commit lorsque tout est réussi.
  - Si une vérification échoue (une croix rouge ❌), cliquez sur le lien « Détails » à côté de la vérification échouée pour consulter les logs, identifier le problème et pousser un correctif.

### 3. Automatisation des publications

Ce workflow gère le processus de packaging et de publication des nouvelles versions de Qwen Code.

- **Fichier du workflow** : `.github/workflows/release.yml`
- **Quand il s'exécute** : Planifié quotidiennement pour les versions « nightly », et manuellement pour les versions officielles (patch ou mineur).
- **Ce qu'il fait** :
  - Construit automatiquement le projet, incrémente les numéros de version et publie les paquets sur npm.
  - Crée une release correspondante sur GitHub avec des notes de version générées automatiquement.
- **Ce que vous devez faire** :
  - En tant que contributeur, vous n'avez rien à faire pour ce processus. Vous pouvez être sûr qu'une fois votre PR fusionnée dans la branche `main`, vos modifications seront incluses dans la prochaine version nightly.

### 4. Rapports d'échec CI

`.github/workflows/main-ci-failure-issue.yml` surveille `E2E Tests`, `Managed Agent gate`, `SDK Java`, `SDK Python`, `Qwen Code CI` et `Desktop Checks`. Il signale les exécutions `push` échouées sur `main`, les échecs planifiés sur `main` provenant de `Qwen Code CI`, `SDK Java` et `Desktop Checks`, les échecs `SDK Java` déclenchés manuellement, et les échecs `Managed Agent gate` déclenchés par `pull_request` ou `pull_request_review`. Les tentatives d'exécution supplantées sont ignorées.

Les échecs sur la branche principale et les échecs admis provenant de PRs déjà fusionnées partagent un issue de suivi par workflow. Les échecs sur les PRs ouvertes sont signalés sur la PR correspondante. Lors de la première tentative, les échecs exclusivement d'infrastructure qui sont éligibles à un issue de suivi sont relancés sans création d'issue si le relancement peut être déclenché ; les échecs d'infrastructure sur les PRs ouvertes sont signalés sans relancement. Les tentatives échouées ultérieures et les échecs de déclenchement de relancement sont signalés.

Les issues de suivi et les commentaires de PR utilisent le même résumé d'échec. Son compteur **Job logs analyzed** compare les fichiers de logs fournis avec les jobs dont la conclusion est `failure`. Un décalage est marqué comme une couverture incomplète : des logs peuvent être manquants, ou la liste des jobs peut être incomplète. Des comptes égaux n'établissent ni un contenu de logs complet ni une liste exhaustive de tests en échec ; les logs vides comptent quand même, et les jobs annulés ou ayant expiré sont exclus du total des jobs en échec. Sans entrées de jobs en échec, le résumé indique que la liste était vide ou indisponible. Chaque occurrence enregistre son propre résumé.

Lorsque GitHub confirme qu'une tentative n'avait aucun job, le résumé pointe vers les annotations de l'exécution. Une exécution de PR sans jobs reste sur la PR même si elle a été fusionnée. Une exécution sur main reçoit toujours un issue de suivi. Une liste de jobs incomplète n'est jamais éligible à cette exception.

Lorsqu'un rapport provisoire de Qwen Code CI atteint un agrégat de workflow fermé après l'échec, le rédacteur vérifie le dernier push réussi sur main. Si ce push a commencé après l'échec et que tous les jobs ayant échoué y ont réussi, le rapport est ajouté en commentaire sans rouvrir l'issue. Une couverture manquante ou une recherche infructueuse préserve le comportement normal de réouverture.

Un identifiant de test manquant peut aussi signifier qu'un téléchargement de log a échoué ou que la sortie ne contenait aucun identifiant d'échec reconnu. Utilisez le lien de l'exécution ainsi que les noms des jobs et étapes en échec pour investiguer.

Nous espérons que cet aperçu détaillé vous sera utile. Si vous avez des questions sur notre automatisation ou nos processus, n'hésitez pas à demander !