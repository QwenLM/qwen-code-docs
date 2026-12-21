# Limite du système de fichiers du workspace

## Vue d'ensemble

Les routes HTTP de fichiers du démon et les appels ACP délégués `readTextFile` / `writeTextFile` passent par la limite `WorkspaceFileSystem` (`packages/cli/src/serve/fs/`), qui fournit :

- **Résolution de chemin** — canonicalise les chemins et rejette tout ce qui sort du workspace lié, y compris via les liens symboliques.
- **Protection par confiance** — refuse les écritures, éditions et suppressions lorsque le workspace n'est pas fiable (`untrusted_workspace`).
- **Politique de taille et de contenu** — limite de snapshot complet/retour (`MAX_READ_BYTES = 256 KiB`), fenêtres de texte large bornées à la fois en sortie et en coût de scan (`MAX_TEXT_SCAN_BYTES = 8 MiB`), limite d'écriture (`MAX_WRITE_BYTES = 5 MiB`), détection binaire.
- **Atomicité** — écriture puis renommage avec préservation du mode cible ; les nouveaux fichiers ont par défaut `0o600`, ou suivent l'umask du processus sous la politique de mode de nouveau fichier `system` de la fabrique (`QWEN_SERVE_NEW_FILE_MODE`).
- **Audit** — chaque accès / refus émet un événement structuré pour `PermissionAuditRing` / la supervision.
- **Erreurs typées** — union fermée `FsErrorKind` mappée sur des statuts HTTP.

Les routes HTTP de fichiers (`GET /file`, `GET /file/bytes`, `POST /file/write`, `POST /file/edit`, `GET /list`, `GET /glob`, `GET /stat`) et les routes de répertoire local (`POST /workspaces/:workspace/directory/create`, `POST /workspaces/:workspace/directory/delete`) utilisent cette limite et ne bénéficient jamais de l'exception same-host. Dans le démon en production, les appels ACP qui restent délégués atteignent l'adaptateur de bridge injecté ; les appelants bridge génériques utilisent WFS uniquement lorsqu'ils injectent un tel adaptateur. Les runtimes `qwen serve` en production sur le même hôte annoncent `readTextFile: false`, donc tous les consommateurs de `FileSystemService.readTextFile` de l'enfant utilisent le service de système de fichiers CLI normal. Les écritures de contenu ACP `writeTextFile` finales restent déléguées : les cibles workspace utilisent WFS, tandis qu'un marqueur strict d'outil intégré peut sélectionner un writer hôte équivalent pour un chemin externe uniquement sur les adaptateurs same-host créés par le démon. Voir [la conception des écritures externes](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-external-tool-text-writes.md).

Cette tranche de capacité de lecture de texte couvre le `read_file` direct plus les pré-lectures partagées utilisées par les opérations write, edit, notebook, sed et artifact :

- Elle accepte intentionnellement le comportement de lecture CLI normal plutôt que les garanties côté lecture de WFS. [Le document de conception](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-local-text-reads.md) possède la liste exacte de ce à quoi on renonce.
- Le même document enregistre le sens borné dans lequel le chemin de lecture adaptateur conservé « fail closed » ; la conception séparée des écritures externes enregistre comment l'échec de l'écriture finale approuvée est fermé.
- Le `read_file` externe direct conserve les règles de permission CLI normales et la télémétrie principale des opérations sur les fichiers.
- Les routes HTTP du système de fichiers restent limitées au workspace, et le comportement des outils de découverte de l'agent n'est pas modifié par cette capacité.
- Les actions auxiliaires telles que la création du répertoire parent et les commandes shell sont des chemins existants séparés, non couverts par cette limite.
- `qwen serve` suppose un principal de sécurité same-machine, same-UID et n'est pas une sandbox OS.

## Responsabilités

