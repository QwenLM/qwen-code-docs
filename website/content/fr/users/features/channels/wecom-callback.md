# Callback d'application auto-créée WeCom

Utilisez `wecom-callback` pour discuter avec Qwen Code via une application auto-créée WeCom
(企业微信自建应用). Il reçoit les callbacks HTTP chiffrés et envoie des réponses textuelles
via l'API d'application. Pour les robots intelligents avec un Bot ID et un Secret,
utilisez le [canal WeCom WebSocket](./wecom) séparé.

## Prérequis

- Un administrateur WeCom et une application auto-créée avec les autorisations pour recevoir
  des messages et envoyer des messages d'application.
- L'identifiant Corp de l'entreprise, l'Agent ID et le Secret de l'application, ainsi que le Token
  de callback et l'EncodingAESKey configurés dans les paramètres de réception de messages
  de l'application.
- Une URL de callback HTTPS publique transférée vers l'écouteur local. Configurez les IPs
  sortantes de confiance de l'application et la plage de membres visibles selon les exigences
  de votre tenant. Maintenez l'horloge de l'hôte Qwen synchronisée.

Consultez la documentation officielle sur le [chiffrement des callbacks](https://developer.work.weixin.qq.com/document/path/90968)
et l'[API de messages d'application](https://developer.work.weixin.qq.com/document/path/90236)
pour les exigences de la plateforme.

## Configuration

Ajoutez un canal nommé à `~/.qwen/settings.json` :

```json
{
  "channels": {
    "my-wecom-app": {
      "type": "wecom-callback",
      "corpId": "$WECOM_CORP_ID",
      "agentId": "$WECOM_AGENT_ID",
      "corpSecret": "$WECOM_APP_SECRET",
      "token": "$WECOM_CALLBACK_TOKEN",
      "encodingAESKey": "$WECOM_ENCODING_AES_KEY",
      "webhookHost": "127.0.0.1",
      "webhookPort": 8645,
      "privatePolicy": "allowlist",
      "allowedUsers": ["zhangsan"],
      "sessionScope": "user",
      "groupPolicy": "disabled",
      "cwd": "/path/to/your/project"
    }
  }
}
```

Définissez les cinq variables d'environnement dans le processus qui démarre Qwen Code. L'Agent
ID est une **chaîne** d'entier positif, comme `"1000002"`. L'EncodingAESKey est la
clé de 43 caractères de la console WeCom. Le Token de callback est distinct du Secret de
l'application et du token d'accès API ; Qwen obtient les tokens d'accès API
automatiquement. Les trois champs secrets sont masqués dans la gestion des canaux.

L'écouteur utilise par défaut `127.0.0.1:8645`, avec le chemin fixe `/wecom/callback`.
Transférez votre URL publique vers ce chemin, en préservant sa chaîne de requête et son corps. Pour
les déploiements en conteneur, liez explicitement à une interface accessible. Utilisez des
noms de canal et des ports séparés pour plusieurs applications.

## Exécution et vérification de la plateforme

1. Exécutez `qwen channel start my-wecom-app`.
2. Dans les paramètres de réception de messages de l'application auto-créée, entrez l'URL
   HTTPS publique se terminant par `/wecom/callback`, le Token et l'EncodingAESKey. Enregistrez
   les paramètres ; Qwen déchiffre et renvoie le challenge de vérification.
3. Ajoutez un membre test à la plage visible de l'application et placez son User ID WeCom
   dans `allowedUsers`. Envoyez un message texte à l'application. Attendez-vous à une
   réponse textuelle de cette application.
4. Envoyez depuis un membre visible en dehors de `allowedUsers`. Attendez-vous à aucune tâche
   d'agent ni réponse. Qwen accuse tout de même réception du callback pour éviter les tentatives
   de la plateforme.
5. Demandez une longue réponse contenant du texte chinois et des emoji. Attendez-vous à des
   messages texte ordonnés, chacun dans la limite de 2048 octets de la plateforme.
6. Arrêtez le canal et confirmez que l'écouteur local se ferme.

Si la vérification de l'URL échoue, vérifiez le reverse proxy, le chemin de callback, l'horloge,
le Corp ID, le Token et l'EncodingAESKey. Si les callbacks arrivent mais que les réponses
échouent, vérifiez l'Agent ID, le Secret de l'application, la visibilité de l'application et les
IPs sortantes de confiance. Les secrets d'application et les clés de callback ne doivent jamais
être publiés dans les logs ou les issues.

## Comportements supportés et limites

- Messages privés texte et réponses texte. Les politiques d'accès partagées, le pairing,
  les commandes, les permissions et les sessions s'appliquent. Utilisez les User ID des membres
  pour les règles d'accès.
- Les messages proactifs peuvent cibler des utilisateurs individuels. Les groupes, fils de
  discussion, médias, événements d'application et réponses en streaming ne sont pas supportés.
- Les callbacks sont authentifiés, déchiffrés et accusés de réception avant la fin de l'exécution
  de l'agent. Les réponses utilisent l'API de messages d'application, plutôt que la réponse
  synchrone du callback. Les IDs de message admis sont supprimés en mémoire pendant au moins
  cinq minutes et jusqu'à l'expiration de leur fenêtre d'horodatage signée ; les requêtes en
  dehors de la fenêtre d'horodatage de signature de cinq minutes échouent. Les expéditeurs
  rejetés ne consomment pas de capacité du cache de retry.
- Le travail en cours n'est pas mis en file d'attente de manière durable. Redémarrer le processus
  après un accusé de réception peut perdre cette tâche, et le redémarrage vide le cache de retry.

## Tests sans tenant d'entreprise

Depuis `packages/channels/wecom`, exécutez :

```bash
npx vitest run src/wecom-callback-crypto.test.ts src/wecom-callback-adapter.test.ts src/callback-plugin.test.ts src/WeComAdapter.test.ts
```

Les tests utilisent un fixture de chiffrement SDK publié indépendant, de vraies requêtes HTTP en
loopback, les vérifications d'accès entrant partagées et des réponses mockées de l'API
d'application. Ils couvrent la vérification du handshake, les échecs d'authentification, les
retries, l'isolation des destinataires, le splitting Unicode et l'arrêt. Ils n'ont pas besoin
de credentials réels ni d'envoyer des messages à WeCom. Les étapes de vérification de la
plateforme ci-dessus restent nécessaires pour valider l'URL publique, les permissions et la
configuration réseau d'un tenant réel.