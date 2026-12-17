# Adaptateur de démon Web Shell

## Objectif

Les clients web chat et web terminal doivent consommer `qwen serve` via les
APIs HTTP/SSE du démon et afficher une transcription côté client. Le TUI local
natif, les intégrations de canaux et les intégrations IDE conservent leurs
chemins par défaut existants pour le moment.

## Terminologie d'interface

Cette mise à jour de terminologie couvre le titre de workspace dans la barre latérale et les libellés de création/gestion de workspace, les actions de création de session ordinaires (y compris l'aperçu du workspace et l'action de ligne partagée du workspace Managed), la rubrique Récent, et le scope Memory du workspace. Sur ces surfaces, les libellés utilisent **Workspaces / 工作区**, **New session / 新建会话** et **Recent / 最近** ; une entrée unique basée sur un répertoire utilise **Workspace / 工作区**. Le scope Memory utilise **Workspace / 工作区级**, en conservant le suffixe chinois de niveau de scope.

Il ne s'agit pas d'une migration terminologique à l'échelle du produit. Le texte existant de la page Managed-agent et du dialogue d'inscription (y compris 工作空间), l'onglet **Tasks / 任务** de la source de session, les indices d'exécution du workspace, les indices d'hôte hors ligne et les autres textes d'aide de session conservent leur libellé existant. Les libellés Agent, Skills, Workflow, MCP et du scope d'approbation sont en dehors de cette mise à jour. Les tâches planifiées, les éléments de todo, les exécutions d'agent/outil, les projets de services externes et les worktrees Git conservent leurs significations métier. Le groupe **No-workspace sessions / 无工作区会话** conserve son nom et son emplacement ; son nommage et sa hiérarchie font l'objet d'un travail de suivi séparé.

Les clés de traduction existantes, les champs SDK/API, les identifiants stockés, les clés de configuration et la logique runtime sont inchangés. Les valeurs DOM dérivées des libellés changent, notamment `aria-label` des dialogues, `data-web-shell-dialog-title` et les noms accessibles des boutons. L'automatisation correspondant à l'ancien texte doit mettre à jour ses sélecteurs ; par exemple, le titre du dialogue est maintenant **Add workspace**, et non **Add Workspace**. Le déclencheur de la barre latérale, le titre du dialogue et le bouton de soumission (hors navigation) utilisent tous **Add workspace** ; les sélecteurs de dialogue basés sur le texte doivent être limités à `[data-web-shell-dialog]` pour les distinguer du déclencheur d'arrière-plan. La rubrique Récent et son nom de région continuent de partager la même clé de traduction ; un libellé de région descriptif séparé est en dehors de cette mise à jour de texte uniquement.

## En-têtes de catégorie de la barre latérale

Pinned, Workspaces, No-workspace sessions et Recent sont des catégories repliables de même niveau. Leurs en-têtes actifs dans la barre latérale utilisent la même hauteur, le même espacement, le même texte atténué et la même chevron d'expansion en fin de ligne, y compris les règles de révélation au survol et au focus clavier. No-workspace sessions conserve sa préférence d'expansion sauvegardée indépendante et son comportement de recherche. Son en-tête dans les paramètres Archivés conserve la présentation d'entrée de workspace.

Comparaison Chromium avec des réponses daemon simulées (survol de la catégorie repliée No-workspace sessions) :

| Before                                                                     | After                                                                   |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Workspace-entry header](../../assets/sidebar-category-header-before.png) | ![Peer category header](../../assets/sidebar-category-header-after.png) |

## Contrat d'interface utilisateur partagé

Utilisez les exports UI du SDK TypeScript daemon comme frontière commune :

```ts
import {
  DaemonClient,
  DaemonSessionClient,
  createDaemonTranscriptStore,
  normalizeDaemonEvent,
} from ' @qwen-code/sdk/daemon';
```

La répartition est la suivante :

- `DaemonClient` gère les routes HTTP du démon.
- `DaemonSessionClient` possède la création/l'attachement de session et la relecture SSE.
- `normalizeDaemonEvent()` convertit les événements wire du démon en événements UI.
- `createDaemonTranscriptStore()` réduit les événements UI en blocs de transcription.

Les clients React peuvent utiliser le binding exporté par Web Shell :

```tsx
import {
  DaemonSessionProvider,
  useActions,
  useConnection,
  usePendingPermissions,
  useTranscriptBlocks,
} from ' @qwen-code/web-shell/daemon-react-sdk';
```

Forme React minimale :

```tsx
function App() {
  return (
    <DaemonSessionProvider baseUrl="http://127.0.0.1:4170">
      <Transcript />
      <PromptBox />
    </DaemonSessionProvider>
  );
}

function Transcript() {
  const blocks = useTranscriptBlocks();
  return blocks.map((block) => <RenderBlock key={block.id} block={block} />);
}
```