- Résoudre les chemins fournis par l'utilisateur en valeurs `ResolvedPath` typées que le reste de la limite peut utiliser en toute sécurité.
- Refuser les chemins en dehors de l'espace de travail lié (`path_outside_workspace`) et les chemins dont la cible est un lien symbolique (`symlink_escape`).
- Refuser les lectures de snapshot complet au-dessus de `MAX_READ_BYTES`, tout en autorisant des fenêtres explicites avec une sortie limitée à `MAX_READ_BYTES` et un coût de scan limité à `MAX_TEXT_SCAN_BYTES` ; refuser les écritures au-dessus de `MAX_WRITE_BYTES` et les fichiers binaires (`binary_file`).
- Refuser les écritures/éditions/suppressions lorsque l'espace de travail n'est pas fiable (`untrusted_workspace`) — protégé par `assertTrustedForIntent(trusted, intent)`.
- Respecter les motifs `.gitignore` / `.qwenignore` via `shouldIgnore`.
- Effectuer une écriture atomique (écriture puis renommage) avec préservation du mode cible ; les nouveaux fichiers ont par défaut `0o600` (`0o666 & ~umask` dérivé de l'umask sous la politique de mode de nouveau fichier `system`).
- Émettre des événements d'audit `fs.access` / `fs.denied` pour chaque opération.
- Mapper chaque échec à une `FsError` avec un type et un statut HTTP ; les gestionnaires de route les sérialisent uniformément.

## Architecture

### Organisation des modules

| Fichier                     | Objectif                                                                                                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paths.ts`                 | `canonicalizeWorkspace`, `resolveWithinWorkspace`, `hasSuspiciousPathPattern`, `ResolvedPath` typé, union `Intent` (`read \| write \| edit \| delete \| list \| glob \| stat`).                                                                                           |
| `policy.ts`                | `MAX_READ_BYTES`, `MAX_TEXT_SCAN_BYTES`, `MAX_WRITE_BYTES`, `MAX_UPLOAD_BYTES`, `BINARY_PROBE_BYTES`, `assertTrustedForIntent`, `detectBinary`, `enforceReadBytesSize`, `enforceReadSize`, `enforceWriteSize`, `shouldIgnore`.                        |
| `audit.ts`                 | `FS_ACCESS_EVENT_TYPE`, `FS_DENIED_EVENT_TYPE`, `createAuditPublisher`, types de charge utile d'audit.                                                                                                                                                   |
| `errors.ts`                | Classe `FsError`, `isFsError`, union `FsErrorKind` (14 types), union `FsErrorStatus` (`400 / 403 / 404 / 409 / 413 / 422 / 500 / 503`).                                                                                                                 |
| `workspace-file-system.ts` | `createWorkspaceFileSystemFactory`, `WorkspaceFileSystem` (l'orchestrateur qui lit/écrit/liste et crée/supprime des répertoires), `WriteMode`, `ContentHash`, `FsEntry`, `FsStat`, `ListOptions`, `GlobOptions`, `ReadTextOptions`, `ReadBytesOptions`, `WriteTextAtomicOptions`. |

### Taxonomie `FsErrorKind`

| Type                       | HTTP par défaut | Signification                                                                                                                                                                                        |
| -------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path_outside_workspace`   | 400             | Le chemin résolu est en dehors de l'espace de travail lié.                                                                                                                                           |
| `symlink_escape`           | 400             | La cible est un lien symbolique (rejeté conformément à la posture prudente PR 18 + PR 20).                                                                                                          |
| `path_not_found`           | 404             | `ENOENT`.                                                                                                                                                                                            |
| `binary_file`              | 422             | Contenu détecté binaire sur une route texte, ou texte large dans un encodage que la route texte ne peut pas décoder.                                                                                                        |
| `file_too_large`           | 413             | Texte de snapshot complet/sans fenêtre au-dessus de `MAX_READ_BYTES`, un décalage de ligne au-delà de `MAX_TEXT_SCAN_BYTES`, ou une écriture au-dessus de `MAX_WRITE_BYTES`.                                                 |
| `hash_mismatch`            | 409             | Échec de la concurrence optimiste `expectedSha256`, ou le fichier a changé pendant une lecture stable.                                                                                                     |
| `file_already_exists`      | 409             | `mode: 'create'` contre un fichier existant.                                                                                                                                                         |
| `text_not_found`           | 422             | La chaîne de recherche de `POST /file/edit` n'a pas été trouvée dans le fichier.                                                                                                                     |
| `ambiguous_text_match`     | 422             | Plusieurs correspondances alors qu'une seule était requise.                                                                                                                                          |
| `untrusted_workspace`      | 403             | Tentative d'écriture, d'édition ou de suppression dans un espace de travail non approuvé.                                                                                                                                         |
| `permission_denied`        | 403             | `EACCES` / `EPERM` au niveau du système d'exploitation.                                                                                                                                              |
| `io_error`                 | 503             | `ENOSPC` / `EIO` / `EBUSY` / `ETXTBSY` / `ENAMETOOLONG` / `EMFILE` / `ENFILE`, plus `ENOTEMPTY` lors de la suppression récursive de répertoires. **Distinct de `permission_denied`** pour que les pipelines de supervision n'alertent pas les équipes de sécurité pour un "disque plein". |
| `internal_error`           | 500             | Erreur non-errno qui atteint la limite (`TypeError`, bug de programmeur).                                                                                                                            |
| `parse_error`              | 400 / 422       | Erreur d'analyse du corps de la requête (400) ou violation d'invariant au niveau du service (422).                                                                                                   |

### `BridgeFileSystem` (l'adaptateur côté ACP)

`packages/acp-bridge/src/bridgeFileSystem.ts` définit :

```ts
interface BridgeFileSystem {
  readText(params: ReadTextFileRequest): Promise<ReadTextFileResponse>;
  writeText(params: WriteTextFileRequest): Promise<WriteTextFileResponse>;
}
```

C'est le point d'injection pour `readTextFile` / `writeTextFile` de l'ACP. Les tests du bridge et les appelants intégrés en Mode A peuvent l'omettre sur `BridgeOptions` ; `BridgeClient` utilise alors son proxy `fs.readFile` / `fs.writeFile` en ligne (comportement pré-F1 conservé). En production, `qwen serve` câble `BridgeFileSystem` via `createBridgeFileSystemAdapter(fsFactory)` (`packages/cli/src/serve/bridge-file-system-adapter.ts`) et définit `delegateReadTextFileToClient: false`. Les enfants conformes en capacité lisent donc le texte localement et délèguent les écritures de texte ACP finales. L'adaptateur conserve son implémentation de lecture afin que les lectures déléguées inattendues ou violant la capacité rencontrent toujours la limite de workspace de WFS. Son chemin externe de writer hôte est désactivé par défaut et sélectionné uniquement par provenance versionnée exacte sur les adaptateurs same-host appartenant au démon ; les bridges injectés, les registres et fabriques de workspace, l'ACP générique et HTTP conservent la limite ordinaire.

Deux protections défensives que l'adaptateur DOIT reproduire (car le proxy en ligne est totalement contourné lorsque l'adaptateur est injecté) :

