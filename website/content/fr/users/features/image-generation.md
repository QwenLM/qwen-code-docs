# Génération d'images

Qwen Code inclut un outil intégré `image_gen` qui transforme un prompt textuel en
image PNG à l'aide d'un modèle d'image configuré. Demandez une image dans une
conversation — « dessine une affiche pour notre soirée de lancement » — et l'agent
appelle l'outil, enregistre le résultat dans le workspace et vous le montre. Dans
le Web Shell, les images générées apparaissent sous forme d'artifacts dans le
panneau Artifacts.

L'outil nécessite qu'un modèle d'image soit sélectionné ; il est également
indisponible dans les sessions `--bare` ou `--safe-mode` ainsi que lorsque
`tools.executionSandbox` est configuré.

## Configuration

### 1. Configurer une route compatible avec la génération d'images

La génération d'images utilise une route
[`modelProviders`](../configuration/model-providers.md) marquée avec
`supportsImageGeneration: true` (ou l'ancien `imageOnly: true`). La route doit
déclarer une `baseUrl` HTTPS explicite sans identifiants, ni query, ni fragment,
et un `envKey` non vide ; la clé d'API est lue depuis cette variable
d'environnement. Les endpoints image compatibles DashScope et MiniMax
(`api.minimax.io` / `api.minimaxi.com`) sont pris en charge.

L'outil ajoute lui-même le chemin de génération, donc indiquez la racine de l'API
comme `baseUrl` : pour DashScope, utilisez `https://dashscope.aliyuncs.com/api/v1`
— le endpoint chat `compatible-mode/v1` n'est **pas** une URL de base d'image et
échoue avec une HTTP 404. Pour MiniMax, utilisez `https://api.minimax.io/v1` (ou
`https://api.minimaxi.com/v1`).

Le chemin le plus simple dans le Web Shell est **Settings → Models → + Add Model →
Custom Provider**, avec **Model purpose** défini sur **Image generation** :
indiquez l'endpoint et la clé d'API, puis l'identifiant du modèle. Le champ
Model purpose n'existe que pour le preset Custom Provider ; le preset
Alibaba/DashScope ne le propose pas, et le preset MiniMax fournit directement
des routes d'image. Ajouter un modèle d'image ne modifie pas votre modèle de
conversation actuel.

### 2. Sélectionner le modèle d'image

L'un de ces chemins définit [`imageModel`](../configuration/settings.md#imagemodel) :

- La ligne **Image Model** dans Settings ouvre un sélecteur de routes compatibles
  avec la génération d'images (incluant une option **Disabled**).
- `/model --image <model-id>` dans le terminal.
- `imageModel` dans `settings.json`.

Le composer du Web Shell n'implémente pas `/model --image` ; utilisez le
sélecteur des Settings à la place.

Une route peut jouer les deux rôles : avec `supportsImageGeneration: true` et sans
`imageOnly`, elle reste sélectionnable comme modèle de conversation et comme
modèle d'image. `imageOnly: true` réserve la route à la génération d'images et la
masque des sélecteurs de modèles ordinaires. Consultez
[Image generation routes](../configuration/model-providers.md#routes-de-génération-dimages)
pour la forme complète de la configuration.

## Générer une image

Demandez en langage naturel ; l'agent rédige le prompt et appelle `image_gen`.
L'outil demande une permission par défaut, comme les autres outils d'exécution.

Vous pouvez demander un ratio d'aspect spécifique — l'outil accepte une taille
optionnelle au format `width*height`, par exemple `1536*864`. Le nombre total de
pixels doit être compris entre `512*512` et `2048*2048`.

Chaque image générée est :

- enregistrée dans `.qwen/generated-images/<session>/<uuid>.png` à l'intérieur du
  workspace ;
- enregistrée comme artifact du workspace (« Generated image »), visible dans le
  panneau Artifacts du Web Shell ;
- renvoyée au modèle de conversation lorsque celui-ci accepte l'entrée image,
  afin que l'agent puisse inspecter son propre résultat et itérer sur la demande.

## Dépannage

- **`image_gen` n'est pas proposé / l'agent ne peut pas générer d'images** —
  `imageModel` doit résoudre vers exactement une route compatible avec la
  génération d'images (une route `fastOnly` ou `voiceOnly` ne qualifie pas) avec
  un `envKey` non vide et une `baseUrl` HTTPS simple — sans identifiants, query,
  ni fragment. Un sélecteur vide ou non analysable, zéro ou plusieurs routes
  correspondantes, ou tout champ manquant ou invalide laisse l'outil non
  enregistré, sans message d'erreur. Une règle de refus portant sur l'ensemble
  des outils (y compris `tools.disabled`) supprime également l'outil avant
  l'enregistrement. Si le modèle était valide au démarrage de la session puis est
  invalidé ensuite, l'appel à l'outil échoue à la place avec « Image generation
  is not configured with a valid endpoint ».
- **« Image generation requires the … environment variable »** — le `envKey` de
  la route n'est pas défini dans l'environnement du démon (ni dans le bloc `env`
  de `settings.json`).
- **« Image generation failed with HTTP 404 »** — la `baseUrl` de la route n'est
  pas la racine d'API attendue par l'outil. Pour DashScope, utilisez
  `https://dashscope.aliyuncs.com/api/v1`, et non le endpoint chat
  `compatible-mode/v1`.
- **« Image generation returned an image URL that is not a safe public HTTPS
  URL »** — la requête de génération a réussi, mais l'URL de téléchargement
  renvoyée par l'endpoint est refusée : elle doit être en HTTPS, ne pas contenir
  d'identifiants et résoudre vers une adresse publique (localhost et les hôtes de
  réseau privé sont refusés). Cette vérification est inconditionnelle ; les
  passerelles auto-hébergées ou internes à un VPC doivent renvoyer une URL d'image
  HTTPS publique.
- **Le modèle est absent du sélecteur** — la route nécessite
  `supportsImageGeneration: true` (ou `imageOnly: true`) ; la prise en charge de
  l'entrée image (`capabilities.vision`) seule ne qualifie pas une route. Le
  sélecteur liste également uniquement les routes dans un scope de settings
  accessible en écriture (utilisateur, ou workspace lorsqu'il est fiable) dont la
  combinaison auth-type/id/base-URL est unique, donc une route de scope System ou
  dupliquée est absente même si elle est compatible avec la génération d'images.
  Dans le terminal, `/model --image <model-id>` résout une route unique depuis le
  registre (y compris celles de scope System) ; un id dupliqué y est également
  refusé — exécutez `/model --image` sans argument et choisissez l'endpoint exact.

## Voir aussi

- [Model Providers — Image generation routes](../configuration/model-providers.md#routes-de-génération-dimages)
- [Settings reference — imageModel](../configuration/settings.md#imagemodel)
- [Commands — /model](./commands.md)
