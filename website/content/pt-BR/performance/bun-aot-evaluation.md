# Avaliação de Startup e Memória com Bun AOT (Linux x64)


- **Issue:** [#21268](https://github.com/QwenLM/qwen-code/issues/21268) (follow-up de [#11607](https://github.com/QwenLM/qwen-code/issues/11607))
- **Commit avaliado:** `d3691a9c7d77108638beaff5db0f9f1440800c86` (revisão de origem para todas as medições, anteriores à sincronização subsequente com `main`)
- **Host:** Linux x64 (`5.10.134-19.3.1.al8.x86_64`), 4 vCPUs (`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`), 16 GB RAM
- **Runtimes fixados:**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c` (baseline JIT estável sem `--aot` / `bun compile`)
  - Bun `1.5.0-canary.1+9749a871a` (compilador AOT experimental via `bun compile` / `bun build --compile --aot`)
- **Renderer:** `ink` (fixado via `QWEN_TUI_RENDERER=ink`)
- **Dataset bruto:** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## Resumo executivo e recomendação

**O experimento no Linux x64 superou as metas de startup e memória, mas cinco problemas de compatibilidade ainda bloqueiam um preview.** Alcançar um prompt interativo em 283 ms exigiu um workaround experimental de ICU. Um worker ACP lançado diretamente alcançou `session/new` em 172,5 ms, mas `POST /session` através do daemon AOT não modificado retornou HTTP 500.

| Métrica (20 rodadas intercaladas)                      | Meta vs Node | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary bytecode P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ------------------------------------------------------ | -----------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| TTI interativo (warm, `ink`)\*                         |  -20% a -40% |          1.555,6 ms |         1.196,8 ms |                664,8 ms |       **283,1 ms** |           **-81,8%** |     **-76,3%** |
| RSS da árvore de processos interativa (warm)\*         |  -15% a -30% |            363,5 MB |           333,9 MB |                286,3 MB |       **168,3 MB** |           **-53,7%** |     **-49,6%** |
| `qwen -p` primeira requisição (warm)                   |  -20% a -40% |            616,6 ms |           526,9 ms |                188,9 ms |        **74,5 ms** |           **-87,9%** |     **-85,9%** |
| `qwen -p` primeira requisição (cold)                   |  -20% a -40% |            925,7 ms |         1.101,3 ms |                186,2 ms |        **75,9 ms** |           **-91,8%** |     **-93,1%** |
| Worker ACP cold `initialize` (vazio)                   |  -20% a -40% |          1.185,6 ms |         1.500,6 ms |                268,3 ms |       **121,9 ms** |           **-89,7%** |     **-91,9%** |
| Worker ACP cold `initialize` (31 recursos / 90 skills) |  -20% a -40% |          1.239,7 ms |         1.518,0 ms |                314,6 ms |       **130,0 ms** |           **-89,5%** |     **-91,4%** |
| RSS do worker ACP cold em `initialize` (fixture)       |            — |            239,2 MB |           211,2 MB |                197,1 MB |       **118,0 MB** |           **-50,7%** |     **-44,2%** |
| Tamanho instalado equivalente (binário + assets)       |            — |            287,0 MB |           319,7 MB |                496,9 MB |       **426,0 MB** | **+48,4%** (+139 MB) |         +33,3% |

\* _Medições interativas para Bun bytecode e Bun AOT usam um bypass de 1 linha exclusivo do experimento no chunk copiado de `dist/` para `icuSmallNeedsProbe`, para que a UI interativa possa iniciar; o `d3691a9c` não modificado aborta a inicialização interativa em executáveis standalone (veja Checkpoint 2). Todos os números de `-p` e ACP usam o `d3691a9c` não modificado._

**Recomendação (Checkpoint 5 — GO condicional):**

1. **Vale a pena prosseguir como um preview standalone opt-in**, porque a latência de startup medida cai ~82%–92% e o RSS de prontidão cai ~50%–54%, muito além da barra de 20–40% / 15–30%. Um worker ACP Bun AOT cold alcança `session/new` em **172,5 ms** no fixture de 31 recursos / 90 skills, numericamente próximo de um hit de standby Node warm (**178 ms**) sem overhead de memória de standby. Os dois números não são a mesma medição — `172,5 ms` mede o spawn direto do worker até `session/new`, enquanto `178 ms` é a resposta `POST /session` do daemon servida de um worker standby pré-aquecido — e nenhum caminho end-to-end do daemon AOT foi medido, porque o daemon AOT não modificado retorna HTTP 500 (Checkpoint 3).
2. **Não publique ainda** até que:
   - Todos os cinco bloqueadores de compatibilidade de executável standalone documentados nos Checkpoints 2–3 sejam corrigidos (sonda ICU, `resolveBundleDir` para assets irmãos / scanner Rust / ripgrep, spawn de filho ACP do daemon, argv de relançamento do CLI e carregamento de worker JS a partir de `dist/chunks/`).
   - Valide o Qwen Code com uma versão estável fixa do Bun. O [Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0) foi lançado após a execução original. Seu comando experimental `bun compile` compilou e executou um programa mínimo para Linux x64. As medições do Qwen Code abaixo usam o canary.
   - A validação de follow-up repita esta suíte no **macOS arm64**, teste instalação limpa / upgrade / rollback, e avalie layout guiado por perfil (`--aot-record-order` / `--aot-order`) separadamente contra AOT simples.
3. Mantenha a instalação npm e o runtime padrão Node.js inalterados.

---

## Checkpoint 1 — Baseline reproduzível no Linux x64

Estendeu `scripts/startup-benchmark/{lib,benchmark,proxies}.mjs` (com testes unitários em `scripts/tests/startup-benchmark.test.js`) para lançar ambos os entrypoints JavaScript (via Node ou `--base-runtime` / `--head-runtime`) e executáveis standalone diretamente, fixar `--renderer <ink|opentui>`, isolar cache warm vs cold do transpiler Bun (`BUN_RUNTIME_TRANSPILER_CACHE_PATH`), e reportar P50/P75/P95.

### Baseline de ruído Node-vs-Node (10 pares, cache warm, `ink`)

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| Modo e métrica               | Base P50 / P75 / P95     | Head P50 / P75 / P95     | Δ mediana pareada | Vitórias Head |
| ---------------------------- | ------------------------ | ------------------------ | ----------------: | ------------: |
| `ttiMs` interativo           | 2.410 / 2.454 / 2.542 ms | 2.439 / 2.505 / 2.572 ms |  +23 ms (~1,0%) |          3/10 |
| `firstContentMs` interativo  | 1.335 / 1.358 / 1.391 ms | 1.317 / 1.391 / 1.476 ms |   +9 ms (~0,7%) |          5/10 |
| `rssMb` interativo           | 366 / 377 / 379 MB       | 371 / 376 / 378 MB       |            0 MB |          5/10 |
| `firstRequestMs` headless    | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |   +1 ms (~0,2%) |          4/10 |
| `totalMs` headless           | 1.333 / 1.336 / 1.355 ms | 1.342 / 1.355 / 1.426 ms |  +10 ms (~0,7%) |          3/10 |
| `peakRssMb` headless         | 268 / 279 / 281 MB       | 267 / 277 / 279 MB       |            0 MB |          7/10 |

O ruído baseline é `<= 1%` em todas as métricas de latência e RSS (`screenChanged`: 0/10 em ambos os braços). Cada execução confirmou a visibilidade do keystroke `Z` digitado no modo interativo e o recebimento stub da primeira requisição no modo `-p`.

### Regenerar as 500 amostras do Checkpoint 4

Execute a partir da raiz do repositório com os scripts e dependências deste PR no Linux x64. Aponte `repo` para um checkout separado da revisão a medir, com um build normal e `npm run bundle` concluídos lá. Use as versões acima e `d3691a9c` para a configuração histórica. Este é um experimento manual fora do build e CI.

Os comandos abaixo preparam dois conjuntos de binários para aquela revisão. Apenas a cópia interativa descartável ignora a sonda ICU. Execuções headless e ACP usam o build não modificado. Ao testar uma revisão que corrige a sonda, pule o patch e aponte `--interactive` para `"$out/plain"` também.

```bash
set -e
# Defina estes para o checkout com dist/ construído, Bun 1.4.5 e o canary AOT.
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# Apenas na cópia interativa descartável de d3691a9c.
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

Cada cenário rotaciona Node, Bun 1.4.5 JIT, Bun canary JIT, bytecode e AOT uma posição à esquerda por rodada. Cada braço recebe dois warmups e 20 rodadas medidas. Para uma verificação smoke de 25 execuções, adicione `--rounds 1 --warmup 0` e use um arquivo de saída diferente. Caches warm são isolados por cenário e braço. Execuções cold começam com caches novos. Os tempos do CLI medem um keystroke visível e a primeira requisição a um stub de modelo local. Workers ACP diretos medem `initialize`, `session/new`, seu tempo combinado e RSS de inicialização tanto em um workspace vazio quanto em um workspace sintético com 31 recursos e 90 skills.

Caveat de cache cold registrado: essas 500 amostras precedem uma correção do harness. Os braços Bun cold rodaram com `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`, que desabilita o cache do transpiler de runtime em vez de iniciá-lo vazio, enquanto cada braço Node tinha um cache de compilação gravável novo (`NODE_COMPILE_CACHE` para os braços ACP diretos, `enableCompileCache()` sob um `TMPDIR` novo para os braços `cli-entry.js`). O custo de população do cache do Bun está, portanto, ausente dos números cold registrados dos dois braços JIT em `headlessCold`, `acpColdEmpty` e `acpColdFixture`. Os braços compilados de bytecode e AOT embutem seu código e nunca usam esse cache, e nenhum número do Node é afetado. Execuções cold agora apontam o Bun para um diretório de cache vazio por execução, então uma nova execução dos números JIT Bun cold inclui esse custo de escrita e a política de cache novo acima vale para ambos os runtimes.

O novo driver reutiliza os helpers de benchmark e escreve `metadata` e `checkpoint4Interleaved20Rounds` com a ordem de execução, amostras brutas, P50/P75/P95 e contagens de falha. Um warmup com falha interrompe a execução. Falhas medidas são registradas no JSON e causam saída diferente de zero. O anexo preserva as verificações separadas dos Checkpoints 1–3 e medições de tamanho do experimento original. Essas verificações estão fora das 500 amostras.

---

## Checkpoint 2 — Compilação de `dist/cli.js` e compatibilidade de instalação limpa

### Flags de build, tempos e tamanhos

| Variante de build            | Comando / flags                                                                             | Tempo de build | Módulos | Tamanho de saída | Resultado                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------- | -------------: | ------: | ---------------: | ------------------------------------------------------------------ |
| Bun AOT (simples)            | `bun compile dist/cli.js --outfile qwen-aot`                                                |       52,6 s  |   1.248 |      320,9 MB    | Saída 0 (269 avisos)                                               |
| Bun AOT (`--trim`)           | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                    |       60,8 s  |   1.248 |      320,7 MB    | Saída 0 (economiza apenas 0,2 MB)                                  |
| Executável Bun JIT           | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                      |        1,5 s  |   1.193 |      294,3 MB    | Saída 0                                                            |
| Bun bytecode (CJS padrão)    | `bun build --compile --bytecode dist/cli.js`                                                |        0,6 s  |       — |              —   | **Saída 1:** `await` no nível superior não suportado em CJS (6 chunks) |
| Bun bytecode (ESM)           | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |     18,9 s  |   1.193 |      391,8 MB    | Saída 0                                                            |

Avisos notáveis do build Bun AOT (269 no total): `TS100058` regex dinâmico (189), `TS100150` imports opcionais não resolvidos como ` @qwen-code/audio-capture` (24), `TS100064` `import()` dinâmico (20), `TS100096` `createRequire` dinâmico (8), `TS100080` hooks `Module.prototype.require` / `_resolveFilename` em telemetry/tsx (8), `TS100082` caminhos `new Worker(...)` não analisáveis (7).

### Matriz de compatibilidade de instalação limpa (`d3691a9c` não modificado fora do checkout)

| Superfície                                                                      | Node `v24.22.3`           | Bun canary JIT            | Bun AOT (standalone)                                                     | Bun AOT (+ assets irmãos)                                                | Falha observada exata / causa raiz                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--version` / `--help`                                                          | PASS                      | PASS                      | PASS                                                                     | PASS                                                                     | Sai com 0 (`0.30.6`)                                                                                                                                                                                                                                                                 |
| `qwen -p "say hi"`                                                              | PASS                      | PASS                      | PASS (com aviso no stderr)                                               | PASS (com aviso no stderr)                                               | Saída `OK`, saída 0, stub recebeu requisição; stderr avisa `Ripgrep not available`                                                                                                                                                                                                    |
| Interativo (`ink` e `opentui`)                                                  | PASS                      | PASS                      | **FAIL** (saída 1)                                                       | **FAIL** (saída 1)                                                       | `packages/cli/src/startup/icu-check.ts`: `process.config.variables.icu_small` é `undefined` sob Bun, então spawna `process.execPath -e ...`. Sob um binário compilado, `process.execPath` é `qwen-aot`, que rejeita `-e` e aborta com um erro falso de "faltando dados completos de ICU". |
| PTY (`run_shell_command`)                                                       | PASS (`IS_TTY`)           | PASS (`IS_TTY`)           | PASS (`IS_TTY`)                                                          | PASS (`IS_TTY`)                                                          | Comando shell executa sob um PTY real (`test -t 1` imprime `IS_TTY`, saída 0)                                                                                                                                                                                                        |
| `rg` empacotado (`grep_search`)                                                 | PASS (`rgExecCount: 2`)   | PASS (`rgExecCount: 3`)   | **FAIL** (`rgExecCount: 0`, fallback JS)                                 | **FAIL** (`rgExecCount: 0`, fallback JS)                                 | `packages/core/src/utils/bundlePaths.ts`: `resolveBundleDir(import.meta.url)` resolve `/$bunfs/root`, nunca verificando `path.dirname(process.execPath)`                                                                                                                              |
| Rust `qwen-session-scan` (fixture JSONL de 40 sessões via `qwen serve` + `strace`) | PASS (`execve: 1`, 40/40) | PASS (`execve: 1`, 40/40) | **FAIL** (`execve: 0`, fallback JS silencioso, `native_scanner_unavailable`) | **FAIL** (`execve: 0`, fallback JS silencioso, `native_scanner_unavailable`) | Mesma causa raiz `resolveBundleDir`. Definir `QWEN_SESSION_SCAN_BIN` explicitamente funciona (`execve: 1`, `issues: []`, 40/40 idêntico ao Node), provando que o binário Rust funciona sob Bun AOT quando a resolução de caminho é corrigida.                                        |
| Relançamento do CLI (`stream-json` + `.env`)                                    | PASS (`input_tokens: 1`)  | PASS (`input_tokens: 1`)  | **FAIL** (`/$bunfs/root/cli.js` injetado como arg, `input_tokens: 2`)    | **FAIL**                                                                 | `packages/cli/src/utils/relaunch.ts` spawna `process.execPath` com `process.argv[1]` (`/$bunfs/root/cli.js`), transformando o caminho virtual do script em um argumento posicional de prompt.                                                                                          |
| Workers JS (layout `dist/chunks/`)                                              | PASS                      | PASS                      | **FAIL** (`TS100082`)                                                    | **FAIL** (`TS100082`)                                                    | Reproduutor mínimo correspondendo a `glob.ts` / `fzfWorkerHandle.ts` falha com `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'` (saída 1) quando resolvido via `resolveBundleDir(import.meta.url)` a partir de um arquivo `chunks/`.                                 |

---

## Checkpoint 3 — Comportamento do daemon e ACP

Reutilizou `scripts/benchmarks/acp-first-session/fixture.mjs` (14 extensões, 90 skills, 3.737 arquivos de recursos, 5 prompt hooks).

### 1. Daemon `qwen serve --http-bridge` + `POST /session`

| Runtime              | Spawn do daemon → listen | `POST /session`                                         | Status do preheat | Workers órfãos | `execve` filho observado                                                 |
| -------------------- | -----------------------: | ------------------------------------------------------- | ----------------: | -------------: | ------------------------------------------------------------------------ |
| Node `v24.22.3`      |                   308 ms | HTTP 200                                                | `succeeded`       |              0 | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`           |
| Bun canary JIT       |                   378 ms | HTTP 200                                                | `succeeded`       |              0 | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`            |
| Bun AOT (não modificado) |     **37 ms (-88,0%)** | **HTTP 500** (`agent channel closed during initialize`) | `failed`          |              0 | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**Bloqueador:** `packages/acp-bridge/src/spawnChannel.ts` (e `acp-standby-controller.ts`) spawna `process.execPath` com `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]`. Sob um binário AOT compilado, passar flags V8/Bun e `/$bunfs/root/cli.js` para `qwen-aot` quebra a inicialização do filho antes do `initialize` do ACP.

### 2. Ciclo de vida direto do worker ACP cold (`--acp --experimental-acp`)

Contornando o bug de argv do `spawnChannel.ts` ao spawnar cada runtime/executável diretamente com `--acp --experimental-acp` e `QWEN_CODE_NO_RELAUNCH=true` no fixture `acp-first-session`:

- **Todos os 5 braços passaram 100% das verificações de ciclo de vida:** `initialize`, `session/new`, `session/cancel` em meio à execução (`stopReason: "cancelled"`), `session/load` (`ok: true`), e shutdown gracioso por stdin-EOF (`code: 0`, **0 PIDs órfãos**).
- **Hits de standby reportados separadamente (daemon Node, 3 rodadas no mesmo fixture):**
  - `POST /session` cold (`QWEN_SERVE_PREHEAT_BRIDGE=0`): `2.466 / 2.514 / 2.552 ms` (mediana **2.514 ms**)
  - Hit de standby warm (`preheat.status === "succeeded"`): `160 / 178 / 198 ms` (mediana **178 ms**)
  - Worker ACP Bun AOT **cold** direto (0 hits de standby, P50 de 20 rodadas): `initialize` **130,0 ms**, `spawn → session/new` **172,5 ms**, numericamente próximo do hit de standby Node warm acima sem manter um processo standby ocioso na memória. Os limites diferem: `172,5 ms` cobre apenas o spawn direto do worker, enquanto `178 ms` é a latência `POST /session` do daemon incluindo HTTP e despacho de standby, e o braço AOT não pode ser medido através do daemon de forma alguma porque retorna HTTP 500 (seção 1). Leia como comparação numérica, não como desempenho end-to-end equivalente.

---

## Checkpoint 4 — Resultados do benchmark de 20 rodadas intercaladas

Cada cenário executou **20 rodadas intercaladas** em todos os 5 braços (`node`, `bun-1.4.5-jit`, `bun-canary-jit`, `bun-canary-bytecode`, `bun-canary-aot`), rotacionando a ordem dos braços à esquerda em 1 a cada rodada para cancelar drift do host. **Contagem de falhas foi 0/20 em todos os braços e todos os cenários (500/500 execuções bem-sucedidas).**

### Startup interativo (`ink`, cache warm por braço, 2 warmups + 20 rodadas)

| Braço                                     |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | Falhas |
| ----------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | -----: |
| Node `v24.22.3` (`cli-entry.js`)          | 1.555,6 / 2.798,4 ms |         903,7 / 1.526,4 ms |     363,5 / 374,9 MB |            0/20 |      0 |
| Bun `1.4.5` JIT (`cli-entry.js`)          | 1.262,1 / 2.469,5 ms |         861,2 / 1.530,1 ms |     354,8 / 379,7 MB |            0/20 |      0 |
| Bun `1.5.0-canary.1` JIT (`cli-entry.js`) | 1.196,8 / 2.491,6 ms |         809,5 / 1.467,2 ms |     333,9 / 346,3 MB |            0/20 |      0 |
| Bun `1.5.0-canary.1` bytecode\*           |   664,8 / 1.556,2 ms |           214,7 / 437,7 ms |     286,3 / 307,1 MB |            4/20 |      0 |
| **Bun `1.5.0-canary.1` AOT\***            | **283,1 / 536,0 ms** |        **99,7 / 169,4 ms** | **168,3 / 170,9 MB** |        **5/20** |  **0** |

- **Investigação P95:** As rodadas 10–11 foram a maior rajada de carga do host compartilhada entre todos os cinco braços (Node subiu de ~1.550 ms para 2.826 ms; AOT subiu de ~280 ms para 532–611 ms). A rodada 7 foi uma rajada mais suave da mesma forma — cada braço subiu junto em relação à sua própria mediana (Node +13%, Bun 1.4.5 +49%, Bun canary JIT +27%, bytecode +42%, AOT 376 ms = +33%) — então se lê como contenção do host em vez de uma cauda específica do AOT. Mesmo no P95, Bun AOT permaneceu **80,8% mais rápido que Node** e **78,5% mais rápido que Bun canary JIT**. Nas outras 17 rodadas, Bun AOT ficou dentro de 274–305 ms. A contenção aqui é inferida pela subida sincronizada por rodada entre os braços; o dataset não registra monitor de carga do host.
- **Nota sobre `screenChanged`:** O harness detectou substituição de texto após o prompt se tornar digitável em 4/20 execuções bytecode, 5/20 execuções AOT e 0/20 execuções Node. A flag sozinha não pode nos dizer o que causou a mudança ou se afetou a entrada do usuário.

### Headless `qwen -p "say hi"` (20 rodadas cada, cache warm e cold)

| Braço                         | Warm `firstRequestMs` P50 / P95 | Warm `totalMs` P50 / P95 | Warm `peakRssMb` P50 / P95 | Cold `firstRequestMs` P50 / P95 | Cold `peakRssMb` P50 / P95 |
| ----------------------------- | ------------------------------: | -----------------------: | -------------------------: | ------------------------------: | -------------------------: |
| Node `v24.22.3`               |                616,6 / 808,6 ms |     1.357,3 / 1.757,4 ms |           257,8 / 278,7 MB |                925,7 / 992,4 ms |           258,4 / 280,1 MB |
| Bun `1.4.5` JIT               |                568,9 / 955,7 ms |     1.144,9 / 1.679,0 ms |           460,4 / 510,7 MB |            1.229,7 / 1.297,6 ms |           458,6 / 510,5 MB |
| Bun `1.5.0-canary.1` JIT      |                526,9 / 707,5 ms |     1.082,4 / 1.448,9 ms |           374,4 / 493,7 MB |            1.101,3 / 1.175,7 ms |           409,7 / 485,7 MB |
| Bun `1.5.0-canary.1` bytecode |                188,9 / 257,9 ms |         616,0 / 970,4 ms |           363,4 / 439,7 MB |                186,2 / 195,7 ms |           358,9 / 442,3 MB |
| **Bun `1.5.0-canary.1` AOT**  |             **74,5 / 127,6 ms** |     **354,6 / 574,7 ms** |       **212,8 / 253,2 MB** |              **75,9 / 86,1 ms** |       **206,7 / 252,1 MB** |

Note que o Bun JIT lançado via `scripts/cli-entry.js` spawna um filho `bun --expose-gc dist/cli.js` (dois processos Bun), o que explica seu `peakRssMb` de árvore de processos mais alto (~374–460 MB) comparado ao caminho `cli-entry.js` de processo único do Node (258 MB) e ao executável único do Bun AOT (207–213 MB).

### Startup do worker ACP cold (cache novo por execução, 0 hits de standby, 20 rodadas cada)

| Braço                                           | `initialize` vazio P50 / P95 | `initRssMb` vazio P50 | `initialize` fixture P50 / P95 | `session/new` fixture P50 | Total fixture P50 / P95 | `initRssMb` fixture P50 / P95 |
| ----------------------------------------------- | ---------------------------: | --------------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3` (`--expose-gc cli.js`)          |         1.185,6 / 1.231,4 ms |              227,1 MB |           1.239,7 / 1.258,8 ms |                   92,3 ms |    1.333,8 / 1.379,4 ms |              239,2 / 260,1 MB |
| Bun `1.4.5` JIT (`--expose-gc cli.js`)          |         1.643,8 / 1.732,9 ms |              211,9 MB |           1.672,4 / 1.748,0 ms |                  103,1 ms |    1.777,7 / 1.851,8 ms |              224,2 / 225,2 MB |
| Bun `1.5.0-canary.1` JIT (`--expose-gc cli.js`) |         1.500,6 / 1.590,8 ms |              201,1 MB |           1.518,0 / 1.585,1 ms |                  102,5 ms |    1.622,6 / 1.693,9 ms |              211,2 / 215,8 MB |
| Bun `1.5.0-canary.1` bytecode                   |             268,3 / 288,9 ms |              177,9 MB |               314,6 / 324,7 ms |                   79,4 ms |        397,5 / 411,0 ms |              197,1 / 198,1 MB |
| **Bun `1.5.0-canary.1` AOT**                    |         **121,9 / 137,0 ms** |          **112,7 MB** |           **130,0 / 137,9 ms** |               **39,6 ms** |    **172,5 / 181,1 ms** |          **118,0 / 118,4 MB** |

`Total fixture` é `totalToSessionNewMs`. Conforme registrado aqui, abrangeu spawn → resposta `session/new`, então também cobre a caminhada `/proc` e leitura de RSS feita entre as duas requisições — o intervalo que as colunas `initialize` e `session/new` individualmente excluem. Subtraindo os P50s publicados, esse intervalo é delimitado em 1,8 ms (Node), 2,2 ms (Bun 1.4.5 JIT), 2,1 ms (Bun canary JIT), 3,5 ms (bytecode) e 2,9 ms (AOT), ou 0,1%–1,7% de cada valor combinado; sendo uma diferença de medianas, delimita a magnitude em vez de reportar uma mediana por amostra. O harness agora reporta `initializeMs + sessionNewMs`, então os valores combinados de uma nova execução ficarão um pouco menores.

### Atribuição bytecode vs AOT

Comparar `bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot` delimita quanto do ganho total já está disponível antes do código de máquina AOT, mas **não** isola o parsing de source. Três diferenças observadas no nível de build acompanham os braços compilados:

1. **Forma do processo.** Os braços JIT lançam `scripts/cli-entry.js`, que spawna um segundo processo (`bun --expose-gc dist/cli.js`); `qwen-bytecode` e `qwen-aot` são executáveis standalone únicos, então parte do delta é um spawn a menos e seu RSS.
2. **Configuração de build.** Os braços compilados vêm de comandos diferentes — `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture` (1.193 módulos) versus `bun compile` (1.248 módulos) — e nenhum executa a árvore `dist/` simples que os braços JIT interpretam, então diferenças de bundling estão misturadas no delta.
3. **Bypass ICU interativo.** Os braços bytecode e AOT interativos rodam com o bypass `icuSmallNeedsProbe` exclusivo do experimento (Checkpoint 2); os braços JIT não.

Partes P50 medidas da redução total de latência Bun JIT → AOT:

| Cenário                                  | JIT → bytecode → AOT       | Parcela bytecode | Parcela AOT do restante |
| ---------------------------------------- | -------------------------- | ---------------: | ----------------------: |
| TTI interativo (warm)                    | 1.196,8 → 664,8 → 283,1 ms |           58,2% |                  57,4% |
| `-p` primeira requisição (warm)          | 526,9 → 188,9 → 74,5 ms    |           74,7% |                  60,6% |
| `-p` primeira requisição (cold)          | 1.101,3 → 186,2 → 75,9 ms  |           89,3% |                  59,2% |
| ACP cold `initialize` (vazio)            | 1.500,6 → 268,3 → 121,9 ms |           89,4% |                  54,6% |
| ACP cold `initialize` (fixture)          | 1.518,0 → 314,6 → 130,0 ms |           86,7% |                  58,7% |
| ACP cold spawn → `session/new` (fixture) | 1.622,6 → 397,5 → 172,5 ms |           84,5% |                  56,6% |

Dadas as três diferenças acima, leia a parcela bytecode (**58,2%–89,4%**) como um limite superior do que pular o parsing de source sozinho explica, não como uma medição apenas de parsing; AOT então remove mais **55%–61%** do tempo restante em cada cenário.

- **Memória:** Bytecode reduz apenas 7%–14% do RSS de prontidão (`rssMb` interativo, `initRssMb` ACP) vs Bun JIT (e na verdade aumenta o tamanho do binário para 391,8 MB), enquanto AOT reduz o RSS de prontidão em **44%–50% vs Bun JIT** (e **50%–54% vs Node**) ao eliminar o compilador JIT, caches de bytecode e estruturas de profiling de runtime.

---

## Checkpoint 5 — Decisão e plano de follow-up

**Decisão: Resolver os cinco bloqueadores de compatibilidade e verificar o CLI standalone no Bun estável antes de oferecer um preview AOT opt-in.**

Sequência concreta de follow-up (mantendo instalação npm e Node.js padrão inalterados):

1. **Correções de runtime do executável standalone (necessárias antes de qualquer preview):**
   - Proteger `packages/cli/src/startup/icu-check.ts` para que o Bun (que embute ICU completo) pule a sonda de subprocesso `small-icu` do Node.
   - Atualizar `packages/core/src/utils/bundlePaths.ts` para que executáveis standalone compilados do Bun (`Bun.isStandaloneExecutable`) ancoram buscas de assets irmãos (`vendor/`, `bundled/`, `locales/`, `opentui-assets/`, `web-shell/`) em `path.dirname(process.execPath)`.
   - Ensinar `packages/acp-bridge/src/spawnChannel.ts`, `packages/cli/src/serve/acp-standby-controller.ts` e `packages/cli/src/utils/relaunch.ts` a omitir flags de exec Node/Bun e `argv[1]` (`/$bunfs/...`) quando `process.execPath` é um executável standalone compilado.
   - Resolver scripts de worker JS (`glob-search-worker.js`, `fzfWorker.js`, `mod-worker.js`) explicitamente para builds compilados (seja entrypoints estáticos ou workers em disco com `--aot-allow-code-from-disk`).
2. **Pin upstream e expansão de plataforma (trabalho restante do Checkpoint 5):**
   - Fixar uma versão estável do Bun e reexecutar as verificações de compatibilidade e desempenho com `bun compile`. Manter binários canary fora dos pipelines de release.
   - Repetir a avaliação pareada de 20 rodadas no **macOS arm64**, verificar instalação limpa / upgrade / rollback, e fazer benchmark do layout guiado por perfil (`--aot-record-order` / `--aot-order`) separadamente contra AOT simples.
   - Avaliar se o tradeoff de **+139 MB (+48,4%)** de tamanho instalado (426,0 MB vs 287,0 MB) é aceitável para um artefato standalone opt-in.