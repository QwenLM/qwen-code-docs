# Bun AOT 시작 및 메모리 평가 (Linux x64)


- **이슈:** [#21268](https://github.com/QwenLM/qwen-code/issues/21268) ([#11607](https://github.com/QwenLM/qwen-code/issues/11607) 후속)
- **평가 커밋:** `d3691a9c7d77108638beaff5db0f9b1440800c86` (모든 측정의 소스 리비전, `main`과 후속 동기화 이전)
- **호스트:** Linux x64 (`5.10.134-19.3.1.al8.x86_64`), 4 vCPU (`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`), 16 GB RAM
- **고정 런타임:**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c` (`--aot` / `bun compile` 없는 안정 JIT 기준)
  - Bun `1.5.0-canary.1+9749a871a` (`bun compile` / `bun build --compile --aot` 실험적 AOT 컴파일러)
- **렌더러:** `ink` (`QWEN_TUI_RENDERER=ink`로 고정)
- **원시 데이터셋:** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## 요약 및 권장 사항

**Linux x64 실험은 시작 및 메모리 목표를 달성했지만, 다섯 가지 호환성 문제로 인해 아직 미리보기를 차단하고 있습니다.** 283ms에 인터랙티브 프롬프트에 도달하려면 실험적 ICU 우회 조치가 필요했습니다. 직접 실행된 ACP 워커는 172.5ms에 `session/new`에 도달했지만, 수정되지 않은 AOT 데몬을 통한 `POST /session`은 HTTP 500을 반환했습니다.

| 지표 (20 인터리브 라운드)                       | 목표 vs Node | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary 바이트코드 P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ------------------------------------------------ | -------------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| 인터랙티브 TTI (웜, `ink`)\*                     |   -20% to -40% |          1,555.6 ms |         1,196.8 ms |                664.8 ms |       **283.1 ms** |           **-81.8%** |     **-76.3%** |
| 인터랙티브 프로세스 트리 RSS (웜)\*              |   -15% to -30% |            363.5 MB |           333.9 MB |                286.3 MB |       **168.3 MB** |           **-53.7%** |     **-49.6%** |
| `qwen -p` 첫 요청 (웜)                          |   -20% to -40% |            616.6 ms |           526.9 ms |                188.9 ms |        **74.5 ms** |           **-87.9%** |     **-85.9%** |
| `qwen -p` 첫 요청 (콜드)                        |   -20% to -40% |            925.7 ms |         1,101.3 ms |                186.2 ms |        **75.9 ms** |           **-91.8%** |     **-93.1%** |
| 콜드 ACP 워커 `initialize` (비어 있음)          |   -20% to -40% |          1,185.6 ms |         1,500.6 ms |                268.3 ms |       **121.9 ms** |           **-89.7%** |     **-91.9%** |
| 콜드 ACP 워커 `initialize` (31 리소스 / 90 skill) |   -20% to -40% |          1,239.7 ms |         1,518.0 ms |                314.6 ms |       **130.0 ms** |           **-89.5%** |     **-91.4%** |
| `initialize` 시 콜드 ACP 워커 RSS (픽스처)      |              — |            239.2 MB |           211.2 MB |                197.1 MB |       **118.0 MB** |           **-50.7%** |     **-44.2%** |
| 설치 후 동등 크기 (바이너리 + 에셋)             |              — |            287.0 MB |           319.7 MB |                496.9 MB |       **426.0 MB** | **+48.4%** (+139 MB) |         +33.3% |

\* _Bun 바이트코드 및 Bun AOT의 인터랙티브 측정은 복사된 `dist/` 청크의 `icuSmallNeedsProbe`에 대한 1줄 실험 전용 우회 코드를 사용하여 인터랙티브 UI가 시작될 수 있도록 합니다. 수정되지 않은 `d3691a9c`는 독립 실행형 실행 파일에서 인터랙티브 시작을 중단합니다 (체크포인트 2 참조). 모든 `-p` 및 ACP 수치는 수정되지 않은 `d3691a9c`를 사용합니다._

**권장 사항 (체크포인트 5 — 조건부 GO):**

1. **옵트인 독립 실행형 미리보기로 추진할 가치가 있습니다.** 측정된 시작 지연이 ~82%–92% 감소하고 준비 RSS가 ~50%–54% 감소하여 20–40% / 15–30% 기준을 훨씬 초과합니다. 콜드 Bun AOT ACP 워커는 31 리소스 / 90 skill 픽스처에서 **172.5 ms**에 `session/new`에 도달하며, 웜 Node 스탠바이 히트 (**178 ms**)에 수치적으로 가깝지만 스탠바이 메모리 오버헤드가 없습니다. 두 수치는 동일한 측정이 아닙니다 — `172.5 ms`는 직접 워커 스폰에서 `session/new`까지의 시간을 측정하고, `178 ms`는 예열된 스탠바이 워커에서 제공되는 데몬의 `POST /session` 응답입니다. 수정되지 않은 AOT 데몬이 HTTP 500을 반환하므로 엔드투엔드 AOT 데몬 경로는 측정되지 않았습니다 (체크포인트 3).
2. **다음이 해결될 때까지 배포하지 마십시오:**
   - 체크포인트 2–3에 문서화된 다섯 가지 독립 실행 파일 호환성 차단 문제를 모두 수정합니다 (ICU probe, 형제 에셋에 대한 `resolveBundleDir` / Rust 스캐너 / ripgrep, 데몬 ACP 자식 스폰, CLI 재시작 argv, `dist/chunks/`에서 JS 워커 로딩).
   - 고정된 안정 Bun 릴리스로 Qwen Code를 검증합니다. [Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0)은 원래 실행 이후 출시되었습니다. 실험적 `bun compile` 명령이 최소 Linux x64 프로그램을 컴파일하고 실행했습니다. 아래 Qwen Code 측정은 canary를 사용합니다.
   - 후속 검증은 **macOS arm64**에서 이 스위트을 반복하고, 클린 설치 / 업그레이드 / 롤백을 테스트하며, 프로파일 가이드 레이아웃 (`--aot-record-order` / `--aot-order`)을 일반 AOT과 별도로 평가합니다.
3. npm 설치 및 기본 Node.js 런타임을 변경하지 않은 상태로 유지합니다.

---

## 체크포인트 1 — 재현 가능한 Linux x64 기준선

`scripts/startup-benchmark/{lib,benchmark,proxies}.mjs`를 확장하여 (`scripts/tests/startup-benchmark.test.js`에 단위 테스트 포함) 두 JavaScript 진입점을 (Node 또는 `--base-runtime` / `--head-runtime`을 통해) 직접 실행하고, 독립 실행형 실행 파일을 직접 실행하며, `--renderer <ink|opentui>`를 고정하고, 웜 vs 콜드 Bun 트랜스파일러 캐시 (`BUN_RUNTIME_TRANSPILER_CACHE_PATH`)를 격리하고, P50/P75/P95를 보고합니다.

### Node-vs-Node 노이즈 기준선 (10 쌍, 웜 캐시, `ink`)

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| 모드 및 지표                    | Base P50 / P75 / P95     | Head P50 / P75 / P95     | 쌍 중앙값 Δ | Head 승수 |
| ---------------------------- | ------------------------ | ------------------------ | --------------: | --------: |
| 인터랙티브 `ttiMs`          | 2,410 / 2,454 / 2,542 ms | 2,439 / 2,505 / 2,572 ms |  +23 ms (~1.0%) |      3/10 |
| 인터랙티브 `firstContentMs` | 1,335 / 1,358 / 1,391 ms | 1,317 / 1,391 / 1,476 ms |   +9 ms (~0.7%) |      5/10 |
| 인터랙티브 `rssMb`          | 366 / 377 / 379 MB       | 371 / 376 / 378 MB       |            0 MB |      5/10 |
| 헤드리스 `firstRequestMs`    | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |   +1 ms (~0.2%) |      4/10 |
| 헤드리스 `totalMs`           | 1,333 / 1,336 / 1,355 ms | 1,342 / 1,355 / 1,426 ms |  +10 ms (~0.7%) |      3/10 |
| 헤드리스 `peakRssMb`         | 268 / 279 / 281 MB       | 267 / 277 / 279 MB       |            0 MB |      7/10 |

기준선 노이즈는 모든 지연 및 RSS 지표에서 `<= 1%`입니다 (`screenChanged`: 양쪽 암 모두 0/10). 모든 실행에서 인터랙티브 모드에서 타이핑된 `Z` 키 가시성과 `-p` 모드에서 스텁의 첫 요청 수신을 확인했습니다.

### 체크포인트 4의 500 샘플 재생성

Linux x64에서 이 PR의 스크립트와 의존성으로 저장소 루트에서 실행합니다. `repo`를 측정할 리비전의 별도 체크아웃으로 지정하고, 일반 빌드와 `npm run bundle`을 완료합니다. 과거 설정에는 위의 버전과 `d3691a9c`를 사용합니다. 이는 빌드 및 CI 외부의 수동 실험입니다.

아래 명령은 해당 리비전에 대한 두 세트의 바이너리를 준비합니다. 일회용 인터랙티브 복사본만 ICU probe를 건너뜁니다. 헤드리스 및 ACP 실행은 수정되지 않은 빌드를 사용합니다. probe를 수정한 리비전을 테스트할 때는 패치를 건너뛰고 `--interactive`를 `"$out/plain"`으로 지정합니다.

```bash
set -e
# 빌드된 dist/, Bun 1.4.5, AOT canary가 있는 체크아웃으로 설정합니다.
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# d3691a9c의 일회용 인터랙티브 복사본에서만.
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

각 시나리오는 라운드당 Node, Bun 1.4.5 JIT, Bun canary JIT, 바이트코드, AOT를 한 위치씩 왼쪽으로 순환합니다. 각 암은 두 번의 웜업과 20회의 측정 라운드를 갖습니다. 25회 스모크 체크를 위해 `--rounds 1 --warmup 0`을 추가하고 다른 출력 파일을 사용합니다. 웜 캐시는 시나리오와 암별로 격리됩니다. 콜드 실행은 새 캐시로 시작합니다. CLI는 로컬 모델 스텁에 대한 가시적 키 입력과 첫 요청 시간을 측정합니다. 직접 ACP 워커는 빈 워크스페이스와 31개 리소스 및 90개 skill을 가진 합성 워크스페이스에서 `initialize`, `session/new`, 결합 시간 및 초기화 RSS를 측정합니다.

기록된 콜드 캐시 주의 사항: 이 500 샘플은 하나의 하네스 수정 이전입니다. 콜드 Bun 암은 `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`으로 실행되어 런타임 트랜스파일러 캐시를 비우지 않고 비활성화한 반면, 모든 Node 암은 새 쓰기 가능한 컴파일 캐시를 가졌습니다 (직접 ACP 암은 `NODE_COMPILE_CACHE`, `cli-entry.js` 암은 새 `TMPDIR` 아래의 `enableCompileCache()`). 따라서 Bun의 캐시 채우기 비용은 `headlessCold`, `acpColdEmpty`, `acpColdFixture`의 두 JIT 암의 기록된 콜드 수치에서 누락됩니다. 컴파일된 바이트코드 및 AOT 암은 코드를 임베딩하여 해당 캐시를 사용하지 않으며, Node 수치에는 영향을 주지 않습니다. 이제 콜드 실행은 Bun을 라운드별 빈 캐시 디렉토리로 지정하므로, 재실행의 콜드 Bun JIT 수치는 해당 쓰기 비용을 포함하며 위 새 캐시 정책이 두 런타임 모두에 적용됩니다.

새 드라이버는 벤치마크 헬퍼를 재사용하고 실행 순서, 원시 샘플, P50/P75/P95 및 실패 카운트가 포함된 `metadata`와 `checkpoint4Interleaved20Rounds`를 작성합니다. 실패한 웜업은 실행을 중단합니다. 측정된 실패는 JSON에 기록되며 0이 아닌 종료 코드를 발생시킵니다. 첨부 파일은 원래 실험의 별도 체크포인트 1–3 체크 및 크기 측정을 보존합니다. 해당 체크는 500 샘플 외부에 있습니다.

---

## 체크포인트 2 — `dist/cli.js` 컴파일 및 클린 설치 호환성

### 빌드 플래그, 시간 및 크기

| 빌드 변형                    | 명령 / 플래그                                                                               | 빌드 시간 | 모듈 | 출력 크기 | 결과                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------- | ---------: | ------: | ----------: | ---------------------------------------------------------------- |
| Bun AOT (일반)            | `bun compile dist/cli.js --outfile qwen-aot`                                                  |     52.6 s |   1,248 |    320.9 MB | 종료 0 (경고 269개)                                            |
| Bun AOT (`--trim`)         | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                      |     60.8 s |   1,248 |    320.7 MB | 종료 0 (0.2 MB만 절약)                                       |
| Bun JIT 실행 파일         | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                        |      1.5 s |   1,193 |    294.3 MB | 종료 0                                                           |
| Bun 바이트코드 (기본 CJS) | `bun build --compile --bytecode dist/cli.js`                                                  |      0.6 s |       — |           — | **종료 1:** CJS에서 최상위 `await` 미지원 (6 청크 사이트) |
| Bun 바이트코드 (ESM)         | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |     18.9 s |   1,193 |    391.8 MB | 종료 0                                                           |

주요 Bun AOT 빌드 경고 (총 269개): `TS100058` 동적 regex (189), `TS100150` `@qwen-code/audio-capture`와 같은 선택적 미해결 import (24), `TS100064` 동적 `import()` (20), `TS100096` 동적 `createRequire` (8), `TS100080` telemetry/tsx의 `Module.prototype.require` / `_resolveFilename` hook (8), `TS100082` 분석 불가능한 `new Worker(...)` 경로 (7).

### 클린 설치 호환성 매트릭스 (체크아웃 외부의 수정되지 않은 `d3691a9c`)

| 표면                                                                         | Node `v24.22.3`           | Bun canary JIT            | Bun AOT (독립 실행형)                                                     | Bun AOT (+ 형제 에셋)                                               | 관찰된 정확한 실패 / 근본 원인                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--version` / `--help`                                                          | PASS                      | PASS                      | PASS                                                                     | PASS                                                                     | 종료 0 (`0.30.6`)                                                                                                                                                                                                                                                                   |
| `qwen -p "say hi"`                                                              | PASS                      | PASS                      | PASS (stderr 경고 포함)                                               | PASS (stderr 경고 포함)                                               | 출력 `OK`, 종료 0, 스텁이 요청 수신; stderr에서 `Ripgrep not available` 경고                                                                                                                                                                                                     |
| 인터랙티브 (`ink` & `opentui`)                                                 | PASS                      | PASS                      | **FAIL** (종료 1)                                                        | **FAIL** (종료 1)                                                        | `packages/cli/src/startup/icu-check.ts`: Bun에서 `process.config.variables.icu_small`이 `undefined`이므로 `process.execPath -e ...`를 스폰합니다. 컴파일된 바이너리에서 `process.execPath`는 `qwen-aot`이며, 이는 `-e`를 거부하고 잘못된 "full ICU 데이터 누락" 오류로 중단합니다. |
| PTY (`run_shell_command`)                                                       | PASS (`IS_TTY`)           | PASS (`IS_TTY`)           | PASS (`IS_TTY`)                                                          | PASS (`IS_TTY`)                                                          | 셸 명령이 실제 PTY에서 실행됨 (`test -t 1`이 `IS_TTY` 출력, 종료 0)                                                                                                                                                                                                            |
| 번들된 `rg` (`grep_search`)                                                    | PASS (`rgExecCount: 2`)   | PASS (`rgExecCount: 3`)   | **FAIL** (`rgExecCount: 0`, JS 폴백)                                 | **FAIL** (`rgExecCount: 0`, JS 폴백)                                 | `packages/core/src/utils/bundlePaths.ts`: `resolveBundleDir(import.meta.url)`이 `/$bunfs/root`로 해석하여 `path.dirname(process.execPath)`를 확인하지 않음                                                                                                                               |
| Rust `qwen-session-scan` (`qwen serve` + `strace`를 통한 40 세션 JSONL 픽스처) | PASS (`execve: 1`, 40/40) | PASS (`execve: 1`, 40/40) | **FAIL** (`execve: 0`, 자동 JS 폴백, `native_scanner_unavailable`) | **FAIL** (`execve: 0`, 자동 JS 폴백, `native_scanner_unavailable`) | 동일한 `resolveBundleDir` 근본 원인. `QWEN_SESSION_SCAN_BIN`을 명시적으로 설정하면 성공합니다 (`execve: 1`, `issues: []`, 40/40이 Node와 동일). 경로 해석이 수정되면 Rust 바이너리가 Bun AOT에서 작동함을 증명합니다.                                                             |
| CLI 재시작 (`stream-json` + `.env`)                                           | PASS (`input_tokens: 1`)  | PASS (`input_tokens: 1`)  | **FAIL** (`/$bunfs/root/cli.js`가 인수로 주입됨, `input_tokens: 2`)      | **FAIL**                                                                 | `packages/cli/src/utils/relaunch.ts`가 `process.argv[1]` (`/$bunfs/root/cli.js`)와 함께 `process.execPath`를 스폰하여 가상 스크립트 경로를 위치 기반 프롬프트 인수로 변환합니다.                                                                                                    |
| JS 워커 (`dist/chunks/` 레이아웃)                                              | PASS                      | PASS                      | **FAIL** (`TS100082`)                                                    | **FAIL** (`TS100082`)                                                    | `glob.ts` / `fzfWorkerHandle.ts`와 일치하는 최소 재현기가 `chunks/` 파일에서 `resolveBundleDir(import.meta.url)`을 통해 해석할 때 `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'` (종료 1)로 실패합니다.                                                       |

---

## 체크포인트 3 — 데몬 및 ACP 동작

`scripts/benchmarks/acp-first-session/fixture.mjs` 재사용 (14 extension, 90 skill, 3,737 리소스 파일, 5 prompt hook).

### 1. `qwen serve --http-bridge` 데몬 + `POST /session`

| 런타임              | 데몬 스폰 → listen | `POST /session`                                         | 예열 상태 | 고아 워커 | 관찰된 자식 `execve`                                                    |
| -------------------- | --------------------: | ------------------------------------------------------- | -------------- | -------------: | -------------------------------------------------------------------------- |
| Node `v24.22.3`      |                308 ms | HTTP 200                                                | `succeeded`    |              0 | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`             |
| Bun canary JIT       |                378 ms | HTTP 200                                                | `succeeded`    |              0 | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`              |
| Bun AOT (수정되지 않음) |    **37 ms (-88.0%)** | **HTTP 500** (`agent channel closed during initialize`) | `failed`       |              0 | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**차단 문제:** `packages/acp-bridge/src/spawnChannel.ts` (및 `acp-standby-controller.ts`)는 `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]`와 함께 `process.execPath`를 스폰합니다. 컴파일된 AOT 바이너리에서 V8/Bun 플래그와 `/$bunfs/root/cli.js`를 `qwen-aot`에 전달하면 ACP `initialize` 이전에 자식 시작이 중단됩니다.

### 2. 직접 콜드 ACP 워커 수명주기 (`--acp --experimental-acp`)

`spawnChannel.ts`의 argv 버그를 우회하여 `acp-first-session` 픽스처에서 각 런타임/실행 파일을 `--acp --experimental-acp` 및 `QWEN_CODE_NO_RELAUNCH=true`로 직접 스폰:

- **모든 5개 암이 수명주기 체크의 100%를 통과했습니다:** `initialize`, `session/new`, 중간 `session/cancel` (`stopReason: "cancelled"`), `session/load` (`ok: true`), 그리고 graceful stdin-EOF 종료 (`code: 0`, **고아 PID 0개**).
- **스탠바이 히트는 별도로 보고됩니다 (Node 데몬, 동일 픽스처에서 3 라운드):**
  - 콜드 `POST /session` (`QWEN_SERVE_PREHEAT_BRIDGE=0`): `2,466 / 2,514 / 2,552 ms` (중앙값 **2,514 ms**)
  - 웜 스탠바이 히트 (`preheat.status === "succeeded"`): `160 / 178 / 198 ms` (중앙값 **178 ms**)
  - 직접 **콜드** Bun AOT ACP 워커 (스탠바이 히트 0, 20 라운드 P50): `initialize` **130.0 ms**, `spawn → session/new` **172.5 ms**, 유휴 스탠바이 프로세스를 메모리에 유지하지 않으면서 위의 웜 Node 스탠바이 히트에 수치적으로 가깝습니다. 경계가 다릅니다: `172.5 ms`는 직접 워커 스폰만 포함하고, `178 ms`는 HTTP 및 스탠바이 디스패치를 포함한 데몬의 `POST /session` 지연이며, AOT 암은 HTTP 500을 반환하므로 데몬을 통해 전혀 측정할 수 없습니다 (섹션 1). 이를 동등한 엔드투엔드 성능이 아닌 수치적 비교로 해석하십시오.

---

## 체크포인트 4 — 20 라운드 인터리브 벤치마크 결과

모든 시나리오가 5개 암 (`node`, `bun-1.4.5-jit`, `bun-canary-jit`, `bun-canary-bytecode`, `bun-canary-aot`) 전체에서 **20 인터리브 라운드**를 실행했으며, 호스트 드리프트를 상쇄하기 위해 라운드마다 암 순서를 1씩 왼쪽으로 순환했습니다. **모든 암과 모든 시나리오에서 실패 카운트는 0/20이었습니다 (500/500 실행 성공).**

### 인터랙티브 시작 (`ink`, 암별 웜 캐시, 웜업 2회 + 20 라운드)

| 암                                       |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | 실패 |
| ----------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | -------: |
| Node `v24.22.3` (`cli-entry.js`)          | 1,555.6 / 2,798.4 ms |         903.7 / 1,526.4 ms |     363.5 / 374.9 MB |            0/20 |        0 |
| Bun `1.4.5` JIT (`cli-entry.js`)          | 1,262.1 / 2,469.5 ms |         861.2 / 1,530.1 ms |     354.8 / 379.7 MB |            0/20 |        0 |
| Bun `1.5.0-canary.1` JIT (`cli-entry.js`) | 1,196.8 / 2,491.6 ms |         809.5 / 1,467.2 ms |     333.9 / 346.3 MB |            0/20 |        0 |
| Bun `1.5.0-canary.1` 바이트코드\*           |   664.8 / 1,556.2 ms |           214.7 / 437.7 ms |     286.3 / 307.1 MB |            4/20 |        0 |
| **Bun `1.5.0-canary.1` AOT\***            | **283.1 / 536.0 ms** |        **99.7 / 169.4 ms** | **168.3 / 170.9 MB** |        **5/20** |    **0** |

- **P95 조사:** 라운드 10–11은 다섯 암 전체에서 가장 큰 공유 호스트 부하 버스트였습니다 (Node는 ~1,550 ms에서 2,826 ms로 급증, AOT는 ~280 ms에서 532–611 ms로 급증). 라운드 7은 동일한 형태의 더 가벼운 버스트였습니다 — 모든 암이 자체 중앙값에 대해 함께 상승했으며 (Node +13%, Bun 1.4.5 +49%, Bun canary JIT +27%, 바이트코드 +42%, AOT 376 ms = +33%) AOT 고유 테일이 아닌 호스트 경합으로 읽힙니다. P95에서도 Bun AOT는 **Node보다 80.8% 빠르고** **Bun canary JIT보다 78.5% 빨랐습니다**. 나머지 17 라운드에서 Bun AOT는 274–305 ms를 유지했습니다. 여기서 경합은 암 간의 동기화된 라운드별 상승에서 추론됩니다. 데이터셋은 호스트 부하 모니터를 기록하지 않습니다.
- **`screenChanged` 참고:** 하네스는 프롬프트가 타이핑 가능해진 후 텍스트 교체를 감지했습니다 (바이트코드 4/20, AOT 5/20, Node 0/20). 이 플래그만으로는 변경 원인이 무엇인지 또는 사용자 입력에 영향을 주었는지 알 수 없습니다.

### 헤드리스 `qwen -p "say hi"` (각 20 라운드, 웜 및 콜드 캐시)

| 암                           | 웜 `firstRequestMs` P50 / P95 | 웜 `totalMs` P50 / P95 | 웜 `peakRssMb` P50 / P95 | 콜드 `firstRequestMs` P50 / P95 | 콜드 `peakRssMb` P50 / P95 |
| ----------------------------- | ------------------------------: | -----------------------: | -------------------------: | ------------------------------: | -------------------------: |
| Node `v24.22.3`               |                616.6 / 808.6 ms |     1,357.3 / 1,757.4 ms |           257.8 / 278.7 MB |                925.7 / 992.4 ms |           258.4 / 280.1 MB |
| Bun `1.4.5` JIT               |                568.9 / 955.7 ms |     1,144.9 / 1,679.0 ms |           460.4 / 510.7 MB |            1,229.7 / 1,297.6 ms |           458.6 / 510.5 MB |
| Bun `1.5.0-canary.1` JIT      |                526.9 / 707.5 ms |     1,082.4 / 1,448.9 ms |           374.4 / 493.7 MB |            1,101.3 / 1,175.7 ms |           409.7 / 485.7 MB |
| Bun `1.5.0-canary.1` 바이트코드 |                188.9 / 257.9 ms |         616.0 / 970.4 ms |           363.4 / 439.7 MB |                186.2 / 195.7 ms |           358.9 / 442.3 MB |
| **Bun `1.5.0-canary.1` AOT**  |             **74.5 / 127.6 ms** |     **354.6 / 574.7 ms** |       **212.8 / 253.2 MB** |              **75.9 / 86.1 ms** |       **206.7 / 252.1 MB** |

Bun JIT는 `scripts/cli-entry.js`를 통해 실행될 때 자식 `bun --expose-gc dist/cli.js`를 스폰하므로 (두 개의 Bun 프로세스), Node의 단일 프로세스 `cli-entry.js` 경로 (258 MB) 및 Bun AOT의 단일 실행 파일 (207–213 MB)에 비해 프로세스 트리 `peakRssMb`가 더 높습니다 (~374–460 MB).

### 콜드 ACP 워커 시작 (실행당 새 캐시, 스탠바이 히트 0, 각 20 라운드)

| 암                                             | 비어 있음 `initialize` P50 / P95 | 비어 있음 `initRssMb` P50 | 픽스처 `initialize` P50 / P95 | 픽스처 `session/new` P50 | 픽스처 총합 P50 / P95 | 픽스처 `initRssMb` P50 / P95 |
| ----------------------------------------------- | ---------------------------: | --------------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3` (`--expose-gc cli.js`)          |         1,185.6 / 1,231.4 ms |              227.1 MB |           1,239.7 / 1,258.8 ms |                   92.3 ms |    1,333.8 / 1,379.4 ms |              239.2 / 260.1 MB |
| Bun `1.4.5` JIT (`--expose-gc cli.js`)          |         1,643.8 / 1,732.9 ms |              211.9 MB |           1,672.4 / 1,748.0 ms |                  103.1 ms |    1,777.7 / 1,851.8 ms |              224.2 / 225.2 MB |
| Bun `1.5.0-canary.1` JIT (`--expose-gc cli.js`) |         1,500.6 / 1,590.8 ms |              201.1 MB |           1,518.0 / 1,585.1 ms |                  102.5 ms |    1,622.6 / 1,693.9 ms |              211.2 / 215.8 MB |
| Bun `1.5.0-canary.1` 바이트코드                   |             268.3 / 288.9 ms |              177.9 MB |               314.6 / 324.7 ms |                   79.4 ms |        397.5 / 411.0 ms |              197.1 / 198.1 MB |
| **Bun `1.5.0-canary.1` AOT**                    |         **121.9 / 137.0 ms** |          **112.7 MB** |           **130.0 / 137.9 ms** |               **39.6 ms** |    **172.5 / 181.1 ms** |          **118.0 / 118.4 MB** |

`Fixture total`은 `totalToSessionNewMs`입니다. 여기서 기록된 대로 spawn → `session/new` 응답까지 포함하므로, 두 요청 사이에 수행된 `/proc` 워크 및 RSS 읽기도 포함합니다 — `initialize` 및 `session/new` 열이 개별적으로 제외하는 구간입니다. 게시된 P50을 빼면 해당 구간은 Node 1.8 ms, Bun 1.4.5 JIT 2.2 ms, Bun canary JIT 2.1 ms, 바이트코드 3.5 ms, AOT 2.9 ms로 제한되며, 각 결합 값의 0.1%–1.7%입니다. 중앙값의 차이이므로 샘플별 중앙값을 보고하는 것이 아니라 크기를 제한합니다. 하네스는 이제 `initializeMs + sessionNewMs`를 보고하므로 재실행의 결합 값은 그만큼 낮아집니다.

### 바이트코드 vs AOT 귀인

`bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot`을 비교하면 AOT 머신 코드 이전에 이미 얼마나 많은 총 이득이 사용 가능한지 경계를 정할 수 있지만, 소스 파싱을 **고립**시키지는 않습니다. 컴파일된 암과 함께 이동하는 세 가지 관찰된 빌드 수준 차이가 있습니다:

1. **프로세스 형태.** JIT 암은 `scripts/cli-entry.js`를 실행하여 두 번째 프로세스 (`bun --expose-gc dist/cli.js`)를 스폰합니다. `qwen-bytecode` 및 `qwen-aot`는 단일 독립 실행 파일이므로 델타의 일부는 하나의 스폰 감소와 해당 RSS입니다.
2. **빌드 구성.** 컴파일된 암은 서로 다른 명령에서 옵니다 — `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture` (1,193 모듈) 대 `bun compile` (1,248 모듈) — 어느 것도 JIT 암이 해석하는 일반 `dist/` 트리를 실행하지 않으므로 번들링 차이가 델타에 혼합됩니다.
3. **인터랙티브 ICU 우회.** 인터랙티브 바이트코드 및 AOT 암은 실험 전용 `icuSmallNeedsProbe` 우회와 함께 실행됩니다 (체크포인트 2). JIT 암은 그렇지 않습니다.

총 Bun JIT → AOT 지연 감소의 측정된 P50 점유율:

| 시나리오                                 | JIT → 바이트코드 → AOT       | 바이트코드 점유율 | 나머지 중 AOT 점유율 |
| ---------------------------------------- | -------------------------- | -------------: | ---------------------: |
| 인터랙티브 TTI (웜)                   | 1,196.8 → 664.8 → 283.1 ms |          58.2% |                  57.4% |
| `-p` 첫 요청 (웜)                | 526.9 → 188.9 → 74.5 ms    |          74.7% |                  60.6% |
| `-p` 첫 요청 (콜드)                | 1,101.3 → 186.2 → 75.9 ms  |          89.3% |                  59.2% |
| 콜드 ACP `initialize` (비어 있음)            | 1,500.6 → 268.3 → 121.9 ms |          89.4% |                  54.6% |
| 콜드 ACP `initialize` (픽스처)          | 1,518.0 → 314.6 → 130.0 ms |          86.7% |                  58.7% |
| 콜드 ACP spawn → `session/new` (픽스처) | 1,622.6 → 397.5 → 172.5 ms |          84.5% |                  56.6% |

위의 세 가지 차이를 고려하면, 바이트코드 점유율 (**58.2%–89.4%**)을 소스 파싱 건너뛰기만으로 설명하는 것의 상한선으로 해석해야 하며, 파싱 전용 측정이 아닙니다. AOT은 모든 시나리오에서 남은 시간의 **55%–61%**을 추가로 제거합니다.

- **메모리:** 바이트코드는 Bun JIT 대비 준비 RSS의 7%–14%만 줄이며 (인터랙티브 `rssMb`, ACP `initRssMb`), 바이너리 크기를 391.8 MB로 실제로 증가시킵니다. 반면 AOT은 JIT 컴파일러, 바이트코드 캐시 및 런타임 프로파일링 구조를 제거하여 준비 RSS를 **Bun JIT 대비 44%–50%** (및 **Node 대비 50%–54%**) 감소시킵니다.

---

## 체크포인트 5 — 결정 및 후속 계획

**결정: 옵트인 AOT 미리보기를 제공하기 전에 다섯 가지 호환성 차단 문제를 해결하고 안정 Bun에서 독립 실행형 CLI를 검증합니다.**

구체적 후속 순서 (npm 설치 및 기본 Node.js를 변경하지 않은 상태 유지):

1. **독립 실행 파일 런타임 수정 (미리보기 전에 필수):**
   - `packages/cli/src/startup/icu-check.ts`를 가드하여 전체 ICU를 임베딩하는 Bun이 Node `small-icu` 서브프로세스 probe를 건너뛰도록 합니다.
   - `packages/core/src/utils/bundlePaths.ts`를 업데이트하여 컴파일된 Bun 독립 실행 파일 (`Bun.isStandaloneExecutable`)이 형제 에셋 조회 (`vendor/`, `bundled/`, `locales/`, `opentui-assets/`, `web-shell/`)를 `path.dirname(process.execPath)`에 앵커하도록 합니다.
   - `packages/acp-bridge/src/spawnChannel.ts`, `packages/cli/src/serve/acp-standby-controller.ts`, `packages/cli/src/utils/relaunch.ts`가 `process.execPath`가 컴파일된 독립 실행 파일일 때 Node/Bun exec 플래그와 `argv[1]` (`/$bunfs/...`)를 생략하도록 합니다.
   - 컴파일된 빌드에 대해 JS 워커 스크립트 (`glob-search-worker.js`, `fzfWorker.js`, `mod-worker.js`)를 명시적으로 해석합니다 (정적 진입점 또는 `--aot-allow-code-from-disk`가 있는 디스크 워커).
2. **업스트림 고정 및 플랫폼 확장 (잔여 체크포인트 5 작업):**
   - 안정 Bun 버전을 고정하고 `bun compile`로 호환성 및 성능 체크를 재실행합니다. 릴리스 파이프라인에서 canary 바이너리를 제외합니다.
   - **macOS arm64**에서 20 라운드 쌍 평가를 반복하고, 클린 설치 / 업그레이드 / 롤백을 검증하며, 프로파일 가이드 레이아웃 (`--aot-record-order` / `--aot-order`)을 일반 AOT과 별도로 벤치마킹합니다.
   - 옵트인 독립 실행형 아티팩트에 대해 **+139 MB (+48.4%)** 설치 크기 트레이드오프 (426.0 MB 대 287.0 MB)가 허용 가능한지 평가합니다.