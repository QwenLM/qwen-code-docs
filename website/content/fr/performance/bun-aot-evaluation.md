# Évaluation du démarrage AOT Bun et de la mémoire (Linux x64)


- **Issue :** [#21268](https://github.com/QwenLM/qwen-code/issues/21268) (suivi de [#11607](https://github.com/QwenLM/qwen-code/issues/11607))
- **Commit évalué :** `d3691a9c7d77108638beaff5db0f9b1440800c86` (révision source pour toutes les mesures, antérieures à la synchronisation ultérieure avec `main`)
- **Hôte :** Linux x64 (`5.10.134-19.3.1.al8.x86_64`), 4 vCPUs (`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`), 16 Go de RAM
- **Runtimes épinglés :**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c` (baseline JIT stable sans `--aot` / `bun compile`)
  - Bun `1.5.0-canary.1+9749a871a` (compilateur AOT expérimental via `bun compile` / `bun build --compile --aot`)
- **Renderer :** `ink` (épinglé via `QWEN_TUI_RENDERER=ink`)
- **Jeu de données brut :** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## Résumé exécutif et recommandation

**L'expérience Linux x64 a dépassé les objectifs de démarrage et de mémoire, mais cinq problèmes de compatibilité bloquent encore une preview.** Atteindre un prompt interactif en 283 ms a nécessité un contournement expérimental d'ICU. Un worker ACP lancé directement a atteint `session/new` en 172,5 ms, mais `POST /session` via le démon AOT non modifié a retourné HTTP 500.

| Métrique (20 tours entrelacés)                          | Cible vs Node | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary bytecode P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ------------------------------------------------------- | ------------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| TTI interactif (chaud, `ink`)\*                         |  -20% à -40% |          1 555,6 ms |         1 196,8 ms |                664,8 ms |       **283,1 ms** |           **-81,8%** |     **-76,3%** |
| RSS arbre de processus interactif (chaud)\*             |  -15% à -30% |            363,5 Mo |           333,9 Mo |                286,3 Mo |       **168,3 Mo** |           **-53,7%** |     **-49,6%** |
| `qwen -p` première requête (chaud)                      |  -20% à -40% |            616,6 ms |           526,9 ms |                188,9 ms |        **74,5 ms** |           **-87,9%** |     **-85,9%** |
| `qwen -p` première requête (froid)                      |  -20% à -40% |            925,7 ms |         1 101,3 ms |                186,2 ms |        **75,9 ms** |           **-91,8%** |     **-93,1%** |
| Worker ACP froid `initialize` (vide)                    |  -20% à -40% |          1 185,6 ms |         1 500,6 ms |                268,3 ms |       **121,9 ms** |           **-89,7%** |     **-91,9%** |
| Worker ACP froid `initialize` (31 res / 90 skills)      |  -20% à -40% |          1 239,7 ms |         1 518,0 ms |                314,6 ms |       **130,0 ms** |           **-89,5%** |     **-91,4%** |
| RSS worker ACP froid à `initialize` (fixture)           |            — |            239,2 Mo |           211,2 Mo |                197,1 Mo |       **118,0 Mo** |           **-50,7%** |     **-44,2%** |
| Taille installée équivalente (binaire + assets)         |            — |            287,0 Mo |           319,7 Mo |                496,9 Mo |       **426,0 Mo** | **+48,4%** (+139 Mo) |         +33,3% |

\* _Les mesures interactives pour Bun bytecode et Bun AOT utilisent un contournement expérimental d'une ligne dans le chunk `dist/` copié pour `icuSmallNeedsProbe` afin que l'UI interactive puisse se lancer ; `d3691a9c` non modifié interrompt le démarrage interactif sous les exécutables standalone (voir Checkpoint 2). Tous les chiffres `-p` et ACP utilisent `d3691a9c` non modifié._

**Recommandation (Checkpoint 5 — GO conditionnel) :**

1. **Vaut la peine d'être poursuivi en tant que preview standalone opt-in**, car la latence de démarrage mesurée baisse de ~82%–92% et le RSS de readiness baisse de ~50%–54%, bien au-delà de la barre de 20–40% / 15–30%. Un worker ACP Bun AOT froid atteint `session/new` en **172,5 ms** sur la fixture 31 resources / 90 skills, numériquement proche d'un hit de standby Node chaud (**178 ms**) sans overhead mémoire de standby. Les deux chiffres ne sont pas la même mesure — `172,5 ms` chronomètre un spawn direct de worker jusqu'à `session/new`, tandis que `178 ms` est la latence de réponse `POST /session` du démon servie depuis un worker standby préchauffé — et aucun chemin de démon AOT de bout en bout n'a été mesuré, car le démon AOT non modifié retourne HTTP 500 (Checkpoint 3).
2. **Ne pas livrer** tant que :
   - Les cinq blockers de compatibilité d'exécutable standalone documentés dans les Checkpoints 2–3 ne sont pas corrigés (sonde ICU, `resolveBundleDir` pour les assets siblings / scanner Rust / ripgrep, spawn enfant ACP du démon, argv de relance CLI, et chargement JS worker depuis `dist/chunks/`).
   - Valider Qwen Code avec une release Bun stable épinglée. [Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0) est sorti après l'exécution originale. Sa commande expérimentale `bun compile` a compilé et exécuté un programme minimal Linux x64. Les mesures Qwen Code ci-dessous utilisent le canary.
   - La validation de suivi répète cette suite sur **macOS arm64**, teste l'installation propre / la mise à jour / le rollback, et évalue le layout guidé par profil (`--aot-record-order` / `--aot-order`) séparément de l'AOT simple.
3. Conserver l'installation npm et le runtime Node.js par défaut inchangés.

---

## Checkpoint 1 — Baseline Linux x64 reproductible

Extension de `scripts/startup-benchmark/{lib,benchmark,proxies}.mjs` (avec tests unitaires dans `scripts/tests/startup-benchmark.test.js`) pour lancer les deux entrypoints JavaScript (via Node ou `--base-runtime` / `--head-runtime`) et les exécutables standalone directement, épingler `--renderer <ink|opentui>`, isoler le cache transpiler Bun chaud vs froid (`BUN_RUNTIME_TRANSPILER_CACHE_PATH`), et rapporter P50/P75/P95.

### Baseline de bruit Node-vs-Node (10 paires, cache chaud, `ink`)

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| Mode & métrique                | Base P50 / P75 / P95     | Head P50 / P75 / P95     | Médiane appariée Δ | Victoires Head |
| ------------------------------ | ------------------------ | ------------------------ | -----------------: | -------------: |
| `ttiMs` interactif             | 2 410 / 2 454 / 2 542 ms | 2 439 / 2 505 / 2 572 ms |     +23 ms (~1,0%) |           3/10 |
| `firstContentMs` interactif    | 1 335 / 1 358 / 1 391 ms | 1 317 / 1 391 / 1 476 ms |      +9 ms (~0,7%) |           5/10 |
| `rssMb` interactif             | 366 / 377 / 379 Mo       | 371 / 376 / 378 Mo       |               0 Mo |           5/10 |
| `firstRequestMs` headless      | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |      +1 ms (~0,2%) |           4/10 |
| `totalMs` headless             | 1 333 / 1 336 / 1 355 ms | 1 342 / 1 355 / 1 426 ms |     +10 ms (~0,7%) |           3/10 |
| `peakRssMb` headless           | 268 / 279 / 281 Mo       | 267 / 277 / 279 Mo       |               0 Mo |           7/10 |

Le bruit de baseline est `<= 1%` sur toutes les métriques de latence et RSS (`screenChanged` : 0/10 sur les deux bras). Chaque exécution a confirmé la visibilité de la frappe `Z` en mode interactif et la réception stub de la première requête en mode `-p`.

### Régénérer les 500 échantillons du Checkpoint 4

Exécuter depuis la racine du dépôt avec les scripts et dépendances de cette PR sur Linux x64. Pointer `repo` vers un checkout séparé de la révision à mesurer, avec un build normal et `npm run bundle` complété. Utiliser les versions ci-dessus et `d3691a9c` pour le setup historique. Ceci est une expérience manuelle hors build et CI.

Les commandes ci-dessous préparent deux ensembles de binaires pour cette révision. Seule la copie interactive jetable contourne la sonde ICU. Les exécutions headless et ACP utilisent le build non modifié. Lors du test d'une révision qui corrige la sonde, ignorer le patch et pointer `--interactive` vers `"$out/plain"` également.

```bash
set -e
# Définir ceux-ci vers le checkout avec un dist/ build, Bun 1.4.5 et le canary AOT.
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# Uniquement dans la copie interactive jetable de d3691a9c.
node --input-type=module - "$out/interactive/chunks" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const files = fs.readdirSync(dir).filter(f => /^icu-check-.*\.js$/.test(f));
if (files.length !== 1) throw Error('Expected one ICU chunk');
const file = path.join(dir, files[0]);
const src = fs.readFileSync(file, 'utf8');
const probe = /function icuSmallNeedsProbe\([^)]*\)\s*\{[^{}]*\}/g;
if (src.match(probe)?.length !== 1) throw Error('Check the ICU probe in this build');
fs.writeFileSync(file, src.replace(probe, 'function icuSmallNeedsProbe(){return false}'));
JS

