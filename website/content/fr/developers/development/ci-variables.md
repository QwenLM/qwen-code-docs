# Variables de CI et de release

Plusieurs knobs des pipelines de CI et de release sont exposés en tant que
variables de dépôt GitHub Actions (le contexte `vars.*`) afin que les
opérateurs puissent les ajuster sans ouvrir de pull request. Cette page liste
les variables qui affectent l'exécution des tests dans
`.github/workflows/ci.yml` et `.github/workflows/release.yml`, ainsi que leurs
valeurs par défaut et leur champ d'application.

## Définir une variable

Les mainteneurs du dépôt définissent ces variables sous **Settings → Secrets
and variables → Actions → Variables**. Une variable non définie (ou vide)
utilise le fallback dans l'expression du workflow. La limite de workers
s'applique uniquement sur les runners réservés, même lorsque sa variable est
définie.

Les fichiers de workflow sont la source de vérité pour ces leviers, et les
suites de tests épinglent les expressions du workflow octet pour octet :
`scripts/tests/package-scripts.test.js` épingle l'expression partagée de
limite de workers dans `release.yml` (`QWEN_CI_VITEST_MAX_WORKERS` avec la
garde `ecs-qwen-`), `scripts/tests/no-ak-integration-ci.test.js` épingle
l'expression de limite de workers dans `ci.yml`, et
`scripts/tests/release-workflow.test.js` épingle les expressions de retry et
de timeout de test de workspace de `release.yml`. `scripts/tests/package-scripts.test.js`
vérifie également les valeurs par défaut documentées et les emplacements de workflow
par rapport aux deux workflows. Comme cette garde s'exécute sur la lane CI complète
(`test:scripts`) plutôt que sur les vérifications docs uniquement, vérifiez
les modifications limitées à cette page en local avant d'ouvrir une pull
request avec `npm run test:scripts` (ou
`npx vitest run --config ./scripts/tests/vitest.config.ts scripts/tests/package-scripts.test.js`).
Si les docs et les workflows divergent un jour, faites confiance aux
workflows et mettez à jour cette page dans le même changement.

## Variables

| Variable                                 | Défaut | Utilisée dans            | Contrôle                                                                                          |
| ---------------------------------------- | ------ | ------------------------ | ------------------------------------------------------------------------------------------------- |
| `QWEN_CI_VITEST_RETRY`                   | `2`    | `ci.yml`                 | Nombre de retries pour l'étape de test principale CI workspace et scripts                         |
| `QWEN_CI_HOST_LOAD_MAX_RATIO`            | `2.0`  | `ci.yml`                 | Plafond de charge par CPU à partir duquel un hôte Linux auto-hébergé est refusé avant les suites unitaires |
| `QWEN_CI_RPC_RETRY`                      | `1`    | `ci.yml`                 | Relances d'une suite workspace entièrement verte qui a échoué uniquement sur le timeout RPC worker de Vitest |
| `QWEN_RELEASE_VITEST_RETRY`              | `2`    | `release.yml`            | Nombre de retries pour les shards de test workspace de release                                    |
| `QWEN_RELEASE_WORKSPACE_TIMEOUT_MINUTES` | `45`   | `release.yml`            | Timeout de job de chaque shard de test workspace de release                                       |
| `QWEN_CI_VITEST_MAX_WORKERS`             | `4`    | `ci.yml`, `release.yml`  | Limite de workers pour les tests unitaires CI principaux et les tests workspace/qualité de release sur les runners réservés |
| `QWEN_RELEASE_INTEGRATION_MAX_FORKS`     | `2`    | `release.yml`            | Nombre max de forks Vitest pour les jobs d'intégration no-sandbox et Docker de release            |

### Nombre de retries

`QWEN_CI_VITEST_RETRY` et `QWEN_RELEASE_VITEST_RETRY` sont passés à Vitest
sous la forme `--retry=<n>` dans l'étape de test CI principale
(`test:ci` de chaque workspace, que cette étape exécute dans deux lanes
concurrentes, et `npm run test:scripts:unit`) et sur la lane de release
(`npm run test:release:workspaces`) respectivement. Les deux lanes ont des
variables séparées afin de pouvoir être ajustées indépendamment.