1. **Rejeter les fichiers non réguliers** — les sockets / pipes / périphériques de caractères / entrées procfs / sysfs peuvent diffuser des données illimitées malgré `stats.size === 0`. Le chemin en ligne lance une exception avec `describeStatKind(stats)` dans le message.
2. **Éviter le buffering borné de fichier complet.** Le fallback en ligne limite une lecture bufferisée à `READ_FILE_SIZE_CAP = 100 MiB`. L'adaptateur injecté applique à la place le contrat plus strict de WorkspaceFileSystem : les snapshots complets s'arrêtent à 256 KiB, tandis que les fichiers UTF-8 plus grands nécessitent un `limit` fini et sont streamés depuis un handle lié à l'inode avec au plus 256 KiB retournés. Il ne doit pas lire un journal de 500 Mo entier pour simplement retourner `{ line: 1, limit: 10 }`.

L'adaptateur va plus loin : il utilise `WorkspaceFileSystem.writeTextOverwrite` (primitive PR 18) pour les écritures workspace et un équivalent détenu par la fabrique pour les écritures d'outils intégrés externes strictement marquées. Les deux utilisent des écritures atomiques avec fichier temporaire et renommage, préservation du mode, valeur par défaut `0o600`, et rejet des liens symboliques à l'intérieur du verrou partagé de chemin canonique. Il s'agit d'une **divergence par rapport au proxy en ligne pré-F1** qui résolvait les liens symboliques et écrivait vers leur cible — les agents qui écrivaient via des fichiers points liés symboliquement doivent désormais utiliser le chemin résolu directement.

### Préservation de `FsError` sur le fil ACP

