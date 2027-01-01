# Suggestions de suivi

Qwen Code peut prédire ce que vous allez taper ensuite et l'afficher sous forme de texte indicatif dans la zone de saisie. Cette fonctionnalité utilise un appel LLM pour analyser le contexte de la conversation et générer une suggestion naturelle de l'étape suivante.

Cette fonctionnalité fonctionne de bout en bout dans le CLI et le Web Shell. La génération est automatique et côté serveur : après chaque tour terminé proprement (la raison d'arrêt `end_turn` du démon — un tour `cancelled`, `refusal`, `max_tokens` ou `max_turn_requests` n'en génère pas), le démon émet la suggestion sur le flux de session (activé par défaut ; définissez `ui.enableFollowupSuggestions` à `false` pour désactiver), et le composer du Web Shell connecte déjà le hook `useDaemonFollowupSuggestion`, donc les suggestions s'affichent et s'acceptent sans câblage supplémentaire de l'hôte.

## Fonctionnement

Une fois que Qwen Code a fini de répondre, une suggestion apparaît sous forme de texte indicatif atténué dans la zone de saisie après un court délai (~300 ms). Par exemple, après avoir corrigé un bug, vous pourriez voir :

```
> run the tests
```

La suggestion est générée en envoyant l'historique de la conversation au modèle, qui prédit ce que vous taperiez naturellement ensuite. Si la réponse contient un conseil explicite (par exemple, `Tip: type post comments to publish findings`), l'action suggérée est extraite automatiquement.

## Accepter les suggestions dans le CLI

| Touche       | Action                                                |
| ------------ | ----------------------------------------------------- |
| `Tab`        | Accepter la suggestion et la remplir dans la saisie   |
| `Enter`      | Accepter la suggestion et la remplir dans la saisie   |
| `Right Arrow` | Accepter la suggestion et la remplir dans la saisie   |
| Toute saisie | Ignorer l'indication inline unique et taper normalement (les chips multi-options restent visibles jusqu'à la soumission) |

`Enter` remplit la saisie sans la soumettre, donc accepter une commande slash suggérée (par exemple `/clear`) ne s'exécute jamais automatiquement — vous la soumettez vous-même avec un second `Enter`.

## Suggestions uniques dans le Web Shell

Sur bureau, appuyez sur `Tab` ou `Right Arrow`, ou cliquez sur le texte suggéré, pour remplir l'éditeur sans envoyer. Vous pouvez le modifier avant de le soumettre. Send et `Enter` soumettent uniquement votre brouillon, jamais la prédiction. Par exemple, si vous tapez `run` et voyez `run the tests`, appuyer sur `Enter` envoie `run`. Un brouillon vide ne peut pas envoyer une suggestion. Les tags et pièces jointes fonctionnent toujours sans texte saisi.

La complétion au clavier nécessite une indication visible, un curseur à la fin du brouillon et aucune sélection. Sur tactile, une fois que la frappe masque la suggestion, la flèche droite de la ligne d'édition déplace le curseur au lieu de compléter le brouillon.

Utilisez la barre d'outils de tâche au-dessus du composer pour ouvrir les détails de PR, les conflits locaux ou les sous-tâches échouées. Utilisez les touches fléchées gauche et droite pour vous déplacer entre les tâches et les raccourcis. Rejeter les suggestions de statut laisse vos tâches et votre suggestion inline disponibles. Les invites de PR apparaissent dans la barre compacte au-dessus du composer, tandis que les brouillons de sous-tâche restent sous la réponse et remplissent un brouillon modifiable. Tant que les actions de statut sont disponibles, la liste classée des suggestions du modèle reste masquée sans rejeter le groupe de suggestions en cache.

Appuyer sur `Escape` ferme d'abord un menu `@` ou slash ouvert. Lorsqu'aucun menu n'est ouvert, cela rejette le groupe actuel de suggestions du modèle (à la fois le fantôme inline et la liste d'options) sans modifier votre brouillon ni vos pièces jointes. Un groupe explicitement rejeté n'est pas restauré dans le même onglet.

## Chips de suivi cliquables

Dans le Web Shell, définissez `ui.followupSuggestionCount` à `2` ou `3` pour afficher une liste cliquable d'options de suivi directement sous la dernière réponse de l'assistant, à la place de l'indication inline unique, ordonnées par probabilité décroissante :

