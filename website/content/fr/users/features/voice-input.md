# Saisie vocale

Qwen Code peut transcrire votre voix en texte de prompt. Dans le Web Shell,
un bouton microphone dans le composer enregistre votre voix, la transcrit avec
un modèle ASR, et insère la transcription dans le composer pour que vous
puissiez la relire avant l'envoi. Le terminal interactif propose également la
dictée avec la touche `Space` (voir [Raccourcis clavier](../reference/keyboard-shortcuts.md)),
avec une différence : le mode tap du terminal soumet le prompt lorsque
l'enregistrement s'arrête (voir [Dicter un prompt](#dicter-un-prompt)).

La saisie vocale est de la dictée, pas une conversation : elle produit du texte
pour le prompt en cours. Pour une conversation orale en temps réel avec
l'agent, voir [Qwen Live](./qwen-live.md).

## Prérequis

- Un démon avec le Web Shell activé (`qwen serve` sans `--no-web`).
- Un modèle de transcription sélectionné dans [`voiceModel`](../configuration/settings.md#voicemodel).
  Identifiants de modèles ASR pris en charge, par transport :
  - `qwen3-asr-flash` (avec des snapshots datés optionnels) — transcription par
    lot via un endpoint Chat Completions compatible OpenAI tel que DashScope.
  - `qwen3-asr-flash-realtime`, la famille `fun-asr-*realtime`, et la
    famille `paraformer-realtime-*` (par exemple `fun-asr-realtime`,
    `paraformer-realtime-v2`) — transcription en streaming via un WebSocket
    de type DashScope dérivé du `baseUrl` de la route (`/api-ws/v1/realtime` ou
    `/api-ws/v1/inference`). L'endpoint doit servir ces chemins WebSocket ; une
    passerelle HTTP générique compatible OpenAI ne peut pas les servir. L'audio
    est capturé à 16 kHz, donc les modèles 8 kHz uniquement (tels que
    `fun-asr-flash-8k-realtime`) ne correspondent pas à la fréquence de
    capture.
- Dictée vocale activée avec `general.voice.enabled: true`.
- Un [contexte sécurisé](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) :
  ouvrez le Web Shell via `localhost` / `127.0.0.1` ou en HTTPS. Les navigateurs
  bloquent l'accès au microphone en HTTP simple sur une IP LAN — voir
  [HTTPS / TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- Permission du microphone pour le site dans votre navigateur (et pour le
  navigateur dans les paramètres de confidentialité de votre système
  d'exploitation).

Les prérequis ci-dessus (démon, contexte sécurisé, permission du navigateur)
s'appliquent au Web Shell. Le terminal interactif exécute la dictée
localement sans démon, mais nécessite tout de même un modèle vocal sélectionné
et `general.voice.enabled`.

## Configuration

### 1. Ajouter et sélectionner un modèle vocal

Si vous n'avez pas encore de route capable de gérer la voix, ajoutez-en une via
**Settings → Models → + Add Model → Custom Provider**, avec **Model purpose**
défini sur **Voice transcription** (le champ Model purpose n'existe que pour le
préréglage Custom Provider) : saisissez l'URL de base compatible OpenAI du
fournisseur et la clé API, puis l'identifiant du modèle ASR. Cela enregistre
une route vocale uniquement et conserve votre modèle de conversation actuel ;
cela ne sélectionne **pas** encore le modèle de transcription. La clé API
saisie ici est stockée en texte clair dans le bloc `env` des paramètres.

Sélectionnez ensuite le modèle de transcription par l'un de ces chemins :

- Tapez `/model --voice` dans le composer pour ouvrir le sélecteur de modèle
  vocal, ou `/model --voice <model-id>` pour en définir un directement.
- La ligne **Voice Model** dans Settings ouvre le même sélecteur.
- Définissez `voiceModel` dans `settings.json` (voir la
  [référence des paramètres](../configuration/settings.md#voicemodel)).

Pour DashScope, le `baseUrl` de la route vocale est la racine compatible
OpenAI `https://dashscope.aliyuncs.com/compatible-mode/v1` : le modèle par lot
appelle Chat Completions à cet endroit, et les modèles en streaming dérivent
leur WebSocket du même hôte. La racine de l'API de génération d'images
(`.../api/v1`, présentée dans le guide
[Génération d'images](./image-generation.md)) **n'est pas** une URL de base
vocale et casse les deux transports.

Le `baseUrl` de la route doit être en HTTPS. Les endpoints de boucle locale
(`http://localhost`, `http://127.0.0.1`, `http://[::1]`) sont autorisés, et un
endpoint HTTP géré fiable ou un endpoint de réseau privé peut être exempté en
listant son URL exacte et complète dans
`security.allowedInsecureVoiceBaseUrls` (honoré uniquement depuis la portée
user, system ou system-defaults ; voir la
[référence des paramètres](../configuration/settings.md)). Les adresses de
métadonnées, de liaison locale et de plage de transition, ainsi que les noms
d'hôte qui se résolvent en boucle locale, restent bloqués même s'ils sont
listés.

### 2. Activer la dictée

Définissez `general.voice.enabled` à `true` dans votre `settings.json` user ou
workspace :

```json
{
  "general": {
    "voice": {
      "enabled": true,
      "mode": "hold"
    }
  }
}
```

La commande [`/voice`](./commands.md) du terminal gère les mêmes paramètres
(`/voice hold`, `/voice tap`, `/voice off`, `/voice status`).

Une fois activée, le bouton microphone apparaît dans la barre d'outils du
composer. Dans un démon multi-workspace, chaque workspace fiable résout son
propre modèle vocal et ses propres paramètres ; les workspaces secondaires non
fiables ne proposent pas la saisie vocale.

## Dicter un prompt

- **Mode hold** (par défaut) : appuyez et maintenez le bouton microphone,
  parlez, puis relâchez pour arrêter.
- **Mode tap** (`general.voice.mode: "tap"`) : cliquez une fois pour démarrer
  l'enregistrement, cliquez à nouveau pour arrêter.

Pendant l'enregistrement, le bouton affiche une forme d'onde en direct et le
temps écoulé ; avec un modèle ASR en streaming, le texte de transcription
provisoire apparaît également à côté. Lorsque vous arrêtez, la transcription
finale est insérée dans le composer — modifiez-la si nécessaire, puis envoyez
comme d'habitude. Si rien n'a été reconnu, une notification « No speech
detected » propose un nouvel essai ; les erreurs de transport et de permission
sont affichées en ligne avec une action de relance.

Dans le terminal interactif, le mode hold insère également la transcription
sans l'envoyer. Le mode tap se comporte différemment : il arrête et **soumet**
le prompt — à la seconde pression sur `Space`, ou automatiquement après un
silence prolongé lorsque le backend audio prend en charge la détection de
silence (l'enregistreur natif et SoX le font ; le fallback `arecord` non, donc
en mode tap l'enregistrement continue jusqu'à ce que vous appuyiez à nouveau
sur `Space`) — ainsi l'exécution d'outils et les invites de permission peuvent
démarrer immédiatement.

## Ajuster la transcription

Tous les paramètres se trouvent sous `general.voice` (voir la
[référence des paramètres](../configuration/settings.md) pour les valeurs par
défaut) :

| Setting                          | Effect                                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `general.voice.mode`             | `"hold"` (maintenir pour parler) ou `"tap"` (appuyer pour démarrer, appuyer à nouveau pour arrêter).                                                                          |
| `general.voice.language`         | Langue parlée préférée, par ex. `"english"` ou `"chinese"`. Vide pour détection automatique.                                                                                  |
| `general.voice.keytermsFile`     | Chemin vers un fichier de termes clés (un terme par ligne, commentaires `#`) qui ajoute des termes domaine à la liste de biais de reconnaissance. Portée user/system uniquement ; le contenu est envoyé au fournisseur ASR. |
| `general.voice.refineTranscript` | Nettoyer la transcription avec le modèle rapide avant de l'insérer (activé par défaut). Terminal interactif uniquement ; le Web Shell insère la transcription ASR telle quelle. |

À chaque dictée `qwen3-asr-*`, un vocabulaire développeur intégré (des termes
tels que `Qwen`, `MCP`, `grep`, `TypeScript`) est envoyé au fournisseur ASR
pour biaiser la reconnaissance ; votre fichier de termes clés ajoute des
termes en plus. Le fichier utilise par défaut `.qwen/voice-keyterms.txt`
lorsqu'il est présent, n'est lu que dans les workspaces fiables, et
s'applique uniquement aux modèles ASR Qwen. Le paramètre `keytermsFile` est
honoré uniquement depuis les paramètres user/system (une valeur workspace est
ignorée), et le contenu du fichier est envoyé au fournisseur avec la liste
intégrée.

Dans le terminal interactif, le raffinage de transcription supprime les mots
de remplissage et corrige les erreurs de reconnaissance tout en préservant le
sens. Il revient à la transcription brute en cas d'échec et est ignoré
lorsqu'aucun modèle rapide n'est configuré. Le Web Shell ne raffine pas les
transcriptions.

## Dépannage

- **Pas de bouton microphone** — `general.voice.enabled` est désactivé, ou le
  démon n'annonce pas la fonctionnalité vocale (par exemple lorsque la surface
  HTTP ACP est désactivée avec `QWEN_SERVE_ACP_HTTP=0`).
- **« Microphone needs a secure context »** — ouvrez le Web Shell via
  `localhost`/`127.0.0.1` ou configurez [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- **« Microphone blocked »** — autorisez le microphone pour le site (icône
  caméra/verrou dans la barre d'adresse) et pour le navigateur dans les
  paramètres de confidentialité de votre OS.
- **« No voice model is configured for this workspace »** — sélectionnez un
  modèle avec `/model --voice` ou le sélecteur des Settings.
- **« must use an https baseUrl" / "must not use a private-network baseUrl »** —
  l'endpoint de la route vocale est en HTTP en clair ou sur un réseau privé.
  Utilisez HTTPS ou une adresse de boucle locale, ou ajoutez l'URL exacte et
  complète de l'endpoint dans
  `security.allowedInsecureVoiceBaseUrls` (portée user, system ou
  system-defaults uniquement). Les adresses de métadonnées, de liaison locale
  et de plage de transition, ainsi que les noms d'hôte qui se résolvent en
  boucle locale, restent bloqués même s'ils sont listés.
- **« Streaming voice transcription requires native audio capture »
  (terminal)** — les modèles ASR en streaming nécessitent l'enregistreur
  natif. Installez/reconstruisez `@qwen-code/audio-capture`, ou changez
  `voiceModel` pour `qwen3-asr-flash` pour la transcription par lot.
- **Déploiements distants** — le WebSocket vocal nécessite une entrée
  `--allow-origin` explicite dans certaines configurations de proxy ; voir
  [Mode démon](../qwen-serve.md).

## Voir aussi

- [Qwen Live](./qwen-live.md) — conversations vocales en temps réel.
- [Fournisseurs de modèles](../configuration/model-providers.md) — routes et
  identifiants des fournisseurs.
- [Référence des paramètres](../configuration/settings.md) — `voiceModel` et
  `general.voice.*`.