for dir in "$out/plain" "$out/interactive"; do
  "$canary" compile "$dir/cli.js" --outfile "$dir/qwen-aot"
  "$canary" build --compile --bytecode --format=esm --external @qwen-code/audio-capture \
    "$dir/cli.js" --outfile "$dir/qwen-bytecode"
done
node scripts/startup-benchmark/bun-aot.mjs --repo "$repo" \
  --bun "$bun" --canary "$canary" --bin "$out/plain" \
  --interactive "$out/interactive" --json "$out/results.json"
```

Chaque scénario fait tourner Node, Bun 1.4.5 JIT, Bun canary JIT, bytecode et AOT d'une position vers la gauche par tour. Chaque bras reçoit deux warmups et 20 tours mesurés. Pour un smoke check de 25 exécutions, ajouter `--rounds 1 --warmup 0` et utiliser un fichier de sortie différent. Les caches chauds sont isolés par scénario et par bras. Les exécutions froides démarrent avec des caches frais. Les timings CLI mesurent une frappe visible et la première requête vers un stub de modèle local. Les workers ACP directs mesurent `initialize`, `session/new`, leur temps combiné et le RSS d'initialisation dans un workspace vide et un workspace synthétique avec 31 resources et 90 skills.

Mise en garde sur le cache froid enregistré : ces 500 échantillons sont antérieurs à une correction du harnais. Les bras Bun froids ont tourné avec `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`, ce qui désactive le cache transpiler runtime au lieu de le démarrer vide, tandis que chaque bras Node avait un cache de compilation frais et inscriptible (`NODE_COMPILE_CACHE` pour les bras ACP directs, `enableCompileCache()` sous un `TMPDIR` frais pour les bras `cli-entry.js`). Le coût de population du cache de Bun est donc absent des chiffres froids enregistrés des deux bras JIT dans `headlessCold`, `acpColdEmpty` et `acpColdFixture`. Les bras bytecode et AOT compilés embarquent leur code et n'utilisent jamais ce cache, et aucun chiffre Node n'est affecté. Les exécutions froides pointent désormais Bun vers un répertoire de cache par exécution vide, donc une re-exécution des chiffres JIT froid de Bun inclut ce coût d'écriture et la politique de cache frais ci-dessus vaut pour les deux runtimes.

Le nouveau driver réutilise les helpers de benchmark et écrit `metadata` et `checkpoint4Interleaved20Rounds` avec l'ordre d'exécution, les échantillons bruts, P50/P75/P95 et les comptes d'échecs. Un warmup échoué arrête l'exécution. Les échecs mesurés sont enregistrés dans le JSON et provoquent une sortie non nulle. La pièce jointe préserve les vérifications séparées des Checkpoints 1–3 et les mesures de taille de l'expérience originale. Ces vérifications sont hors des 500 échantillons.

---

## Checkpoint 2 — Compilation de `dist/cli.js` et compatibilité d'installation propre

### Flags de build, timings et tailles

| Variante de build            | Commande / flags                                                                          | Temps de build | Modules | Taille de sortie | Résultat                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------- | -------------: | ------: | ---------------: | ---------------------------------------------------------------- |
| Bun AOT (simple)             | `bun compile dist/cli.js --outfile qwen-aot`                                              |        52,6 s  |   1 248 |        320,9 Mo  | Sortie 0 (269 avertissements)                                    |
| Bun AOT (`--trim`)           | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                  |        60,8 s  |   1 248 |        320,7 Mo  | Sortie 0 (économise seulement 0,2 Mo)                            |
| Exécutable Bun JIT           | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                    |         1,5 s  |   1 193 |        294,3 Mo  | Sortie 0                                                         |
| Bun bytecode (CJS par défaut)| `bun build --compile --bytecode dist/cli.js`                                              |         0,6 s  |       — |              —   | **Sortie 1 :** `await` top-level non supporté en CJS (6 sites chunk) |
| Bun bytecode (ESM)           | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |    18,9 s  |   1 193 |        391,8 Mo  | Sortie 0                                                         |

Avertissements notables du build Bun AOT (269 au total) : `TS100058` regex dynamique (189), `TS100150` imports optionnels non résolus tels que `@qwen-code/audio-capture` (24), `TS100064` `import()` dynamique (20), `TS100096` `createRequire` dynamique (8), `TS100080` hooks `Module.prototype.require` / `_resolveFilename` dans telemetry/tsx (8), `TS100082` chemins `new Worker(...)` inanalysables (7).

### Matrice de compatibilité d'installation propre (`d3691a9c` non modifié hors checkout)

| Surface                                                                         | Node `v24.22.3`           | Bun canary JIT            | Bun AOT (standalone)                                                     | Bun AOT (+ assets siblings)                                              | Échec exact observé / cause racine                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--version` / `--help`                                                          | PASS                      | PASS                      | PASS                                                                     | PASS                                                                     | Sort 0 (`0.30.6`)                                                                                                                                                                                                                                                                    |
| `qwen -p "say hi"`                                                              | PASS                      | PASS                      | PASS (avec avertissement stderr)                                         | PASS (avec avertissement stderr)                                         | Sortie `OK`, sortie 0, stub a reçu la requête ; stderr avertit `Ripgrep not available`                                                                                                                                                                                               |
| Interactif (`ink` & `opentui`)                                                  | PASS                      | PASS                      | **FAIL** (sortie 1)                                                      | **FAIL** (sortie 1)                                                      | `packages/cli/src/startup/icu-check.ts` : `process.config.variables.icu_small` est `undefined` sous Bun, donc il spawn `process.execPath -e ...`. Sous un binaire compilé, `process.execPath` est `qwen-aot`, qui rejette `-e` et abandonne avec une fausse erreur « données ICU complètes manquantes ». |
| PTY (`run_shell_command`)                                                       | PASS (`IS_TTY`)           | PASS (`IS_TTY`)           | PASS (`IS_TTY`)                                                          | PASS (`IS_TTY`)                                                          | La commande shell s'exécute sous un vrai PTY (`test -t 1` affiche `IS_TTY`, sortie 0)                                                                                                                                                                                                |
| `rg` bundled (`grep_search`)                                                    | PASS (`rgExecCount: 2`)   | PASS (`rgExecCount: 3`)   | **FAIL** (`rgExecCount: 0`, fallback JS)                                 | **FAIL** (`rgExecCount: 0`, fallback JS)                                 | `packages/core/src/utils/bundlePaths.ts` : `resolveBundleDir(import.meta.url)` résout `/$bunfs/root`, ne vérifiant jamais `path.dirname(process.execPath)`                                                                                                                            |
| Rust `qwen-session-scan` (fixture JSONL 40 sessions via `qwen serve` + `strace`)| PASS (`execve: 1`, 40/40) | PASS (`execve: 1`, 40/40) | **FAIL** (`execve: 0`, fallback JS silencieux, `native_scanner_unavailable`) | **FAIL** (`execve: 0`, fallback JS silencieux, `native_scanner_unavailable`) | Même cause racine `resolveBundleDir`. Définir `QWEN_SESSION_SCAN_BIN` explicitement réussit (`execve: 1`, `issues: []`, 40/40 identique à Node), prouvant que le binaire Rust fonctionne sous Bun AOT une fois la résolution de chemin corrigée.                                  |
| Relance CLI (`stream-json` + `.env`)                                            | PASS (`input_tokens: 1`)  | PASS (`input_tokens: 1`)  | **FAIL** (`/$bunfs/root/cli.js` injecté comme arg, `input_tokens: 2`)    | **FAIL**                                                                 | `packages/cli/src/utils/relaunch.ts` spawn `process.execPath` avec `process.argv[1]` (`/$bunfs/root/cli.js`), transformant le chemin de script virtuel en argument prompt positionnel.                                                                                               |
| JS Workers (layout `dist/chunks/`)                                              | PASS                      | PASS                      | **FAIL** (`TS100082`)                                                    | **FAIL** (`TS100082`)                                                    | Le reproducer minimal correspondant à `glob.ts` / `fzfWorkerHandle.ts` échoue avec `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'` (sortie 1) lorsqu'il est résolu via `resolveBundleDir(import.meta.url)` depuis un fichier `chunks/`.                            |

