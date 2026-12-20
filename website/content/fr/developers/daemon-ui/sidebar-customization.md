
# WebShell Sidebar — Guide de personnalisation

Le `WebShellSidebar` est la liste de sessions et le panneau de navigation rendus à l'intérieur
du composant `App` du web-shell. Ce document associe chaque zone visuelle à sa
capacité de personnalisation actuelle et identifie les zones sans point d'injection externe.

## Activer la sidebar

La sidebar est par défaut en mode **Home uniquement** : une colonne de sessions de 300px avec un contrôle de réduction en bas. Omettre `sidebar`, passer `true` ou passer `{}` utilise ce comportement par défaut. Passez `sidebar={false}` ou `{ enabled: false }` pour la masquer.

```tsx
import { WebShellWithProviders } from '@qwen-code/web-shell';

<WebShellWithProviders
  baseUrl="http://localhost:4170"
  sidebar={true} // comportement par défaut Home uniquement
  // ou avec des options fines :
  // sidebar={{ enabled: true, defaultCollapsed: false, ... }}
/>;
```

## Vue d'ensemble de la disposition

Le mode Home uniquement affiche le branding, Nouvelle session, les workspaces, les sessions archivées et le contrôle de réduction dans une seule colonne. Configurer une autre entrée principale disponible (intégrée ou `primaryNav.customItems`) ou une action de footer ajoute un rail d'icônes de 56px à côté de la colonne secondaire de 300px par défaut. Les entrées principales se trouvent dans le rail et se replient automatiquement dans Plus lorsque l'espace vertical est insuffisant ; Paramètres se trouve directement en bas du rail au-dessus de Plus et du contrôle de réduction ; les actions de footer restantes et la version se trouvent dans Plus. Les rendus personnalisés restent dans la colonne large Home. Il n'y a pas d'option de disposition publique.

**Changement cassant :** auparavant, une `sidebar` omise masquait la sidebar, et des listes d'éléments de navigation/footer omises exposaient tous les éléments intégrés lorsque la sidebar était activée. Les hôtes doivent maintenant passer `sidebar={false}` pour conserver l'ancien comportement masqué par défaut, ou lister explicitement les entrées dont ils ont besoin. Le Web Shell autonome configure explicitement son menu complet. `branding.hideWhenCompact` est maintenant par défaut à `false` ; définissez-le à `true` pour préserver un branding masqué dans le tiroir compact.

## Zones personnalisables

### ① Branding — `branding`

```ts
interface WebShellSidebarBranding {
  render?: () => ReactNode; // remplacer toute la ligne de branding
  hideWhenCompact?: boolean; // masquer le branding dans le tiroir compact (par défaut : false)
}
```

| Valeur                           | Effet                                             |
| -------------------------------- | ------------------------------------------------- |
| `undefined` (par défaut)         | Marque résolue : prop `brand` → démon `GET /brand` → logo Qwen intégré + texte "Qwen Code" |
| `false`                          | Ligne de branding entièrement masquée             |
| `{ render: () => <MyHeader /> }` | Remplacement complet par du contenu personnalisé  |
| `{ hideWhenCompact: false }`     | Garder le branding visible dans le tiroir compact (par défaut) |

La ligne par défaut est pilotée par les données, pas figée : un démon qui sert une configuration `ui.brand` renomme le texte et change le logo, et un hôte d'intégration peut remplacer les deux avec la prop `brand` du composant shell (`onBrandResolved` communique le résultat pour le chrome de l'hôte). `branding.render` reste l'override de plus haute priorité — il l'emporte sur la prop et sur la valeur résolue par le démon, exactement comme avant.

```tsx
sidebar={{
  branding: {
    render: () => (
      <div style={{ display: 'flex', gap: 8 }}>
        <img src="/my-logo.svg" alt="" width={24} />
        <span>My App</span>
      </div>
    ),
  },
}}
```

### ② Navigation principale — `primaryNav`

