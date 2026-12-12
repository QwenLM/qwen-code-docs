# Guide de développement des plugins de canal

Un plugin de canal connecte Qwen Code à une plateforme de messagerie. Il est empaqueté sous forme d'[extension](../users/extension/introduction) et chargé au démarrage. Pour la documentation utilisateur sur l'installation et la configuration des plugins, consultez [Plugins](../users/features/channels/plugins).

## Fonctionnement d'ensemble

Votre plugin se situe dans la couche Platform Adapter. Vous gérez les spécificités de la plateforme (connexion, réception des messages, envoi des réponses). `ChannelBase` s'occupe de tout le reste (contrôle d'accès, routage des sessions, mise en file d'attente des prompts, commandes slash, récupération après crash).

```
Your Plugin  →  builds Envelope  →  handleInbound()
ChannelBase  →  gates → commands → routing → ChannelAgentBridge.prompt()
ChannelBase  →  calls your sendMessage() with the agent's response
```

`ChannelAgentBridge` est le contrat de bridge destiné à l'adaptateur. Le chemin autonome actuel `qwen channel start` fournit un `AcpBridge`, mais le code du plugin doit typer les paramètres du constructeur en tant que `ChannelAgentBridge` afin que le même adaptateur puisse s'exécuter derrière d'autres implémentations de bridge à l'avenir.

Note de migration pour les plugins TypeScript existants : si le constructeur ou la fabrique de votre adaptateur type explicitement `bridge` en tant que `AcpBridge`, modifiez cette annotation en `ChannelAgentBridge` et continuez à utiliser uniquement les méthodes exposées par ce contrat. Les plugins JavaScript ne sont pas affectés à l'exécution, et la commande autonome `qwen channel start` transmet toujours l'implémentation actuelle de `AcpBridge`.

## Modes d'exécution

Le même adaptateur de plugin peut être hébergé par l'un ou l'autre des runtimes de canal :

- `qwen channel start [name]` est le service autonome basé sur ACP. Il utilise toujours `AcpBridge` et reste la commande stable pour exécuter des canaux en dehors d'un daemon.
- `qwen serve --channel <name>` et les drapeaux `--channel` répétables démarrent des workers de canal expérimentaux gérés par le démon. Les canaux nommés sont regroupés par workspace propriétaire, avec un worker par runtime propriétaire. `--channel all` démarre intentionnellement uniquement les canaux configurés du workspace primaire. Les workers appartiennent à `qwen serve`, se connectent à ce démon via le SDK, et transmettent aux adaptateurs une façade `ChannelAgentBridge` supportée par `DaemonChannelBridge`.

Les canaux gérés par le démon héritent du cycle de vie et du rapport de statut du démon. Ils sont intentionnellement exécutés dans un processus séparé (out-of-process) afin que les défaillances de l'adaptateur ou du SDK de la plateforme ne fassent pas planter le démon. Chaque canal nommé doit résoudre vers exactement un workspace enregistré et fiable ; son worker reçoit le cwd canonique et la surcouche d'environnement de ce runtime. Un canal utilisateur/système sans cwd est ambigu lorsque plusieurs workspaces sont enregistrés, tandis qu'un canal dans un fichier de paramètres local au workspace appartient à ce workspace par défaut. `--channel all` reste limité au primaire et ne peut pas être combiné avec des sélections nommées.

## L'objet Plugin

Le point d'entrée de votre extension exporte un `plugin` conforme à `ChannelPlugin` :

```typescript
import type { ChannelPlugin } from '@qwen-code/channel-base';
import { MyChannel } from './MyChannel.js';

export const plugin: ChannelPlugin = {
  channelType: 'my-platform', // Unique ID, used in settings.json "type" field
  displayName: 'My Platform', // Shown in CLI output
  requiredConfigFields: ['apiKey'], // Validated at startup (beyond standard ChannelConfig)
  createChannel: (name, config, bridge, options) =>
    new MyChannel(name, config, bridge, options),
};
```

