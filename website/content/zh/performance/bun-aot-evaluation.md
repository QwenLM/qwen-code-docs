# Bun AOT 启动与内存评估（Linux x64）


- **Issue：** [#21268](https://github.com/QwenLM/qwen-code/issues/21268)（[#11607](https://github.com/QwenLM/qwen-code/issues/11607) 的后续）
- **评估的 commit：** `d3691a9c7d77108638beaff5db0f9b1440800c86`（所有测量的源修订版本，早于后续与 `main` 的同步）
- **主机：** Linux x64（`5.10.134-19.3.1.al8.x86_64`），4 vCPU（`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`），16 GB RAM
- **锁定的运行时：**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c`（稳定的 JIT 基线，不使用 `--aot` / `bun compile`）
  - Bun `1.5.0-canary.1+9749a871a`（实验性 AOT 编译器，通过 `bun compile` / `bun build --compile --aot`）
- **渲染器：** `ink`（通过 `QWEN_TUI_RENDERER=ink` 锁定）
- **原始数据集：** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## 执行摘要与建议

**Linux x64 实验达到了启动和内存目标，但仍有五个兼容性问题阻碍预览发布。** 要在 283 ms 内到达交互式提示符，需要一项实验性的 ICU 变通方案。直接启动的 ACP worker 在 172.5 ms 内到达 `session/new`，但通过未修改的 AOT 守护进程的 `POST /session` 返回了 HTTP 500。

| 指标（20 轮交错）                              | 目标 vs Node | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary bytecode P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ---------------------------------------------- | -----------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| 交互式 TTI（warm，`ink`）\*                    |   -20% to -40% |          1,555.6 ms |         1,196.8 ms |                664.8 ms |       **283.1 ms** |           **-81.8%** |     **-76.3%** |
| 交互式进程树 RSS（warm）\*                     |   -15% to -30% |            363.5 MB |           333.9 MB |                286.3 MB |       **168.3 MB** |           **-53.7%** |     **-49.6%** |
| `qwen -p` 首次请求（warm）                     |   -20% to -40% |            616.6 ms |           526.9 ms |                188.9 ms |        **74.5 ms** |           **-87.9%** |     **-85.9%** |
| `qwen -p` 首次请求（cold）                     |   -20% to -40% |            925.7 ms |         1,101.3 ms |                186.2 ms |        **75.9 ms** |           **-91.8%** |     **-93.1%** |
| 冷启动 ACP worker `initialize`（空）           |   -20% to -40% |          1,185.6 ms |         1,500.6 ms |                268.3 ms |       **121.9 ms** |           **-89.7%** |     **-91.9%** |
| 冷启动 ACP worker `initialize`（31 资源 / 90 skill） |   -20% to -40% |          1,239.7 ms |         1,518.0 ms |                314.6 ms |       **130.0 ms** |           **-89.5%** |     **-91.4%** |
| 冷启动 ACP worker RSS（`initialize`，fixture） |              — |            239.2 MB |           211.2 MB |                197.1 MB |       **118.0 MB** |           **-50.7%** |     **-44.2%** |
| 安装后等效大小（二进制 + 资源）                |              — |            287.0 MB |           319.7 MB |                496.9 MB |       **426.0 MB** | **+48.4%** (+139 MB) |         +33.3% |

\* _Bun bytecode 和 Bun AOT 的交互式测量使用了仅实验性的 1 行旁路，作用于复制的 `dist/` chunk 中的 `icuSmallNeedsProbe`，以便交互式 UI 可以启动；未修改的 `d3691a9c` 在独立可执行文件下会中止交互式启动（参见 Checkpoint 2）。所有 `-p` 和 ACP 数字使用未修改的 `d3691a9c`。_

**建议（Checkpoint 5 — 有条件 GO）：**

1. **值得作为 opt-in 独立预览继续推进**，因为测得的启动延迟下降约 82%–92%，就绪 RSS 下降约 50%–54%，远超 20–40% / 15–30% 的门槛。冷启动 Bun AOT ACP worker 在 31 资源 / 90 skill fixture 上在 **172.5 ms** 内到达 `session/new`，数值上接近 warm Node standby 命中（**178 ms**），且无 standby 内存开销。两个数字并非同一测量——`172.5 ms` 是直接 worker 启动到 `session/new` 的时间，而 `178 ms` 是守护进程从预热 standby worker 响应 `POST /session` 的时间——并且未测量任何端到端 AOT 守护进程路径，因为未修改的 AOT 守护进程返回 HTTP 500（Checkpoint 3）。
2. **在以下条件满足前不要发布：**
   - 修复 Checkpoint 2–3 中记录的所有五个独立可执行文件兼容性阻塞项（ICU probe、`resolveBundleDir` 对同级资源 / Rust scanner / ripgrep、守护进程 ACP 子进程 spawn、CLI 重启 argv、以及从 `dist/chunks/` 加载 JS worker）。
   - 使用锁定的稳定 Bun 版本验证 Qwen Code。[Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0) 在原始运行之后发布。其实验性 `bun compile` 命令编译并运行了一个最小的 Linux x64 程序。以下 Qwen Code 测量使用的是 canary。
   - 后续验证在 **macOS arm64** 上重复此套件，测试全新安装 / 升级 / 回滚，并单独评估 profile-guided layout（`--aot-record-order` / `--aot-order`）与纯 AOT 的对比。
3. 保持 npm 安装和默认 Node.js 运行时不变。

---

## Checkpoint 1 — 可复现的 Linux x64 基线

扩展了 `scripts/startup-benchmark/{lib,benchmark,proxies}.mjs`（在 `scripts/tests/startup-benchmark.test.js` 中有单元测试），以支持直接启动两个 JavaScript 入口点（通过 Node 或 `--base-runtime` / `--head-runtime`）和独立可执行文件，锁定 `--renderer <ink|opentui>`，隔离 warm 和 cold Bun transpiler 缓存（`BUN_RUNTIME_TRANSPILER_CACHE_PATH`），并报告 P50/P75/P95。

### Node-vs-Node 噪声基线（10 对，warm 缓存，`ink`）

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| 模式 & 指标                  | Base P50 / P75 / P95     | Head P50 / P75 / P95     | 配对中位数 Δ | Head 胜出 |
| ---------------------------- | ------------------------ | ------------------------ | -----------: | --------: |
| 交互式 `ttiMs`               | 2,410 / 2,454 / 2,542 ms | 2,439 / 2,505 / 2,572 ms |  +23 ms (~1.0%) |      3/10 |
| 交互式 `firstContentMs`      | 1,335 / 1,358 / 1,391 ms | 1,317 / 1,391 / 1,476 ms |   +9 ms (~0.7%) |      5/10 |
| 交互式 `rssMb`               | 366 / 377 / 379 MB       | 371 / 376 / 378 MB       |            0 MB |      5/10 |
| 无头模式 `firstRequestMs`    | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |   +1 ms (~0.2%) |      4/10 |
| 无头模式 `totalMs`           | 1,333 / 1,336 / 1,355 ms | 1,342 / 1,355 / 1,426 ms |  +10 ms (~0.7%) |      3/10 |
| 无头模式 `peakRssMb`         | 268 / 279 / 281 MB       | 267 / 277 / 279 MB       |            0 MB |      7/10 |

基线噪声在所有延迟和 RSS 指标上均 `<= 1%`（`screenChanged`：两臂均为 0/10）。每次运行都确认了交互模式下类型键 `Z` 的可见性，以及 `-p` 模式下 stub 接收到首次请求。

### 重新生成 Checkpoint 4 中的 500 个样本

在 Linux x64 上使用本 PR 的脚本和依赖从仓库根目录运行。将 `repo` 指向待测量修订版本的单独 checkout，该处已完成正常构建和 `npm run bundle`。使用上述版本和 `d3691a9c` 作为历史设置。这是构建和 CI 之外的手动实验。

以下命令为该修订版本准备两组二进制文件。只有可丢弃的交互式副本跳过 ICU probe。无头模式和 ACP 运行使用未修改的构建。当测试修复了 probe 的修订版本时，跳过补丁并将 `--interactive` 也指向 `"$out/plain"`。

```bash
set -e
# 将这些设置为已构建 dist/ 的 checkout、Bun 1.4.5 和 AOT canary。
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# 仅在 d3691a9c 的可丢弃交互式副本中。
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

每个场景在每轮中将 Node、Bun 1.4.5 JIT、Bun canary JIT、bytecode 和 AOT 向左轮换一个位置。每臂获得两次预热和 20 次测量轮次。如需 25 次冒烟检查，添加 `--rounds 1 --warmup 0` 并使用不同的输出文件。warm 缓存按场景和臂隔离。cold 运行从全新缓存开始。CLI 探测计时可见键入和对本地模型 stub 的首次请求。直接 ACP worker 在空工作区和具有 31 个资源及 90 个 skill 的合成工作区中测量 `initialize`、`session/new`、它们的组合时间和初始化 RSS。

已记录的冷缓存注意事项：这 500 个样本早于一项 harness 修正。cold Bun 臂运行时设置了 `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`，这会禁用运行时 transpiler 缓存而非将其清空启动，而每个 Node 臂都有一个全新的可写编译缓存（直接 ACP 臂使用 `NODE_COMPILE_CACHE`，`cli-entry.js` 臂在全新 `TMPDIR` 下使用 `enableCompileCache()`）。因此，`headlessCold`、`acpColdEmpty` 和 `acpColdFixture` 中两个 JIT 臂的记录冷数字缺少 Bun 的缓存填充成本。编译后的 bytecode 和 AOT 臂内嵌其代码，从不使用该缓存，且没有 Node 数字受到影响。cold 运行现在将 Bun 指向一个每轮全新的缓存目录，因此重新运行的 cold Bun JIT 数字包含该写入成本，且上述全新缓存策略对两个运行时均适用。

新的驱动脚本复用 benchmark helper 并写入 `metadata` 和 `checkpoint4Interleaved20Rounds`，包含运行顺序、原始样本、P50/P75/P95 和失败计数。预热失败会中止运行。测量到的失败记录在 JSON 中并导致非零退出。附件保留了原始实验中独立的 Checkpoint 1–3 检查和大小测量。这些检查不在 500 个样本之内。

---

## Checkpoint 2 — 编译 `dist/cli.js` 与全新安装兼容性

### 构建标志、计时和大小

| 构建变体                   | 命令 / 标志                                                                                   | 构建时间 | 模块数 | 输出大小   | 结果                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------- | -------: | -----: | ---------: | ---------------------------------------------------------------- |
| Bun AOT（plain）           | `bun compile dist/cli.js --outfile qwen-aot`                                                  |   52.6 s |  1,248 |   320.9 MB | Exit 0（269 个警告）                                             |
| Bun AOT（`--trim`）        | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                      |   60.8 s |  1,248 |   320.7 MB | Exit 0（仅节省 0.2 MB）                                          |
| Bun JIT 可执行文件         | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                        |    1.5 s |  1,193 |   294.3 MB | Exit 0                                                           |
| Bun bytecode（默认 CJS）   | `bun build --compile --bytecode dist/cli.js`                                                  |    0.6 s |      — |          — | **Exit 1：** CJS 中不支持顶层 `await`（6 个 chunk 位置）         |
| Bun bytecode（ESM）        | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |   18.9 s |  1,193 |   391.8 MB | Exit 0                                                           |

值得注意的 Bun AOT 构建警告（共 269 个）：`TS100058` 动态正则（189）、`TS100150` 可选未解析导入如 `@qwen-code/audio-capture`（24）、`TS100064` 动态 `import()`（20）、`TS100096` 动态 `createRequire`（8）、`TS100080` telemetry/tsx 中的 `Module.prototype.require` / `_resolveFilename` hook（8）、`TS100082` 不可分析的 `new Worker(...)` 路径（7）。

### 全新安装兼容性矩阵（checkout 外未修改的 `d3691a9c`）

| 表面                                                                          | Node `v24.22.3`           | Bun canary JIT            | Bun AOT（独立）                                                      | Bun AOT（+ 同级资源）                                                | 观察到的确切失败 / 根因                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------- | ------------------------- | ------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--version` / `--help`                                                        | PASS                      | PASS                      | PASS                                                                 | PASS                                                                 | Exit 0（`0.30.6`）                                                                                                                                                                                                                                                                 |
| `qwen -p "say hi"`                                                            | PASS                      | PASS                      | PASS（带 stderr 警告）                                               | PASS（带 stderr 警告）                                               | 输出 `OK`，exit 0，stub 接收到请求；stderr 警告 `Ripgrep not available`                                                                                                                                                                                                            |
| 交互式（`ink` & `opentui`）                                                   | PASS                      | PASS                      | **FAIL**（exit 1）                                                   | **FAIL**（exit 1）                                                   | `packages/cli/src/startup/icu-check.ts`：`process.config.variables.icu_small` 在 Bun 下为 `undefined`，因此它 spawn `process.execPath -e ...`。在编译后的二进制文件下，`process.execPath` 是 `qwen-aot`，它拒绝 `-e` 并以错误的"缺少完整 ICU 数据"错误中止。                       |
| PTY（`run_shell_command`）                                                    | PASS（`IS_TTY`）          | PASS（`IS_TTY`）          | PASS（`IS_TTY`）                                                     | PASS（`IS_TTY`）                                                     | Shell 命令在真实 PTY 下运行（`test -t 1` 打印 `IS_TTY`，exit 0）                                                                                                                                                                                                                  |
| 捆绑的 `rg`（`grep_search`）                                                  | PASS（`rgExecCount: 2`）  | PASS（`rgExecCount: 3`）  | **FAIL**（`rgExecCount: 0`，JS 回退）                                | **FAIL**（`rgExecCount: 0`，JS 回退）                                | `packages/core/src/utils/bundlePaths.ts`：`resolveBundleDir(import.meta.url)` 解析为 `/$bunfs/root`，从不检查 `path.dirname(process.execPath)`                                                                                                                                                            |
| Rust `qwen-session-scan`（通过 `qwen serve` + `strace`的 40-session JSONL fixture） | PASS（`execve: 1`，40/40） | PASS（`execve: 1`，40/40） | **FAIL**（`execve: 0`，静默 JS 回退，`native_scanner_unavailable`）  | **FAIL**（`execve: 0`，静默 JS 回退，`native_scanner_unavailable`）  | 同样的 `resolveBundleDir` 根因。显式设置 `QWEN_SESSION_SCAN_BIN` 成功（`execve: 1`，`issues: []`，40/40 与 Node 相同），证明一旦路径解析修复，Rust 二进制文件在 Bun AOT 下可以工作。                                                                                                 |
| CLI 重启（`stream-json` + `.env`）                                            | PASS（`input_tokens: 1`） | PASS（`input_tokens: 1`） | **FAIL**（`/$bunfs/root/cli.js` 作为 arg 注入，`input_tokens: 2`）   | **FAIL**                                                             | `packages/cli/src/utils/relaunch.ts` 使用 `process.argv[1]`（`/$bunfs/root/cli.js`）spawn `process.execPath`，将虚拟脚本路径变成了位置提示参数。                                                                                                                                                          |
| JS Workers（`dist/chunks/` 布局）                                             | PASS                      | PASS                      | **FAIL**（`TS100082`）                                               | **FAIL**（`TS100082`）                                               | 匹配 `glob.ts` / `fzfWorkerHandle.ts` 的最小复现器在通过 `chunks/` 文件中的 `resolveBundleDir(import.meta.url)` 解析时失败，报 `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'`（exit 1）。                                                                                                  |

---

## Checkpoint 3 — 守护进程和 ACP 行为

复用了 `scripts/benchmarks/acp-first-session/fixture.mjs`（14 个扩展、90 个 skill、3,737 个资源文件、5 个 prompt hook）。

### 1. `qwen serve --http-bridge` 守护进程 + `POST /session`

| 运行时                | 守护进程 spawn → 监听 | `POST /session`                                       | 预热状态   | 孤儿 worker 数 | 观察到的子进程 `execve`                                              |
| --------------------- | --------------------: | ----------------------------------------------------- | ---------- | -------------: | -------------------------------------------------------------------- |
| Node `v24.22.3`       |                308 ms | HTTP 200                                              | `succeeded`    |              0 | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`       |
| Bun canary JIT        |                378 ms | HTTP 200                                              | `succeeded`    |              0 | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`        |
| Bun AOT（未修改）     |    **37 ms (-88.0%)** | **HTTP 500**（`agent channel closed during initialize`） | `failed`       |              0 | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**阻塞项：** `packages/acp-bridge/src/spawnChannel.ts`（和 `acp-standby-controller.ts`）使用 `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]` spawn `process.execPath`。在编译后的 AOT 二进制文件下，将 V8/Bun 标志和 `/$bunfs/root/cli.js` 传递给 `qwen-aot` 会在 ACP `initialize` 之前破坏子进程启动。

### 2. 直接冷启动 ACP worker 生命周期（`--acp --experimental-acp`）

绕过 `spawnChannel.ts` 的 argv bug，在 `acp-first-session` fixture 上直接使用 `--acp --experimental-acp` 和 `QWEN_CODE_NO_RELAUNCH=true` 启动每个运行时/可执行文件：

- **所有 5 个臂都通过了 100% 的生命周期检查：** `initialize`、`session/new`、飞行中 `session/cancel`（`stopReason: "cancelled"`）、`session/load`（`ok: true`），以及 graceful stdin-EOF 关闭（`code: 0`，**0 个孤儿 PID**）。
- **Standby 命中单独报告（Node 守护进程，同一 fixture 上 3 轮）：**
  - 冷 `POST /session`（`QWEN_SERVE_PREHEAT_BRIDGE=0`）：`2,466 / 2,514 / 2,552 ms`（中位数 **2,514 ms**）
  - Warm standby 命中（`preheat.status === "succeeded"`）：`160 / 178 / 198 ms`（中位数 **178 ms**）
  - 直接**冷启动** Bun AOT ACP worker（0 次 standby 命中，20 轮 P50）：`initialize` **130.0 ms**，`spawn → session/new` **172.5 ms**，数值上接近上述 warm Node standby 命中，且无需在内存中保持空闲 standby 进程。边界不同：`172.5 ms` 仅涵盖直接 worker 启动，而 `178 ms` 是守护进程的 `POST /session` 延迟（包括 HTTP 和 standby 调度），且 AOT 臂根本无法通过守护进程测量，因为它返回 HTTP 500（第 1 节）。将此视为数值比较，而非等效的端到端性能。

---

## Checkpoint 4 — 20 轮交错 benchmark 结果

每个场景在所有 5 个臂（`node`、`bun-1.4.5-jit`、`bun-canary-jit`、`bun-canary-bytecode`、`bun-canary-aot`）上运行 **20 轮交错**，每轮将臂顺序向左轮换 1 位以消除主机漂移。**所有臂和所有场景的失败计数均为 0/20（500/500 次运行成功）。**

### 交互式启动（`ink`，每臂 warm 缓存，2 次预热 + 20 轮）

| 臂                                          |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | 失败数 |
| ------------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | -----: |
| Node `v24.22.3`（`cli-entry.js`）           | 1,555.6 / 2,798.4 ms |         903.7 / 1,526.4 ms |     363.5 / 374.9 MB |            0/20 |      0 |
| Bun `1.4.5` JIT（`cli-entry.js`）           | 1,262.1 / 2,469.5 ms |         861.2 / 1,530.1 ms |     354.8 / 379.7 MB |            0/20 |      0 |
| Bun `1.5.0-canary.1` JIT（`cli-entry.js`）  | 1,196.8 / 2,491.6 ms |         809.5 / 1,467.2 ms |     333.9 / 346.3 MB |            0/20 |      0 |
| Bun `1.5.0-canary.1` bytecode\*             |   664.8 / 1,556.2 ms |           214.7 / 437.7 ms |     286.3 / 307.1 MB |            4/20 |      0 |
| **Bun `1.5.0-canary.1` AOT\***              | **283.1 / 536.0 ms** |        **99.7 / 169.4 ms** | **168.3 / 170.9 MB** |        **5/20** |    **0** |

- **P95 调查：** 第 10–11 轮是所有五个臂中最大的共享主机负载突发（Node 从约 1,550 ms 飙升至 2,826 ms；AOT 从约 280 ms 飙升至 532–611 ms）。第 7 轮是相同形状的较轻突发——每个臂相对于自身中位数同步上升（Node +13%、Bun 1.4.5 +49%、Bun canary JIT +27%、bytecode +42%、AOT 376 ms = +33%）——因此这是主机争用而非 AOT 特有的尾部。即使在 P95，Bun AOT 仍比 Node **快 80.8%**，比 Bun canary JIT **快 78.5%**。在其余 17 轮中，Bun AOT 保持在 274–305 ms 范围内。此处的争用是从各臂同步的每轮上升推断的；数据集未记录主机负载监控。
- **`screenChanged` 说明：** harness 在提示符变为可输入后检测到文本替换：bytecode 4/20 次运行、AOT 5/20 次运行、Node 0/20 次运行。该标志本身无法告诉我们变化的原因或是否影响了用户输入。

### 无头模式 `qwen -p "say hi"`（各 20 轮，warm 和 cold 缓存）

| 臂                            | Warm `firstRequestMs` P50 / P95 | Warm `totalMs` P50 / P95 | Warm `peakRssMb` P50 / P95 | Cold `firstRequestMs` P50 / P95 | Cold `peakRssMb` P50 / P95 |
| ----------------------------- | ------------------------------: | -----------------------: | -------------------------: | ------------------------------: | -------------------------: |
| Node `v24.22.3`               |                616.6 / 808.6 ms |     1,357.3 / 1,757.4 ms |           257.8 / 278.7 MB |                925.7 / 992.4 ms |           258.4 / 280.1 MB |
| Bun `1.4.5` JIT               |                568.9 / 955.7 ms |     1,144.9 / 1,679.0 ms |           460.4 / 510.7 MB |            1,229.7 / 1,297.6 ms |           458.6 / 510.5 MB |
| Bun `1.5.0-canary.1` JIT      |                526.9 / 707.5 ms |     1,082.4 / 1,448.9 ms |           374.4 / 493.7 MB |            1,101.3 / 1,175.7 ms |           409.7 / 485.7 MB |
| Bun `1.5.0-canary.1` bytecode |                188.9 / 257.9 ms |         616.0 / 970.4 ms |           363.4 / 439.7 MB |                186.2 / 195.7 ms |           358.9 / 442.3 MB |
| **Bun `1.5.0-canary.1` AOT**  |             **74.5 / 127.6 ms** |     **354.6 / 574.7 ms** |       **212.8 / 253.2 MB** |              **75.9 / 86.1 ms** |       **206.7 / 252.1 MB** |

注意，通过 `scripts/cli-entry.js` 启动的 Bun JIT 会 spawn 一个子进程 `bun --expose-gc dist/cli.js`（两个 Bun 进程），这解释了其较高的进程树 `peakRssMb`（约 374–460 MB），而 Node 的单进程 `cli-entry.js` 路径为 258 MB，Bun AOT 的单可执行文件为 207–213 MB。

### 冷启动 ACP worker（每次运行全新缓存，0 次 standby 命中，各 20 轮）

| 臂                                              | 空 `initialize` P50 / P95 | 空 `initRssMb` P50 | Fixture `initialize` P50 / P95 | Fixture `session/new` P50 | Fixture 总计 P50 / P95 | Fixture `initRssMb` P50 / P95 |
| ----------------------------------------------- | ------------------------: | -----------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3`（`--expose-gc cli.js`）         |       1,185.6 / 1,231.4 ms |            227.1 MB |           1,239.7 / 1,258.8 ms |                   92.3 ms |    1,333.8 / 1,379.4 ms |              239.2 / 260.1 MB |
| Bun `1.4.5` JIT（`--expose-gc cli.js`）         |       1,643.8 / 1,732.9 ms |            211.9 MB |           1,672.4 / 1,748.0 ms |                  103.1 ms |    1,777.7 / 1,851.8 ms |              224.2 / 225.2 MB |
| Bun `1.5.0-canary.1` JIT（`--expose-gc cli.js`）|       1,500.6 / 1,590.8 ms |            201.1 MB |           1,518.0 / 1,585.1 ms |                  102.5 ms |    1,622.6 / 1,693.9 ms |              211.2 / 215.8 MB |
| Bun `1.5.0-canary.1` bytecode                   |           268.3 / 288.9 ms |            177.9 MB |               314.6 / 324.7 ms |                   79.4 ms |        397.5 / 411.0 ms |              197.1 / 198.1 MB |
| **Bun `1.5.0-canary.1` AOT**                    |       **121.9 / 137.0 ms** |         **112.7 MB** |           **130.0 / 137.9 ms** |               **39.6 ms** |    **172.5 / 181.1 ms** |          **118.0 / 118.4 MB** |

`Fixture total` 即 `totalToSessionNewMs`。如此记录，它涵盖了 spawn → `session/new` 响应，因此也包括两次请求之间进行的 `/proc` 遍历和 RSS 读取——即 `initialize` 和 `session/new` 列各自排除的间隔。减去公布的 P50 可界定该间隔为 1.8 ms（Node）、2.2 ms（Bun 1.4.5 JIT）、2.1 ms（Bun canary JIT）、3.5 ms（bytecode）和 2.9 ms（AOT），或每个组合值的 0.1%–1.7%；作为中位数之差，它界定了幅度而非报告每样本中位数。harness 现在报告 `initializeMs + sessionNewMs`，因此重新运行的组合值会低相应幅度。

### Bytecode vs AOT 归因

比较 `bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot` 可以界定在 AOT 机器码之前已获得了多少总增益，但它**并未**隔离源码解析。三个观察到的构建级差异伴随编译臂出现：

1. **进程形态。** JIT 臂启动 `scripts/cli-entry.js`，后者 spawn 第二个进程（`bun --expose-gc dist/cli.js`）；`qwen-bytecode` 和 `qwen-aot` 是单个独立可执行文件，因此部分差异来自少一次 spawn 及其 RSS。
2. **构建配置。** 编译臂来自不同命令——`bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture`（1,193 个模块）vs `bun compile`（1,248 个模块）——且两者都不运行 JIT 臂解释的原始 `dist/` 树，因此打包差异混入了差值。
3. **交互式 ICU 旁路。** 交互式 bytecode 和 AOT 臂使用仅实验性的 `icuSmallNeedsProbe` 旁路（Checkpoint 2）；JIT 臂不使用。

测得的 Bun JIT → AOT 延迟缩减的 P50 占比：

| 场景                                     | JIT → bytecode → AOT       | Bytecode 占比 | AOT 占剩余比例 |
| ---------------------------------------- | -------------------------- | ------------: | -------------: |
| 交互式 TTI（warm）                       | 1,196.8 → 664.8 → 283.1 ms |          58.2% |          57.4% |
| `-p` 首次请求（warm）                    | 526.9 → 188.9 → 74.5 ms    |          74.7% |          60.6% |
| `-p` 首次请求（cold）                    | 1,101.3 → 186.2 → 75.9 ms  |          89.3% |          59.2% |
| 冷启动 ACP `initialize`（空）            | 1,500.6 → 268.3 → 121.9 ms |          89.4% |          54.6% |
| 冷启动 ACP `initialize`（fixture）       | 1,518.0 → 314.6 → 130.0 ms |          86.7% |          58.7% |
| 冷启动 ACP spawn → `session/new`（fixture） | 1,622.6 → 397.5 → 172.5 ms |          84.5% |          56.6% |

鉴于上述三个差异，将 bytecode 占比（**58.2%–89.4%**）视为跳过源码解析单独解释的上限，而非仅解析的测量；AOT 然后在每个场景中进一步移除剩余时间的 **55%–61%**。

- **内存：** Bytecode 仅将就绪 RSS 缩减 7%–14%（交互式 `rssMb`、ACP `initRssMb`）相比 Bun JIT（且实际上将二进制大小增加到 391.8 MB），而 AOT 通过将 JIT 编译器、bytecode 缓存和运行时分析结构消除，将就绪 RSS 降低 **44%–50%（相比 Bun JIT）**（以及 **50%–54%（相比 Node）**）。

---

## Checkpoint 5 — 决策与后续计划

**决策：解决五个兼容性阻塞项，并在提供 opt-in AOT 预览前在稳定 Bun 上验证独立 CLI。**

具体后续步骤（保持 npm 安装和默认 Node.js 不变）：

1. **独立可执行文件运行时修复（任何预览前必须完成）：**
   - 保护 `packages/cli/src/startup/icu-check.ts`，使 Bun（内嵌完整 ICU）跳过 Node `small-icu` 子进程 probe。
   - 更新 `packages/core/src/utils/bundlePaths.ts`，使编译后的 Bun 独立可执行文件（`Bun.isStandaloneExecutable`）将同级资源查找（`vendor/`、`bundled/`、`locales/`、`opentui-assets/`、`web-shell/`）锚定在 `path.dirname(process.execPath)`。
   - 教导 `packages/acp-bridge/src/spawnChannel.ts`、`packages/cli/src/serve/acp-standby-controller.ts` 和 `packages/cli/src/utils/relaunch.ts`，当 `process.execPath` 是编译后的独立可执行文件时，省略 Node/Bun exec 标志和 `argv[1]`（`/$bunfs/...`）。
   - 为编译构建显式解析 JS worker 脚本（`glob-search-worker.js`、`fzfWorker.js`、`mod-worker.js`）（使用静态入口点或使用 `--aot-allow-code-from-disk` 的磁盘 worker）。
2. **上游锁定 & 平台扩展（Checkpoint 5 剩余工作）：**
   - 锁定稳定 Bun 版本，并使用 `bun compile` 重新运行兼容性和性能检查。将 canary 二进制文件排除在发布流水线之外。
   - 在 **macOS arm64** 上重复 20 轮配对评估，验证全新安装 / 升级 / 回滚，并单独 benchmark profile-guided layout（`--aot-record-order` / `--aot-order`）与纯 AOT 的对比。
   - 评估 **+139 MB（+48.4%）** 的安装大小权衡（426.0 MB vs 287.0 MB）对于 opt-in 独立产物是否可接受。