Vitest relance les tests en échec au sein du même run. Cela peut aider en cas
de contentions intermittentes, mais un échec qui récupère dans le budget de
retries valide le check et n'est pas enregistré comme un échec par le tracker
de flaky-rerun. Gardez le budget modeste au lieu d'utiliser les retries pour
masquer une suite instable. Les deux variables acceptent également la valeur
littérale `off`, qui omet entièrement le flag `--retry` au lieu de passer
`--retry=0` (un `--retry=0` en ligne de commande prend le pas sur la config
Vitest du workspace et désactiverait une politique de retry délibérée).

### Timeouts RPC worker sur un hôte en contention

`QWEN_CI_RPC_RETRY` est un levier différent de `--retry` : il relance une suite
workspace entière, et uniquement lorsque le rapport de cette suite ne montre aucun
test en échec et que le budget RPC worker-to-main de Vitest (`Timeout calling "onTaskUpdate"`)
étaient la seule erreur non gérée. Sur ce pool, cette forme correspond à une contention
d'hôte plutôt qu'à une régression — les runs principaux 43018456551 et 43016357976 sont
devenus rouges avec 902 tests sur 902 passant dans `packages/channels/github`. La première
tentative conserve l'appel batché propre à npm. Chaque workspace éligible est relancé
seul avec la moitié de la limite de workers de la lane (arrondi vers le bas,
minimum un, fallback deux si non défini). La suite scripts utilise la même
règle. Avec un nombre de retries supérieur à un, chaque nouvelle tentative
nécessite une preuve de timeout fraîche de la tentative précédente. Une suite
s'arrête sur un succès ou tout autre échec, même si une suite différente a
encore besoin d'un retry.

La lane de release accorde déjà cette même passe sur ses propres shards
(`.github/scripts/run-release-workspace-tests.sh`), et les règles de preuve sont
celles que `scripts/tests/release-workflow.test.js` y épingle : le run doit avoir
atteint un total passing, il ne doit pas avoir été tué par un signal, et le compte
propre de Vitest pour les erreurs non gérées doit égaler le nombre de timeouts de
transport que le rapport contient. Un compte, pas l'en-tête de crash — l'en-tête est
choisi par le producteur, donc tout motif sur les en-têtes est incomplet. Le chiffre
`Errors` est une somme sur l'ensemble du rapport, tandis que le chiffre de transport
ne compte qu'à l'intérieur des sections `Unhandled Errors` de Vitest — la sortie
console d'un test est aussi affichée en colonne 0, donc une copie imprimée ne doit
pas le déplacer — et à l'intérieur de ces sections il correspond à la ligne d'en-tête
propre de l'erreur (un `Error: [vitest-worker]: Timeout calling` en colonne zéro),
jamais un message, une pile ou un cadre de code qui ne fait que citer le préfixe. Le
total passing d'une tentative ne peut donc pas couvrir le crash d'une tentative
ultérieure.

Les lanes Linux gardent délibérément les erreurs non gérées comme fatales
(`scripts/tests/unit-vitest-configs.test.ts`, #10438), donc cela ne les ignore pas :
tout test en échec, toute deuxième erreur non gérée, ou un processus mort avant
rapport refuse le retry. Un stall qui survit aux deux tentatives échoue toujours.
Définissez `0` pour que le premier échec tienne.

**Le compte est la seule borne.** Une relance n'a pas de condition de temps : une
révision antérieure de cette lane sautait une relance une fois qu'il restait moins de
la moitié du budget de l'étape de test, et cette garde a été retirée plutôt que
réparée. Elle refusait une relance à 74% du budget car elle ajoutait le temps écoulé
du batch deux fois, et une version correcte n'est pas disponible depuis l'intérieur du
script de lane — l'étape démarre avant le script (`chown -R`, `mktemp`, le sampler de
disque), donc le `SECONDS` propre au script n'est pas l'horloge de l'étape, et
transmettre le début de l'étape depuis le workflow serait plus de surface nouvelle que
la troncature qu'il éviterait. Le coût accepté : une relance émise trop tard peut être
tuée par le `timeout-minutes: 55` de l'étape. Quand cela arrive, le job échoue et le
log de la première tentative est toujours là, car la première tentative est tee dans
un fichier — une troncature qui conserve la preuve, plutôt qu'un refus qui jette un
retry tandis qu'un quart du budget est inutilisé.