Lorsque l'adaptateur `BridgeFileSystem` lance une `FsError` (`kind: 'untrusted_workspace'` / `'symlink_escape'` / `'file_too_large'` / etc.), le chemin d'erreur RPC par défaut du SDK ACP ne sérialise que `error.message` comme une erreur générique `-32603 "Internal error"` — les champs `kind` / `status` / `hint` sont perdus. Le client RPC de l'agent en aval devrait alors utiliser une correspondance regex sur le message lisible pour décider du typage d'interface (réauthentification vs sélecteur de fichier vs indication de proxy).

`BridgeClient.writeTextFile` et `BridgeClient.readTextFile` installent une garde légère (`packages/acp-bridge/src/bridgeClient.ts`) qui intercepte les exceptions de forme FsError et les relance en tant que `RequestError` ACP :

```ts
function isFsErrorShape(err: unknown): err is FsErrorShape {
  return (
    err instanceof Error &&
    err.name === 'FsError' &&
    typeof (err as { kind?: unknown }).kind === 'string'
  );
}

function preserveFsErrorOverAcp(err: unknown): never {
  if (isFsErrorShape(err)) {
    throw new RequestError(-32603, err.message, {
      errorKind: err.kind,
      ...(err.hint !== undefined ? { hint: err.hint } : {}),
      ...(err.status !== undefined ? { status: err.status } : {}),
    });
  }
  throw err;
}
```

Le client RPC de l'agent reçoit désormais `data.errorKind` (la valeur fermée `FsErrorKind`) plus les champs optionnels `data.hint` et `data.status`, ce qui permet aux consommateurs du SDK de bifurquer sur l'énumération typée au lieu d'utiliser une regex sur le message.

Deux notes de conception :

- **Typage canard plutôt qu'import** — `FsError` vit dans `packages/cli/src/serve/fs/errors.ts` tandis que `BridgeClient` vit dans `packages/acp-bridge`. Un import direct `import { FsError }` inverserait la dépendance. La vérification par canard (`name === 'FsError'` + `kind: string`) reflète ce que `mapDomainErrorToErrorKind` (`status.ts`) fait déjà pour `TrustGateError` / `SkillError` pour la même raison de regroupement multi-packages.
- **Le code JSON-RPC reste à -32603** — le pont ne peut pas mapper de manière fiable `FsError.kind` vers une forme de code d'erreur JSON-RPC, donc le champ structuré `data` transporte l'information sémantique pour les consommateurs du SDK. Le code de statut sur le fil (`-32603` "erreur interne") reste inchangé ; les clients routent sur `data.errorKind`.

### Protection par confiance

`assertTrustedForIntent(trusted, intent)` consomme le booléen de confiance injecté par l'appelant ; la couche de politique ne lit pas directement `Config.isTrustedFolder()`. Les opérations de lecture / listage / stat / glob sont toujours autorisées. Les intentions de mutation (`write`, `edit` et `delete`) dans des espaces de travail non fiables lèvent une `FsError('untrusted_workspace', ..., status: 403)`. Le signal de confiance arrive via `WorkspaceFileSystemFactoryDeps.trusted: boolean` — `runQwenServe` passe `true` car l'opérateur a démarré le démon contre un espace de travail qu'il approuve implicitement ; `createServeApp` (intégration directe sans `runQwenServe`) utilise `false` par défaut et émet un avertissement une fois par processus (voir [`02-serve-runtime.md`](./02-serve-runtime.md)).

## Workflow

### Lecture

```mermaid
sequenceDiagram
    autonumber
    participant R as Route HTTP OU BridgeFileSystem.readText
    participant FS as WorkspaceFileSystem
    participant POL as policy.ts
    participant FSP as node:fs

    R->>FS: readText(ctx, path, opts)
    FS->>FS: resolveWithinWorkspace(path) → ResolvedPath OU lever
    FS->>FSP: stat(path)
    FSP-->>FS: stats
    FS->>FS: rejeter si fichier non régulier (describeStatKind)
    alt curseur fourni
        FS->>FSP: ouvrir FileHandle stable
        FS->>FS: valider le curseur {dev,ino,size} ; seek à l'offset d'octets
        FS->>FS: retourner les lignes complètes ; émettre le prochain curseur
    else fichier <= 256 KiB
        FS->>FSP: ouvrir + lire le snapshot complet stable
        FSP-->>FS: buffer
        FS->>FS: hacher le snapshot complet ; appliquer les limites de lignes/sortie
    else fichier > 256 KiB ET un argument de fenêtre explicite
        FS->>FSP: ouvrir FileHandle stable
        FS->>FS: streamer les lignes demandées depuis le même inode
        FS->>FS: limiter la sortie à 256 KiB et le scan à 8 MiB ; omettre le hachage complet
    else lecture large sans fenêtre
        FS-->>R: file_too_large
    end
    FS->>POL: detectBinary(sample)
    POL-->>FS: isBinary?
    FS->>FS: rejeter si binaire
    FS->>FS: shouldIgnore? → annoter meta.matchedIgnore
    FS->>FS: audit fs.access
    FS-->>R: { content, sha256 optionnel, truncated?, meta }
```

