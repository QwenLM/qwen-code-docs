# Оценка запуска и потребления памяти Bun AOT (Linux x64)


- **Issue:** [#21268](https://github.com/QwenLM/qwen-code/issues/21268) (follow-up к [#11607](https://github.com/QwenLM/qwen-code/issues/11607))
- **Оценённый коммит:** `d3691a9c7d77108638beaff5db0f9b1440800c86` (ревизия-источник для всех измерений, предшествующая последующей синхронизации с `main`)
- **Хост:** Linux x64 (`5.10.134-19.3.1.al8.x86_64`), 4 vCPU (`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`), 16 ГБ ОЗУ
- **Зафиксированные среды выполнения:**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c` (стабильный JIT baseline без `--aot` / `bun compile`)
  - Bun `1.5.0-canary.1+9749a871a` (экспериментальный AOT-компилятор через `bun compile` / `bun build --compile --aot`)
- **Рендерер:** `ink` (зафиксирован через `QWEN_TUI_RENDERER=ink`)
- **Набор сырых данных:** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## Краткое резюме и рекомендация

**Эксперимент на Linux x64 превысил целевые показатели по времени запуска и потреблению памяти, но пять проблем совместимости всё ещё блокируют превью.** Для достижения интерактивного промпта за 283 мс потребовался экспериментальный обход ICU. Непосредственно запущенный ACP-воркер достиг `session/new` за 172,5 мс, но `POST /session` через немодифицированный AOT-демон вернул HTTP 500.

| Метрика (20 чередующихся раундов)              | Цель vs Node | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary bytecode P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ---------------------------------------------- | -----------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| Интерактивный TTI (warm, `ink`)\*              |   -20% to -40% |          1,555.6 ms |         1,196.8 ms |                664.8 ms |       **283.1 ms** |           **-81.8%** |     **-76.3%** |
| Интерактивный RSS дерева процессов (warm)\*    |   -15% to -30% |            363.5 MB |           333.9 MB |                286.3 MB |       **168.3 MB** |           **-53.7%** |     **-49.6%** |
| `qwen -p` первый запрос (warm)                 |   -20% to -40% |            616.6 ms |           526.9 ms |                188.9 ms |        **74.5 ms** |           **-87.9%** |     **-85.9%** |
| `qwen -p` первый запрос (cold)                 |   -20% to -40% |            925.7 ms |         1,101.3 ms |                186.2 ms |        **75.9 ms** |           **-91.8%** |     **-93.1%** |
| Cold ACP-воркер `initialize` (пустой)          |   -20% to -40% |          1,185.6 ms |         1,500.6 ms |                268.3 ms |       **121.9 ms** |           **-89.7%** |     **-91.9%** |
| Cold ACP-воркер `initialize` (31 ресурс / 90 навыков) |   -20% to -40% |          1,239.7 ms |         1,518.0 ms |                314.6 ms |       **130.0 ms** |           **-89.5%** |     **-91.4%** |
| Cold ACP-воркер RSS при `initialize` (фикстура)|              — |            239.2 MB |           211.2 MB |                197.1 MB |       **118.0 MB** |           **-50.7%** |     **-44.2%** |
| Установленный эквивалентный размер (бинарник + ассеты) |              — |            287.0 MB |           319.7 MB |                496.9 MB |       **426.0 MB** | **+48.4%** (+139 МБ) |         +33.3% |

\* _Интерактивные измерения для Bun bytecode и Bun AOT используют однострочный экспериментальный обход в скопированном чанке `dist/` для `icuSmallNeedsProbe`, чтобы интерактивный UI мог запуститься; немодифицированный `d3691a9c` прерывает интерактивный запуск под standalone-исполняемыми файлами (см. Checkpoint 2). Все цифры `-p` и ACP используют немодифицированный `d3691a9c`._

**Рекомендация (Checkpoint 5 — условное GO):**

1. **Стоит развивать как opt-in standalone-превью**, поскольку измеренная задержка запуска снижается на ~82%–92%, а RSS готовности — на ~50%–54%, что значительно превосходит планку 20–40% / 15–30%. Cold Bun AOT ACP-воркер достигает `session/new` за **172,5 мс** на фикстуре с 31 ресурсом / 90 навыками, численно близко к warm Node standby-хиту (**178 мс**) без оверхеда standby-памяти. Эти две величины — не одно и то же измерение: `172,5 мс` — время от прямого спавна воркера до `session/new`, тогда как `178 мс` — время ответа `POST /session` демона, обслуживаемого из прогретого standby-воркера, — и ни один end-to-end AOT-путь через демон не измерялся, потому что немодифицированный AOT-демон возвращает HTTP 500 (Checkpoint 3).
2. **Не выпускать, пока:**
   - Все пять блокеров совместимости standalone-исполняемых файлов, задокументированных в Checkpoints 2–3, не будут исправлены (ICU-зонд, `resolveBundleDir` для соседних ассетов / Rust-сканера / ripgrep, спавн дочернего ACP-демона, argv перезапуска CLI и загрузка JS-воркеров из `dist/chunks/`).
   - Qwen Code не будет валидирован с зафиксированной стабильной версией Bun. [Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0) вышел после первоначального запуска. Его экспериментальная команда `bun compile` скомпилировала и запустила минимальную программу для Linux x64. Измерения Qwen Code ниже используют canary.
   - Последующая валидация повторит этот набор на **macOS arm64**, протестирует чистую установку / обновление / откат и отдельно оценит profile-guided layout (`--aot-record-order` / `--aot-order`) против обычного AOT.
3. Сохранить npm-установку и среду выполнения Node.js по умолчанию без изменений.

---

## Checkpoint 1 — Воспроизводимый baseline на Linux x64

Расширены `scripts/startup-benchmark/{lib,benchmark,proxies}.mjs` (с юнит-тестами в `scripts/tests/startup-benchmark.test.js`) для запуска обеих JavaScript-точек входа (через Node или `--base-runtime` / `--head-runtime`) и standalone-исполняемых файлов напрямую, фиксации `--renderer <ink|opentui>`, изоляции warm и cold Bun transpiler-кеша (`BUN_RUNTIME_TRANSPILER_CACHE_PATH`) и отчёта P50/P75/P95.

### Node-vs-Node baseline шума (10 пар, warm-кеш, `ink`)

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| Режим и метрика              | Base P50 / P75 / P95     | Head P50 / P75 / P95     | Парная медиана Δ | Побед Head |
| ---------------------------- | ------------------------ | ------------------------ | --------------: | ---------: |
| Интерактивный `ttiMs`        | 2,410 / 2,454 / 2,542 ms | 2,439 / 2,505 / 2,572 ms |  +23 ms (~1.0%) |      3/10 |
| Интерактивный `firstContentMs` | 1,335 / 1,358 / 1,391 ms | 1,317 / 1,391 / 1,476 ms |   +9 ms (~0.7%) |      5/10 |
| Интерактивный `rssMb`        | 366 / 377 / 379 MB       | 371 / 376 / 378 MB       |            0 MB |      5/10 |
| Headless `firstRequestMs`    | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |   +1 ms (~0.2%) |      4/10 |
| Headless `totalMs`           | 1,333 / 1,336 / 1,355 ms | 1,342 / 1,355 / 1,426 ms |  +10 ms (~0.7%) |      3/10 |
| Headless `peakRssMb`         | 268 / 279 / 281 MB       | 267 / 277 / 279 MB       |            0 MB |      7/10 |

Baseline-шум составляет `<= 1%` по всем метрикам задержки и RSS (`screenChanged`: 0/10 на обоих плечах). Каждый запуск подтвердил видимость типизированного символа `Z` в интерактивном режиме и получение stub-ом первого запроса в режиме `-p`.

### Перегенерация 500 сэмплов из Checkpoint 4

Запуск из корня репозитория со скриптами и зависимостями этого PR на Linux x64. Укажите `repo` на отдельный checkout измеряемой ревизии с завершённой обычной сборкой и `npm run bundle`. Используйте версии выше и `d3691a9c` для исторической установки. Это ручной эксперимент вне сборки и CI.

Команды ниже подготавливают два набора бинарников для этой ревизии. Только расходуемая интерактивная копия пропускает ICU-зонд. Headless- и ACP-запуски используют немодифицированную сборку. При тестировании ревизии, исправляющей зонд, пропустите патч и направьте `--interactive` на `"$out/plain"` тоже.

```bash
set -e
# Установите эти переменные на checkout с собранным dist/, Bun 1.4.5 и AOT canary.
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# Только в расходуемой интерактивной копии d3691a9c.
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

Каждый сценарий ротирует Node, Bun 1.4.5 JIT, Bun canary JIT, bytecode и AOT на одну позицию влево за раунд. Каждое плечо получает два warmup и 20 измерительных раундов. Для 25-запускового smoke-чека добавьте `--rounds 1 --warmup 0` и используйте другой выходной файл. Warm-кеши изолированы по сценарию и плечу. Cold-запуски стартуют со свежими кешами. CLI-замеры фиксируют время видимого нажатия клавиши и первого запроса к stub-у локальной модели. Прямые ACP-воркеры измеряют `initialize`, `session/new`, их суммарное время и RSS инициализации как в пустом рабочем пространстве, так и в синтетическом рабочем пространстве с 31 ресурсом и 90 навыками.

Зафиксированное cold-cache-предупреждение: эти 500 сэмплов предшествуют одной коррекции harness-а. Cold-плечи Bun работали с `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`, что отключает runtime transpiler-кеш вместо его запуска пустым, тогда как каждое плечо Node имело свежий записываемый compile-кеш (`NODE_COMPILE_CACHE` для прямых ACP-плеч, `enableCompileCache()` под свежим `TMPDIR` для плеч `cli-entry.js`). Стоимость заполнения кеша Bun, таким образом, отсутствует в записанных cold-цифрах двух JIT-плеч в `headlessCold`, `acpColdEmpty` и `acpColdFixture`. Компилированные bytecode- и AOT-плеча встраивают свой код и никогда не используют этот кеш, и ни одна цифра Node не затронута. Cold-запуски теперь направляют Bun в пустой каталог кеша на каждый запуск, поэтому cold-цифры Bun JIT при повторном запуске включают стоимость записи, и политика свежего кеша выше действует для обеих сред выполнения.

Новый драйвер переиспользует хелперы бенчмарка и записывает `metadata` и `checkpoint4Interleaved20Rounds` с порядком запусков, сырыми сэмплами, P50/P75/P95 и счётчиками отказов. Неудачный warmup останавливает запуск. Измеренные отказы записываются в JSON и вызывают ненулевой exit. Вложение сохраняет отдельные чеки Checkpoint 1–3 и измерения размера из оригинального эксперимента. Эти чеки вне 500 сэмплов.

---

## Checkpoint 2 — Компиляция `dist/cli.js` и совместимость чистой установки

### Флаги сборки, время и размеры

| Вариант сборки               | Команда / флаги                                                                             | Время сборки | Модулей | Выходной размер | Результат                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------- | -----------: | ------: | --------------: | ---------------------------------------------------------------- |
| Bun AOT (обычный)            | `bun compile dist/cli.js --outfile qwen-aot`                                                |     52.6 s |   1,248 |    320.9 MB | Exit 0 (269 предупреждений)                                      |
| Bun AOT (`--trim`)           | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                    |     60.8 s |   1,248 |    320.7 MB | Exit 0 (экономит только 0.2 МБ)                                  |
| Bun JIT исполняемый файл     | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                      |      1.5 s |   1,193 |    294.3 MB | Exit 0                                                             |
| Bun bytecode (CJS по умолчанию) | `bun build --compile --bytecode dist/cli.js`                                             |      0.6 s |       — |           — | **Exit 1:** top-level `await` не поддерживается в CJS (6 участков чанков) |
| Bun bytecode (ESM)           | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |     18.9 s |   1,193 |    391.8 MB | Exit 0                                                             |

Заметные предупреждения сборки Bun AOT (269 всего): `TS100058` динамический regex (189), `TS100150` опциональные неразрешённые импорты, такие как ` @qwen-code/audio-capture` (24), `TS100064` динамический `import()` (20), `TS100096` динамический `createRequire` (8), `TS100080` хуки `Module.prototype.require` / `_resolveFilename` в telemetry/tsx (8), `TS100082` неанализируемые пути `new Worker(...)` (7).

### Матрица совместимости чистой установки (немодифицированный `d3691a9c` вне checkout)

| Поверхность                                                                       | Node `v24.22.3`           | Bun canary JIT            | Bun AOT (standalone)                                                     | Bun AOT (+ соседние ассеты)                                              | Точное наблюдаемое падение / корневая причина                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--version` / `--help`                                                            | PASS                      | PASS                      | PASS                                                                     | PASS                                                                     | Exit 0 (`0.30.6`)                                                                                                                                                                                                                                                                      |
| `qwen -p "say hi"`                                                                | PASS                      | PASS                      | PASS (с предупреждением stderr)                                          | PASS (с предупреждением stderr)                                          | Вывод `OK`, exit 0, stub получил запрос; stderr предупреждает `Ripgrep not available`                                                                                                                                                                                                  |
| Интерактивный (`ink` и `opentui`)                                                 | PASS                      | PASS                      | **FAIL** (exit 1)                                                        | **FAIL** (exit 1)                                                        | `packages/cli/src/startup/icu-check.ts`: `process.config.variables.icu_small` — `undefined` под Bun, поэтому он спавнит `process.execPath -e ...`. Под компилированным бинарником `process.execPath` — это `qwen-aot`, который отвергает `-e` и прерывается с ложной ошибкой "missing full ICU data". |
| PTY (`run_shell_command`)                                                         | PASS (`IS_TTY`)           | PASS (`IS_TTY`)           | PASS (`IS_TTY`)                                                          | PASS (`IS_TTY`)                                                          | Shell-команда выполняется под реальным PTY (`test -t 1` выводит `IS_TTY`, exit 0)                                                                                                                                                                                                      |
| Встроенный `rg` (`grep_search`)                                                   | PASS (`rgExecCount: 2`)   | PASS (`rgExecCount: 3`)   | **FAIL** (`rgExecCount: 0`, JS fallback)                                 | **FAIL** (`rgExecCount: 0`, JS fallback)                                 | `packages/core/src/utils/bundlePaths.ts`: `resolveBundleDir(import.meta.url)` резолвит `/$bunfs/root`, никогда не проверяя `path.dirname(process.execPath)`                                                                                                                             |
| Rust `qwen-session-scan` (40-сессионная JSONL-фикстура через `qwen serve` + `strace`) | PASS (`execve: 1`, 40/40) | PASS (`execve: 1`, 40/40) | **FAIL** (`execve: 0`, тихий JS fallback, `native_scanner_unavailable`) | **FAIL** (`execve: 0`, тихий JS fallback, `native_scanner_unavailable`) | Та же корневая причина `resolveBundleDir`. Явная установка `QWEN_SESSION_SCAN_BIN` успешна (`execve: 1`, `issues: []`, 40/40 идентично Node), что доказывает работоспособность Rust-бинарника под Bun AOT после исправления резолвинга путей.                                        |
| Перезапуск CLI (`stream-json` + `.env`)                                           | PASS (`input_tokens: 1`)  | PASS (`input_tokens: 1`)  | **FAIL** (`/$bunfs/root/cli.js` внедрён как arg, `input_tokens: 2`)      | **FAIL**                                                                 | `packages/cli/src/utils/relaunch.ts` спавнит `process.execPath` с `process.argv[1]` (`/$bunfs/root/cli.js`), превращая виртуальный путь скрипта в позиционный аргумент промпта.                                                                                                         |
| JS Workers (лейаут `dist/chunks/`)                                                | PASS                      | PASS                      | **FAIL** (`TS100082`)                                                    | **FAIL** (`TS100082`)                                                    | Минимальный воспроизводитель, совпадающий с `glob.ts` / `fzfWorkerHandle.ts`, падает с `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'` (exit 1) при резолвинге через `resolveBundleDir(import.meta.url)` из файла `chunks/`.                                          |

---

## Checkpoint 3 — Поведение демона и ACP

Переиспользован `scripts/benchmarks/acp-first-session/fixture.mjs` (14 расширений, 90 навыков, 3 737 файлов ресурсов, 5 хуков промпта).

### 1. Демон `qwen serve --http-bridge` + `POST /session`

| Среда выполнения         | Спавн демона → listen | `POST /session`                                         | Статус прогрева | Осиротевшие воркеры | Наблюдаемый дочерний `execve`                                                |
| ------------------------ | --------------------: | ------------------------------------------------------- | -------------- | ------------------: | -------------------------------------------------------------------------- |
| Node `v24.22.3`          |                308 ms | HTTP 200                                                | `succeeded`    |              0 | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`             |
| Bun canary JIT           |                378 ms | HTTP 200                                                | `succeeded`    |              0 | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`              |
| Bun AOT (немодифицированный) |    **37 ms (-88.0%)** | **HTTP 500** (`agent channel closed during initialize`) | `failed`       |              0 | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**Блокер:** `packages/acp-bridge/src/spawnChannel.ts` (и `acp-standby-controller.ts`) спавнит `process.execPath` с `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]`. Под компилированным AOT-бинарником передача флагов V8/Bun и `/$bunfs/root/cli.js` в `qwen-aot` ломает запуск дочернего процесса до ACP `initialize`.

### 2. Жизненный цикл прямого cold ACP-воркера (`--acp --experimental-acp`)

Обход бага argv в `spawnChannel.ts` путём прямого спавна каждой среды выполнения/исполняемого файла с `--acp --experimental-acp` и `QWEN_CODE_NO_RELAUNCH=true` на фикстуре `acp-first-session`:

- **Все 5 плеч прошли 100% проверок жизненного цикла:** `initialize`, `session/new`, `session/cancel` в полёте (`stopReason: "cancelled"`), `session/load` (`ok: true`) и graceful shutdown по stdin-EOF (`code: 0`, **0 осиротевших PID**).
- **Standby-хиты отчитываются отдельно (демон Node, 3 раунда на той же фикстуре):**
  - Cold `POST /session` (`QWEN_SERVE_PREHEAT_BRIDGE=0`): `2,466 / 2,514 / 2,552 ms` (медиана **2,514 мс**)
  - Warm standby-хит (`preheat.status === "succeeded"`): `160 / 178 / 198 ms` (медиана **178 мс**)
  - Прямой **cold** Bun AOT ACP-воркер (0 standby-хитов, P50 за 20 раундов): `initialize` **130,0 мс**, `spawn → session/new` **172,5 мс**, численно близко к warm Node standby-хиту выше без удержания idle standby-процесса в памяти. Границы различаются: `172,5 мс` покрывает только прямой спавн воркера, тогда как `178 мс` — задержка `POST /session` демона, включая HTTP и диспетчеризацию standby, и AOT-плечо вообще не может быть измерено через демон, потому что он возвращает HTTP 500 (раздел 1). Читайте это как численное сравнение, а не как эквивалентную end-to-end производительность.

---

## Checkpoint 4 — Результаты бенчмарка с 20 чередующимися раундами

Каждый сценарий выполнил **20 чередующихся раундов** по всем 5 плечам (`node`, `bun-1.4.5-jit`, `bun-canary-jit`, `bun-canary-bytecode`, `bun-canary-aot`), ротируя порядок плеч влево на 1 каждый раунд для компенсации дрейфа хоста. **Счётчик отказов — 0/20 на каждом плече и в каждом сценарии (500/500 запусков успешны).**

### Интерактивный запуск (`ink`, warm-кеш на плечо, 2 warmup + 20 раундов)

| Плечо                                     |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | Отказы |
| ----------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | ------: |
| Node `v24.22.3` (`cli-entry.js`)          | 1,555.6 / 2,798.4 ms |         903.7 / 1,526.4 ms |     363.5 / 374.9 MB |            0/20 |        0 |
| Bun `1.4.5` JIT (`cli-entry.js`)          | 1,262.1 / 2,469.5 ms |         861.2 / 1,530.1 ms |     354.8 / 379.7 MB |            0/20 |        0 |
| Bun `1.5.0-canary.1` JIT (`cli-entry.js`) | 1,196.8 / 2,491.6 ms |         809.5 / 1,467.2 ms |     333.9 / 346.3 MB |            0/20 |        0 |
| Bun `1.5.0-canary.1` bytecode\*           |   664.8 / 1,556.2 ms |           214.7 / 437.7 ms |     286.3 / 307.1 MB |            4/20 |        0 |
| **Bun `1.5.0-canary.1` AOT\***            | **283.1 / 536.0 ms** |        **99.7 / 169.4 ms** | **168.3 / 170.9 MB** |        **5/20** |    **0** |

- **Расследование P95:** Раунды 10–11 были наибольшим общим всплеском нагрузки хоста по всем пяти плечам (Node вырос с ~1 550 мс до 2 826 мс; AOT вырос с ~280 мс до 532–611 мс). Раунд 7 был более мягким всплеском той же формы — каждое плечо выросло вместе относительно собственной медианы (Node +13%, Bun 1.4.5 +49%, Bun canary JIT +27%, bytecode +42%, AOT 376 мс = +33%) — поэтому это читается как конкуренция за ресурсы хоста, а не как AOT-специфичный хвост. Даже на P95 Bun AOT остался **на 80,8% быстрее Node** и **на 78,5% быстрее Bun canary JIT**. По остальным 17 раундам Bun AOT оставался в пределах 274–305 мс. Конкуренция здесь выведена из синхронного поплечного роста; набор данных не записывает монитор нагрузки хоста.
- **Примечание `screenChanged`:** Harness обнаружил замену текста после того, как промпт стал доступным для набора, в 4/20 запусков bytecode, 5/20 запусков AOT и 0/20 запусков Node. Один этот флаг не может сказать, что вызвало изменение и повлияло ли оно на пользовательский ввод.

### Headless `qwen -p "say hi"` (20 раундов каждый, warm и cold кеш)

| Плечо                         | Warm `firstRequestMs` P50 / P95 | Warm `totalMs` P50 / P95 | Warm `peakRssMb` P50 / P95 | Cold `firstRequestMs` P50 / P95 | Cold `peakRssMb` P50 / P95 |
| ----------------------------- | ------------------------------: | -----------------------: | -------------------------: | ------------------------------: | -------------------------: |
| Node `v24.22.3`               |                616.6 / 808.6 ms |     1,357.3 / 1,757.4 ms |           257.8 / 278.7 MB |                925.7 / 992.4 ms |           258.4 / 280.1 MB |
| Bun `1.4.5` JIT               |                568.9 / 955.7 ms |     1,144.9 / 1,679.0 ms |           460.4 / 510.7 MB |            1,229.7 / 1,297.6 ms |           458.6 / 510.5 MB |
| Bun `1.5.0-canary.1` JIT      |                526.9 / 707.5 ms |     1,082.4 / 1,448.9 ms |           374.4 / 493.7 MB |            1,101.3 / 1,175.7 ms |           409.7 / 485.7 MB |
| Bun `1.5.0-canary.1` bytecode |                188.9 / 257.9 ms |         616.0 / 970.4 ms |           363.4 / 439.7 MB |                186.2 / 195.7 ms |           358.9 / 442.3 MB |
| **Bun `1.5.0-canary.1` AOT**  |             **74.5 / 127.6 ms** |     **354.6 / 574.7 ms** |       **212.8 / 253.2 MB** |              **75.9 / 86.1 ms** |       **206.7 / 252.1 MB** |

Отметьте, что Bun JIT, запущенный через `scripts/cli-entry.js`, спавнит дочерний `bun --expose-gc dist/cli.js` (два процесса Bun), что объясняет его более высокий `peakRssMb` дерева процессов (~374–460 МБ) по сравнению с однопроцессным путём `cli-entry.js` Node (258 МБ) и одним исполняемым файлом Bun AOT (207–213 МБ).

### Запуск cold ACP-воркера (свежий кеш на запуск, 0 standby-хитов, 20 раундов каждый)

| Плечо                                           | Empty `initialize` P50 / P95 | Empty `initRssMb` P50 | Fixture `initialize` P50 / P95 | Fixture `session/new` P50 | Fixture total P50 / P95 | Fixture `initRssMb` P50 / P95 |
| ----------------------------------------------- | ---------------------------: | --------------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3` (`--expose-gc cli.js`)          |         1,185.6 / 1,231.4 ms |              227.1 MB |           1,239.7 / 1,258.8 ms |                   92.3 ms |    1,333.8 / 1,379.4 ms |              239.2 / 260.1 MB |
| Bun `1.4.5` JIT (`--expose-gc cli.js`)          |         1,643.8 / 1,732.9 ms |              211.9 MB |           1,672.4 / 1,748.0 ms |                  103.1 ms |    1,777.7 / 1,851.8 ms |              224.2 / 225.2 MB |
| Bun `1.5.0-canary.1` JIT (`--expose-gc cli.js`) |         1,500.6 / 1,590.8 ms |              201.1 MB |           1,518.0 / 1,585.1 ms |                  102.5 ms |    1,622.6 / 1,693.9 ms |              211.2 / 215.8 MB |
| Bun `1.5.0-canary.1` bytecode                   |             268.3 / 288.9 ms |              177.9 MB |               314.6 / 324.7 ms |                   79.4 ms |        397.5 / 411.0 ms |              197.1 / 198.1 MB |
| **Bun `1.5.0-canary.1` AOT**                    |         **121.9 / 137.0 ms** |          **112.7 MB** |           **130.0 / 137.9 ms** |               **39.6 ms** |    **172.5 / 181.1 ms** |          **118.0 / 118.4 MB** |

`Fixture total` — это `totalToSessionNewMs`. В записанном виде он охватывал spawn → ответ `session/new`, поэтому также покрывает `/proc`-обход и чтение RSS, выполненные между двумя запросами — интервал, который колонки `initialize` и `session/new` по отдельности исключают. Вычитание опубликованных P50 ограничивает этот инте��вал в 1,8 мс (Node), 2,2 мс (Bun 1.4.5 JIT), 2,1 мс (Bun canary JIT), 3,5 мс (bytecode) и 2,9 мс (AOT), или 0,1%–1,7% каждого комбинированного значения; будучи разностью медиан, это ограничивает величину, а не отчитывает по-сэмпловую медиану. Harness теперь отчитывает `initializeMs + sessionNewMs`, поэтому комбинированные значения при повторном запуске будут на столько же ниже.

### Атрибуция bytecode vs AOT

Сравнение `bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot` определяет, какая часть общего выигрыша уже доступна до AOT-машинного кода, но **не** изолирует парсинг исходников. Три наблюдаемых различия на уровне сборки сопровождают компилированные плечи:

1. **Форма процесса.** JIT-плеча запускают `scripts/cli-entry.js`, который спавнит второй процесс (`bun --expose-gc dist/cli.js`); `qwen-bytecode` и `qwen-aot` — одиночные standalone-исполняемые файлы, поэтому часть дельты — один лишний спавн и его RSS.
2. **Конфигурация сборки.** Компилированные плеча происходят из разных команд — `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture` (1 193 модуля) против `bun compile` (1 248 модулей) — и ни одна не запускает обычное дерево `dist/`, которое интерпретируют JIT-плеча, поэтому различия бандлинга смешаны в дельте.
3. **Интерактивный обход ICU.** Интерактивные bytecode- и AOT-плеча работают с экспериментальным обходом `icuSmallNeedsProbe` (Checkpoint 2); JIT-плеча — нет.

Измеренные P50-доли общего снижения задержки Bun JIT → AOT:

| Сценарий                                   | JIT → bytecode → AOT       | Доля bytecode | Доля AOT от остатка |
| ------------------------------------------ | -------------------------- | ------------: | ------------------: |
| Интерактивный TTI (warm)                   | 1,196.8 → 664.8 → 283.1 ms |          58.2% |                57.4% |
| `-p` первый запрос (warm)                  | 526.9 → 188.9 → 74.5 ms    |          74.7% |                60.6% |
| `-p` первый запрос (cold)                  | 1,101.3 → 186.2 → 75.9 ms  |          89.3% |                59.2% |
| Cold ACP `initialize` (пустой)             | 1,500.6 → 268.3 → 121.9 ms |          89.4% |                54.6% |
| Cold ACP `initialize` (фикстура)           | 1,518.0 → 314.6 → 130.0 ms |          86.7% |                58.7% |
| Cold ACP spawn → `session/new` (фикстура)  | 1,622.6 → 397.5 → 172.5 ms |          84.5% |                56.6% |

Учитывая три различия выше, читайте долю bytecode (**58,2%–89,4%**) как верхнюю границу того, что объясняет один пропуск парсинга исходников, а не как измерение только парсинга; AOT затем убирает ещё **55%–61%** оставшегося времени в каждом сценарии.

- **Память:** Bytecode обрезает только 7%–14% RSS готовности (интерактивный `rssMb`, ACP `initRssMb`) против Bun JIT (и фактически увеличивает размер бинарника до 391,8 МБ), тогда как AOT снижает RSS готовности на **44%–50% против Bun JIT** (и **50%–54% против Node**), устраняя JIT-компилятор, кешы bytecode и структуры профилирования среды выполнения.

---

## Checkpoint 5 — Решение и план дальнейших действий

**Решение: Устранить пять блокеров совместимости и верифицировать standalone CLI на стабильном Bun перед предоставлением opt-in AOT-превью.**

Конкретная последовательность дальнейших действий (с сохранением npm-установки и Node.js по умолчанию без изменений):

1. **Исправления среды выполнения standalone-исполняемого файла (обязательны до любого превью):**
   - Защитить `packages/cli/src/startup/icu-check.ts`, чтобы Bun (который встраивает полный ICU) пропускал subprocess-зонд Node `small-icu`.
   - Обновить `packages/core/src/utils/bundlePaths.ts`, чтобы компилированные Bun standalone-исполняемые файлы (`Bun.isStandaloneExecutable`) якорили поиск соседних ассетов (`vendor/`, `bundled/`, `locales/`, `opentui_assets/`, `web-shell/`) на `path.dirname(process.execPath)`.
   - Научить `packages/acp-bridge/src/spawnChannel.ts`, `packages/cli/src/serve/acp-standby-controller.ts` и `packages/cli/src/utils/relaunch.ts` опускать флаги exec Node/Bun и `argv[1]` (`/$bunfs/...`), когда `process.execPath` — компилированный standalone-исполняемый файл.
   - Явно резолвить скрипты JS-воркеров (`glob-search-worker.js`, `fzfWorker.js`, `mod-worker.js`) для компилированных сборок (либо статические точки входа, либо дисковые воркеры с `--aot-allow-code-from-disk`).
2. **Фиксация upstream и расширение платформ (оставшаяся работа Checkpoint 5):**
   - Зафиксировать стабильную версию Bun и перепрогнать чеки совместимости и производительности с `bun compile`. Не допускать canary-бинарники в release-пайплайны.
   - Повторить 20-раундовую парную оценку на **macOS arm64**, верифицировать чистую установку / обновление / откат и отдельно замерить profile-guided layout (`--aot-record-order` / `--aot-order`) против обычного AOT.
   - Оценить, приемлем ли tradeoff **+139 МБ (+48,4%)** установленного размера (426,0 МБ против 287,0 МБ) для opt-in standalone-артефакта.