- Avec un brouillon vide ou correspondant, appuyez sur `Tab` ou `Right Arrow`, ou cliquez sur la complétion grise, pour remplir la première option dans l'éditeur. Si votre brouillon ne correspond plus à la première option, la première option retourne dans la liste afin qu'elle reste visible.
- Sélectionnez une suggestion pour mettre le texte complet dans le composer. Vous pouvez aussi la focaliser et appuyer sur `Enter` ou `Space`. Sur les appareils tactiles, sélectionner une suggestion ouvre le composer s'il est replié.
- Si vous avez déjà un brouillon, la suggestion commence sur une nouvelle ligne après celui-ci. Votre texte existant, vos tags et pièces jointes restent en place. Vérifiez le brouillon combiné avant de l'envoyer. Les suggestions laissent le mode shell et les brouillons commençant par `!` ou `/` inchangés.
- Les raccourcis PR dans la barre compacte du composer remplissent les instructions complètes, y compris l'URL de la PR. Dans les détails séparés de l'en-tête PR, sélectionner le libellé envoie toujours le prompt et le crayon ouvre un aperçu.
- La frappe ne masque pas la liste. Si vous revenez à la session ou rechargez la page dans le même onglet dans les 30 minutes suivant l'apparition de la liste, le Web Shell peut restaurer une liste en cache sans autre appel de modèle. Vous devez toujours utiliser le même serveur, les mêmes identifiants et le même workspace, et la liste doit toujours correspondre à la dernière réponse au premier plan terminée. Les listes utilisées ou rejetées explicitement ne réapparaissent pas. Seuls les invites que vous envoyez apparaissent dans l'historique des invites.
- Chaque chip fait de 2 à 80 caractères sans limite de nombre de mots ; les commandes slash (`/`) et shell (`!`) ne sont jamais émises sous forme de chips cliquables, afin qu'un seul clic ne puisse pas exécuter automatiquement une commande.
- `1` (la valeur par défaut) conserve la suggestion inline unique (ou le chip unique de remplissage sur tactile).
- La frappe ne masque pas la liste. Si vous revenez à la session ou rechargez la page dans le même onglet dans les 30 minutes suivant l'apparition de la liste, le Web Shell peut restaurer une liste en cache sans autre appel de modèle. Vous devez toujours utiliser le même serveur, les mêmes identifiants et le même workspace, et la liste doit toujours correspondre à la dernière réponse au premier plan terminée. Les listes utilisées ou rejetées ne réapparaissent pas. Seuls les prompts que vous envoyez apparaissent dans l'historique des prompts.
- Chaque chip fait de 2 à 80 caractères sans limite de nombre de mots ; les commandes slash (`/`) et shell (`!`) ne sont jamais émises sous forme de chips cliquables, afin qu'un seul clic ne puisse pas exécuter automatiquement une commande.
- `1` (la valeur par défaut) conserve la suggestion inline unique (ou le chip unique de remplissage sur tactile).

La valeur est limitée à `1`–`3` ; une valeur fractionnaire est arrondie vers le bas.

### Sur les appareils tactiles

Les téléphones et tablettes utilisent le composer textarea en texte brut avec des contrôles de suggestion spécifiques au tactile. La suggestion y apparaît sous forme d'un chip unique cliquable au-dessus de la saisie, affichant le texte suggéré lui-même avec une icône d'insertion ; la ligne d'édition ne porte pas de touche spécifique au suivi :

