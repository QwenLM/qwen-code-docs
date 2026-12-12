# WeChat (Weixin)

Ce guide explique comment configurer un canal Qwen Code sur WeChat via l'API officielle iLink Bot.

## Prérequis

- Un compte WeChat capable de scanner des codes QR (application mobile)
- Un accès à la plateforme iLink Bot (API bot officielle de WeChat)
- Le plugin WeChat ClawBot activé sur ce compte. La connexion ci-dessous autorise
  le bot ; le plugin est ce qui vous donne une conversation pour lui parler. Voir
  [Où envoyer les messages](#où-envoyer-les-messages) — c'est l'étape que la
  plupart des premières configurations oublient.

## Configuration via le Web Shell

L'interface navigateur gère tout le flux, y compris la connexion par QR — pas de terminal ni
fichier de paramètres édité à la main.

1. Ouvrez **Channel settings** et choisissez **WeChat** parmi les plateformes disponibles.
2. Dans la section credentials de l'éditeur, le panneau de compte WeChat indique si
   vous êtes connecté. Cliquez sur **Log in with QR code**.
3. Scannez le code QR affiché avec WeChat et confirmez sur votre téléphone. Le panneau
   passe de « Scan the QR code » à « Scanned » puis « WeChat connected », et le
   démon stocke l'identifiant pour vous.
4. Renseignez le nom du canal, le workspace et la politique d'accès, puis **Save**. Laissez
   la allowlist vide et approuvez les expéditeurs sous **Pending requests** à la place —
   voir [Qui est autorisé à lui parler](#qui-est-autorisé-à-lui-parler).
5. Démarrez le canal depuis sa carte.
6. Envoyez un message dans la conversation 微信ClawBot —
   [Où envoyer les messages](#où-envoyer-les-messages).

Le panneau propose aussi **Log in again** et **Log out**. Si le QR expire, cliquez sur
**Refresh QR code**. Quand l'encodeur ne peut pas générer de QR, le panneau affiche
l'URL de connexion sous forme de lien à la place.

Deux choses à savoir :

- Le compte est **partagé par tous les canaux WeChat de ce démon**. Se reconnecter
  le remplace. Les canaux déjà en cours d'exécution conservent le compte précédent
  jusqu'à ce que vous les redémarriez.
- Sauvegarder un canal ne nécessite pas d'être connecté. Vous pouvez le pré-configurer,
  mais le démarrer nécessite un compte connecté.

Si le panneau indique que le démon ne supporte pas la connexion WeChat, mettez à jour le démon ou
utilisez la procédure terminal ci-dessous.

## Configuration depuis le terminal

#### 1. Connexion via code QR

WeChat utilise une authentification par code QR au lieu d'un token statique. Exécutez la commande de connexion :

```bash
qwen channel configure-weixin
```

Cela affichera une URL de code QR. Scannez-la avec votre application mobile WeChat pour vous authentifier. Vos identifiants sont sauvegardés dans `~/.qwen/channels/weixin/account.json`.

### 2. Configurer le canal

Ajoutez le canal dans `~/.qwen/settings.json` :

```json
{
  "channels": {
    "my-weixin": {
      "type": "weixin",
      "privatePolicy": "pairing",
      "allowedUsers": [],
      "sessionScope": "user",
      "cwd": "/path/to/your/project",
      "model": "qwen3.5-plus",
      "instructions": "Vous êtes un assistant de codage concis qui répond via WeChat. Limitez vos réponses à 500 caractères. Utilisez uniquement du texte brut."
    }
  }
}
```

Remarque : les canaux WeChat n'utilisent pas de champ `token` — les identifiants proviennent de l'étape de connexion par QR.

### 3. Démarrer le canal

```bash
# Démarrer uniquement le canal WeChat
qwen channel start my-weixin

# Ou démarrer tous les canaux configurés ensemble
qwen channel start
```

Envoyez-lui ensuite un message — voir la section suivante pour savoir dans quelle conversation envoyer.

## Où envoyer les messages

**Utilisez la conversation « 微信ClawBot », pas un message direct à un compte WeChat.**

Scanner le code QR autorise un bot pour votre compte ; cela ne transforme pas ce compte en bot. Une fois le plugin actif, une conversation séparée nommée **微信ClawBot** apparaît dans la liste des discussions du compte qui a scanné le code. Ouvrez cette conversation et envoyez-y votre message. Vous devriez voir un indicateur de saisie (« ... ») pendant que l'agent traite, suivi de la réponse.

Deux conséquences bonnes à savoir avant de tester :

- **Un message direct au compte qui a scanné n'atteint jamais le canal.** Il arrive dans WeChat sur votre téléphone comme une discussion ordinaire, et le canal ne voit rien du tout — pas d'erreur, pas de ligne de log, pas de demande de pairing. Chaque diagnostic semble normal alors que rien ne se passe.
- **Le bot est lié au compte qui a scanné.** Une autre personne ne peut pas l'atteindre en envoyant un message à ce compte, et le bot ne peut pas démarrer une conversation de lui-même : c'est toujours vous qui envoyez le premier message.

Si la conversation 微信ClawBot est absente, le plugin n'est pas encore actif. D'après la [documentation ClawBot](https://developers.weixin.qq.com/doc/aispeech/knowledge/openapi/Clawbotrelated.html) de WeChat, le plugin est géré dans les paramètres WeChat du compte qui a scanné le code, et nécessite une version récente de WeChat avec OpenClaw installé sur l'appareil. Consultez cette page pour la version requise et les étapes de liaison plutôt qu'un numéro de version cité ici.

## Qui est autorisé à lui parler

Avec la `privatePolicy` par défaut `"pairing"`, le premier message d'un expéditeur non reconnu n'**est pas transmis à l'agent** : le canal enregistre une demande de pairing, répond avec un code de pairing de 8 caractères, et supprime le message lui-même. Une réponse arrive donc — mais pas une réponse à ce que vous avez demandé. Approuvez la demande, puis **envoyez un nouveau message** ; approuver ne rejoue pas celui qui a été supprimé.

Dans la conversation 微信ClawBot, vous êtes le seul expéditeur, donc la demande que vous approuvez est celle créée par votre propre premier message. Voir [DM Pairing](./overview#dm-pairing) pour le flux complet, y compris l'approbation par code depuis le terminal.

`allowedUsers` pré-approuve les expéditeurs pour qu'ils sautent le pairing. Cela correspond à l'**ID utilisateur de la plateforme**, qui ressemble à `oAbCd… @im.wechat` — pas un nom ou pseudo WeChat. Une entrée qui ne correspond pas est ignorée silencieusement, donc un pseudo saisi ici semble configuré mais ne prend jamais effet.

Le chemin le plus simple est de **laisser `allowedUsers` vide** et d'approuver les gens sous **Pending requests** dans l'éditeur de canal. Une approbation est persistée, elle survit aux redémarrages. Si vous voulez pré-remplir le champ, lisez l'ID réel depuis une demande de pairing plutôt que de le deviner.

## Images et fichiers

Vous pouvez envoyer des photos et des documents au bot, pas seulement du texte.

**Photos :** Envoyez une image (capture d'écran, photo, etc.) et l'agent l'analysera grâce à ses capacités de vision. Cela nécessite un modèle multimodal — ajoutez `"model": "qwen3.5-plus"` (ou un autre modèle compatible vision) à la configuration de votre canal. Un indicateur de saisie s'affiche pendant le téléchargement et le traitement de l'image.

**Fichiers :** Envoyez un PDF, un fichier de code ou tout autre document. Le bot télécharge et déchiffre le fichier depuis le CDN de WeChat, le sauvegarde localement, et l'agent le lit avec ses outils de fichiers. Cela fonctionne avec n'importe quel modèle.

## Options de configuration

Les canaux WeChat prennent en charge toutes les options standard des canaux (voir [Vue d'ensemble des canaux](./overview#options)), auxquelles s'ajoutent :

| Option    | Description                                                                               |
| --------- | ----------------------------------------------------------------------------------------- |
| `baseUrl` | Remplacer l'URL de base de l'API iLink Bot (par défaut : `https://ilinkai.weixin.qq.com`) |

## Différences clés avec Telegram

- **Authentification :** Connexion par code QR au lieu d'un token bot statique. Les sessions peuvent expirer — le canal se mettra en pause et enregistrera un message si cela se produit.
- **Formatage :** WeChat ne prend en charge que le texte brut. Le Markdown dans les réponses de l'agent est automatiquement supprimé.
- **Indicateur de saisie :** WeChat affiche un indicateur natif "..." au lieu d'un message "Working...".
- **Groupes :** Le bot iLink WeChat est réservé aux messages privés — les discussions de groupe ne sont pas prises en charge.
- **Chiffrement des médias :** Les images et fichiers sont chiffrés sur le CDN de WeChat avec AES-128-ECB. Le canal gère le déchiffrement de manière transparente.

## Astuces

- **Utilisez des instructions en texte brut** — Étant donné que WeChat supprime tout Markdown, ajoutez des instructions comme "Utilisez uniquement du texte brut" pour éviter que l'agent produise des réponses formatées qui semblent brouillonnes.
- **Gardez les réponses courtes** — Les bulles de messages WeChat fonctionnent mieux avec un texte concis. Ajouter une limite de caractères à vos instructions aide (par exemple, "Limitez vos réponses à 500 caractères").
- **Expiration de session** — Si vous voyez "Session expired (errcode -14)" dans les logs, votre session WeChat a expiré. Arrêtez le canal et exécutez à nouveau `qwen channel configure-weixin` pour vous reconnecter.
- **Restreindre l'accès** — Utilisez `privatePolicy: "pairing"` ou `"allowlist"` pour contrôler qui peut parler au bot. Voir [Pairing DM](./overview#dm-pairing) pour plus de détails.

## Dépannage

### "Compte WeChat non configuré"

Exécutez d'abord `qwen channel configure-weixin` pour vous connecter via code QR.

### "Session expirée (errcode -14)"

Votre session de connexion WeChat a expiré. Arrêtez le canal et exécutez à nouveau `qwen channel configure-weixin`.

### Le bot ne répond pas

Traitez-les dans l'ordre — les deux premières ne produisent aucune erreur nulle part, donc vérifier les logs seuls ne les trouvera pas :

1. **Dans quelle conversation avez-vous envoyé ?** Ce doit être 微信ClawBot, pas un message direct à un compte WeChat. Voir [Où envoyer les messages](#où-envoyer-les-messages).
2. **Avez-vous approuvé une demande de pairing puis envoyé un nouveau message ?** Le message qui a déclenché la demande est supprimé, et approuver ne le ramène pas.
3. Vérifiez que le canal est en cours d'exécution (`qwen channel status`, ou `qwen channel start my-weixin`).
4. Vérifiez la sortie du terminal pour des erreurs. `[weixin] Poll error` pointe vers la connexion amont ; `Session expired (errcode -14)` signifie que vous devez vous reconnecter.
5. Si vous avez pré-rempli `allowedUsers`, confirmez que l'entrée est un ID utilisateur de plateforme (`oAbCd… @im.wechat`) et pas un pseudo WeChat. Une entrée qui ne correspond pas est ignorée sans aucun avertissement.

**Distinguer « rien n'est arrivé » de « arrivé et refusé ».** Le canal journalise les décisions entrantes dans `<channel>-<hash>-channel-events.jsonl` sous son répertoire d'état (`~/.qwen/channels/<workspace-scope>/`). Si ce fichier n'existe pas, aucun message n'a atteint le canal — la cause est en amont, presque toujours la conversation dans laquelle vous avez envoyé. S'il existe et contient `"outcome":"skipped"` avec `"reason":"sender_pairing_required"`, le message est arrivé et attend une approbation, et le champ `actor` de l'enregistrement est l'ID utilisateur de plateforme exact à approuver ou ajouter à la allowlist.

### Les images ne fonctionnent pas

- Assurez-vous que la configuration de votre canal contient un `model` prenant en charge la vision (ex. `qwen3.5-plus`)
- Vérifiez le terminal pour des erreurs de téléchargement CDN — celles-ci peuvent indiquer un problème réseau