### À quoi le plafond de 55 minutes de l'étape de test unitaire est calibré

L'étape exécute deux lanes concurrentes et **bloque sur les deux** : la lane
principale exécute `@qwen-code/qwen-code`, `@qwen-code/serve` et
`@qwen-code/qwen-code-core` l'un après l'autre (`run-unit-test-lanes.sh:65`),
tandis qu'une lane secondaire exécute tous les autres workspaces, `scripts/tests`,
et — sur le shard 1 uniquement — `npm run test:standalone:runtimes:ci`. L'étape
attend ensuite la lane secondaire (`tail --pid` puis `wait "$side_pid"`,
`:359-360`), donc son temps réel est `max(lane principale, lane secondaire)` plus
la configuration propre de l'étape, les inter-jambes et le démontage, **pas** la
lane principale seule.

Forme actuelle, mesurée sur `a95c13c2b4e` (jobs `148780887265` et
`148780887224`, lane principale à trois jambes, les deux shards, `pull_request`
avec couverture désactivée) :

| Shard | CLI leg | serve leg | core leg | Main lane | Step wall clock |
| ----- | ------- | --------- | -------- | --------- | --------------- |
| 1/2   | 968.9s  | 12.6s     | 404.7s   | 23.1 min  | 23 min 19 s     |
| 2/2   | 1137.8s | 1.4s      | 382.1s   | 25.4 min  | 25 min 33 s     |

Sur cette tête, aucune lane secondaire n'a survécu au retour de la lane principale
de plus d'une seconde : la relecture du log secondaire et sa ligne
`Side lane exited with 0.` sont à 0,9 s d'écart sur le shard 1 et 0,6 s sur le
shard 2, et `tail --pid` continue seulement d'attendre un processus encore vivant.
L'horloge de l'étape était donc la lane principale plus 12,7 s / 11,9 s de temps
hors-jambe, et seulement environ 1,3 s de cela est de la configuration pré-lane sur
l'un ou l'autre shard — le reste correspond aux écarts entre les jambes
(environ 7,1 s / 6,4 s) et à la relecture et l'attente post-lane (4,3 s sur les
deux). C'est une observation sur une tête, pas une borne : une lane secondaire du
shard 1 portant la régression standalone peut survivre à la lane principale, et le
tableau ci-dessous n'a jamais enregistré la lane secondaire.

Les deux lignes `pull_request` shard-2/2 saines comparées ici — `de66bf803a8` dans
le tableau ci-dessous et `a95c13c2b4e` ci-dessus — sont toutes deux des runs sans
couverture à environ 18,5 heures d'écart (`05:40Z` le 2026-12-09 vs `00:13Z` le
2026-12-10). `de66bf803a8` a exécuté la jambe CLI en 1653 s sur 824 fichiers sur
`ecs-qwen-hz8-18` ; `a95c13c2b4e` l'a exécutée en 1137,8 s sur 821 fichiers sur
`ecs-qwen-hz10-11`. La taille de la suite est essentiellement inchangée, donc un
re-shard n'explique pas l'écart de 515 s. Les deux runs diffèrent par l'hôte et par
l'arbre, et cette paire n'isole pas ce qui en rend compte. L'ancien run avait deux
jambes de lane principale et le nouveau trois, pourtant le nouveau est moins cher —
donc le nombre de jambes seul n'explique pas non plus le coût.

