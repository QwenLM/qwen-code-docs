# Envoi de webhooks génériques

Envoyez les résultats de tâches et les notifications explicites à un récepteur que vous contrôlez. Chaque
canal nommé `generic-webhook` envoie un message JSON fixe à une URL. Utilisez cette option lorsque votre
service peut implémenter le contrat de réception ; utilisez les adaptateurs de plateforme pour les webhooks
de groupe DingTalk, Feishu ou WeCom.

## Configurer un canal

Ajoutez une instance nommée au `settings.json` de votre workspace :

```json
{
  "channels": {
    "build-reports": {
      "type": "generic-webhook",
      "webhookUrl": "$REPORT_WEBHOOK_URL",
      "bearerToken": "$REPORT_WEBHOOK_TOKEN"
    }
  }
}
```

Définissez ces variables d'environnement dans l'environnement qui démarre Qwen Code.
`bearerToken` est optionnel : omettez-le lorsque le récepteur ne nécessite pas d'authentification Bearer.
Les deux champs sont des secrets ; les lectures de configuration masquent leurs valeurs.
Gardez les identifiants hors des prompts de tâches et des cibles de livraison.

Démarrez le démon dans le workspace :

```bash
qwen serve --channel build-reports
```

Le démarrage rend le canal localement prêt. Il ne contacte pas le récepteur ni
ne vérifie les identifiants. L'arrêt annule les requêtes en cours. Redémarrez ou rechargez le
canal pour appliquer les modifications de configuration.

## Utiliser Web Shell

Dans Canaux, sélectionnez le workspace souhaité et choisissez **Generic Webhook**. Donnez
un nom à l'instance, saisissez l'URL du webhook et, optionnellement, un jeton Bearer.
Pour un récepteur local ou privé intentionnel, développez **Advanced settings** et
activez **Allow local and private endpoints**. Enregistrez et démarrez le canal.

L'URL et le jeton utilisent les contrôles de secrets existants, y compris les références
d'environnement et le remplacement ou l'effacement explicite du jeton optionnel. Les paramètres
de réception, de pairing et de session d'agent ne s'appliquent pas à cette intégration.

Lors de la création d'une tâche planifiée, utilisez une session de tâche persistante et sélectionnez le
canal nommé comme destination de livraison. Web Shell remplit automatiquement le point de
terminaison configuré ; aucun contact observé ni ID de chat saisi manuellement n'est nécessaire. Les
restrictions existantes de déclenchement manuel et par session d'exécution s'appliquent toujours.
Les cartes de tâches affichent le nom du canal et l'ID de destination ; l'éditeur décrit les
cibles Generic comme des points de terminaison et conserve la terminologie de groupe IM pour les
adaptateurs de plateforme.

Ces contrôles sont partagés avec les hôtes utilisant `WebShellWithProviders` lorsque l'hôte
active les canaux et les tâches planifiées et fournit un workspace de démon. Les builds
ne contenant que le support backend n'affichent pas Generic Webhook dans les canaux ;
utilisez les étapes `settings.json` et `qwen serve --channel` ci-dessus jusqu'à la mise à niveau.

## Contrat de réception

Qwen Code envoie une requête HTTP `POST` avec `Content-Type: application/json` :

```json
{
  "version": 1,
  "text": "# Build report\n\nAll checks passed."
}
```

Si configuré, la requête inclut également `Authorization: Bearer <token>`.
L'adaptateur préserve le texte qu'il reçoit, y compris le Markdown. Votre récepteur choisit comment le rendre,
le stocker ou le transmettre. Les récepteurs version 1 doivent exiger `version: 1`, accepter un
`text` de type chaîne et tolérer les champs inconnus pour de futurs ajouts compatibles.

Renvoyez **n'importe quel statut 2xx**, y compris un `204` vide, pour accuser réception.
Le corps de la réponse est ignoré. L'acceptation ne signifie pas qu'une notification
en aval a été lue ou livrée. Les redirections ne sont pas suivies.

Il n'y a pas de modèles de payload personnalisés, d'en-têtes arbitraires, de pièces jointes, de métadonnées
d'événement, de signatures HMAC ni de tentatives automatiques. Des soumissions manuelles répétées peuvent
produire des messages dupliqués ; aucune garantie exactly-once ou d'idempotence n'est faite.

## Destination et livraison de tâches

Utilisez l'API Notify du workspace existant avec ce corps :