```ts
type WebShellSidebarPrimaryNavItem =
  | 'newTask' // ✏️ Bouton Nouvelle session
  | 'plugins' // 🧩 Bouton Plugins
  | 'channels' // Sessions et paramètres de canaux
  | 'live' // Sessions et paramètres Live ; nécessite showLive
  | 'workflows' // Nécessite le support des workflows
  | 'managed' // Nécessite un fournisseur d'agents managés
  | 'scheduledTasks' // 📅 Bouton Tâches planifiées
  | 'goals'; // 🎯 Bouton Objectifs

interface WebShellSidebarCustomPageContext {
  close: () => void; // fermer le panneau personnalisé et revenir au chat
  compact: boolean; // si le shell est actuellement en disposition compacte
}

interface WebShellSidebarCustomItem {
  id: string; // id stable unique défini par l'hôte
  label: string; // nom accessible & tooltip du rail / libellé de débordement
  icon: ReactNode; // icône 16-17px rendue dans le rail et le menu Plus
  renderContent?: (context: WebShellSidebarCustomPageContext) => ReactNode; // rend du contenu personnalisé en panneau complet dans la zone principale
  panelKey?: string; // clé de montage partagée optionnelle pour préserver l'état du sous-arbre/iframe entre les entrées personnalisées
  onClick?: () => void; // gestionnaire de clic optionnel
  active?: boolean; // état actif contrôlé pour les éléments sans renderContent
  disabled?: boolean; // désactive l'élément dans le rail et le menu Plus
}

interface WebShellSidebarPrimaryNavOptions {
  items?: readonly WebShellSidebarPrimaryNavItem[]; // quels boutons intégrés afficher (par défaut : ['newTask'])
  customItems?: readonly WebShellSidebarCustomItem[]; // entrées de rail principal enregistrées par l'hôte
  render?: () => ReactNode; // contenu personnalisé supplémentaire après les boutons intégrés
}
```

La zone de navigation principale contient des boutons intégrés contrôlés par `items` :

- Seule Nouvelle session est affichée quand `items` n'est pas spécifié ; Home existe toujours
- Seuls les boutons listés sont affichés quand `items` est fourni
- Du contenu personnalisé peut être ajouté via `render()` après les boutons intégrés

| Valeur                                       | Effet                                               |
| -------------------------------------------- | --------------------------------------------------- |
| `undefined` (par défaut)                     | Home avec Nouvelle session                          |
| `{ items: ['plugins'] }`                     | Home et Plugins ; pas de bouton Nouvelle session    |
| `{ items: ['plugins', 'scheduledTasks'] }`   | Home + Plugins + Tâches planifiées                  |
| `{ items: [], render: () => ... }`           | Home avec contenu personnalisé ; pas de boutons principaux intégrés |

```tsx
sidebar={{
  primaryNav: {
    items: ['plugins', 'scheduledTasks'],  // masquer newTask et goals
    render: () => (
      <button onClick={() => console.log('custom action')}>
        🔗 Data Sync
      </button>
    ),
  },
}}
```

### ④ Footer — `footer`

```ts
type WebShellSidebarFooterItem =
  | 'settings' // ⚙ Panneau Paramètres
  | 'update' // Action de mise à jour lorsque supportée
  | 'localFiles' // Bridge de fichiers locaux lorsque disponible
  | 'desktopRelay' // Utiliser cet ordinateur via le relay de bureau existant
  | 'workspacesOverview' // Gestion des workspaces lorsque déverrouillée
  | 'version' // étiquette de version (par ex. "v0.19.10")
  | 'theme' // ☀/🌙 bascule clair/sombre
  | 'sessionsOverview' // ▦ panneau de vue d'ensemble des sessions
  | 'splitView' // ◧ vue partagée (conteneurs shell d'au moins 1024px de large)
  | 'daemonStatus' // 📊 panneau de statut du démon
  | 'collapse'; // ◁/▷ bascule réduire/développer

interface WebShellSidebarFooterOptions {
  items?: readonly WebShellSidebarFooterItem[]; // quels éléments intégrés afficher (par défaut : ['collapse'])
  customItems?: readonly WebShellSidebarCustomItem[]; // éléments personnalisés affichés dans Plus (rail) ou footer (colonne unique)
  onOpenSettings?: () => void; // remplacement de clic optionnel pour le bouton Paramètres
  render?: () => ReactNode; // contenu personnalisé dans le footer Home
}
```

| Valeur                                         | Effet                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| `undefined` (par défaut)                       | Réduire/développer uniquement                                           |
| `false`                                        | Footer masqué ; le tiroir mobile ne conserve que son contrôle de fermeture |
| `{ items: ['settings', 'theme', 'collapse'] }` | Seuls les éléments listés affichés ; le tiroir mobile conserve toujours son contrôle de fermeture |

Dans la disposition en rail, Paramètres est promu directement en bas du rail au-dessus de Plus et du contrôle réduire/développer (et supporte `footer.onOpenSettings`) ; les actions de footer restantes, la version et toutes les entrées de rail principal en débordement apparaissent dans Plus. Le mode Home uniquement conserve le comportement de footer compact existant.

