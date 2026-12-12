# Qwen Live (Voix en temps réel)

Qwen Live est une conversation vocale en temps réel expérimentale dans le Web Shell. Vous parlez, et un modèle Realtime (parole à parole) tel que `qwen3.5-omni-plus-realtime` répond à voix haute — pas de push-to-talk, pas de saisie. Lorsqu'une requête nécessite des outils ou un travail plus approfondi, le modèle Realtime transmet la tâche à l'agent Qwen Code, et la progression de l'agent est diffusée en continu dans l'appel toujours actif. Vous pouvez continuer à parler pour orienter ou interrompre le travail.

Qwen Live n'est pas de la dictée : le modèle Realtime possède la conversation et décide quand l'exécution backend est utile. Pour la saisie de prompt par reconnaissance vocale, voir [Voice Input](./voice-input.md).

## Prérequis

- Un démon avec le Web Shell activé (`qwen serve` sans `--no-web`) et la surface HTTP ACP activée (activée par défaut ; `QWEN_SERVE_ACP_HTTP=0` ou le profil `hosted-harness` la désactive).
- Ouvrez le Web Shell via `https` ou `localhost` — l'onglet du navigateur fait office de microphone et de haut-parleur, et les navigateurs n'accordent l'accès au microphone que dans un [contexte sécurisé](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts). Pour un accès LAN ou distant, configurez [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- Une clé API DashScope Realtime, ou une [route de modèle `realtimeOnly`](../configuration/model-providers.md#routes-live-voice) configurée dont la `envKey` fournit la clé.
- Un workspace principal fiable.