---

## Checkpoint 3 — Comportement du démon et de l'ACP

Réutilisation de `scripts/benchmarks/acp-first-session/fixture.mjs` (14 extensions, 90 skills, 3 737 fichiers de resources, 5 prompt hooks).

### 1. Démon `qwen serve --http-bridge` + `POST /session`

| Runtime              | Spawn démon → écoute | `POST /session`                                         | Statut préchauffage | Workers orphelins | `execve` enfant observé                                                  |
| -------------------- | -------------------: | ------------------------------------------------------- | ------------------: | ----------------: | ------------------------------------------------------------------------ |
| Node `v24.22.3`      |               308 ms | HTTP 200                                                | `succeeded`         |               0   | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`           |
| Bun canary JIT       |               378 ms | HTTP 200                                                | `succeeded`         |               0   | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`            |
| Bun AOT (non modifié)|    **37 ms (-88,0%)**| **HTTP 500** (`agent channel closed during initialize`) | `failed`            |               0   | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**Blocker :** `packages/acp-bridge/src/spawnChannel.ts` (et `acp-standby-controller.ts`) spawn `process.execPath` avec `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]`. Sous un binaire AOT compilé, passer les flags V8/Bun et `/$bunfs/root/cli.js` à `qwen-aot` casse le démarrage enfant avant l'`initialize` ACP.