- Tapez sur le chip pour remplir la suggestion dans la saisie, puis modifiez-la ou envoyez-la vous-même — les mêmes sémantiques de remplissage sans soumission que Tab sur bureau.
- Tapez sur le bouton de rejet du chip pour ignorer la suggestion ; le rejet ne place jamais le focus dans la saisie et n'affiche pas le clavier.
- Send ne remplit ni n'envoie jamais une prédiction, même pour les commandes slash. Tapez sur le chip unique ou utilisez la touche → de la ligne d'édition pour remplir une suggestion, puis vérifiez le brouillon avant de l'envoyer. Une commande entièrement tapée fonctionne toujours comme d'habitude.
- Le chip se masque dès que vous commencez à taper.
- La saisie conserve son placeholder ordinaire pendant que le chip est affiché, donc le texte de suggestion n'apparaît qu'une seule fois ; le bureau l'affiche toujours comme placeholder et ghost text. Dans l'éditeur étendu plein écran, la suggestion apparaît comme placeholder de cette textarea pendant que votre brouillon est vide.
- Dans la disposition tactile avancée, la ligne d'édition propose également des touches de curseur : haut/bas déplacent entre les lignes que vous voyez à l'écran (y compris les lignes avec retour à la ligne automatique), conservent votre colonne sur les lignes courtes, et font défiler les brouillons longs pour garder le curseur visible ; droite déplace d'un caractère entier — sans jamais couper un emoji — ou accepte la suggestion visible lorsqu'il reste du texte à ajouter, exactement comme Right Arrow sur bureau ; une touche slash insère `/` sans quitter le clavier de lettres. Elles se mettent en pause pendant qu'une composition IME est active.

## Quand les suggestions apparaissent

Le CLI interactif et le démon décident séparément, et ils n'appliquent pas les mêmes conditions : le CLI contrôle lui-même la génération, tandis que le démon la contrôle côté serveur pour chaque client attaché à la session.

Les deux côtés exigent toutes les conditions suivantes :

- Le modèle a répondu au moins une fois, même si la première réponse ne contient que du texte
- Le mode d'approbation n'est pas défini sur `plan`
- La fonctionnalité est activée (activée par défaut — définissez `ui.enableFollowupSuggestions` à `false` pour la désactiver)

Le CLI interactif exige en plus :

- La session est interactive — le CLI ne génère jamais de suggestions en mode non interactif ou SDK
- Le modèle a terminé sa réponse (pas pendant le streaming)
- Il n'y a pas d'erreur dans la réponse la plus récente
- Aucune boîte de dialogue de confirmation n'est en attente (par exemple, confirmation shell, autorisations). Un renderer lit cet état directement ; l'autre se base sur ses propres appels d'outils en attente et ne peut pas voir une boîte de dialogue shell ouverte en cours de tour, donc une suggestion peut quand même être générée derrière celle-ci. Rien n'est affiché dans ce cas — le composer est démonté pendant que la boîte de dialogue est ouverte — donc le coût est simplement l'appel de génération de ce tour, pas une suggestion sur laquelle vous pourriez agir par erreur.

Le démon exige en plus :

- Le tour s'est terminé proprement, c'est-à-dire que sa raison d'arrêt est `end_turn` — un tour annulé, refusé ou tronqué n'obtient pas de suggestion
- Les tours automatiques ne sont pas retenus par le garde d'arrêt todo, et aucun prompt en file d'attente n'attend d'être exécuté
- L'entrée la plus récente dans l'historique de la conversation est une réponse du modèle
- Un channel n'a pas envoyé le tour : un tour d'un channel, y compris celui livré à une session liée à une pull request, n'en génère pas

Parce que la génération côté démon a lieu pour chaque client attaché à la session, elle a lieu aussi pour les clients qui ne peuvent pas afficher le résultat. Un tel client — un consommateur headless ou SDK d'une session démon, ce qui n'est pas le mode non interactif du CLI mentionné ci-dessus — devrait définir `ui.enableFollowupSuggestions` à `false` pour éviter de payer le coût LLM par tour pour une sortie qu'il rejette.

Les suggestions sont automatiquement ignorées lorsque :

- Vous commencez à taper (indication inline unique seulement)
- Vous soumettez un nouveau prompt ou un nouveau tour au premier plan commence (les notifications en arrière-plan ne masquent pas la liste)
- La suggestion est acceptée

## Modèle rapide

Par défaut, les suggestions utilisent le même modèle que votre conversation principale. Pour des suggestions à plus faible latence, configurez un modèle rapide dédié :

### Via la commande

```
/model --fast qwen3-coder-flash
```

Ou utilisez `/model --fast` (sans nom de modèle) pour ouvrir une boîte de dialogue de sélection.

### Via settings.json

```json
{
  "fastModel": "qwen3-coder-flash"
}
```

Le modèle rapide est utilisé pour les suggestions d'invite et l'exécution spéculative. Lorsqu'il n'est pas configuré, le modèle principal de la conversation est utilisé comme fallback.