## L'adaptateur de canal

Étendez `ChannelBase` et implémentez trois méthodes :

```typescript
import { ChannelBase } from '@qwen-code/channel-base';
import type {
  ChannelBaseOptions,
  ChannelAgentBridge,
  ChannelConfig,
  Envelope,
  SessionTarget,
} from '@qwen-code/channel-base';

export class MyChannel extends ChannelBase {
  constructor(
    name: string,
    config: ChannelConfig,
    bridge: ChannelAgentBridge,
    options?: ChannelBaseOptions,
  ) {
    super(name, config, bridge, options);
  }

  async connect(): Promise<void> {
    // Connectez-vous à votre plateforme, enregistrez les gestionnaires de messages
    // Lorsqu'un message arrive :
    const envelope: Envelope = {
      channelName: this.name,
      senderId: '...', // ID utilisateur de plateforme stable et unique
      senderName: '...', // Nom d'affichage
      chatId: '...', // ID de chat/conversation (distinct pour les MP vs les groupes)
      text: '...', // Texte du message (supprimer les @mentions)
      isGroup: false, // Précis — utilisé par GroupGate
      isMentioned: false, // Précis — utilisé par GroupGate
      isReplyToBot: false, // Précis — utilisé par GroupGate
    };
    this.handleInbound(envelope);
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    // Formatez le markdown → format de la plateforme, découpez si nécessaire, délivrez
  }

  disconnect(): void {
    // Nettoyez les connexions
  }
}
```

La plupart des adaptateurs doivent transmettre les `options` sans les modifier. Si un adaptateur crée son propre `SessionRouter` et passe ce routeur à `super()`, définissez `registerBridgeEvents: true` dans `ChannelBaseOptions` afin que `ChannelBase` reçoive toujours directement les événements `toolCall` et `sessionDied`. Laissez cette option non définie pour les routeurs fournis par la passerelle de canal.

Si votre adaptateur expose un comportement de commande shell ou de question secondaire, vérifiez que la méthode correspondante `bridge.shellCommand` / `bridge.btw` existe avant de l'activer. Les workers gérés par un daemon omettent ces méthodes optionnelles sauf si le daemon annonce la capacité correspondante `session_shell_command` / `session_btw`. Ces méthodes de l'adaptateur de canal couvrent l'API JSON existante pour les questions secondaires. Les clients directs du démon qui utilisent SSE doivent vérifier séparément `session_btw_stream` avant d'appeler `streamSessionBtw` ; le démon l'annonce uniquement lorsque chaque bridge de session ACP du runtime enregistré implémente `generateSessionBtwStream`. Le contrat d'adaptateur `bridge.btw` existant n'implique pas la prise en charge du streaming.

## L'Envelope

L'objet de message normalisé que vous construisez à partir des données de la plateforme. Les drapeaux booléens pilotent la logique de gate, ils doivent donc être précis.