### 2. Cycle de vie direct du worker ACP froid (`--acp --experimental-acp`)

Contournement du bug argv de `spawnChannel.ts` en spawnant chaque runtime/exécutable directement avec `--acp --experimental-acp` et `QWEN_CODE_NO_RELAUNCH=true` sur la fixture `acp-first-session` :

- **Les 5 bras ont réussi 100% des vérifications de cycle de vie :** `initialize`, `session/new`, `session/cancel` en cours de vol (`stopReason: "cancelled"`), `session/load` (`ok: true`), et arrêt gracieux stdin-EOF (`code: 0`, **0 PIDs orphelins**).
- **Hits de standby rapportés séparément (démon Node, 3 tours sur la même fixture) :**
  - `POST /session` froid (`QWEN_SERVE_PREHEAT_BRIDGE=0`) : `2 466 / 2 514 / 2 552 ms` (médiane **2 514 ms**)
  - Hit standby chaud (`preheat.status === "succeeded"`) : `160 / 178 / 198 ms` (médiane **178 ms**)
  - Worker ACP Bun AOT **froid** direct (0 hits standby, P50 sur 20 tours) : `initialize` **130,0 ms**, `spawn → session/new` **172,5 ms**, numériquement proche du hit standby Node chaud ci-dessus sans maintenir un processus standby idle en mémoire. Les périmètres diffèrent : `172,5 ms` couvre uniquement le spawn direct du worker, tandis que `178 ms` est la latence `POST /session` du démon incluant HTTP et le dispatch standby, et le bras AOT ne peut pas être mesuré à travers le démon du tout car il retourne HTTP 500 (section 1). Lire ceci comme une comparaison numérique, pas comme une performance de bout en bout équivalente.