`readText` ne saute ni ne rejette les lectures à cause des règles d'ignorance. Il lit le fichier normalement et enregistre la classification d'ignorance correspondante dans `meta.matchedIgnore`. `list` et `glob` filtrent les résultats ignorés uniquement lorsque `includeIgnored` n'est pas activé.

### Écriture

```mermaid
sequenceDiagram
    autonumber
    participant R as POST /file/write OU ACP writeText
    participant FS as WorkspaceFileSystem
    participant POL as policy.ts
    participant FSP as node:fs

    R->>FS: writeTextAtomic(ctx, path, content, opts)
    FS->>FS: assertTrustedForIntent(trusted, 'write') → lever untrusted_workspace OU ok
    FS->>FS: resolveWithinWorkspace(path)
    FS->>POL: enforceWriteSize(content) → lever file_too_large OU ok
    FS->>FSP: lstat(path) → rejeter lien symbolique
    FS->>FS: acquérir verrou par chemin
    FS->>FSP: stat(existant?) → capturer le mode cible (défaut 0o600)
    FS->>FSP: writeFile(tmpPath, content, {mode})
    FS->>FSP: rename(tmpPath, path) (atomique)
    FS->>FS: audit fs.access (écriture)
    FS-->>R: { sha256, mode, bytesWritten }
```

L'écriture atomique avec renommage garantit qu'un SIGKILL / OOM en cours d'écriture ne laisse PAS la cible tronquée. `mode: 'create'` échoue avec `file_already_exists` sur lstat ; `mode: 'overwrite'` continue ; `expectedSha256` arme la concurrence optimiste (`hash_mismatch` en cas de différence).

### `POST /file/edit` (remplacement de texte unique)

Ajoute deux modes d'échec supplémentaires par rapport à l'écriture :

- `text_not_found` (422) — la chaîne de recherche n'est pas dans le fichier.
- `ambiguous_text_match` (422) — plusieurs correspondances alors qu'une seule était requise (contrat de la route).

### Diffusion des audits

```mermaid
flowchart LR
    A["Opération WorkspaceFileSystem réussie OU échouée"] --> P["createAuditPublisher → émettre FS_ACCESS_EVENT_TYPE / FS_DENIED_EVENT_TYPE"]
    P --> AR["PermissionAuditRing (512 entrées, FIFO)"]
    P --> MON["futur: sink de supervision externe"]
```

`FS_ACCESS_EVENT_TYPE` / `FS_DENIED_EVENT_TYPE` transportent le contexte (`ctx`), le chemin, l'intention, le résultat, errorKind?, bytesRead/écrits, sha256?.

### Mutations de répertoires

`createDirectory(input)` et `deleteDirectory(input)` sont des opérations optionnelles de la fabrique locale exposées uniquement via `POST /workspaces/:workspace/directory/create` et `POST /workspaces/:workspace/directory/delete`. Preflight `workspace_qualified_rest_core` et la capacité respective `workspace_directory_create` ou `workspace_directory_delete`. Les deux routes requièrent une autorité de mutation stricte et un runtime actif sélectionné fiable ; aucune ne retombe en fallback vers le primaire ni n'expose une route primaire héritée. Les workspaces SSH ne sont pas supportés, et les fabriques personnalisées sans l'opération retournent `422`.

La création requiert un parent existant et échoue sur un nom occupé plutôt que de le réutiliser ou l'écraser. La suppression retire les répertoires vides ou non vides de manière récursive, rejetant les racines de workspace, les fichiers réguliers et les liens symboliques finaux. Les entrées de liens symboliques imbriqués sont retirées sans suivre leurs cibles. Les deux opérations résolvent le parent tout en préservant le nom final lexical, vérifient la confiance/génération de runtime sous le verrou de chemin, et émettent la classification d'ignorance lorsque correspondant ; la création de répertoire enregistre également `sizeBytes: 0`.