> **Note sur le coût :** Un modèle rapide réduit la latence, mais il ne réduit pas toujours le coût. La génération de suggestions réutilise le cache de préfixe de votre conversation (via `ui.enableCacheSharing`, activé par défaut) — mais un cache de préfixe est propre à chaque modèle. Pointer `fastModel` vers un modèle différent crée une bifurcation vers un cache séparé, de sorte que tout l'historique de la conversation est refacturé comme entrée non mise en cache sur le modèle rapide. Pour les longues conversations, la valeur par défaut (modèle principal + cache partagé) peut être **moins chère** qu'un modèle rapide, car la majeure partie de l'historique est facturée au tarif réduit du cache. Définissez `fastModel` lorsque la latence est plus importante que le coût par tour.

Le mode de réflexion/raisonnement est automatiquement désactivé pour toutes les tâches en arrière-plan (génération de suggestions et spéculation), quelle que soit la configuration de réflexion de votre modèle principal. Cela évite de gaspiller des tokens en raisonnement interne inutile pour ces tâches.

## Configuration

Ces paramètres peuvent être configurés dans `settings.json` :

| Réglage                        | Type    | Défaut  | Description                                                               |
| ------------------------------ | ------- | ------- | ------------------------------------------------------------------------- |
| `ui.enableFollowupSuggestions` | boolean | `true`  | Activer ou désactiver les suggestions de suivi                            |
| `ui.followupSuggestionCount`   | number  | `1`     | Nombre d'options de suivi dans le Web Shell (`1` inline, `2`–`3` chips)     |
| `ui.enableCacheSharing`        | boolean | `true`  | Utiliser des requêtes forkées aware du cache pour réduire les coûts (expérimental) |
| `ui.enableSpeculation`         | boolean | `false` | Exécuter spéculativement les suggestions avant soumission (expérimental)  |
| `fastModel`                    | string  | `""`    | Modèle pour les suggestions d'invite et l'exécution spéculative           |

### Exemple

```json
{
  "fastModel": "qwen3-coder-flash",
  "ui": {
    "enableFollowupSuggestions": true,
    "enableCacheSharing": true
  }
}
```

## Surveillance

L'utilisation du modèle de suggestion apparaît dans la sortie `/stats`, montrant les tokens consommés par le modèle rapide pour la génération de suggestions.

Le modèle rapide est également affiché dans la sortie `/about` sous « Fast Model ».

## Qualité des suggestions

Les suggestions passent par des filtres de qualité pour garantir leur utilité :

- Doivent contenir 2 à 12 mots (CJK : 2 à 30 caractères), moins de 100 caractères au total. Le texte thaï, lao, khmer et birman écrit sans espaces est compté par segmentation par mots du dictionnaire à la place (jusqu'à 12 mots), et le texte tibétain et dzongkha écrit sans espaces est compté par segmentation par syllabes (jusqu'à 20 syllabes). Sur les builds Node sans ICU complet, ces fenêtres de segmentation sont remplacées par des limites de caractères (60 caractères pour le thaï, le lao, le khmer et le birman ; 80 caractères pour le tibétain et le dzongkha)
- Invitées à éviter les phrases évaluatives (« looks good », « thanks ») dans toutes les langues ; le filtre déterministe rejette les phrases évaluatives anglaises courantes
- Invitées à éviter le ton d'assistant IA (« Let me... », « I'll... ») dans toutes les langues ; le filtre déterministe rejette les préfixes de ton IA anglais courants
- Ne peuvent pas contenir plusieurs phrases ou du formatage (markdown, sauts de ligne)
- Ne peuvent pas être des méta-commentaires (« nothing to suggest », « silence »)
- Ne peuvent pas être des messages d'erreur ou des libellés préfixés (« Suggestion: ... »)
- Dans les scripts délimités par des espaces, les suggestions d'un seul mot ne sont autorisées que pour les commandes courantes (yes, commit, push, etc.). Un seul mot ou une seule syllabe en thaï, lao, khmer, birman, tibétain ou dzongkha est autorisé
- Les commandes slash (par exemple `/commit`) sont toujours autorisées comme suggestions d'un seul mot