---

## Checkpoint 4 — Résultats du benchmark entrelacé sur 20 tours

Chaque scénario a exécuté **20 tours entrelacés** sur les 5 bras (`node`, `bun-1.4.5-jit`, `bun-canary-jit`, `bun-canary-bytecode`, `bun-canary-aot`), en tournant l'ordre des bras d'1 position vers la gauche à chaque tour pour annuler la dérive de l'hôte. **Le compte d'échecs était 0/20 sur chaque bras et chaque scénario (500/500 exécutions réussies).**

### Démarrage interactif (`ink`, cache chaud par bras, 2 warmups + 20 tours)

| Bras                                      |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | Échecs |
| ----------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | -----: |
| Node `v24.22.3` (`cli-entry.js`)          | 1 555,6 / 2 798,4 ms |         903,7 / 1 526,4 ms |     363,5 / 374,9 Mo |            0/20 |      0 |
| Bun `1.4.5` JIT (`cli-entry.js`)          | 1 262,1 / 2 469,5 ms |         861,2 / 1 530,1 ms |     354,8 / 379,7 Mo |            0/20 |      0 |
| Bun `1.5.0-canary.1` JIT (`cli-entry.js`) | 1 196,8 / 2 491,6 ms |         809,5 / 1 467,2 ms |     333,9 / 346,3 Mo |            0/20 |      0 |
| Bun `1.5.0-canary.1` bytecode\*           |   664,8 / 1 556,2 ms |           214,7 / 437,7 ms |     286,3 / 307,1 Mo |            4/20 |      0 |
| **Bun `1.5.0-canary.1` AOT\***            | **283,1 / 536,0 ms** |        **99,7 / 169,4 ms** | **168,3 / 170,9 Mo** |        **5/20** |    **0** |

