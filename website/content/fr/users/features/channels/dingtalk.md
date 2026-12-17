# DingTalk (Dingtalk)

Ce guide vous explique comment configurer un canal Qwen Code sur DingTalk (钉钉).

Pour envoyer des notifications ou des résultats planifiés à un robot de groupe personnalisé sans bot d'application, utilisez [DingTalk Webhook Sending](./dingtalk-webhook). La configuration ci-dessous concerne l'intégration conversationnelle du bot d'application.

## Prérequis

- Un compte organisation DingTalk
- Une application bot DingTalk avec AppKey et AppSecret (voir ci-dessous)

## Création d'un bot

1. Accédez au [portail développeur DingTalk](https://open-dev.dingtalk.com)
2. Créez une nouvelle application (ou utilisez une application existante)
3. Dans l'application, activez la fonctionnalité **Robot**
4. Dans les paramètres du robot, activez le **Stream Mode** (机器人协议 → Stream 模式)
5. Notez l'**AppKey** (Client ID) et l'**AppSecret** (Client Secret) depuis la page des identifiants de l'application

### Stream Mode

Le Stream Mode de DingTalk utilise une connexion WebSocket sortante — aucune URL publique ni serveur n'est nécessaire. Le bot se connecte aux serveurs de DingTalk qui poussent les messages via le WebSocket. C'est le modèle de déploiement le plus simple.

## Configuration

Ajoutez le canal dans `~/.qwen/settings.json` :

```json
{
  "channels": {
    "my-dingtalk": {
      "type": "dingtalk",
      "clientId": "$DINGTALK_CLIENT_ID",
      "clientSecret": "$DINGTALK_CLIENT_SECRET",
      "useConnectionManager": true,
      "privatePolicy": "open",
      "sessionScope": "user",
      "cwd": "/path/to/your/project",
      "instructions": "You are a concise coding assistant responding via DingTalk.",
      "groupPolicy": "open",
      "atSender": true,
      "groups": {
        "*": { "requireMention": true }
      }
    }
  }
}
```

Définissez les identifiants comme variables d'environnement :

```bash
export DINGTALK_CLIENT_ID=<your-app-key>
export DINGTALK_CLIENT_SECRET=<your-app-secret>
```

Ou définissez-les dans la section `env` de `settings.json` :

```json
{
  "env": {
    "DINGTALK_CLIENT_ID": "your-app-key",
    "DINGTALK_CLIENT_SECRET": "your-app-secret"
  }
}
```

### Cartes interactives

Ajoutez un objet `interactiveCards` pour opter aux cartes de statut et de question
DingTalk. Omettre l'objet désactive les cartes interactives. Lorsque l'objet est
présent, l'interrupteur global et les deux types de cartes sont activés par défaut,
et les cartes de question expirent après 270 000 millisecondes (270 secondes).

```json
{
  "channels": {
    "my-dingtalk": {
      "type": "dingtalk",
      "clientId": "$DINGTALK_CLIENT_ID",
      "clientSecret": "$DINGTALK_CLIENT_SECRET",
      "interactiveCards": {
        "enabled": true,
        "statusCard": { "enabled": true },
        "questionCard": {
          "enabled": true,
          "timeoutMs": 270000
        }
      }
    }
  }
}
```

Définissez `interactiveCards.enabled` sur `false` pour désactiver toutes les cartes interactives.
Utilisez `statusCard.enabled` ou `questionCard.enabled` pour désactiver un type de carte,
et définissez `questionCard.timeoutMs` sur un nombre positif fini pour changer la durée
d'attente de Qwen Code pour une réponse à une carte de question. Les valeurs supérieures à
2 147 483 647 millisecondes (environ 24,8 jours) sont plafonnées à ce maximum. Les cartes
interactives sont configurées via `settings.json` ou l'API de gestion ; l'éditeur de canal
Web Shell ne les affiche pas et préserve l'objet stocké lorsque vous modifiez d'autres champs.

### Récupération de connexion

`useConnectionManager` est à `true` par défaut. Le gestionnaire de connexion surveille le WebSocket Stream et remplace le client SDK DingTalk lorsque la connexion ne répond plus. Vous devriez normalement le laisser activé.

Définissez `"useConnectionManager": false` pour désactiver le gestionnaire de connexion de Qwen Code et revenir au comportement de keepalive et de reconnexion automatique du SDK.

### Mode de sortie par tour

Le [paramètre partagé `outputMode`](./overview#turn-output-mode) contrôle le moment où DingTalk délivre les résultats de l'assistant. DingTalk est actuellement le seul adaptateur intégré à cette politique. La valeur par défaut est `per_turn`, y compris lorsque `outputMode` est omis :

- `per_task` : attend que la tâche principale et ses tâches en arrière-plan associées ainsi que les notifications se terminent, puis délivre une carte de résultat finale unique contenant la dernière réponse non vide de l'assistant de la tâche.
- `per_response` : chaque réponse complète de l'assistant obtient sa propre carte de résultat terminée. Les chunks de tokens mettent à jour la carte en cours ; ils ne créent pas de nouvelles cartes. Les réponses en arrière-plan de l'assistant sont également délivrées séparément.
- `per_turn` : la carte de statut principale se termine avec la dernière réponse non vide de l'assistant dès que le prompt principal se termine. Chaque tour de notification en arrière-plan ultérieur conserve sa propre dernière réponse non vide de l'assistant et l'envoie sous forme de carte terminée séparée.

La sortie des shells en arrière-plan, des monitors et des workflows en `per_turn` et `per_task` inclut un en-tête avec son type, son statut et son libellé de tâche lorsqu'il est disponible. En `per_response`, le corps de la réponse est délivré tel quel. Les réponses des agents en arrière-plan conservent leur corps original dans tous les modes.

En mode `per_turn` par défaut, les tâches en arrière-plan ne prolongent jamais la durée de vie de la carte principale, et un callback ultérieur ne peut pas l'écraser. Par exemple, un résultat principal suivi de onze tours de notification en arrière-plan distincts produit une carte de résultat principale et onze cartes de résultat de suivi. Choisissez `per_task` pour attendre le travail en arrière-plan associé à cette tâche et recevoir un seul résultat final à la place. Le résultat provient de l'assistant ; aucun résumé supplémentaire n'est généré et les réponses intermédiaires ne sont pas concaténées.

```json
{
  "channels": {
    "my-dingtalk": {
      "type": "dingtalk",
      "clientId": "$DINGTALK_CLIENT_ID",
      "clientSecret": "$DINGTALK_CLIENT_SECRET",
      "outputMode": "per_turn",
      "interactiveCards": {
        "enabled": true,
        "statusCard": { "enabled": true }
      }
    }
  }
}
```

Les cartes de statut interactives fournissent la présentation native par cartes. Lorsque les cartes de statut ne sont pas disponibles ou que toutes les cartes interactives sont désactivées, la même politique de sortie s'applique via des messages ordinaires : `per_task` attend la tâche complète, `per_response` envoie chaque réponse complète, et `per_turn` envoie un résultat par tour. Les résultats en arrière-plan qui dépassent la limite de contenu de la carte sont également renvoyés vers des messages ordinaires. Les limites de longueur des messages de la plateforme peuvent diviser les textes longs. La livraison des fichiers et images conserve ses règles existantes.

Ce paramètre s'applique aux réponses de conversation DingTalk et à leurs suivis en arrière-plan associés. Il ne fusionne pas les tâches sans lien dans la même conversation. Les boucles de canal et les exécutions webhook conservent leur présentation existante.

`per_task` attend le travail de l'Agent, des shells en arrière-plan, des monitors et des workflows lié à ce prompt, y compris le travail démarré par leurs tours de notification. Les tâches en pause et les monitors de longue durée le maintiennent ouvert jusqu'à ce qu'ils se terminent ou que vous les annuliez. Les exécutions planifiées futures et les sessions enfants de démon gérées indépendamment constituent un travail séparé et ne sont pas inclus dans cette limite de tâche.

Si Todo Stop Guard cède la place à un message en attente dans la même session, la requête `per_task` en attente se termine comme annulée afin que le message en file puisse démarrer. Sa réponse conservée n'est pas délivrée comme un résultat de tâche réussi. Le travail en arrière-plan associé reste disponible pour la session.

Les tours en arrière-plan autonomes qui sont interrompus, ou qui ne se sont pas terminés après dix minutes, peuvent délivrer un résultat marqué comme partiel. Cela ne rouvre pas une carte principale terminée.

Seuls `per_task`, `per_response` et `per_turn` sont acceptés. Les valeurs non publiées `final_only` et `process_and_result` ne sont pas des alias ; remplacez-les par le mode souhaité. Supprimer `outputMode` restaure la valeur par défaut `per_turn`. Il n'y a pas de bascule séparée d'agrégation en arrière-plan.

## Exécution

```bash
# Démarrer uniquement le canal DingTalk
qwen channel start my-dingtalk

# Ou démarrer tous les canaux configurés ensemble
qwen channel start
```

Ouvrez DingTalk et envoyez un message au bot. Vous devriez voir une réaction 👀 apparaître pendant que l'agent traite, suivie de la réponse.

## Livraison via webhook du démon

Lorsque le canal s'exécute sous `qwen serve`, les événements webhook externes authentifiés peuvent déclencher des tâches d'agent non surveillées et deliver la réponse Markdown finale à un utilisateur ou un groupe DingTalk. Utilisez les champs de cible webhook existants ; aucun type de canal séparé n'est nécessaire :

```json
{
  "webhooks": {
    "sources": {
      "manual-test": {
        "secretEnv": "QWEN_CHANNEL_DINGTALK_TEST_SECRET",
        "targets": {
          "operator": {
            "chatId": "DINGTALK_USER_ID",
            "senderId": "webhook:manual-test",
            "isGroup": false
          },
          "team": {
            "chatId": "OPEN_CONVERSATION_ID",
            "senderId": "webhook:manual-test",
            "isGroup": true
          }
        }
      }
    }
  }
}
```

Chaque cible doit définir `isGroup` explicitement. Pour un message direct, `chatId` est l'ID utilisateur DingTalk du destinataire. Pour un message de groupe, `chatId` est l'`openConversationId` du groupe. Les cibles de thread et les URLs de webhook de robot entrant ne sont pas supportées pour la livraison proactive. Consultez [Tâches déclenchées par webhook](./overview#webhook-triggered-tasks) pour la configuration complète du canal et le format de requête.

## Conversations de groupe

Les bots DingTalk fonctionnent à la fois en messages privés et en conversations de groupe. Pour activer le support des groupes :

1. Définissez `groupPolicy` sur `"allowlist"`, `"pairing"` ou `"open"` dans la configuration du canal
2. Ajoutez le bot à un groupe DingTalk
3. Mentionnez le bot avec @ dans le groupe pour déclencher une réponse
4. Si vous utilisez `groupPolicy: "pairing"`, approuvez la demande d'appairage du groupe une fois avant que les réponses ne commencent

Par défaut, le bot exige une mention @ dans les conversations de groupe (`requireMention: true`). Définissez `"requireMention": false` pour un groupe spécifique afin qu'il réponde à tous les messages. Consultez [Conversations de groupe](./overview#group-chats) pour plus de détails.

Définissez `"atSender": true` pour que le bot @mentionne le membre dont le message de groupe a déclenché sa réponse. C'est désactivé par défaut et ne s'applique qu'aux réponses de l'agent avec un ID de personnel DingTalk. Les réponses sont envoyées au format markdown DingTalk qu'elles portent ou non une mention ; le préfixe de mention est inclus dans le premier chunk de message.

### Trouver l'ID de conversation d'un groupe

DingTalk utilise `conversationId` pour identifier les groupes. Vous pouvez le trouver dans les logs du service du canal lorsqu'un message est envoyé dans le groupe — recherchez le champ `conversationId` dans la sortie des logs.

## Images et fichiers

Vous pouvez envoyer des photos et des documents au bot, pas seulement du texte.

**Photos :** Envoyez une image (capture d'écran, diagramme, etc.) et l'agent l'analysera en utilisant ses capacités de vision. Cela nécessite un modèle multimodal — ajoutez `"model": "qwen3.5-plus"` (ou un autre modèle avec capacités visuelles) à la configuration de votre canal. DingTalk prend en charge l'envoi d'images directement ou dans le cadre de messages textes enrichis (texte + images mélangés).

**Fichiers :** Envoyez un PDF, un fichier de code ou tout autre document. Le bot le télécharge depuis les serveurs DingTalk et le sauvegarde localement afin que l'agent puisse le lire avec ses outils de fichiers. Les fichiers audio et vidéo sont également pris en charge. Cela fonctionne avec n'importe quel modèle.

**Fichiers générés :** Demandez explicitement à l'agent d'envoyer un fichier local terminé et il peut retourner le fichier en tant que pièce jointe DingTalk native. Les fichiers doivent être non vides, ne pas dépasser 20 Mo, et se trouver à l'intérieur du workspace configuré ou du répertoire temporaire système. Une seule réponse peut envoyer au maximum cinq fichiers. Les échecs de téléchargement ou de livraison sont signalés dans le texte final à la place.

## Messages transférés (historiques de conversation)

Vous pouvez transférer en fusionné une série de messages depuis une autre conversation vers le bot (transfert groupé de DingTalk), soit comme message à part entière, soit comme message auquel vous répondez. Le bot développe l'historique en texte pour l'agent : le titre et le résumé de l'historique deviennent une ligne d'en-tête, et chaque message transféré est listé sous `[Chat record messages]` au format `Sender: message`. Un message transféré dont le corps n'est pas du texte est affiché sous forme de placeholder — `[image]`, `[file: <name>]`, `[audio]`, `[video]`.

Les historiques longs sont **plafonnés, et le plafond est annoncé** : au maximum 50 messages, au maximum 4000 caractères au total, et au maximum 500 caractères par message. Tout ce qui est coupé est signalé à l'agent dans le même texte — une ligne finale `[N more message(s) not shown]` pour les messages supprimés, et un marqueur ` [truncated]` sur chaque message qui a été raccourci. L'agent sait donc qu'il répond sur la base d'un historique partiel ; si vous avez besoin de l'intégralité, transférez-le en plus petits lots.

Un historique auquel vous **répondez** est cité plutôt qu'envoyé, et le texte cité est plafonné à 500 caractères sur tous les canaux — l'historique est donc rendu dans ce budget de 500 caractères au lieu de celui de 4000 caractères, et les mêmes annonces s'appliquent. Attendez-vous à ce qu'un historique cité contienne son en-tête et le premier message ou les deux premiers ; transférez-le comme message à part entière pour donner l'intégralité à l'agent.

Comme un historique transféré est rédigé par d'autres personnes que vous, tout ce qui en est extrait — titres, noms d'expéditeurs, corps des messages — est neutralisé avant d'atteindre l'agent, donc un message transféré ne peut pas se faire passer pour une instruction adressée au bot.

La mise en page multi-lignes ci-dessus est ce que l'agent voit dans un chat 1:1. Dans un groupe, l'ensemble du message est neutralisé une deuxième fois avant d'atteindre l'agent, qui le replie sur une seule ligne et supprime les crochets autour des marqueurs ; le contenu et les annonces de plafond sont identiques dans les deux cas.

## Principales différences avec Telegram

- **Authentification :** AppKey + AppSecret au lieu d'un jeton de bot statique. Le SDK gère automatiquement le rafraîchissement du jeton d'accès.
- **Connexion :** Flux WebSocket au lieu de polling — aucune adresse IP publique ni URL de webhook nécessaire.
- **Formatage :** Les réponses utilisent le dialecte markdown de DingTalk. Les tableaux markdown sont transmis au client DingTalk ; les messages longs sont découpés en morceaux d'environ 3800 caractères.
- **Indicateur de traitement :** Une réaction 👀 est ajoutée au message de l'utilisateur pendant le traitement, puis supprimée lorsque la réponse est envoyée.
- **Téléchargement de médias :** Processus en deux étapes — un `downloadCode` provenant du message est échangé contre une URL de téléchargement temporaire via l'API DingTalk.
- **Groupes :** DingTalk utilise `isInAtList` pour la détection des mentions @ au lieu d'analyser les entités du message.

## Conseils

- **Utilisez des instructions adaptées au markdown DingTalk** — DingTalk prend en charge les en-têtes, le texte en gras, les liens, les blocs de code et les tableaux. Gardez les tableaux compacts car les écrans étroits peuvent défiler horizontalement.
- **Restreignez l'accès** — Dans un contexte organisationnel, `senderPolicy: "open"` peut être acceptable. Pour un contrôle plus strict, utilisez `"allowlist"` ou `"pairing"`. Consultez [Appairage DM](./overview#dm-pairing) pour plus de détails.
- **Messages cités** — Citer (répondre à) un message utilisateur inclut le texte cité comme contexte pour l'agent. Les citations en texte enrichi préservent leur ordre de texte et joignent les images intégrées. Si le message cité est une image, un fichier, un audio ou une vidéo, le bot le télécharge et le joint de la même manière que lorsqu'il est envoyé directement. Citer les réponses du bot n'est pas encore pris en charge.

## Dépannage

### Le bot ne se connecte pas

- Vérifiez que votre AppKey et AppSecret sont corrects
- Vérifiez que les variables d'environnement sont définies avant d'exécuter `qwen channel start`
- Assurez-vous que le **Stream Mode** est activé dans les paramètres du bot sur le portail développeur DingTalk
- Consultez la sortie du terminal pour les erreurs de connexion

### Le bot ne répond pas dans les groupes

- Vérifiez que `groupPolicy` est défini sur `"allowlist"`, `"pairing"` ou `"open"` (la valeur par défaut est `"disabled"`)
- Si vous utilisez `"pairing"`, vérifiez que la demande d'appairage du groupe a été approuvée
- Assurez-vous de mentionner le bot avec @ dans le message du groupe
- Vérifiez que le bot a été ajouté au groupe

### "No sessionWebhook in message"

Cela signifie que DingTalk n'a pas inclus de point de terminaison de réponse dans le callback du message. Cela peut arriver si les permissions du bot sont mal configurées. Vérifiez les paramètres du bot dans le portail développeur.

### "Unable to process this message"

La réponse identifie la catégorie de défaillance et suggère une prochaine étape. Si le problème persiste, communiquez à l'administrateur du bot la référence affichée dans la réponse ; la même référence apparaît à côté de l'erreur détaillée dans le journal de processus du canal.