**Aucun des deux runs `pull_request` shard-2/2 sains ne fixe le plancher ni le
plafond.** Le plancher `>= 41 + 10` dans `scripts/tests/ci-platform-lanes.test.js`
est ancré sur la lane `push` avec couverture — `fd77fae7a92` à 41,1 min, le run
sain le plus cher mesuré ici — nécessitant au moins dix minutes au-dessus de son
plancher entier de 41 minutes, tandis que 55 laisse **13,9 min** au-dessus de
41,1 min. Cet ancrage précède l'arrivée de `serve` dans la lane ; les mesures de
forme actuelle sur un hôte sain et sur des hôtes en contention sont dans les deux
tableaux suivants. Le plafond lui-même (55, dix minutes au-dessus du 45 dépassé)
couvre les deux événements car les runs en contention ont dépassé 45 dans les deux
cas, y compris le run `pull_request` sans couverture de la ligne 4 (`43be0fb3a4f`).
Les deux lignes `pull_request` shard-2/2 saines (25,4 min et 34,5 min ; le shard 1/2
était plus rapide à 23,1 min) ne sont ni l'ancrage du plancher ni une raison de
laisser `pull_request` à 45.

**Forme actuelle sur un hôte sain.** La lane à trois jambes a aussi été mesurée :
un run `push` avec couverture du 2026-12-10, sur le shard 2/2, dont le ratio de
charge sur cinq minutes est resté sous 1,0 pendant toute l'étape — pic 0,95, jamais
à ou au-dessus de 1,0 dans aucun de ses 229 échantillons, et au plus 28 processus
de test concurrents sur l'hôte :

| Run           | Commit        | Job            | Host              | Entry ratio | Peak 5-min ratio | CLI leg  | serve leg | core leg | Main lane | Step wall clock |
| ------------- | ------------- | -------------- | ----------------- | ----------- | ---------------- | -------- | --------- | -------- | --------- | --------------- |
| `48544931297` | `50ba252ebef` | `149153409692` | `ecs-qwen-hz7-13` | 0.76        | 0.95             | 1681.00s | 2.15s     | 546.16s  | 37.2 min  | 37 min 53 s     |

Même forme de suite que les lignes en contention ci-dessous (821 fichiers CLI, 12
serve, 556 core), zéro test en échec dans cette étape et zéro ligne `##[error]`.
À 37 min 53 s (37,9 min) la lane saine actuelle est **moins chère** que l'ancrage à
deux jambes, donc 55 laisse **17,1 min** au-dessus et la règle des dix minutes que
le plancher encode tient aussi sur la forme actuelle ; 41,1 min reste l'ancrage
conservateur.

**Forme actuelle en contention.** Les quatre échantillons en contention du tableau
historique ci-dessous ont été tués à 45 et n'ont jamais rapporté un coût complet de
lane, donc ce tableau ne porte qu'un dépassement. Ces trois runs `push` avec
couverture du 2026-12-10, tous sur le shard 2/2 avec la même forme de suite, se
sont terminés avec zéro test en échec dans ces étapes et zéro ligne `##[error]`,
donc le rapport porte maintenant des coûts en contention de lane entière :

| Run           | Commit        | Job            | Host               | Entry ratio | Peak 5-min ratio | Peak host tests | CLI leg  | serve leg | core leg | Main lane | Step wall clock |
| ------------- | ------------- | -------------- | ------------------ | ----------- | ---------------- | --------------- | -------- | --------- | -------- | --------- | --------------- |
| `48532197888` | `c2c60ec7ed2` | `149107617941` | `ecs-qwen-hz18-13` | 0.44        | 1.66             | 99              | 2141.99s | 3.53s     | 660.49s  | 46.8 min  | 47 min 29 s     |
| `48532042537` | `885513cbd40` | `149106267712` | `ecs-qwen-hz7-6`   | 0.38        | 1.71             | 84              | 2040.21s | 3.62s     | 689.8s   | 45.6 min  | 46 min 19 s     |
| `48532221160` | `5b66ec89812` | `149108661747` | `ecs-qwen-hz11-7`  | 0.47        | 1.37             | 59              | 1962.71s | 2.41s     | 707.33s  | 44.5 min  | 45 min 17 s     |