- **Investigation P95 :** Les tours 10–11 ont été le plus grand burst de charge hôte partagé entre les cinq bras (Node est passé de ~1 550 ms à 2 826 ms ; AOT est passé de ~280 ms à 532–611 ms). Le tour 7 était un burst plus léger de la même forme — chaque bras a monté ensemble par rapport à sa propre médiane (Node +13%, Bun 1.4.5 +49%, Bun canary JIT +27%, bytecode +42%, AOT 376 ms = +33%) — donc cela se lit comme de la contention hôte plutôt qu'une queue spécifique à l'AOT. Même au P95, Bun AOT est resté **80,8% plus rapide que Node** et **78,5% plus rapide que Bun canary JIT**. Sur les 17 autres tours, Bun AOT est resté dans 274–305 ms. La contention ici est inférée de la montée synchronisée par tour entre les bras ; le jeu de données n'enregistre aucun moniteur de charge hôte.
- **Note `screenChanged` :** Le harnais a détecté un remplacement de texte après que le prompt soit devenu typable dans 4/20 exécutions bytecode, 5/20 exécutions AOT et 0/20 exécutions Node. Le flag seul ne peut pas dire ce qui a causé le changement ou s'il a affecté l'entrée utilisateur.

### Headless `qwen -p "say hi"` (20 tours chacun, cache chaud et froid)

| Bras                          | `firstRequestMs` chaud P50 / P95 | `totalMs` chaud P50 / P95 | `peakRssMb` chaud P50 / P95 | `firstRequestMs` froid P50 / P95 | `peakRssMb` froid P50 / P95 |
| ----------------------------- | -------------------------------: | ------------------------: | --------------------------: | -------------------------------: | --------------------------: |
| Node `v24.22.3`               |               616,6 / 808,6 ms  |     1 357,3 / 1 757,4 ms  |          257,8 / 278,7 Mo   |               925,7 / 992,4 ms   |          258,4 / 280,1 Mo   |
| Bun `1.4.5` JIT               |               568,9 / 955,7 ms  |     1 144,9 / 1 679,0 ms  |          460,4 / 510,7 Mo   |             1 229,7 / 1 297,6 ms |          458,6 / 510,5 Mo   |
| Bun `1.5.0-canary.1` JIT      |               526,9 / 707,5 ms  |     1 082,4 / 1 448,9 ms  |          374,4 / 493,7 Mo   |             1 101,3 / 1 175,7 ms |          409,7 / 485,7 Mo   |
| Bun `1.5.0-canary.1` bytecode |               188,9 / 257,9 ms  |         616,0 / 970,4 ms  |          363,4 / 439,7 Mo   |               186,2 / 195,7 ms   |          358,9 / 442,3 Mo   |
| **Bun `1.5.0-canary.1` AOT**  |             **74,5 / 127,6 ms** |     **354,6 / 574,7 ms**  |       **212,8 / 253,2 Mo**  |              **75,9 / 86,1 ms**  |      **206,7 / 252,1 Mo**   |