La suppression est permanente et peut laisser une suppression partielle en cas d'échec. Une écriture enfant concurrente peut produire `ENOTEMPTY`, classifié localement comme `503 io_error` pour que l'appelant puisse réessayer. Les vérifications portables basées sur le chemin ne peuvent pas rendre le remplacement de répertoire externe atomique. Les méthodes SDK TypeScript sont `WorkspaceDaemonClient.createWorkspaceDirectory(path, clientId?)` et `WorkspaceDaemonClient.deleteWorkspaceDirectory(path, clientId?)` ; les deux utilisent REST qualifié par workspace.

## État et cycle de vie

- La fabrique est construite une fois au démarrage du démon (`runQwenServe` → `resolveBridgeFsFactory` → adaptateur).
- Chaque requête construit un `RequestContext` et invoque l'orchestrateur de la fabrique pour cet appel uniquement — pas d'état persistant par fichier.
- Les verrous par chemin vivent pour chaque mutation et sérialisent les opérations sur le même chemin canonique ; ils ne verrouillent pas les chemins ancêtres et descendants ensemble.
- L'anneau d'audit est possédé par `runQwenServe` et partagé avec l'éditeur d'audit des permissions.

## Dépendances

- `@qwen-code/qwen-code-core` — `Ignore`, `isBinaryFile`, `Config.isTrustedFolder()`.
- `node:fs`, `node:path`, `node:crypto`.
- `@qwen-code/acp-bridge` — contrat `BridgeFileSystem` côté ACP.
- Routes HTTP : `packages/cli/src/serve/routes/workspace-file-read.ts`, `workspace-file-write.ts`.

## Configuration

| Source                                            | Paramètre                                                          | Effet                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `WorkspaceFileSystemFactoryDeps.trusted: boolean` | Entrée du constructeur                                             | Autorise ou non les écritures, éditions et suppressions ; par défaut `true` depuis `runQwenServe`, `false` depuis `createServeApp` (avec avertissement). |
| Constante                                         | `MAX_READ_BYTES = 256 KiB`                                         | Limite de snapshot complet et de texte retourné ; un texte plus large nécessite un argument de fenêtre explicite.   |
| Constante                                         | `MAX_TEXT_SCAN_BYTES = 8 MiB`                                      | Octets qu'une lecture de texte large peut scanner pour localiser un décalage de ligne ; au-delà, `file_too_large`. |
| Constante                                         | `MAX_WRITE_BYTES = 5 MiB`                                          | Limite d'écriture ; dimensionnée en dessous de `express.json({ limit: '10mb' })`.                                  |
| Constante                                         | `MAX_UPLOAD_BYTES = 50 MiB`                                        | Limite d'upload binaire pour `POST /file/upload` ; les uploads n'écrasent jamais et numérotent automatiquement les noms occupés. |
| Constante                                         | `BINARY_PROBE_BYTES = 4096`                                        | Taille d'échantillon pour la détection binaire basée sur le contenu.                                               |
| Étiquettes de capacité                            | `workspace_file_read`, `workspace_file_bytes`, `workspace_file_read_cursor`, `workspace_file_write`, `workspace_file_upload`, `workspace_file_delete`, `workspace_directory_create`, `workspace_directory_delete` | Voir [`11-capabilities-versioning.md`](./11-capabilities-versioning.md).                                          |
| Fichiers de l'espace de travail                   | `.gitignore`, `.qwenignore`                                        | Les chemins ignorés remontent comme `ignored: true` depuis `shouldIgnore`.                                         |

## Mises en garde et limitations connues