**Le ratio d'admission est un échantillon au moment de l'entrée, pas une borne sur
le run.** Les trois ont été admis bien sous le plafond de `2.0` (0,38–0,47 sur 64
CPUs), pourtant la charge a augmenté pendant l'étape jusqu'à des pics de ratio sur
cinq minutes de 1,37–1,71 avec jusqu'à 99 processus de test hôte concurrents — en
contention, pas sains. Aucun échantillon n'a atteint 2,0 sur la mesure sur cinq
minutes que la porte utilise. Les shards 1/2 des deux premiers runs ont échoué sur
le `ts-file-size-ratchet` alors hérité de `main` ; les étapes shard 2/2 mesurées
ici ont passé, et le troisième run a passé entièrement. Le plus cher d'entre eux,
47 min 29 s (47,5 min), tient toujours sous le plafond de 55 minutes avec **7,5
min** de marge, donc le plafond accommode les coûts en contention effectivement
observés sur la forme actuelle — ce que les runs tués ne pouvaient pas montrer.

Re-tarifer le plafond est une décision de mainteneur et n'est pas fait ici. Tout
nouveau plafond d'étape doit conserver `job cap − step cap ≥ 15`, donc sous le
plafond de job de 75 minutes l'étape peut monter au plus à 60.

Pourquoi 45 était trop bas — six échantillons du 2026-12-09, quand la lane
principale avait encore **deux** jambes (`serve` l'a rejointe plus tard dans
#19554), tous sur le shard 2/2 :

| Run                       | Event        | Coverage | CLI leg | core leg | Main lane | Outcome                                        |
| ------------------------- | ------------ | -------- | ------- | -------- | --------- | ---------------------------------------------- |
| `de66bf803a8`             | pull_request | off      | 1653s   | 416s     | 34.5 min  | passed                                         |
| `fd77fae7a92`             | push         | on       | 1818s   | 649s     | 41.1 min  | passed, under 4 min spare                      |
| `2efb2f55276`             | push         | on       | 2082s   | killed   | > 45 min  | step timeout, 0 assertion failures             |
| `43be0fb3a4f` (attempt 1) | pull_request | off      | 2088s   | killed   | > 45 min  | step timeout; attempt 2 on another host passed |
| `7cc8cdb7f70`             | push         | on       | 2053.8s | killed   | > 45 min  | step timeout, 0 assertion failures             |
| `4b2730ee879`             | push         | on       | 2213.1s | killed   | > 45 min  | step timeout, 0 assertion failures             |

Les deux dernières lignes sont les runs `48267801289` et `48271296421` — la paire
que le raisonnement de `.github/workflows/ci.yml` nomme comme ayant atteint le
plafond de 45 minutes, donc le rapport et le commentaire citent la même preuve. Sur
la ligne 3 (`2efb2f55276`, job `148066584892`), 19 tests dans
`keychain-token-storage.test.ts` ont affiché `ENOENT` sur le cache SSR de Vitest
sous `$TMPDIR` à `06:06:50Z` — 13,8 s après la marque des 45 minutes
(`05:21:36Z` → `06:06:36Z`) et 1,2 s avant l'erreur de timeout du runner — quand
le teardown de timeout a supprimé `/var/tmp/qwen-ci-BNHzlC` (l'étape enregistre
`trap 'rm -rf "$TMPDIR" 2>/dev/null || true' EXIT`, et `DFSAMPLE 06:06:51` montre
`space[] inodes[]`). Zéro échec d'assertion sur les quatre runs tués ; les trois
autres avaient aussi zéro test en échec dans la sortie par fichier.

Trois choses en découlent, et les trois importent pour quiconque re-tarife ce
plafond :

- **La couverture n'est pas le seul chemin vers la queue.** La quatrième ligne
  avait `QWEN_CI_COVERAGE` vide. La contention d'hôte seule a dépassé l'ancien
  plafond de 45 minutes sur un run pull_request, donc un split par événement (plus
  haut sur push, 45 sur pull_request) exposerait l'événement le moins cher.
- **Le facteur mesuré appartient à la jambe CLI seule et ne se compose pas.** Les
  échantillons CLI en contention sont +13,0% (2053,8 vs 1818), +14,5% (2082 vs
  1818) et +21,7% (2213,1 vs 1818) sur push, et +26,3% (2088 vs 1653) sur
  `pull_request`. Multiplier l'un d'eux dans un total de lane entière suppose que
  la jambe core est en contention égale, et la ligne 4 réfute cela : tuée à 2700s
  avec la jambe CLI à 2088s, sa jambe core avait ≤ 612s et n'était pas encore
  terminée, contre 416s sain — **≥ +47% et non borné**. Composer la plage CLI la
  plus large sur l'événement le moins cher donne 34,5 × 1,130–1,263 = 39,0–43,6
  min, tous deux _sous_ les 45 que la ligne 4 a déjà dépassés. Donc aucun de ces
  runs tués ne donne un chiffre mesuré de lane entière en contention ; la queue
  pull_request est tarifée d'après le dépassement observé de **> 45 min** de la
  ligne 4, pas d'après un produit composé. 55 achète dix minutes au-dessus du
  plafond qui a été dépassé, et comme ces runs n'ont jamais rapporté un coût
  complet de lane cet achat était de la marge plutôt qu'un ajustement prouvé — les
  coûts complets en contention mesurés sur la forme actuelle sont enregistrés
  ci-dessus.
- **La dérivation de la marge, énoncée simplement.** `job cap − step cap` est de
  20 minutes, ce qui suppose que les étapes pré-étape consomment bien moins que
  cela. Mesuré sur un hôte chaud : le job `148373469245` a démarré à 14:26:34Z et
  a atteint cette étape à 14:28:36Z, deux minutes. Ce n'est **pas** une garantie
  contre une installation à froid — `Install dependencies` dans ce même job porte
  `timeout-minutes: 30` (`ci.yml:1191`), donc une installation dans son propre
  plafond peut pousser le début de l'étape au-delà de la minute 20 et laisser le
  plafond de **job** se déclencher en premier, ce qui annule le run et saute les
  collecteurs conditionnés par l'échec. Ce résiduel est réel et n'est pas fermé par
  l'épingle de marge.

`scripts/tests/ci-platform-lanes.test.js` épingle les deux littéraux et la marge
(`job cap − step cap ≥ 15`). Le plafond de **job** doit rester un littéral
numérique : `.github/scripts/check-ci-budget.mjs` lit uniquement les
`timeout-minutes` au niveau job et compte un `timeout-minutes` valué par expression
comme un job non borné, ce qui le ferait sortir du total de budget déclaré. Cette
contrainte ne s'applique pas à la clé d'étape, que le checker ne lit jamais.

### Admission par charge d'hôte

`QWEN_CI_HOST_LOAD_MAX_RATIO` est le plafond de charge par CPU de l'étape
`Host load gate (self-hosted)` dans les shards de test unitaire. La porte
échantillonne la moyenne de charge sur cinq minutes depuis `/proc/loadavg` par
rapport à `nproc`, attend jusqu'à six échantillons à dix secondes d'intervalle, et
admet le job dès qu'un échantillon passe le plafond. Un hôte encore à ou au-dessus
de ce niveau fait échouer l'étape avant le démarrage des suites.

La porte ne peut pas déplacer un job : GitHub l'a déjà placé, et seul un re-run
peut le déposer sur un autre hôte. Ce qu'elle change c'est quand le job échoue. La
porte de plancher disque à côté admet sur les octets libres et les inodes, ce qui
ne dit rien sur la contention CPU ; le 2026-11-11 le pool hk1 faisait tourner des
hôtes 64-CPU à une charge de 53-98 avec 28-140 processus Vitest concurrents, et
c'est cette occupation qui expire les budgets de test de 60 secondes, le budget RPC
worker-to-main de Vitest, et le budget entier de 55 minutes de l'étape de test.
Refuser coûte l'install déjà dépensée et rend ce budget, avec un message qui dit de
relancer plutôt qu'un échec de test qu'aucune branche n'a écrit.

**La porte est un filet de sécurité, pas un prédicteur.** Le défaut `2.0` est
calibré d'après la charge sur cinq minutes par CPU des shards qui ont échoué le
2026-11-11 et de quatre shards qui ont passé sur le même pool dans la même heure :

| Shard | Host   | At entry | Median | Peak | Outcome                |
| ----- | ------ | -------- | ------ | ---- | ---------------------- |
| 2/2   | hk1-4  | 1.34     | 1.43   | 1.54 | worker RPC timeout     |
| 2/2   | hk1-30 | 1.45     | 1.42   | 1.54 | worker RPC timeout     |
| 2/2   | hk1-29 | 0.85     | 1.42   | 1.54 | 45-minute step timeout |
| 1/2   | hk1-7  | 0.94     | 1.40   | 1.49 | passed                 |
| 2/2   | hk5-27 | 1.03     | 1.03   | 1.19 | passed                 |
| 1/2   | hk2-32 | 0.75     | 0.97   | 1.18 | passed                 |
| 1/2   | hk3-28 | 0.48     | 0.67   | 0.87 | passed                 |

Les bandes se chevauchent. Un hôte qui a passé a atteint 1,49, tandis qu'un hôte
qui a échoué a démarré à 0,85 — l'occupation a grandi pendant le run, et seuls deux
des trois hôtes en échec étaient déjà en contention quand leurs suites ont commencé.
Aucun seuil à l'entrée ne les sépare, donc un plafond assez serré pour attraper les
deux en contention refuserait aussi des hôtes qui passent démontrablement. `2.0`
se situe au-dessus de chaque lecture mesurée sur un hôte qui a terminé ses suites :
il refuse un hôte qu'aucun de ces échantillons n'a survécu, et n'aurait pas tiré sur
aucun incident du tableau. Le resserrer devrait produire des refus faux ; l'augmenter
beaucoup trop rend la porte inerte.

Le flake RPC dans ce tableau est un problème différent et cette porte n'est pas son
correctif : le décider nécessite le rapport propre de la suite, qui n'existe pas
avant que les suites tournent. #16945 ajoute une relance au niveau lane pour
exactement cette forme — un rapport tout vert dont la seule erreur non gérée était
le timeout RPC worker. Les deux sont indépendants et peuvent être ajustés ou
désactivés séparément.

Le plafond est un ratio, pas une charge absolue, car le pool mélange des tailles
d'hôte. Définissez `off` pour admettre chaque hôte pendant le redimensionnement de
la flotte. La porte s'exécute uniquement sur Linux auto-hébergé ; les lanes
GitHub-hosted et macOS ne sont pas affectées, et un compte de CPU ou une moyenne de
charge illisible, ou un `awk` manquant, admet le job avec un avertissement plutôt
que de bloquer une lane. Un seuil mal formé échoue en tant qu'erreur de
configuration telle quelle au lieu de désactiver silencieusement la porte.

### Timeout de test workspace

`QWEN_RELEASE_WORKSPACE_TIMEOUT_MINUTES` définit le `timeout-minutes` au
niveau du job pour chacun des trois shards `workspace_tests` dans le pipeline
de release. Le timeout est dimensionné en fonction de la charge de l'hôte
réservé plutôt que par la suite elle-même, augmentez-le donc lorsque l'hôte
est en contention plutôt que de supposer une régression de test.

### Limite de workers Vitest sur les runners auto-hébergés

`QWEN_CI_VITEST_MAX_WORKERS` limite les processus Vitest dans les étapes
listées ci-dessous (`VITEST_MAX_THREADS` / `VITEST_MAX_FORKS`, avec le minimum
correspondant forcé à `1`) sur les runners auto-hébergés réservés dont le nom
commence par `ecs-qwen-`. Le préfixe `ecs-qwen-` correspond intentionnellement
à la fois au pool ECS Linux partagé (`ecs-qwen-*`) et aux runners ECS Windows
auto-hébergés (`ecs-qwen-runner-win-hk-*`, labellisés `ecs-win`) : bien que
`QWEN_CI_VITEST_MAX_WORKERS` ne soit exporté que par l'étape de test workspace
CI principale Linux et les étapes `workspace_tests` et `quality_scripts` de
release, les configs Vitest par workspace et les branches de timeout ECS par
test lisent `RUNNER_NAME` directement, donc la lane ECS Windows hérite
également de ces plafonds de 60 s et de ces branches ECS. Les autres tests
d'intégration exécutant Vitest qui arrivent dans le même pool réservé dans les
workflows CI et release ne consomment pas `QWEN_CI_VITEST_MAX_WORKERS`. Les jobs `integration_none` et `integration_docker` de release
ont leur propre limite de forks, `QWEN_RELEASE_INTEGRATION_MAX_FORKS` (défaut
`2`), exportée comme `VITEST_MAX_FORKS`.
Le smoke E2E web-shell s'exécute sur le pool ARM64 avec ses deux workers
Playwright propres, donc la limite ne s'applique pas à lui. Sur les runners
hébergés par GitHub, la variable est ignorée et Vitest utilise ses propres
valeurs par défaut.

Chaque exécution de Vitest applique la limite individuellement. L'étape de
test workspace CI principale exécute deux lanes en même temps
(`.github/scripts/ci/run-unit-test-lanes.sh`) : la lane principale exécute les
suites CLI, serve et core à la limite, et la lane secondaire exécute les suites
des autres workspaces et `npm run test:scripts:unit` à la moitié de la limite,
au minimum 1, donc à son pic l'étape exécute la limite plus cette moitié. Sur
les runners hébergés par GitHub, les exécutions Vitest de la lane secondaire
utilisent 2 workers.

L'étape s'exécute en deux shards (`Linux unit tests (shard N/2)`), chacun
passant `--shard=N/2` à chacune de ces exécutions Vitest. Les shards
appliquent aussi la limite individuellement, donc le pool voit jusqu'à deux
telles étapes en même temps. Ils s'installent sans le build `prepare` et
dépaquettent l'arborescence construite une seule fois par `test_build`.
`Test (ubuntu-latest, Node 22.x)` passe uniquement quand le build et tous
les shards passent.

Le [design de sharding unitaire Linux](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-12-12-linux-unit-sharding.md)
décrit comment CLI, core et web-shell appairent les fichiers coûteux en utilisant
des poids JUnit checked-in. Le résumé de job de chaque shard liste les durées Vitest de
première tentative par workspace. Les deux lanes se chevauchent, donc additionner
ces durées surestime le temps écoulé.

`test_build` est le seul job qui construit. Il construit via
`scripts/ci-build-cache.mjs` : une pull request restaure le build que le push
`main` de son commit de base a sauvegardé (`key --at <base>`), avec un fallback
vers le build caché le plus récent, et ne reconstruit que les workspaces dont
les entrées ont changé : les fichiers suivis d'un workspace hors tests, les
fichiers racine autorisés, `tsconfig*.json`, `patches/`, les scripts de build
autorisés, et les workspaces dont il dépend. Un push sur `main` construit
toujours from scratch et sauvegarde ce build. La clé de cache ne porte pas
d'architecture CPU : le pool labellisé x64 inclut des hôtes ARM64, et la seule
sortie spécifique à l'architecture, la bibliothèque native opentui du bundle,
est recopiée pour l'hôte après chaque restauration et dépaquetage
(`ci-build-cache.mjs host-assets`).

Les shards de tests unitaires, les deux shards `Integration Tests (no-AK,
shard N/2)` et les deux shards de smoke web-shell dépaquettent tous cette
arborescence unique. `test_build` exécute également les vérifications qui la
lisent, la fermeture de bundle serve fast-path, les exports de sous-chemin core
et la vérification de fraîcheur du schéma de paramètres, que `Lint & Static`
construisait auparavant.
`Integration Tests (no-AK, No Sandbox)` passe uniquement quand le build et
tous les shards d'intégration passent. Une pull request draft évite les shards
d'intégration et le smoke navigateur ; la marquer prête pour review démarre
l'exécution qui les inclut. Un changement limité à
`packages/managed-agent-server/` ou `packages/sdk-java/` (sauf les fichiers lus
par les suites TypeScript) est classifié comme `java_only` : `Lint & Static`
exécute son payload plus les suites `scripts/tests` qui nomment ces
arborescences, et les lanes de build et test TypeScript évitent.

### Variables associées hors exécution de tests

`release.yml` expose également `QWEN_RELEASE_STATIC_TIMEOUT_MINUTES` (défaut
`60`, contrôlant la lane lint `quality_static`) et
`QWEN_RELEASE_BUILD_TIMEOUT_MINUTES` (défaut `45`, contrôlant la lane de
packaging `quality_build`). Comme elles régissent le lint statique et la
construction d'artifacts plutôt que l'exécution de tests, elles sont hors du
champ d'exécution de tests de cette page.