Noter que Bun JIT lancé via `scripts/cli-entry.js` spawn un enfant `bun --expose-gc dist/cli.js` (deux processus Bun), ce qui explique son `peakRssMb` d'arbre de processus plus élevé (~374–460 Mo) comparé au chemin `cli-entry.js` monoprocessus de Node (258 Mo) et à l'exécutable unique Bun AOT (207–213 Mo).

### Démarrage du worker ACP froid (cache frais par exécution, 0 hits standby, 20 tours chacun)

| Bras                                            | `initialize` vide P50 / P95 | `initRssMb` vide P50 | `initialize` fixture P50 / P95 | `session/new` fixture P50 | Total fixture P50 / P95 | `initRssMb` fixture P50 / P95 |
| ----------------------------------------------- | --------------------------: | --------------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3` (`--expose-gc cli.js`)          |     1 185,6 / 1 231,4 ms   |              227,1 Mo |       1 239,7 / 1 258,8 ms   |                  92,3 ms  |   1 333,8 / 1 379,4 ms  |              239,2 / 260,1 Mo |
| Bun `1.4.5` JIT (`--expose-gc cli.js`)          |     1 643,8 / 1 732,9 ms   |              211,9 Mo |       1 672,4 / 1 748,0 ms   |                 103,1 ms  |   1 777,7 / 1 851,8 ms  |              224,2 / 225,2 Mo |
| Bun `1.5.0-canary.1` JIT (`--expose-gc cli.js`) |     1 500,6 / 1 590,8 ms   |              201,1 Mo |       1 518,0 / 1 585,1 ms   |                 102,5 ms  |   1 622,6 / 1 693,9 ms  |              211,2 / 215,8 Mo |
| Bun `1.5.0-canary.1` bytecode                   |         268,3 / 288,9 ms   |              177,9 Mo |           314,6 / 324,7 ms   |                  79,4 ms  |       397,5 / 411,0 ms  |              197,1 / 198,1 Mo |
| **Bun `1.5.0-canary.1` AOT**                    |     **121,9 / 137,0 ms**   |          **112,7 Mo** |       **130,0 / 137,9 ms**   |               **39,6 ms** |   **172,5 / 181,1 ms**  |          **118,0 / 118,4 Mo** |

`Total fixture` est `totalToSessionNewMs`. Tel que enregistré ici, il couvrait spawn → réponse `session/new`, donc il couvre aussi le parcours `/proc` et la lecture RSS effectués entre les deux requêtes — l'intervalle que les colonnes `initialize` et `session/new` excluent individuellement. Soustraire les P50 publiés borne cet intervalle à 1,8 ms (Node), 2,2 ms (Bun 1.4.5 JIT), 2,1 ms (Bun canary JIT), 3,5 ms (bytecode) et 2,9 ms (AOT), soit 0,1%–1,7% de chaque valeur combinée ; étant une différence de médianes, cela borne la magnitude plutôt que de rapporter une médiane par échantillon. Le harnais rapporte désormais `initializeMs + sessionNewMs`, donc les valeurs combinées d'une re-exécution seront d'autant plus basses.

### Attribution bytecode vs AOT

Comparer `bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot` borne combien du gain total est déjà disponible avant le code machine AOT, mais cela **n'isole pas** le parsing de source. Trois différences observées au niveau du build accompagnent les bras compilés :

1. **Forme du processus.** Les bras JIT lancent `scripts/cli-entry.js`, qui spawn un second processus (`bun --expose-gc dist/cli.js`) ; `qwen-bytecode` et `qwen-aot` sont des exécutables standalone uniques, donc une partie du delta est un spawn de moins et son RSS.
2. **Configuration de build.** Les bras compilés viennent de commandes différentes — `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture` (1 193 modules) versus `bun compile` (1 248 modules) — et aucun n'exécute l'arbre `dist/` simple que les bras JIT interprètent, donc les différences de bundling sont mélangées dans le delta.
3. **Contournement ICU interactif.** Les bras bytecode et AOT interactifs tournent avec le contournement expérimental `icuSmallNeedsProbe` (Checkpoint 2) ; les bras JIT non.

Parts P50 mesurées de la réduction totale de latence Bun JIT → AOT :

| Scénario                                 | JIT → bytecode → AOT       | Part bytecode | Part AOT du reste |
| ---------------------------------------- | -------------------------- | ------------: | ----------------: |
| TTI interactif (chaud)                   | 1 196,8 → 664,8 → 283,1 ms |        58,2%  |            57,4%  |
| `-p` première requête (chaud)            | 526,9 → 188,9 → 74,5 ms    |        74,7%  |            60,6%  |
| `-p` première requête (froid)            | 1 101,3 → 186,2 → 75,9 ms  |        89,3%  |            59,2%  |
| ACP froid `initialize` (vide)            | 1 500,6 → 268,3 → 121,9 ms |        89,4%  |            54,6%  |
| ACP froid `initialize` (fixture)         | 1 518,0 → 314,6 → 130,0 ms |        86,7%  |            58,7%  |
| ACP froid spawn → `session/new` (fixture)| 1 622,6 → 397,5 → 172,5 ms |        84,5%  |            56,6%  |

Étant donné les trois différences ci-dessus, lire la part bytecode (**58,2%–89,4%**) comme une borne supérieure de ce que sauter le parsing de source seul explique, pas comme une mesure parsing uniquement ; l'AOT supprime ensuite **55%–61%** supplémentaires du temps restant dans chaque scénario.

- **Mémoire :** Le bytecode ne réduit que 7%–14% du RSS de readiness (interactive `rssMb`, ACP `initRssMb`) vs Bun JIT (et augmente même la taille du binaire à 391,8 Mo), tandis que l'AOT fait baisser le RSS de readiness de **44%–50% vs Bun JIT** (et **50%–54% vs Node**) en éliminant le compilateur JIT, les caches bytecode et les structures de profiling runtime.

---

## Checkpoint 5 — Décision et plan de suivi

**Décision : Résoudre les cinq blockers de compatibilité et vérifier le CLI standalone sur Bun stable avant d'offrir une preview AOT opt-in.**

Séquence de suivi concrète (en conservant l'installation npm et le Node.js par défaut) :

1. **Corrections runtime de l'exécutable standalone (requises avant toute preview) :**
   - Garder `packages/cli/src/startup/icu-check.ts` pour que Bun (qui embarque ICU complet) saute la sonde subprocessus Node `small-icu`.
   - Mettre à jour `packages/core/src/utils/bundlePaths.ts` pour que les exécutables standalone Bun compilés (`Bun.isStandaloneExecutable`) ancrent les recherches d'assets siblings (`vendor/`, `bundled/`, `locales/`, `opentui-assets/`, `web-shell/`) sur `path.dirname(process.execPath)`.
   - Apprendre à `packages/acp-bridge/src/spawnChannel.ts`, `packages/cli/src/serve/acp-standby-controller.ts`, et `packages/cli/src/utils/relaunch.ts` à omettre les flags exec Node/Bun et `argv[1]` (`/$bunfs/...`) quand `process.execPath` est un exécutable standalone compilé.
   - Résoudre les scripts worker JS (`glob-search-worker.js`, `fzfWorker.js`, `mod-worker.js`) explicitement pour les builds compilés (soit des entrypoints statiques, soit des workers disque avec `--aot-allow-code-from-disk`).
2. **Épinglage amont et expansion de plateforme (reste du travail Checkpoint 5) :**
   - Épingler une version Bun stable et relancer les vérifications de compatibilité et de performance avec `bun compile`. Garder les binaires canary hors des pipelines de release.
   - Répéter l'évaluation appariée sur 20 tours sur **macOS arm64**, vérifier l'installation propre / la mise à jour / le rollback, et benchmarker le layout guidé par profil (`--aot-record-order` / `--aot-order`) séparément de l'AOT simple.
   - Évaluer si le compromis de taille installée de **+139 Mo (+48,4%)** (426,0 Mo vs 287,0 Mo) est acceptable pour un artifact standalone opt-in.