Le point d'accès du navigateur fonctionne sur toutes les plateformes. L'application native macOS [Qwen Live Host](#native-macos-host-optional) est une option supplémentaire.

## Configuration

Ouvrez la section **Live** dans la barre latérale du Web Shell. Sa page de paramètres affiche la carte **Qwen Live** (marquée Expérimental) :

1. Activez **Enable Qwen Live**.
2. **Realtime endpoint** — l'URL de base compatible OpenAI de la région de votre clé ou du domaine dédié, par exemple `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. Si ce champ est vide, Live utilise Pékin (`https://dashscope.aliyuncs.com/compatible-mode/v1`) ; une clé d'une autre région est rejetée avec `401`. Lorsqu'une route `realtimeOnly` est sélectionnée comme modèle Realtime, ce champ suit le `baseUrl` de la route à la place.
3. **DashScope Realtime API key** — collez une clé, ou ignorez ce champ en sélectionnant une route `realtimeOnly` configurée comme **Realtime model** à l'étape 4 ; la route fournit alors à la fois le point d'accès (dérivé de son `baseUrl`) et la clé (lue depuis sa `envKey`), et cette ligne indique que la clé provient du modèle sélectionné. Une clé collée ici est enregistrée en texte clair dans votre fichier de paramètres utilisateur. Pour éviter de la conserver dans les paramètres, exportez la variable dans l'environnement du démon et sélectionnez une route `realtimeOnly` dont la `envKey` la nomme comme modèle Realtime : la route lit d'abord l'environnement du démon, puis utilise le fallback sur le bloc `env` en texte clair de `settings.json`, donc une clé laissée dans ce bloc est toujours stockée dans les paramètres.
4. **Realtime model** — choisissez l'une de vos routes `realtimeOnly` configurées, ou sélectionnez **Other model id…** pour saisir n'importe quel identifiant de modèle Realtime. La valeur par défaut est `qwen3.5-omni-plus-realtime`.
5. **Voice** — le nom de la voix de sortie du modèle sélectionné (par défaut `Tina`). Elle est vérifiée auprès du fournisseur lorsque Live est actif.
6. **Save**. Les modifications de modèle et de voix s'appliquent au prochain appel.

La configuration basée sur les routes est déclarée uniquement dans les paramètres au niveau utilisateur ou système — le `.qwen/settings.json` d'un projet ne peut pas ajouter ou rediriger une route Live. Voir [Live Voice routes](../configuration/model-providers.md#routes-live-voice) pour la forme de `modelProviders` et les clés `experimental.liveVoice.*`.

## Démarrer un appel

Cliquez sur le bouton Live dans la barre d'outils du composer et choisissez **Talk in this browser**, puis autorisez l'accès au microphone. Le panneau d'appel affiche :

- l'état de la connexion — _Listening_, _Thinking_, _Speaking_ ;
- un indicateur de niveau du microphone, et des contrôles de sourdine pour le microphone et le haut-parleur ;
- un bouton **Captions** pour le texte de la conversation.

Un casque donne le meilleur résultat : il empêche la réponse d'entrer dans le microphone.

### Partager votre écran

Utilisez **Share screen** dans le panneau d'appel pour diffuser un écran ou une fenêtre au modèle, puis posez des questions sur ce qu'il affiche. Qwen peut également demander à voir votre écran pendant un appel (« Qwen asked to see your screen ») — partagez-en un pour lui permettre de regarder. Gardez la page et l'appel ouverts pendant le partage d'écran.

### Transmission de tâche

Les questions autonomes sont répondues directement par le modèle Realtime. Lorsque vous demandez quelque chose qui nécessite une exécution — lire des fichiers, exécuter des commandes, modifier du code — Live transmet la tâche à l'agent comme un tour normal dans une session live persistante, avec la surface d'outils et les invites de permission habituelles. Répondez aux demandes de permission dans le Web Shell comme d'habitude ; la conversation vocale reste active pendant que l'agent travaille, et une nouvelle parole oriente ou interrompt le même tour.

### Un seul microphone à la fois

Un seul point d'accès peut détenir un appel Live. Si un autre onglet du Web Shell est déjà connecté, le panneau propose **Take over in this tab**. Un Host natif supplante toujours un onglet de navigateur, et un onglet de navigateur ne peut jamais déplacer un Host natif.

## Host natif macOS (optionnel) [#native-macos-host-optional]

Par défaut, Live s'exécute entièrement dans le navigateur. Sur macOS, vous pouvez opter pour l'application native **Qwen Live Host**, qui ajoute un raccourci global à l'échelle du système (par défaut `Command+E`) et la capture d'écran Appshot :

1. Démarrez le démon avec `QWEN_SERVE_LIVE_NATIVE_HOST=1`.
2. Activez Qwen Live dans la section Live ; la carte télécharge, vérifie et installe l'application Host signée.
3. Accordez les permissions macOS demandées : Microphone, Accessibilité et Enregistrement d'écran. Live reste indisponible jusqu'à ce que chaque permission soit prête.

Sans la variable d'environnement, une application Host déjà installée ne peut pas se connecter. Voir [Qwen Live (experimental)](../qwen-serve.md#qwen-live-expérimental) dans le guide du démon pour les détails de déploiement.

## Dépannage

- **`401` au démarrage** — la clé API appartient à une région différente du point d'accès ; définissez le point d'accès sur la région de votre clé ou sur un domaine dédié.
- **« Live Voice is turned off, or this workspace is not trusted »** — activez Qwen Live dans la section Live et utilisez un workspace principal fiable.
- **Microphone could not be opened** — vérifiez la permission du site et la permission du microphone du système d'exploitation pour votre navigateur ; utilisez `https` ou `localhost`.
- **Pas de bouton Live** — le démon doit servir le Web Shell (pas de `--no-web`) avec la surface HTTP ACP activée (`QWEN_SERVE_ACP_HTTP=0` et le profil `hosted-harness` la désactivent), et annoncer la prise en charge de Live ; les anciens démons peuvent ne pas avoir le point d'accès du navigateur.

## Voir aussi

- [Voice Input](./voice-input.md) — dictée par reconnaissance vocale.
- [Model Providers — Live Voice routes](../configuration/model-providers.md#routes-live-voice)
- [Daemon mode — Qwen Live](../qwen-serve.md#qwen-live-expérimental)