```tsx
sidebar={{
  footer: { items: ['theme', 'collapse'] },  // footer minimal
}}
```

Le contenu personnalisé via `render()` apparaît dans le footer Home large :

```tsx
sidebar={{
  footer: {
    items: ['collapse'],
    render: () => (
      <button onClick={() => openHelpCenter()}>
        ❓ Aide
      </button>
    ),
  },
}}
```

**Note :** `'scheduledTasks'` et `'goals'` ont été déplacés vers la zone de navigation
principale (②) et nécessitent une configuration explicite dans les hôtes intégrés. Ils sont contrôlés par `primaryNav.items` au lieu de
`footer.items`.

### Autres options de niveau supérieur

```ts
interface WebShellSidebarOptions {
  enabled?: boolean; // afficher/masquer la sidebar (par défaut : true, y compris quand sidebar est omis)
  defaultCollapsed?: boolean; // état réduit initial (persisté dans localStorage)
  showCompactToggle?: boolean; // afficher le bouton de réduction dans la zone de chat (par défaut : true)
  showSessionSourceSwitch?: boolean; // afficher le commutateur Tasks/Channels (par défaut : true)
  showLive?: boolean; // afficher les conversations Live appartenant au démon (par défaut : false)
  branding?: false | WebShellSidebarBranding;
  primaryNav?: WebShellSidebarPrimaryNavOptions;
  hideProjectHeader?: boolean; // masquer la ligne d'en-tête "Workspaces" (par défaut : false = affiché)
  sessionActions?: WebShellSidebarSessionActionsOptions;
  footer?: false | WebShellSidebarFooterOptions;
}
```

### Commutateur de source de session — `showSessionSourceSwitch`

Définissez `showSessionSourceSwitch` à `false` lorsqu'un hôte d'intégration ne doit afficher que
les sessions de tâches ordinaires :

```tsx
sidebar={{
  showSessionSourceSwitch: false,
}}
```

Cela supprime le commutateur Tasks/Channels et fixe chaque requête de session active, archivée,
principale et secondaire à `sourceType: "default"`. Omettre cette option conserve
l'accès aux sessions de canal. Lorsqu'une entrée de rail Channels dédiée est disponible, elle remplace les onglets de source ; sinon les onglets restent.

### Conversations Live — `showLive`

Les conversations Live sont masquées par défaut dans les hôtes intégrés. Activez l'opt-in quand
l'hôte doit exposer les conversations Live appartenant au démon :

Les versions précédentes affichaient ce groupe sans option explicite, donc les hôtes
qui en dépendent doivent définir `showLive: true` lors de la mise à jour.

```tsx
sidebar={{
  showLive: true,
  primaryNav: { items: ['newTask', 'live'] },
}}
```

Sans l'entrée principale `live`, `showLive: true` conserve le groupe Live existant dans Home et les paramètres sous Expérimental. Avec l'entrée, Live ouvre sa propre colonne de sessions et sa page de paramètres.

### ③ En-tête de workspace — `hideProjectHeader`

Contrôle la visibilité de la ligne d'en-tête "Workspaces" (la ligne avec le bouton
de réduction, l'icône de recherche et le bouton d'ajout de workspace). Par défaut `false` (affiché).

```tsx
sidebar={{
  hideProjectHeader: true,  // masquer la ligne "Workspaces ▼ [🔍] [＋]"
}}
```

Lorsqu'il est masqué, les entrées de la liste de sessions et les sessions archivées sont toujours affichées —
la ligne d'en-tête avec ses boutons d'action et la barre de recherche de sessions sont supprimés.

### Actions sur les lignes de session — `sessionActions`

```ts
type WebShellSidebarSessionActionItem =
  | 'details' // 📝 Détails (sous-menu déroulant)
  | 'rename' // ✏️ Renommer (menu déroulant)
  | 'bindPr' // 🔗 Lier une PR GitHub (menu déroulant)
  | 'group' // 📁 Grouper/Déplacer vers un dossier (menu déroulant)
  | 'export' // 📤 Exporter l'historique du chat (menu déroulant)
  | 'delete' // 🗑 Supprimer la session (menu déroulant)
  | 'pin' // 📌 Épingler/Désépingler (Plus par défaut)
  | 'archive' // 📦 Archiver (menu déroulant)
  | 'split'; // ◫ Ajouter à la vue partagée (menu déroulant)

/** Subset with working inline (hover-button) handlers. */
type WebShellSidebarSessionInlineActionItem =
  | 'pin'
  | 'rename'
  | 'export'
  | 'delete';

interface WebShellSidebarSessionActionsOptions {
  items?: readonly WebShellSidebarSessionActionItem[]; // quelles actions afficher (par défaut : toutes)
  inlineItems?: readonly WebShellSidebarSessionInlineActionItem[]; // quels éléments apparaissent comme boutons inline (par défaut : [])
}
```