```json
{
  "text": "# Build report\n\nAll checks passed.",
  "delivery": {
    "kind": "channel",
    "target": {
      "channelName": "build-reports",
      "type": "chat",
      "id": "default"
    }
  }
}
```

`chat/default` est la destination logique du point de terminaison configuré, pas un chat sur
une plateforme IM. Les autres ID, cibles utilisateur et fils sont rejetés. Une instance de canal
représente un point de terminaison ; créez une autre instance pour un autre récepteur.

Les tâches planifiées persistantes peuvent stocker la même cible. La livraison utilise le comportement
existant de résultat final réussi en best-effort. Les restrictions existantes par session d'exécution et
de déclenchement manuel s'appliquent toujours. Cette intégration n'ajoute pas de tâches webhook entrantes,
d'événements d'échec/annulation ni de conversations d'agent.

## Accès réseau

Par défaut, l'URL doit utiliser **HTTPS** et se résoudre uniquement en adresses publiques.
Les identifiants dans les user-info, fragments et redirections d'URL ne sont pas pris en charge.

Les URL utilisent l'analyse d'URL standard, y compris la casse du nom d'hôte, le port par défaut et
la normalisation des domaines internationalisés. La validation et la livraison utilisent le même
analyseur ; le nom d'hôte analysé est résolu et vérifié avant la connexion.

Pour atteindre votre propre récepteur local ou réseau privé, définissez explicitement l'option
`allowPrivateNetwork` par canal :

```json
{
  "channels": {
    "local-reports": {
      "type": "generic-webhook",
      "webhookUrl": "http://127.0.0.1:8787/reports",
      "allowPrivateNetwork": true
    }
  }
}
```

Cela autorise les destinations loopback, IPv4 RFC 1918 et IPv6 unique-local sur
HTTP ou HTTPS. Le HTTP public reste rejeté. Les adresses link-local, multicast, réservées
et les adresses de cloud-metadata connues restent bloquées. Les noms d'hôte sont vérifiés à
chaque envoi ; toutes les adresses retournées doivent satisfaire la politique. L'adresse
vérifiée est épinglée à la connexion, y compris lors de l'utilisation d'un proxy, tandis que HTTPS conserve
le nom d'hôte original pour la vérification du certificat.

Le transport respecte le proxy de workspace résolu et le comportement `NO_PROXY` existant.
Un point de terminaison qui se résout uniquement à l'intérieur du réseau d'un proxy distant n'est pas pris en charge :
Qwen Code doit pouvoir le résoudre et le valider localement.

## Limites et échecs

Chaque tentative effectue au maximum une requête avec un délai de 15 secondes, incluant
la résolution DNS. L'adaptateur limite le corps JSON sérialisé à **640 KiB**. La
limite de texte de **100 000 unités UTF-16** de la couche de livraison partagée s'applique en premier et peut
raccourcir les entrées plus longues avant qu'elles n'atteignent l'adaptateur. L'adaptateur rejette les corps
dépassant sa limite d'octets et ne tronque ni ne divise davantage le texte.

Les réponses HTTP 408, 425, 429 et 5xx sont signalées comme des échecs de livraison transitoires ;
les autres réponses non-2xx sont des échecs permanents. Aucune classification n'ajoute
de tentatives automatiques. Les délais d'attente et les annulations peuvent laisser l'acceptation distante
inconnue. Les diagnostics omettent l'URL du récepteur, le jeton, le corps et le texte de réponse brute.

## Récepteur local minimal

Enregistrez ceci sous `receiver.mjs` et exécutez `node receiver.mjs`. Il écoute uniquement sur
le loopback et démontre le contrat local non authentifié ci-dessus :

```js
import { createServer } from 'node:http';

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/reports') {
    response.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 640 * 1024) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (message.version !== 1 || typeof message.text !== 'string') {
      response.writeHead(400).end();
      return;
    }
    console.log(message.text);
    response.writeHead(204).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(8787, '127.0.0.1');
```

Pour cet exemple IPv4 uniquement, gardez `127.0.0.1` dans l'URL du webhook : `localhost`
peut d'abord se résoudre en IPv6 `::1`, sur lequel ce récepteur n'écoute pas.

Pour un récepteur hébergé, utilisez HTTPS et validez le jeton Bearer optionnel avant
de traiter le corps. Renvoyez 2xx uniquement après que votre application a accepté le
message.