Le provider crée ou attache une session daemon, s'abonne au SSE, conserve le
dernier event id sur `DaemonSessionClient`, et reconnecte le flux par défaut.
Les appelants peuvent désactiver cela avec `autoReconnect={false}` pour les tests
ou une gestion personnalisée de la connexion.

### Suppression des sessions sélectionnées

L'aperçu de session prend en charge la suppression de plus de 100 sessions sélectionnées. Il groupe la sélection par workspace propriétaire et envoie des requêtes séquentielles d'au plus 100 identifiants de session via le client de chaque workspace. Les suppressions réussies restent comptabilisées si une requête ultérieure échoue, y compris le nettoyage d'une session courante supprimée, tandis que l'échec est affiché dans l'aperçu.

La taille du batch suit la validation de requête partagée de 100 identifiants du daemon pour la suppression et l'archivage de sessions, y compris les routes qualifiées par workspace. Pendant la suppression, les échecs par session et par requête sont conservés à travers les batchs et les workspaces, quel que soit leur ordre. Une requête rejetée arrête les batchs restants dans son workspace ; les autres groupes de workspaces sont toujours traités.

### Suppression des pièces jointes du composer

Dans le composer du Web Shell desktop, lorsque le corps de texte est vide et que le caret
est à son début sans sélection, Backspace ou Delete supprime d'abord une
balise de contexte supprimable en utilisant l'ordre existant de cette touche. Si aucune balise de contexte
supprimable ne reste, il supprime la dernière pièce jointe de fichier, ou la dernière image collée
lorsqu'il n'y a pas de fichiers. Les pièces jointes de fichiers et d'images sont conservées tant que le
corps de texte n'est pas vide. Les pièces jointes peuvent aussi être supprimées via leurs boutons de suppression
individuels.

## Formes de déploiement navigateur

### POC local même origine

Une page servie par le démon peut appeler le démon directement car la page et
l'API partagent la même origine. C'est la forme de POC préférée pour la
validation locale du web chat et du web terminal.

### Web chat / Web terminal distant

Une application web distante en production doit normalement communiquer avec un
backend-for-frontend. Le BFF possède l'URL du démon, le token, le routage du
workspace et les métadonnées de session, puis transmet au navigateur les
événements d'application sûrs pour le navigateur. Cela évite de stocker les
tokens bearer dans le navigateur et permet au déploiement de décider à quel
démon/workspace un utilisateur est autorisé à accéder.

### Navigateur local contre démon local

Un serveur de développement local distinct est en cross-origin par rapport à
`qwen serve` ; il doit soit proxyer les routes du démon via la même origine,
soit être servi par le démon. Le démon rejette intentionnellement les requêtes
de navigateur avec une `Origin` arbitraire.

## Responsabilités de rendu

Web Shell met en surbrillance les tokens slash en début de ligne tels que `/review` dans les
messages utilisateur avec le même traitement bleu et gras que le composer. La surbrillance est
dérivée du texte enregistré, elle s'applique donc aussi lors de la réouverture d'une session.
C'est un indice syntaxique, pas une confirmation qu'une commande existe ou a été exécutée.
Le texte du message, les URL cliquables et les chips de référence annotés sont conservés.

Le modèle de transcription partagé est sémantique, pas visuel. Les clients UI
décident comment effectuer le rendu :

- blocs de messages utilisateur et assistant
- blocs de pensée repliés
- cartes de statut des outils
- blocs de sortie shell
- contrôles de demande de permission
- blocs de statut/erreur/debug

Le web terminal est un renderer sémantique natif navigateur. Il doit avoir
l'apparence et le comportement d'un terminal avec une mise en page monospace,
un historique de défilement, une saisie de prompt, des raccourcis et des blocs
en streaming, mais ce n'est pas un proxy PTY brut et ne nécessite pas de rendu
Ink côté serveur.

## Sécurité de merge

- Le TUI natif `qwen` reste direct et inchangé.
- Les chemins `--acp`, de canal et IDE restent inchangés par défaut.
- Le cœur UI du SDK est additif.
- Le binding React Web Shell est optionnel et ne s'exécute que dans les clients
  qui l'importent.
- Le code de spike TUI daemon supprimé ne doit pas être traité comme une
  migration produit.

## Suivi

- Maintenir le Web Shell servi par le démon et le comportement de l'hôte IDE
  embarqué alignés.
- Continuer à construire des renderers chat et terminal de première classe sur
  les blocs de transcription.
- Ajouter des événements typés plus riches uniquement là où les événements
  daemon existants sont trop bas niveau pour un comportement UI navigateur
  stable.
- Envisager un package dédié ` @qwen-code/daemon-ui-core` si des consommateurs
  non-SDK ont besoin du cœur UI comme dépendance indépendante.