Contrôle quels boutons d'action apparaissent sur les lignes de session :

- **`items`** : Contrôle principal de disponibilité pour les actions inline et déroulantes. Les lignes standard masquent les éléments exclus de cette liste ; Récent conserve son slot d'action fixe et représente les éléments exclus comme des contrôles désactivés plutôt que de les activer.
- **`inlineItems`** : Contrôle quels éléments apparaissent comme **boutons inline** (au survol) sur les lignes de session standard. Par défaut `[]`, donc les actions optionnelles comme Épingler apparaissent dans le menu Plus par défaut. Seuls les éléments avec des gestionnaires inline fonctionnels peuvent être utilisés : `'pin'`, `'rename'`, `'export'`, `'delete'`. Sur les appareils à pointeur grossier, toutes les actions optionnelles restent dans Plus quelle que soit cette option. `'details'`, `'bindPr'`, `'group'`, `'archive'` et `'split'` sont en déroulant uniquement sur les lignes standard.
- **Condition intégrée de `bindPr`** : affiché uniquement lorsque la session supporte la mutation de métadonnées — la session courante dans un workspace principal ou verrouillé, ou toute autre session avec la capacité `workspace_session_metadata` (plus `workspace_qualified_rest_core` lorsque cette session est dans un workspace secondaire verrouillé ou restreint) — et la ligne n'est pas une session autonome (y compris les lignes récentes) — les routes de métadonnées autonomes n'acceptent qu'un nom d'affichage. C'est indépendant de l'élément `rename` : un hôte peut autoriser `bindPr` sans `rename`.

Les lignes archivées dans Paramètres utilisent Exporter la conversation et Restaurer comme boutons inline, avec Renommer et Supprimer dans Plus. Leurs actions suivent toujours `items` et les restrictions de disponibilité intégrées ; `inlineItems` ne change pas cette disposition. Les styles existants révèlent ces boutons au survol ou au focus clavier et les gardent visibles sur les appareils tactiles. Les lignes chargées par la section Récent conservent des boutons Épingler et Archiver dédiés sur bureau. Sur les appareils à pointeur grossier, elles utilisent un menu Plus avec les mêmes actions et gardes d'état désactivé. Récent réserve ce slot d'action fixe et rend les actions exclues ou indisponibles comme désactivées au lieu de masquer le slot.

**Priorité de visibilité sur les lignes standard** : `items` ET la condition intégrée de l'élément ET `inlineItems` doivent tous passer pour que le bouton inline s'affiche. Par exemple, `delete` en inline nécessite que `items` inclue `'delete'` ET que `inlineItems` inclue `'delete'`.

| Valeur                                   | Effet                             |
| ---------------------------------------- | ---------------------------------- |
| `undefined` (par défaut)                 | Toutes les actions optionnelles affichées dans Plus |
| `{ inlineItems: ['pin', 'delete'] }`     | Pin + delete comme boutons inline     |
| `{ inlineItems: [] }`                   | Aucun bouton inline sur les lignes standard |
| `{ inlineItems: ['rename', 'export'] }` | Rename + export comme boutons inline  |

Le déclencheur du menu déroulant (⋮) est automatiquement masqué quand aucun élément
déroulant n'est activé. Les boutons inline ne sont affichés que lorsque leur condition
de capacité et `items` les incluent tous les deux. L'archivage est désactivé sur la session
courante et sur toute session avec un tour en cours, car le démon ferme la session live
lorsqu'il archive.

`'split'` est activé par défaut comme les autres éléments, mais il ne prend effet
que lorsque l'hôte connecte `onAddSessionToSplitView`. La sidebar lit aussi sa
prop `splitSessionIds` pour la capacité : une session déjà ouverte dans la
vue partagée rend l'élément désactivé avec un titre explicatif, tout comme le
cas de limite de panneaux et la session courante lorsque la vue partagée est fermée.

```tsx
sidebar={{
  sessionActions: {
    items: ['details', 'rename', 'export', 'delete', 'pin'],  // quelles actions afficher (contrôle principal)
    inlineItems: ['pin', 'delete'],  // pin + delete comme boutons inline
  },
}}
```

## Zones non personnalisables