| Field            | Type         | Required | Notes                                                                      |
| ---------------- | ------------ | -------- | -------------------------------------------------------------------------- |
| `channelName`    | string       | Yes      | Utilisez `this.name`                                                       |
| `senderId`       | string       | Yes      | Doit être stable d'un message à l'autre (utilisé pour le routage des sessions + le contrôle d'accès) |
| `senderName`     | string       | Yes      | Nom d'affichage                                                            |
| `chatId`         | string       | Yes      | Doit distinguer les MP des groupes                                         |
| `chatName`       | string       | No       | Nom du groupe/de la conversation lorsque fourni par la plateforme          |
| `text`           | string       | Yes      | Supprimer les @mentions du bot                                             |
| `threadId`       | string       | No       | Pour `sessionScope: "thread"`                                              |
| `messageId`      | string       | No       | ID de message de la plateforme — utile pour la corrélation des réponses    |
| `isGroup`        | boolean      | Yes      | GroupGate s'appuie dessus                                                  |
| `isMentioned`    | boolean      | Yes      | GroupGate s'appuie dessus                                                  |
| `isReplyToBot`   | boolean      | Yes      | GroupGate s'appuie dessus                                                  |
| `referencedText` | string       | No       | Message cité — ajouté en préfixe comme contexte                            |
| `imageBase64`    | string       | No       | Image encodée en base64 (obsolète — préférez `attachments`)                |
| `imageMimeType`  | string       | No       | par ex., `image/jpeg` (obsolète — préférez `attachments`)                  |
| `attachments`    | Attachment[] | No       | Pièces jointes média structurées (voir ci-dessous)                         |

### Pièces jointes

Utilisez le tableau `attachments` pour les images, les fichiers, l'audio et la vidéo. `handleInbound()` les résout automatiquement : les images avec des `data` en base64 sont envoyées au modèle en tant qu'entrée visuelle, les fichiers avec un `filePath` voient leur chemin ajouté au prompt afin que l'agent puisse les lire.

```typescript
interface Attachment {
  type: 'image' | 'file' | 'audio' | 'video';
  data?: string; // données encodées en base64 (images, petits fichiers)
  filePath?: string; // chemin absolu vers le fichier local (gros fichiers enregistrés sur le disque)
  mimeType: string; // par ex. 'application/pdf', 'image/jpeg'
  fileName?: string; // nom de fichier original de la plateforme
}
```

Exemple — gestion du téléchargement d'un fichier dans votre adaptateur :

```typescript
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const buf = await downloadFromPlatform(fileId);
const dir = join(tmpdir(), 'channel-files');
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
const filePath = join(dir, fileName);
writeFileSync(filePath, buf);

envelope.attachments = [
  {
    type: 'file',
    filePath,
    mimeType: 'application/pdf',
    fileName,
  },
];
```

Les champs obsolètes `imageBase64`/`imageMimeType` fonctionnent toujours pour la rétrocompatibilité, mais `attachments` est préféré pour le nouveau code.

## Manifeste de l'extension

Votre `qwen-extension.json` déclare le type de canal. La clé doit correspondre au `channelType` dans votre objet plugin :

```json
{
  "name": "my-channel-extension",
  "version": "1.0.0",
  "channels": {
    "my-platform": {
      "entry": "dist/index.js",
      "displayName": "My Platform Channel"
    }
  }
}
```

## Points d'extension optionnels

**Commandes slash personnalisées** — enregistrez-les dans votre constructeur :

```typescript
this.registerCommand('mycommand', async (envelope, args) => {
  await this.sendMessage(envelope.chatId, 'Response');
  return true; // handled, don't forward to agent
});
```

**Indicateurs de traitement** — surchargez `onPromptStart()` et `onPromptEnd()` pour afficher des indicateurs de frappe spécifiques à la plateforme. Ces hooks ne se déclenchent que lorsqu'un prompt commence réellement à être traité — pas pour les messages en mémoire tampon (mode collect) ou les messages filtrés/bloqués :

```typescript
protected override onPromptStart(chatId: string, sessionId: string, messageId?: string): void {
  this.platformClient.sendTyping(chatId); // your platform API
}

protected override onPromptEnd(chatId: string, sessionId: string, messageId?: string): void {
  this.platformClient.stopTyping(chatId);
}
```

**Hooks d'appel d'outil** — surchargez `onToolCall()` pour afficher l'activité de l'agent (par ex., "Exécution de la commande shell...").

**Hooks de streaming** — surchargez `onResponseChunk(chatId, chunk, sessionId, segment)` pour un affichage progressif par chunk (par ex., modification d'un message sur place). Surchargez `onResponseComplete(chatId, fullText, sessionId, segment)` pour personnaliser la livraison finale. En mode named-task géré par le démon, `segment.sourceLabel` est une métadonnée de livraison immuable pour ce segment. Affichez-le une fois sur chaque message ou carte visible indépendamment, y compris une réponse finale visible séparément, mais ne l'ajoutez pas aux tampons bruts ni au texte du modèle. Nettoyez l'état de segment appartenant à l'adaptateur depuis `onOutputSegmentEnd()`.

**Attribution de named-task** — `sendThreadMessage(chatId, threadId, text, sourceLabel)` reçoit le même label texte optionnel pour les limites de livraison one-shot et proactive. L'implémentation par défaut gère les messages simples. Les adaptateurs qui surchargent la livraison, découpent les messages, émettent des cartes ou fournissent des envois de fallback doivent répéter le label à chaque limite visible indépendamment, échapper uniquement le label pour le dialecte de balisage cible, et inclure sa taille rendue dans les limites de la plateforme. Exécutez les vérifications no-reply, la projection de marqueurs média, le hachage d'audit, la persistance de transcription et la capture de corps de retry par rapport à la réponse brute avant présentation ; si la livraison est persistée pour un retry sûr au redémarrage, persistez le label capturé séparément.

`ChannelUserInputRequestContext` interactif porte également `sourceLabel`. Les cartes, les remplacements de terminal et les fallbacks simples doivent le conserver sans affaiblir les vérifications existantes de requête, session, exécution, propriétaire et cible.

**Livraison proactive** — surchargez `supportsProactiveSend()` pour retourner `true` lorsque l'adaptateur peut envoyer sans requête entrante active. `ChannelBase` utilise cette capacité pour les boucles de canal persistantes, les tâches webhook, les résultats d'agents en arrière-plan et la livraison du démon. La politique de cible par défaut rejette les cibles threadées ; ne surchargez les vérifications de cible protégées que pour les formes de cible que votre plateforme peut délivrer en toute sécurité :

```typescript
override supportsProactiveSend(): boolean {
  return true;
}

protected override supportsProactiveTarget(target: SessionTarget): boolean {
  return target.threadId === undefined;
}

protected override async pushProactive(
  target: SessionTarget,
  text: string,
  sourceLabel?: string,
): Promise<void> {
  await this.sendThreadMessage(
    target.chatId,
    target.threadId,
    text,
    sourceLabel,
  );
}
```

Un adaptateur qui diffuse des chunks depuis `onResponseChunk` doit également consulter `isProactivePromptTurn(sessionId)` : cette méthode retourne `true` pour les tours de boucle et webhook, dont `ChannelBase` livre le résultat une seule fois, en intégralité, via `pushProactive` et pour lesquels il n'appelle jamais `onResponseComplete`. Publier une sortie progressive pour ces tours posterait le même texte deux fois, donc un sink de vidage de chunks doit les supprimer.

Utilisez `supportsProactiveDeliveryTarget()` lorsque la livraison générique du démon accepte une forme de cible différente, et `supportsProactiveWebhookTarget()` lorsque la livraison webhook diffère des boucles et des résultats en arrière-plan. Gardez les cibles non prises en charge rejetées plutôt que de revenir à une autre conversation.

**Médias** — remplissez `envelope.attachments` avec des images/fichiers. Voir [Pièces jointes](#attachments) ci-dessus.

## Implémentations de référence

- **Exemple de plugin** (`packages/channels/plugin-example/`) — adaptateur minimal basé sur WebSocket, bon point de départ
- **Telegram** (`packages/channels/telegram/`) — complet : images, fichiers, formatage, indicateurs de frappe
- **DingTalk** (`packages/channels/dingtalk/`) — basé sur le streaming avec gestion du texte enrichi
- **Microsoft Teams** (`packages/channels/msteams/`) — webhook authentifié par SDK, texte privé/groupe et réponses de fil ; expose également l'acceptation d'hôte attendue et la livraison gardée pour les applications qui possèdent la persistance. Voir le [guide du package](https://github.com/QwenLM/qwen-code/blob/main/packages/channels/msteams/README.md) pour les contrats autonomes et hébergés.