- **Les liens symboliques sont rejetés, pas suivis.** C'est une divergence par rapport au proxy en ligne pré-F1 `BridgeClient.writeTextFile` qui résolvait les liens symboliques. Les agents qui écrivent via des fichiers points liés symboliquement doivent utiliser le chemin résolu directement.
- **`io_error` et `permission_denied` sont distincts.** Ne pas les confondre. Les pipelines de supervision se basent sur `errorKind` pour les alertes — fusionner ENOSPC dans permission_denied déclencherait des alertes de sécurité pour des problèmes de `df -h`.
- **Le mode par défaut des nouveaux fichiers est `0o600`, pas les valeurs par défaut d'umask.** L'argument `mode` de l'appel système d'écriture contourne umask. Les agents ne peuvent pas passer de mode par écriture. Les opérateurs qui souhaitent que les fichiers créés par l'agent suivent l'umask du démon peuvent opt-in par démon avec `QWEN_SERVE_NEW_FILE_MODE=system` (les fichiers existants conservent leur mode) ; voir [`17-configuration.md`](./17-configuration.md).
- **`createServeApp` avec `trusted: false` par défaut** rejette silencieusement les écritures ACP avec `untrusted_workspace` pour les intégrateurs qui n'injectent pas de `fsFactory` ou `bridge` personnalisé. Un avertissement sur stderr est émis une fois la première fois ; les appelants suivants ne voient pas de rappel. Voir [`02-serve-runtime.md`](./02-serve-runtime.md).
- **Un texte large nécessite un argument de fenêtre explicite**, parmi `line` / `limit` / `maxBytes`. Une lecture sans aucun de ces arguments reste `file_too_large`, car un appelant qui croit détenir le fichier entier pourrait le réécrire tronqué. Les fenêtres sont streamées depuis un handle lié à l'inode et ne retournent jamais plus de `MAX_READ_BYTES`.
- **`MAX_READ_BYTES` limite ce qu'une lecture retourne ; `MAX_TEXT_SCAN_BYTES` limite ce qu'elle coûte.** Les décalages de ligne sont résolus en scannant depuis l'octet 0, donc `{ line: 900_000_000, limit: 20 }` ne retourne presque rien mais parcourt quand même le fichier. Au-delà de 8 MiB de scan, la lecture est refusée avec `file_too_large` pointant vers `readBytes`, qui atteint n'importe quel décalage en O(1).
- **Les fenêtres streamées tolèrent les ajouts, pas les troncatures.** Le chemin de snapshot complet peut exiger une stabilité octet par octet car il retourne le fichier entier ; une fenêtre de préfixe ne le peut pas, sinon chaque lecture d'un journal actif échouerait. Le chemin streamé vérifie l'identité de l'inode plus « n'a pas rétréci », donc les ajouts passent et les troncatures / remplacements sont toujours rejetés. `sizeBytes` rapporte la taille à l'`open`, décrivant le snapshot depuis lequel la fenêtre a été coupée.
- **Les lectures partielles larges omettent le hachage complet du fichier.** `originalLineCount` est omis lorsque le streaming s'arrête avant l'EOF.
- **La pagination se fait par curseur d'octets, pas par ligne.** Une lecture qui laisse du contenu derrière retourne `hasMore` et, lorsqu'un décalage d'octets est dérivable, un `nextCursor` opaque. Reprendre depuis celui-ci est O(1) ; reprendre par `line` re-scanne depuis l'octet 0 et est refusé au-delà de `MAX_TEXT_SCAN_BYTES`. Le curseur transporte `{dev, ino, size}`, donc un fichier remplacé ou tronqué produit `hash_mismatch` plutôt que des octets provenant du mauvais endroit, tandis qu'un ajout le laisse valide. Les lectures de snapshot non-UTF-8 rapportent `hasMore` mais pas de curseur — leur texte décodé est un ré-encodage UTF-8 dont les longueurs ne correspondent pas aux décalages du fichier.
- **L'adaptateur `BridgeFileSystem` DOIT reproduire les deux protections du proxy en ligne** (refus des fichiers non réguliers + buffering/streaming bornés). Le chemin en ligne est totalement contourné lorsque l'adaptateur est injecté.

## Références

- `packages/cli/src/serve/fs/index.ts` (barrel)
- `packages/cli/src/serve/fs/paths.ts`
- `packages/cli/src/serve/fs/policy.ts`
- `packages/cli/src/serve/fs/errors.ts`
- `packages/cli/src/serve/fs/audit.ts`
- `packages/cli/src/serve/fs/workspace-file-system.ts`
- `packages/cli/src/serve/bridge-file-system-adapter.ts`
- `packages/acp-bridge/src/bridgeFileSystem.ts`
- Référence des routes HTTP : [`../qwen-serve-protocol.md`](../qwen-serve-protocol.md).