### Workspaces (dans la liste de sessions)

Lorsque la liste de sessions est visible, les sous-zones suivantes sont rendues mais
**non personnalisables individuellement** :

| Aspect                | Détail                                                            |
| --------------------- | ----------------------------------------------------------------- |
| Source de données     | hook `useSessions()` → API du démon (endpoint `/sessions`)        |
| Tri de la liste       | Par date de création, décroissant                                 |
| Rendu des lignes      | `useCallback` interne `renderSessionRow` — non injectable         |
| Recherche / filtre    | Barre de recherche intégrée avec correspondance texte côté client |
| Groupes de sessions   | Composant `SessionGroupSection` avec 6 couleurs prédéfinies + hex personnalisé |
| Sections de workspace | `WorkspaceSection` par workspace du démon, non remplaçable        |
| Dialogue d'ajout      | `AddWorkspaceDialog` intégré                                      |

### ⑤ Poignée de redimensionnement

- Poignée de drag sur le bord droit pour redimensionner la largeur de la sidebar
- La largeur est persistée dans localStorage comme largeur totale de la sidebar. Les valeurs par défaut sont 300px Home uniquement et 356px avec le rail. Les largeurs restaurées sont limitées à au moins 220px Home uniquement ou 276px avec le rail ; les anciennes valeurs ne sont pas aveuglément augmentées de 56px. Draguer sous le seuil de réduction replie toujours la sidebar.
- Le breakpoint de dock du panneau d'environnement ignore les 56px du rail (la zone de message les cède), donc le panneau continue de se dockers aux mêmes largeurs de fenêtre qu'une sidebar Home uniquement — par ex. une fenêtre de 1440px.
- Non configurable

## Props de comportement au runtime

Ces `WebShellProps` affectent indirectement le comportement de la sidebar :

| Prop                                                            | Effet                                                                             |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `onNewSession`                                                  | Remplacer le gestionnaire de nouvelle session                                   |
| `onLoadSession`                                                 | Remplacer la logique de chargement de session                                     |
| `onSessionIdChange`                                             | Réagir aux changements de session                                                 |
| `splitSessionIds`                                               | Contrôler les sessions en vue partagée de l'extérieur                             |
| `theme` / `onThemeChange`                                       | Contrôler / observer le thème                                                     |
| `language` / `onLanguageChange`                                 | Contrôler / observer la langue de l'UI                                            |
| `activeCustomSidebarItemId` / `onActiveCustomSidebarItemChange` | Contrôler ou observer le panneau sidebar personnalisé `renderContent` actif programmatiquement |

## États réduit et mobile

| État      | Comportement                                                                                               |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| Développé | Sidebar complète avec étiquettes textuelles                                                                |
| Réduit    | Home uniquement : bande de 56px existante et sessions au survol ; avec rail : uniquement le rail principal de 56px |
| Mobile    | Les tiroirs tactiles utilisent 85% de leur conteneur, dans les limites de largeur ; les tiroirs non-tactiles contraints restent à 70% |

L'état réduit est persisté dans `localStorage` sous la clé
`qwen-code-web-shell-sidebar-collapsed`.

La largeur redimensionnée du bureau est restaurée uniquement dans les layouts développés. Ouvrir ou
fermer le tiroir mobile n'écrase pas cette largeur ni la préférence de réduction persistée du bureau.

La sidebar, son tiroir compact et le chrome de bienvenue de chat vide suivent la largeur du conteneur shell (compact à 760px) ; le contenu des messages de chat conserve les breakpoints basés sur le viewport. La disponibilité de la vue partagée utilise 1024px et l'espace de sidebar partagée utilise 1200px. La réduction au clavier déplace le focus hors de la colonne secondaire masquée vers le contrôle du rail.

## Emplacements des sources

| Composant           | Fichier                                                                   |
| ------------------- | ------------------------------------------------------------------------- |
| WebShellSidebar     | `packages/web-shell/client/components/sidebar/WebShellSidebar.tsx`        |
| SessionGroupSection | `packages/web-shell/client/components/sidebar/SessionGroupSection.tsx`    |
| WorkspaceSection    | `packages/web-shell/client/components/sidebar/WorkspaceSection.tsx`       |
| Styles de la sidebar| `packages/web-shell/client/components/sidebar/WebShellSidebar.module.css` |
| Intégration App     | `packages/web-shell/client/App.tsx` (chercher `WebShellSidebar`)          |
| Point d'entrée (dev)| `packages/web-shell/client/main.tsx` (listes explicites d'éléments principaux et de footer) |

