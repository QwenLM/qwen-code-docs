# Bun-AOT-Startup- & Speicher-Evaluation (Linux x64)


- **Issue:** [#21268](https://github.com/QwenLM/qwen-code/issues/21268) (Follow-up zu [#11607](https://github.com/QwenLM/qwen-code/issues/11607))
- **Evaluated commit:** `d3691a9c7d77108638beaff5db0f9b1440800c86` (Quell-Revision für alle Messungen, die vor der nachfolgenden Synchronisation mit `main` entstanden)
- **Host:** Linux x64 (`5.10.134-19.3.1.al8.x86_64`), 4 vCPUs (`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`), 16 GB RAM
- **Gepinnte Runtimes:**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c` (stabiles JIT-Baseline ohne `--aot` / `bun compile`)
  - Bun `1.5.0-canary.1+9749a871a` (experimenteller AOT-Compiler via `bun compile` / `bun build --compile --aot`)
- **Renderer:** `ink` (gepinnt via `QWEN_TUI_RENDERER=ink`)
- **Rohdatensatz:** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## Executive Summary & Empfehlung

**Das Linux-x64-Experiment hat die Startup- und Speicherziele übertroffen, aber fünf Kompatibilitätsprobleme blockieren noch eine Vorschau.** Eine interaktive Prompt in 283 ms zu erreichen erforderte einen experimentellen ICU-Workaround. Ein direkt gestarteter ACP-Worker erreichte `session/new` in 172,5 ms, aber `POST /session` über den unveränderten AOT-Daemon lieferte HTTP 500.

| Metric (20 interleaved rounds)                   | Target vs Node | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary bytecode P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ------------------------------------------------ | -------------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| Interactive TTI (warm, `ink`)\*                  |   -20% to -40% |          1,555.6 ms |         1,196.8 ms |                664.8 ms |       **283.1 ms** |           **-81.8%** |     **-76.3%** |
| Interactive process-tree RSS (warm)\*            |   -15% to -30% |            363.5 MB |           333.9 MB |                286.3 MB |       **168.3 MB** |           **-53.7%** |     **-49.6%** |
| `qwen -p` first request (warm)                   |   -20% to -40% |            616.6 ms |           526.9 ms |                188.9 ms |        **74.5 ms** |           **-87.9%** |     **-85.9%** |
| `qwen -p` first request (cold)                   |   -20% to -40% |            925.7 ms |         1,101.3 ms |                186.2 ms |        **75.9 ms** |           **-91.8%** |     **-93.1%** |
| Cold ACP worker `initialize` (empty)             |   -20% to -40% |          1,185.6 ms |         1,500.6 ms |                268.3 ms |       **121.9 ms** |           **-89.7%** |     **-91.9%** |
| Cold ACP worker `initialize` (31-res / 90-skill) |   -20% to -40% |          1,239.7 ms |         1,518.0 ms |                314.6 ms |       **130.0 ms** |           **-89.5%** |     **-91.4%** |
| Cold ACP worker RSS at `initialize` (fixture)    |              — |            239.2 MB |           211.2 MB |                197.1 MB |       **118.0 MB** |           **-50.7%** |     **-44.2%** |
| Installed equivalent size (binary + assets)      |              — |            287.0 MB |           319.7 MB |                496.9 MB |       **426.0 MB** | **+48.4%** (+139 MB) |         +33.3% |

\* _Interaktive Messungen für Bun-Bytecode und Bun-AOT verwenden einen einzeiligen, nur für dieses Experiment bestimmten Bypass im kopierten `dist/`-Chunk für `icuSmallNeedsProbe`, damit die interaktive UI starten kann; unverändertes `d3691a9c` bricht den interaktiven Start unter Standalone-Executables ab (siehe Checkpoint 2). Alle `-p`- und ACP-Zahlen verwenden unverändertes `d3691a9c`._

**Empfehlung (Checkpoint 5 — bedingtes GO):**

1. **Als Opt-in-Standalone-Vorschau verfolgenswert**, weil die gemessene Startup-Latenz um ~82 %–92 % sinkt und der Bereitschafts-RSS um ~50 %–54 % fällt — weit über der Latte von 20–40 % / 15–30 %. Ein kalter Bun-AOT-ACP-Worker erreicht `session/new` in **172,5 ms** auf dem 31-Resource-/90-Skill-Fixture, numerisch nahe an einem warmen Node-Standby-Treffer (**178 ms**) ohne Standby-Speicherverbrauch. Die beiden Werte sind nicht die gleiche Messung — `172,5 ms` messen einen direkten Worker-Spawn bis `session/new`, während `178 ms` die `POST /session`-Antwort des Daemons von einem vorgeheizten Standby-Worker ist — und kein End-to-End-AOT-Daemon-Pfad wurde gemessen, weil der unveränderte AOT-Daemon HTTP 500 liefert (Checkpoint 3).
2. **Noch nicht ausliefern** bis:
   - Alle fünf Kompatibilitätsblocker für Standalone-Executables aus Checkpoints 2–3 behoben sind (ICU-Probe, `resolveBundleDir` für Geschwister-Assets / Rust-Scanner / ripgrep, Daemon-ACP-Kind-Spawn, CLI-Relaunch-argv und JS-Worker-Laden aus `dist/chunks/`).
   - Qwen Code mit einer gepinnten stabilen Bun-Release validiert wird. [Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0) erschien nach dem ursprünglichen Lauf. Sein experimenteller `bun compile`-Befehl kompilierte und führte ein minimales Linux-x64-Programm aus. Die Qwen-Code-Messungen unten verwenden den Canary.
   - Die Follow-up-Validierung diese Suite auf **macOS arm64** wiederholt, Clean-Install / Upgrade / Rollback testet und profile-guided Layout (`--aot-record-order` / `--aot-order`) separat gegen plain AOT evaluiert.
3. npm-Installation und die Standard-Node.js-Runtime unverändert lassen.

---

## Checkpoint 1 — Reproduzierbare Linux-x64-Baseline

`scripts/startup-benchmark/{lib,benchmark,proxies}.mjs` erweitert (mit Unit-Tests in `scripts/tests/startup-benchmark.test.js`), um sowohl JavaScript-Entrypoints (via Node oder `--base-runtime` / `--head-runtime`) als auch Standalone-Executables direkt zu starten, `--renderer <ink|opentui>` zu pinnen, warmen vs. kalten Bun-Transpiler-Cache (`BUN_RUNTIME_TRANSPILER_CACHE_PATH`) zu isolieren und P50/P75/P95 auszugeben.

### Node-vs-Node-Rausch-Baseline (10 Paare, warmer Cache, `ink`)

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| Mode & metric                | Base P50 / P75 / P95     | Head P50 / P75 / P95     | Paired median Δ | Head wins |
| ---------------------------- | ------------------------ | ------------------------ | --------------: | --------: |
| Interactive `ttiMs`          | 2,410 / 2,454 / 2,542 ms | 2,439 / 2,505 / 2,572 ms |  +23 ms (~1.0%) |      3/10 |
| Interactive `firstContentMs` | 1,335 / 1,358 / 1,391 ms | 1,317 / 1,391 / 1,476 ms |   +9 ms (~0.7%) |      5/10 |
| Interactive `rssMb`          | 366 / 377 / 379 MB       | 371 / 376 / 378 MB       |            0 MB |      5/10 |
| Headless `firstRequestMs`    | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |   +1 ms (~0.2%) |      4/10 |
| Headless `totalMs`           | 1,333 / 1,336 / 1,355 ms | 1,342 / 1,355 / 1,426 ms |  +10 ms (~0.7%) |      3/10 |
| Headless `peakRssMb`         | 268 / 279 / 281 MB       | 267 / 277 / 279 MB       |            0 MB |      7/10 |

Das Basisrauschen liegt bei `<= 1%` über alle Latenz- und RSS-Metriken (`screenChanged`: 0/10 auf beiden Armen). Jeder Lauf bestätigte die Sichtbarkeit des getippten Zeichens `Z` im interaktiven Modus und den Empfang der ersten Anfrage im `-p`-Modus durch den Stub.

### Die 500 Samples aus Checkpoint 4 neu erzeugen

Vom Repository-Root mit den Scripts und Dependencies dieses PR auf Linux x64 ausführen. `repo` auf einen separaten Checkout der zu messenden Revision zeigen lassen, mit normalem Build und dort abgeschlossenem `npm run bundle`. Für das historische Setup die oben genannten Versionen und `d3691a9c` verwenden. Dies ist ein manuelles Experiment außerhalb von Build und CI.

Die folgenden Befehle bereiten zwei Binär-Sets für diese Revision vor. Nur die austauschbare interaktive Kopie überspringt die ICU-Probe. Headless- und ACP-Läufe verwenden den unveränderten Build. Beim Testen einer Revision, die die Probe behebt, den Patch überspringen und `--interactive` ebenfalls auf `"$out/plain"` zeigen lassen.

```bash
set -e
# Set these to the checkout with a built dist/, Bun 1.4.5 and the AOT canary.
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# Only in the disposable interactive copy of d3691a9c.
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

Jedes Szenario rotiert Node, Bun 1.4.5 JIT, Bun-Canary-JIT, Bytecode und AOT pro Runde eine Position nach links. Jeder Arm erhält zwei Warmups und 20 Messrunden. Für einen 25-Lauf-Rauchtest `--rounds 1 --warmup 0` hinzufügen und eine andere Ausgabedatei verwenden. Warme Caches sind nach Szenario und Arm isoliert. Kalte Läufe starten mit frischen Caches. Die CLI-Proben messen einen sichtbaren Tastendruck und die erste Anfrage an einen lokalen Modell-Stub. Direkte ACP-Worker messen `initialize`, `session/new`, ihre kombinierte Zeit und Initialisierungs-RSS sowohl in einem leeren Workspace als auch in einem synthetischen Workspace mit 31 Resources und 90 Skills.

Aufgezeichneter Kaltcache-Hinweis: Diese 500 Samples stammen vor einer Harness-Korrektur. Kalte Bun-Arme liefen mit `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`, was den Runtime-Transpiler-Cache deaktiviert statt ihn leer zu starten, während jeder Node-Arm einen frischen schreibbaren Compile-Cache hatte (`NODE_COMPILE_CACHE` für die direkten ACP-Arme, `enableCompileCache()` unter einem frischen `TMPDIR` für die `cli-entry.js`-Arme). Buns Cache-Befüllungskosten fehlen daher in den aufgezeichneten Kaltzahlen der beiden JIT-Arme in `headlessCold`, `acpColdEmpty` und `acpColdFixture`. Die kompilierten Bytecode- und AOT-Arme betten ihren Code ein und verwenden diesen Cache nie, und keine Node-Zahl ist betroffen. Kalte Läufe zeigen Bun jetzt auf ein leeres pro-Lauf-Cache-Verzeichnis, sodass die Kalt-Bun-JIT-Zahlen eines Reruns diese Schreibkosten enthalten und die obige Fresh-Cache-Richtlinie für beide Runtimes gilt.

Der neue Driver verwendet die Benchmark-Helfer wiedern und schreibt `metadata` und `checkpoint4Interleaved20Rounds` mit Laufreihenfolge, Roh-Samples, P50/P75/P95 und Fehlerzählungen. Ein fehlgeschlagenes Warmup stoppt den Lauf. Gemessene Fehler werden im JSON protokolliert und verursachen einen Exit ungleich null. Der Anhang bewahrt die separaten Checkpoint-1–3-Prüfungen und Größenmessungen aus dem Originalexperiment. Diese Prüfungen liegen außerhalb der 500 Samples.

---

## Checkpoint 2 — `dist/cli.js` kompilieren und Clean-Install-Kompatibilität

### Build-Flags, timings und Größen

| Build-Variante               | Command / flags                                                                               | Build time | Modules | Output size | Result                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ---------: | ------: | ----------: | ---------------------------------------------------------------- |
| Bun AOT (plain)              | `bun compile dist/cli.js --outfile qwen-aot`                                                  |     52.6 s |   1,248 |    320.9 MB | Exit 0 (269 warnings)                                            |
| Bun AOT (`--trim`)           | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                      |     60.8 s |   1,248 |    320.7 MB | Exit 0 (saves only 0.2 MB)                                       |
| Bun-JIT-Executable           | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                        |      1.5 s |   1,193 |    294.3 MB | Exit 0                                                           |
| Bun-Bytecode (Default CJS)   | `bun build --compile --bytecode dist/cli.js`                                                  |      0.6 s |       — |           — | **Exit 1:** top-level `await` unsupported in CJS (6 chunk sites) |
| Bun-Bytecode (ESM)           | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |     18.9 s |   1,193 |    391.8 MB | Exit 0                                                           |

Bemerkenswerte Bun-AOT-Build-Warnings (269 gesamt): `TS100058` dynamic regex (189), `TS100150` optional unresolved imports wie ` @qwen-code/audio-capture` (24), `TS100064` dynamic `import()` (20), `TS100096` dynamic `createRequire` (8), `TS100080` `Module.prototype.require` / `_resolveFilename` Hooks in Telemetrie/tsx (8), `TS100082` unanalysierbare `new Worker(...)`-Pfade (7).

### Clean-Install-Kompatibilitätsmatrix (unverändertes `d3691a9c` außerhalb des Checkouts)

| Surface                                                                         | Node `v24.22.3`           | Bun canary JIT            | Bun AOT (standalone)                                                     | Bun AOT (+ sibling assets)                                               | Exact observed failure / root cause                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--version` / `--help`                                                          | PASS                      | PASS                      | PASS                                                                     | PASS                                                                     | Exits 0 (`0.30.6`)                                                                                                                                                                                                                                                                   |
| `qwen -p "say hi"`                                                              | PASS                      | PASS                      | PASS (with stderr warning)                                               | PASS (with stderr warning)                                               | Output `OK`, exit 0, stub received request; stderr warns `Ripgrep not available`                                                                                                                                                                                                     |
| Interactive (`ink` & `opentui`)                                                 | PASS                      | PASS                      | **FAIL** (exit 1)                                                        | **FAIL** (exit 1)                                                        | `packages/cli/src/startup/icu-check.ts`: `process.config.variables.icu_small` is `undefined` under Bun, so it spawns `process.execPath -e ...`. Under a compiled binary, `process.execPath` is `qwen-aot`, which rejects `-e` and aborts with a false "missing full ICU data" error. |
| PTY (`run_shell_command`)                                                       | PASS (`IS_TTY`)           | PASS (`IS_TTY`)           | PASS (`IS_TTY`)                                                          | PASS (`IS_TTY`)                                                          | Shell command runs under a real PTY (`test -t 1` prints `IS_TTY`, exit 0)                                                                                                                                                                                                            |
| Bundled `rg` (`grep_search`)                                                    | PASS (`rgExecCount: 2`)   | PASS (`rgExecCount: 3`)   | **FAIL** (`rgExecCount: 0`, JS fallback)                                 | **FAIL** (`rgExecCount: 0`, JS fallback)                                 | `packages/core/src/utils/bundlePaths.ts`: `resolveBundleDir(import.meta.url)` resolves `/$bunfs/root`, never checking `path.dirname(process.execPath)`                                                                                                                               |
| Rust `qwen-session-scan` (40-session JSONL fixture via `qwen serve` + `strace`) | PASS (`execve: 1`, 40/40) | PASS (`execve: 1`, 40/40) | **FAIL** (`execve: 0`, silent JS fallback, `native_scanner_unavailable`) | **FAIL** (`execve: 0`, silent JS fallback, `native_scanner_unavailable`) | Same `resolveBundleDir` root cause. Setting `QWEN_SESSION_SCAN_BIN` explicitly succeeds (`execve: 1`, `issues: []`, 40/40 identical to Node), proving the Rust binary works under Bun AOT once path resolution is fixed.                                                             |
| CLI relaunch (`stream-json` + `.env`)                                           | PASS (`input_tokens: 1`)  | PASS (`input_tokens: 1`)  | **FAIL** (`/$bunfs/root/cli.js` injected as arg, `input_tokens: 2`)      | **FAIL**                                                                 | `packages/cli/src/utils/relaunch.ts` spawns `process.execPath` with `process.argv[1]` (`/$bunfs/root/cli.js`), turning the virtual script path into a positional prompt argument.                                                                                                    |
| JS Workers (`dist/chunks/` layout)                                              | PASS                      | PASS                      | **FAIL** (`TS100082`)                                                    | **FAIL** (`TS100082`)                                                    | Minimal reproducer matching `glob.ts` / `fzfWorkerHandle.ts` fails with `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'` (exit 1) when resolved via `resolveBundleDir(import.meta.url)` from a `chunks/` file.                                                       |

---

## Checkpoint 3 — Daemon- und ACP-Verhalten

`scripts/benchmarks/acp-first-session/fixture.mjs` wiederverwendet (14 Extensions, 90 Skills, 3.737 Resource-Dateien, 5 Prompt-Hooks).

### 1. `qwen serve --http-bridge` Daemon + `POST /session`

| Runtime              | Daemon spawn → listen | `POST /session`                                         | Preheat status | Orphan workers | Observed child `execve`                                                    |
| -------------------- | --------------------: | ------------------------------------------------------- | -------------- | -------------: | -------------------------------------------------------------------------- |
| Node `v24.22.3`      |                308 ms | HTTP 200                                                | `succeeded`    |              0 | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`             |
| Bun canary JIT       |                378 ms | HTTP 200                                                | `succeeded`    |              0 | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`              |
| Bun AOT (unverändert) |    **37 ms (-88.0%)** | **HTTP 500** (`agent channel closed during initialize`) | `failed`       |              0 | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**Blocker:** `packages/acp-bridge/src/spawnChannel.ts` (und `acp-standby-controller.ts`) startet `process.execPath` mit `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]`. Unter einem kompilierten AOT-Binary brechen das Übergeben von V8/Bun-Flags und `/$bunfs/root/cli.js` an `qwen-aot` den Kind-Start vor ACP `initialize` ab.

### 2. Direkter kalter ACP-Worker-Lifecycle (`--acp --experimental-acp`)

Umgehung des argv-Bugs in `spawnChannel.ts` durch direktes Starten jeder Runtime/Executable mit `--acp --experimental-acp` und `QWEN_CODE_NO_RELAUNCH=true` auf der `acp-first-session`-Fixture:

- **Alle 5 Arme bestanden 100 % der Lifecycle-Prüfungen:** `initialize`, `session/new`, `session/cancel` während des Fluges (`stopReason: "cancelled"`), `session/load` (`ok: true`) und graceful stdin-EOF-Shutdown (`code: 0`, **0 verwaiste PIDs**).
- **Standby-Treffer separat berichtet (Node-Daemon, 3 Runden auf derselben Fixture):**
  - Kalt `POST /session` (`QWEN_SERVE_PREHEAT_BRIDGE=0`): `2.466 / 2.514 / 2.552 ms` (Median **2.514 ms**)
  - Warmer Standby-Treffer (`preheat.status === "succeeded"`): `160 / 178 / 198 ms` (Median **178 ms**)
  - Direkter **kalter** Bun-AOT-ACP-Worker (0 Standby-Treffer, 20-Runden-P50): `initialize` **130,0 ms**, `spawn → session/new` **172,5 ms**, numerisch nahe am warmen Node-Standby-Treffer oben, ohne einen idle Standby-Prozess im Speicher zu halten. Die Grenzen unterscheiden sich: `172,5 ms` decken nur den direkten Worker-Spawn ab, während `178 ms` die `POST /session`-Latenz des Daemons inklusive HTTP und Standby-Dispatch sind, und der AOT-Arm überhaupt nicht durch den Daemon gemessen werden kann, weil er HTTP 500 liefert (Abschnitt 1). Dies als numerischen Vergleich lesen, nicht als äquivalente End-to-End-Performance.

---

## Checkpoint 4 — 20-Runden-Interleaved-Benchmark-Ergebnisse

Jedes Szenario lief über **20 interleavte Runden** über alle 5 Arme (`node`, `bun-1.4.5-jit`, `bun-canary-jit`, `bun-canary-bytecode`, `bun-canary-aot`), wobei die Arm-Reihenfolge pro Runde um 1 nach links rotiert, um Host-Drift auszugleichen. **Die Fehlerzahl war 0/20 über jeden Arm und jedes Szenario (500/500 Läufe erfolgreich).**

### Interaktiver Startup (`ink`, warmer Cache pro Arm, 2 Warmups + 20 Runden)

| Arm                                       |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | Failures |
| ----------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | -------: |
| Node `v24.22.3` (`cli-entry.js`)          | 1,555.6 / 2,798.4 ms |         903.7 / 1,526.4 ms |     363.5 / 374.9 MB |            0/20 |        0 |
| Bun `1.4.5` JIT (`cli-entry.js`)          | 1,262.1 / 2,469.5 ms |         861.2 / 1,530.1 ms |     354.8 / 379.7 MB |            0/20 |        0 |
| Bun `1.5.0-canary.1` JIT (`cli-entry.js`) | 1,196.8 / 2,491.6 ms |         809.5 / 1,467.2 ms |     333.9 / 346.3 MB |            0/20 |        0 |
| Bun `1.5.0-canary.1` Bytecode\*           |   664.8 / 1,556.2 ms |           214.7 / 437.7 ms |     286.3 / 307.1 MB |            4/20 |        0 |
| **Bun `1.5.0-canary.1` AOT\***            | **283.1 / 536.0 ms** |        **99.7 / 169.4 ms** | **168.3 / 170.9 MB** |        **5/20** |    **0** |

- **P95-Untersuchung:** Runden 10–11 waren der größte gemeinsame Host-Last-Ausbruch über alle fünf Arme (Node sprang von ~1.550 ms auf 2.826 ms; AOT sprang von ~280 ms auf 532–611 ms). Runde 7 war ein milderer Ausbruch derselben Form — jeder Arm stieg relativ zu seinem eigenen Median gemeinsam an (Node +13 %, Bun 1.4.5 +49 %, Bun-Canary-JIT +27 %, Bytecode +42 %, AOT 376 ms = +33 %) — also liest sich das als Host-Contention statt als AOT-spezifischer Tail. Selbst bei P95 blieb Bun AOT **80,8 % schneller als Node** und **78,5 % schneller als Bun-Canary-JIT**. Über die anderen 17 Runden blieb Bun AOT innerhalb von 274–305 ms. Contention wird hier aus dem synchronisierten pro-Runde-Anstieg über die Arme hinweg abgeleitet; der Datensatz zeichnet keinen Host-Last-Monitor auf.
- **`screenChanged`-Hinweis:** Die Harness erkannte Text-Ersetzung nachdem die Prompt tipbar wurde in 4/20 Bytecode-Läufen, 5/20 AOT-Läufen und 0/20 Node-Läufen. Das Flag allein kann uns nicht sagen, was die Änderung verursachte oder ob es die Benutzereingabe beeinflusste.

### Headless `qwen -p "say hi"` (je 20 Runden, warmer und kalter Cache)

| Arm                           | Warm `firstRequestMs` P50 / P95 | Warm `totalMs` P50 / P95 | Warm `peakRssMb` P50 / P95 | Cold `firstRequestMs` P50 / P95 | Cold `peakRssMb` P50 / P95 |
| ----------------------------- | ------------------------------: | -----------------------: | -------------------------: | ------------------------------: | -------------------------: |
| Node `v24.22.3`               |                616.6 / 808.6 ms |     1,357.3 / 1,757.4 ms |           257.8 / 278.7 MB |                925.7 / 992.4 ms |           258.4 / 280.1 MB |
| Bun `1.4.5` JIT               |                568.9 / 955.7 ms |     1,144.9 / 1,679.0 ms |           460.4 / 510.7 MB |            1,229.7 / 1,297.6 ms |           458.6 / 510.5 MB |
| Bun `1.5.0-canary.1` JIT      |                526.9 / 707.5 ms |     1,082.4 / 1,448.9 ms |           374.4 / 493.7 MB |            1,101.3 / 1,175.7 ms |           409.7 / 485.7 MB |
| Bun `1.5.0-canary.1` Bytecode |                188.9 / 257.9 ms |         616.0 / 970.4 ms |           363.4 / 439.7 MB |                186.2 / 195.7 ms |           358.9 / 442.3 MB |
| **Bun `1.5.0-canary.1` AOT**  |             **74.5 / 127.6 ms** |     **354.6 / 574.7 ms** |       **212.8 / 253.2 MB** |              **75.9 / 86.1 ms** |       **206.7 / 252.1 MB** |

Beachte: Bun JIT, gestartet via `scripts/cli-entry.js`, erzeugt einen Kind-Prozess `bun --expose-gc dist/cli.js` (zwei Bun-Prozesse), was das höhere Prozessbaum-`peakRssMb` (~374–460 MB) gegenüber Nodes Einzellprozess-`cli-entry.js`-Pfad (258 MB) und Bun AOTs einzelner Executable (207–213 MB) erklärt.

### Kalter ACP-Worker-Startup (frischer Cache pro Lauf, 0 Standby-Treffer, je 20 Runden)

| Arm                                             | Empty `initialize` P50 / P95 | Empty `initRssMb` P50 | Fixture `initialize` P50 / P95 | Fixture `session/new` P50 | Fixture total P50 / P95 | Fixture `initRssMb` P50 / P95 |
| ----------------------------------------------- | ---------------------------: | --------------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3` (`--expose-gc cli.js`)          |         1,185.6 / 1,231.4 ms |              227.1 MB |           1,239.7 / 1,258.8 ms |                   92.3 ms |    1,333.8 / 1,379.4 ms |              239.2 / 260.1 MB |
| Bun `1.4.5` JIT (`--expose-gc cli.js`)          |         1,643.8 / 1,732.9 ms |              211.9 MB |           1,672.4 / 1,748.0 ms |                  103.1 ms |    1,777.7 / 1,851.8 ms |              224.2 / 225.2 MB |
| Bun `1.5.0-canary.1` JIT (`--expose-gc cli.js`) |         1,500.6 / 1,590.8 ms |              201.1 MB |           1,518.0 / 1,585.1 ms |                  102.5 ms |    1,622.6 / 1,693.9 ms |              211.2 / 215.8 MB |
| Bun `1.5.0-canary.1` Bytecode                   |             268.3 / 288.9 ms |              177.9 MB |               314.6 / 324.7 ms |                   79.4 ms |        397.5 / 411.0 ms |              197.1 / 198.1 MB |
| **Bun `1.5.0-canary.1` AOT**                    |         **121.9 / 137.0 ms** |          **112.7 MB** |           **130.0 / 137.9 ms** |               **39.6 ms** |    **172.5 / 181.1 ms** |          **118.0 / 118.4 MB** |

`Fixture total` ist `totalToSessionNewMs`. Wie hier aufgezeichnet spannte es spawn → `session/new`-Antwort auf, also deckt es auch den `/proc`-Walk und RSS-Read ab, der zwischen den beiden Anfragen liegt — das Intervall, das die Spalten `initialize` und `session/new` einzeln ausschließen. Das Subtrahieren der veröffentlichten P50s begrenzt dieses Intervall auf 1,8 ms (Node), 2,2 ms (Bun 1.4.5 JIT), 2,1 ms (Bun-Canary-JIT), 3,5 ms (Bytecode) und 2,9 ms (AOT), oder 0,1 %–1,7 % jedes kombinierten Werts; da es eine Differenz von Medianen ist, begrenzt es die Größenordnung statt einen per-Sample-Median zu berichten. Die Harness meldet jetzt `initializeMs + sessionNewMs`, sodass die kombinierten Werte eines Reruns entsprechend niedriger liegen.

### Bytecode-vs-AOT-Zuordnung

Der Vergleich `bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot` begrenzt, wie much des Gesamtgewinns bereits vor AOT-Maschinencode verfügbar ist, aber er isoliert **nicht** das Quell-Parsing. Drei beobachtete Build-Ebene-Unterschiede gehen mit den kompilierten Armen einher:

1. **Prozessform.** Die JIT-Arme starten `scripts/cli-entry.js`, das einen zweiten Prozess erzeugt (`bun --expose-gc dist/cli.js`); `qwen-bytecode` und `qwen-aot` sind einzelne Standalone-Executables, ein Teil des Deltas ist also ein Spawn weniger und dessen RSS.
2. **Build-Konfiguration.** Die kompilierten Arme stammen von verschiedenen Befehlen — `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture` (1.193 Module) versus `bun compile` (1.248 Module) — und keiner läuft den plainen `dist/`-Tree, den die JIT-Arme interpretieren, daher sind Bundling-Unterschiede in das Delta gemischt.
3. **Interaktiver ICU-Bypass.** Die interaktiven Bytecode- und AOT-Arme laufen mit dem nur für dieses Experiment bestimmten `icuSmallNeedsProbe`-Bypass (Checkpoint 2); die JIT-Arme nicht.

Gemessene P50-Anteile an der gesamten Bun-JIT → AOT-Latenzreduktion:

| Scenario                                 | JIT → bytecode → AOT       | Bytecode share | AOT share of remainder |
| ---------------------------------------- | -------------------------- | -------------: | ---------------------: |
| Interactive TTI (warm)                   | 1,196.8 → 664.8 → 283.1 ms |          58.2% |                  57.4% |
| `-p` first request (warm)                | 526.9 → 188.9 → 74.5 ms    |          74.7% |                  60.6% |
| `-p` first request (cold)                | 1,101.3 → 186.2 → 75.9 ms  |          89.3% |                  59.2% |
| Cold ACP `initialize` (empty)            | 1,500.6 → 268.3 → 121.9 ms |          89.4% |                  54.6% |
| Cold ACP `initialize` (fixture)          | 1,518.0 → 314.6 → 130.0 ms |          86.7% |                  58.7% |
| Cold ACP spawn → `session/new` (fixture) | 1,622.6 → 397.5 → 172.5 ms |          84.5% |                  56.6% |

Angesichts der drei Unterschiede oben ist der Bytecode-Anteil (**58,2 %–89,4 %**) als Obergrenze dafür zu lesen, was das Überspringen des Quell-Parsings allein erklärt, nicht als Parsing-only-Messung; AOT entfernt dann weitere **55 %–61 %** der verbleibenden Zeit in jedem Szenario.

- **Speicher:** Bytecode trimmt nur 7 %–14 % des Bereitschafts-RSS (interaktives `rssMb`, ACP `initRssMb`) vs Bun JIT (und erhöht die Binärgröße tatsächlich auf 391,8 MB), während AOT den Bereitschafts-RSS um **44 %–50 % vs Bun JIT** (und **50 %–54 % vs Node**) senkt, indem es den JIT-Compiler, Bytecode-Caches und Runtime-Profiling-Strukturen eliminiert.

---

## Checkpoint 5 — Entscheidung & Follow-up-Plan

**Entscheidung: Die fünf Kompatibilitätsblocker beheben und die Standalone-CLI auf stabilem Bun verifizieren, bevor eine Opt-in-AOT-Vorschau angeboten wird.**

Konkrete Follow-up-Sequenz (npm-Installation und Standard-Node.js bleiben unverändert):

1. **Standalone-Executable-Laufzeit-Fixes (vor jeder Vorschau erforderlich):**
   - `packages/cli/src/startup/icu-check.ts` absichern, sodass Bun (das volles ICU einbettet) die Node-`small-icu`-Subprozess-Probe überspringt.
   - `packages/core/src/utils/bundlePaths.ts` aktualisieren, damit kompilierte Bun-Standalone-Executables (`Bun.isStandaloneExecutable`) Geschwister-Asset-Lookups (`vendor/`, `bundled/`, `locales/`, `opentui-assets/`, `web-shell/`) an `path.dirname(process.execPath)` verankern.
   - `packages/acp-bridge/src/spawnChannel.ts`, `packages/cli/src/serve/acp-standby-controller.ts` und `packages/cli/src/utils/relaunch.ts` beibringen, Node/Bun-Exec-Flags und `argv[1]` (`/$bunfs/...`) wegzulassen, wenn `process.execPath` ein kompiliertes Standalone-Executable ist.
   - JS-Worker-Scripts (`glob-search-worker.js`, `fzfWorker.js`, `mod-worker.js`) explizit für kompilierte Builds auflösen (entweder statische Entrypoints oder Platten-Worker mit `--aot-allow-code-from-disk`).
2. **Upstream-Pin & plattformübergreifende Erweiterung (verbleibende Checkpoint-5-Arbeit):**
   - Eine stabile Bun-Version pinnen und die Kompatibilitäts- und Performance-Prüfungen mit `bun compile` erneut ausführen. Canary-Binaries aus Release-Pipelines fernhalten.
   - Die 20-Runden-Paar-Evaluation auf **macOS arm64** wiederholen, Clean-Install / Upgrade / Rollback verifizieren und profile-guided Layout (`--aot-record-order` / `--aot-order`) separat gegen plain AOT benchmarken.
   - Evaluieren, ob der **+139 MB (+48,4 %)** Installationsgröße-Tradeoff (426,0 MB vs 287,0 MB) für ein Opt-in-Standalone-Artefakt akzeptabel ist.