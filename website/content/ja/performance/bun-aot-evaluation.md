# Bun AOT スタートアップ＆メモリ評価（Linux x64）


- **Issue:** [#21268](https://github.com/QwenLM/qwen-code/issues/21268)（[#11607](https://github.com/QwenLM/qwen-code/issues/11607) のフォローアップ）
- **評価対象コミット:** `d3691a9c7d77108638beaff5db0f9b1440800c86`（`main` との後続同期以前の全計測のソースリビジョン）
- **ホスト:** Linux x64（`5.10.134-19.3.1.al8.x86_64`）、4 vCPU（`Intel(R) Xeon(R) Platinum 8369B @ 2.70GHz`）、16 GB RAM
- **固定ランタイム:**
  - Node.js `v24.22.3`
  - Bun `1.4.5+a7733435c`（`--aot` / `bun compile` なしの安定 JIT ベースライン）
  - Bun `1.5.0-canary.1+9749a871a`（`bun compile` / `bun build --compile --aot` による実験的 AOT コンパイラ）
- **レンダラー:** `ink`（`QWEN_TUI_RENDERER=ink` で固定）
- **生データセット:** [bun-aot-evaluation-results.json](https://github.com/user-attachments/files/36580572/bun-aot-evaluation-results.json) · [#21268](https://github.com/QwenLM/qwen-code/issues/21268#issuecomment-7861813986)

## エグゼクティブサマリーと提言

**Linux x64 の実験ではスタートアップとメモリの目標を達成したが、5 つの互換性問題がプレビューを阻んでいる。** インタラクティブプロンプトに 283 ms で到達するには実験的な ICU 回避策が必要だった。直接起動した ACP ワーカーは `session/new` に 172.5 ms で到達したが、未修正の AOT デーモン経由の `POST /session` は HTTP 500 を返した。

| 指標（20 ラウンド交互実行）                     | Node 比目標 | Node `v24.22.3` P50 | Bun canary JIT P50 | Bun canary バイトコード P50 | Bun canary AOT P50 |          AOT vs Node | AOT vs Bun JIT |
| ------------------------------------------------ | -------------: | ------------------: | -----------------: | ----------------------: | -----------------: | -------------------: | -------------: |
| インタラクティブ TTI（ウォーム、`ink`）\*         |   -20% ～ -40% |          1,555.6 ms |         1,196.8 ms |                664.8 ms |       **283.1 ms** |           **-81.8%** |     **-76.3%** |
| インタラクティブプロセスツリー RSS（ウォーム）\* |   -15% ～ -30% |            363.5 MB |           333.9 MB |                286.3 MB |       **168.3 MB** |           **-53.7%** |     **-49.6%** |
| `qwen -p` 初回リクエスト（ウォーム）             |   -20% ～ -40% |            616.6 ms |           526.9 ms |                188.9 ms |        **74.5 ms** |           **-87.9%** |     **-85.9%** |
| `qwen -p` 初回リクエスト（コールド）             |   -20% ～ -40% |            925.7 ms |         1,101.3 ms |                186.2 ms |        **75.9 ms** |           **-91.8%** |     **-93.1%** |
| コールド ACP ワーカー `initialize`（空）         |   -20% ～ -40% |          1,185.6 ms |         1,500.6 ms |                268.3 ms |       **121.9 ms** |           **-89.7%** |     **-91.9%** |
| コールド ACP ワーカー `initialize`（31 リソース / 90 スキル） |   -20% ～ -40% |          1,239.7 ms |         1,518.0 ms |                314.6 ms |       **130.0 ms** |           **-89.5%** |     **-91.4%** |
| `initialize` 時のコールド ACP ワーカー RSS（フィクスチャ） |              — |            239.2 MB |           211.2 MB |                197.1 MB |       **118.0 MB** |           **-50.7%** |     **-44.2%** |
| インストール換算サイズ（バイナリ + アセット）    |              — |            287.0 MB |           319.7 MB |                496.9 MB |       **426.0 MB** | **+48.4%**（+139 MB） |         +33.3% |

\* _Bun バイトコードおよび Bun AOT のインタラクティブ計測では、コピーした `dist/` チャンク中の `icuSmallNeedsProbe` に 1 行の実験専用バイパスを使用し、インタラクティブ UI を起動できるようにしている。未修正の `d3691a9c` はスタンドアロン実行ファイル下でインタラクティブ起動を中止する（チェックポイント 2 を参照）。全 `-p` および ACP の数値は未修正の `d3691a9c` を使用。_

**提言（チェックポイント 5 — 条件付き GO）:**

1. **オプトインのスタンドアロンプレビューとして pursuing する価値がある。** 計測されたスタートアップレイテンシが約 82%～92% 短縮し、準備 RSS が約 50%～54% 削減されており、20～40% / 15～30% の基準を大きく上回っている。コールドの Bun AOT ACP ワーカーは 31 リソース / 90 スキルのフィクスチャで **172.5 ms** に `session/new` へ到達し、スタンバイメモリオーバーヘッドなしのウォーム Node スタンバイヒット（**178 ms**）に数値的に近い。この 2 つの数値は同一の計測ではない — `172.5 ms` はワーカー直接起動から `session/new` までの時間であり、`178 ms` はプリヒートされたスタンバイワーカーから提供されるデーモンの `POST /session` レスポンスである — また、未修正の AOT デーモンが HTTP 500 を返すため、エンドツーエンドの AOT デーモンパスは計測されていない（チェックポイント 3）。
2. **以下が修正されるまで出荷しない：**
   - チェックポイント 2～3 に文書化された 5 つのスタンドアロン実行ファイル互換性ブロッカーをすべて修正する（ICU プローブ、兄弟アセット用の `resolveBundleDir` / Rust スキャナー / ripgrep、デーモン ACP 子プロセス起動、CLI 再起動 argv、`dist/chunks/` からの JS ワーカー読み込み）。
   - 固定の安定 Bun リリースで Qwen Code を検証する。[Bun 1.5.0](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0) は元の実行後にリリースされた。実験的な `bun compile` コマンドは最小限の Linux x64 プログラムをコンパイルして実行できた。以下の Qwen Code 計測は canary を使用している。
   - フォローアップ検証で **macOS arm64** で本スイートを繰り返し、クリーンインストール / アップグレード / ロールバックをテストし、プロファイル誘導レイアウト（`--aot-record-order` / `--aot-order`）をプレーン AOT と個別に評価する。
3. npm インストールとデフォルトの Node.js ランタイムは変更しない。

---

## チェックポイント 1 — 再現可能な Linux x64 ベースライン

`scripts/startup-benchmark/{lib,benchmark,proxies}.mjs` を拡張（`scripts/tests/startup-benchmark.test.js` にユニットテストあり）し、両方の JavaScript エントリポイント（Node 経由または `--base-runtime` / `--head-runtime`）とスタンドアロン実行ファイルを直接起動できるようにし、`--renderer <ink|opentui>` を固定し、ウォームとコールドの Bun トランスパイラキャッシュ（`BUN_RUNTIME_TRANSPILER_CACHE_PATH`）を分離し、P50/P75/P95 をレポートするようにした。

### Node 対 Node ノイズベースライン（10 ペア、ウォームキャッシュ、`ink`）

```bash
node scripts/startup-benchmark/benchmark.mjs \
  --base scripts/cli-entry.js --head scripts/cli-entry.js \
  --renderer ink --pairs 10 --warmup 2 \
  --json /tmp/cp1-node-noise-warm.json
```

| モード＆指標                  | Base P50 / P75 / P95     | Head P50 / P75 / P95     | ペア化中央値 Δ | Head の勝ち |
| ---------------------------- | ------------------------ | ------------------------ | --------------: | --------: |
| インタラクティブ `ttiMs`      | 2,410 / 2,454 / 2,542 ms | 2,439 / 2,505 / 2,572 ms |  +23 ms（～1.0%） |      3/10 |
| インタラクティブ `firstContentMs` | 1,335 / 1,358 / 1,391 ms | 1,317 / 1,391 / 1,476 ms |   +9 ms（～0.7%） |      5/10 |
| インタラクティブ `rssMb`      | 366 / 377 / 379 MB       | 371 / 376 / 378 MB       |            0 MB |      5/10 |
| ヘッドレス `firstRequestMs`   | 600 / 606 / 611 ms       | 604 / 617 / 664 ms       |   +1 ms（～0.2%） |      4/10 |
| ヘッドレス `totalMs`          | 1,333 / 1,336 / 1,355 ms | 1,342 / 1,355 / 1,426 ms |  +10 ms（～0.7%） |      3/10 |
| ヘッドレス `peakRssMb`        | 268 / 279 / 281 MB       | 267 / 277 / 279 MB       |            0 MB |      7/10 |

ベースラインノイズは全レイテンシおよび RSS 指標で `<= 1%`（`screenChanged` は両 arm とも 0/10）。各実行でインタラクティブモードでのタイプされたキーストローク `Z` の可視性と `-p` モードでの最初のリクエストのスタブ受信を確認した。

### チェックポイント 4 の 500 サンプルを再生成する

本 PR のスクリプトと依存関係を使用して Linux x64 のリポジトリルートから実行する。`repo` を計測対象リビジョンの別チェックアウトに向け、通常のビルドと `npm run bundle` をそこで完了させておく。歴史的セットアップには上記のバージョンと `d3691a9c` を使用する。これはビルドおよび CI の外の手動実験である。

以下のコマンドはそのリビジョンの 2 セットのバイナリを準備する。使い捨てのインタラクティブコピーのみ ICU プローブをスキップする。ヘッドレスおよび ACP 実行は未修正のビルドを使用する。プローブを修正したリビジョンをテストする場合は、パッチをスキップして `--interactive` も `"$out/plain"` に向ける。

```bash
set -e
# これらをビルド済み dist/、Bun 1.4.5、AOT canary を持つチェックアウトに設定する。
repo=/absolute/path/to/qwen-code
bun=/absolute/path/to/bun-1.4.5
canary=/absolute/path/to/bun-canary
out=$(mktemp -d "$repo/.aot-bench-XXXXXX")
cp -R "$repo/dist" "$out/plain"
cp -R "$repo/dist" "$out/interactive"

# d3691a9c の使い捨てインタラクティブコピーのみ。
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

各シナリオは Node、Bun 1.4.5 JIT、Bun canary JIT、バイトコード、AOT をラウンドごとに 1 ポジション左にローテーションする。各 arm に 2 ラウンドのウォームアップと 20 ラウンドの計測を行う。25 ラウンドのスモークチェックには `--rounds 1 --warmup 0` を追加し、異なる出力ファイルを使用する。ウォームキャッシュはシナリオと arm ごとに分離される。コールド実行はフレッシュなキャッシュで開始する。CLI プローブは可視キーストロークとローカルモデルスタブへの最初のリクエストの時間を計測する。直接 ACP ワーカーは空のワークスペースと 31 リソース・90 スキルの合成ワークスペースの両方で `initialize`、`session/new`、それらの合計時間、および初期化 RSS を計測する。

記録されたコールドキャッシュの注意点: これら 500 サンプルは 1 つのハーネス修正以前のものである。コールド Bun arm は `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0` で実行されており、これはランタイムトランスパイラキャッシュを無効にする（空で開始するのではなく）一方、全 Node arm はフレッシュな書き込み可能なコンパイルキャッシュを持っていた（直接 ACP arm 用の `NODE_COMPILE_CACHE`、`cli-entry.js` arm 用のフレッシュな `TMPDIR` 下の `enableCompileCache()`）。したがって、`headlessCold`、`acpColdEmpty`、`acpColdFixture` の 2 つの JIT arm の記録されたコールド数値には Bun のキャッシュ投入コストが含まれていない。コンパイルされたバイトコードおよび AOT arm はコードを埋め込み、そのキャッシュを使用しないため影響を受けず、Node の数値にも影響はない。現在、コールド実行では Bun を実行ごとの空のキャッシュディレクトリに向けるため、再実行のコールド Bun JIT 数値にはその書き込みコストが含まれ、上記のフレッシュキャッシュポリシーが両ランタイムに適用される。

新しいドライバーはベンチマークヘルパーを再利用し、実行順序、生サンプル、P50/P75/P95、および失敗カウントを含む `metadata` と `checkpoint4Interleaved20Rounds` を書き込む。失敗したウォームアップは実行を停止する。計測された失敗は JSON に記録され、非ゼロの終了コードを引き起こす。添付ファイルは元の実験からチェックポイント 1～3 の個別チェックとサイズ計測を保持している。それらのチェックは 500 サンプルの外側にある。

---

## チェックポイント 2 — `dist/cli.js` のコンパイルとクリーンインストールの互換性

### ビルドフラグ、タイミング、サイズ

| ビルドバリアント              | コマンド / フラグ                                                                           | ビルド時間 | モジュール数 | 出力サイズ | 結果                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ---------: | ------: | ----------: | ------------------------------------------------------------------ |
| Bun AOT（プレーン）           | `bun compile dist/cli.js --outfile qwen-aot`                                                |     52.6 秒 |   1,248 |    320.9 MB | 終了 0（269 警告）                                                  |
| Bun AOT（`--trim`）           | `bun compile --trim dist/cli.js --outfile qwen-aot-trim`                                    |     60.8 秒 |   1,248 |    320.7 MB | 終了 0（0.2 MB しか削減できない）                                    |
| Bun JIT 実行ファイル          | `bun compile --no-aot --external @qwen-code/audio-capture dist/cli.js`                      |      1.5 秒 |   1,193 |    294.3 MB | 終了 0                                                             |
| Bun バイトコード（デフォルト CJS） | `bun build --compile --bytecode dist/cli.js`                                             |      0.6 秒 |       — |           — | **終了 1:** トップレベル `await` が CJS で未対応（6 チャンクサイト） |
| Bun バイトコード（ESM）       | `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture dist/cli.js` |     18.9 秒 |   1,193 |    391.8 MB | 終了 0                                                             |

注目すべき Bun AOT ビルド警告（合計 269 件）: `TS100058` 動的正規表現（189）、`TS100150` オプションの未解決インポート（`@qwen-code/audio-capture` など、24）、`TS100064` 動的 `import()`（20）、`TS100096` 動的 `createRequire`（8）、`TS100080` テレメトリ/tsx 内の `Module.prototype.require` / `_resolveFilename` フック（8）、`TS100082` 分析不可能な `new Worker(...)` パス（7）。

### クリーンインストール互換性マトリクス（チェックアウト外の未修正 `d3691a9c`）

| 対象                                                                           | Node `v24.22.3`           | Bun canary JIT            | Bun AOT（スタンドアロン）                                                    | Bun AOT（+ 兄弟アセット）                                                  | 観測された正確な失敗 / 根本原因                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--version` / `--help`                                                          | PASS                      | PASS                      | PASS                                                                     | PASS                                                                     | 終了 0（`0.30.6`）                                                                                                                                                                                                                                                                   |
| `qwen -p "say hi"`                                                              | PASS                      | PASS                      | PASS（stderr 警告あり）                                                  | PASS（stderr 警告あり）                                                  | 出力 `OK`、終了 0、スタブがリクエストを受信。stderr で `Ripgrep not available` を警告                                                                                                                                                                                              |
| インタラクティブ（`ink` ＆ `opentui`）                                          | PASS                      | PASS                      | **FAIL**（終了 1）                                                       | **FAIL**（終了 1）                                                       | `packages/cli/src/startup/icu-check.ts`: Bun 下で `process.config.variables.icu_small` が `undefined` のため、`process.execPath -e ...` を spawn する。コンパイル済みバイナリ下では `process.execPath` が `qwen-aot` であり、`-e` を拒否して「full ICU データ不足」の誤ったエラーで中止する。 |
| PTY（`run_shell_command`）                                                      | PASS（`IS_TTY`）          | PASS（`IS_TTY`）          | PASS（`IS_TTY`）                                                         | PASS（`IS_TTY`）                                                         | シェルコマンドが実際の PTY 下で実行される（`test -t 1` が `IS_TTY` を出力、終了 0）                                                                                                                                                                                                 |
| 同梱 `rg`（`grep_search`）                                                      | PASS（`rgExecCount: 2`）  | PASS（`rgExecCount: 3`）  | **FAIL**（`rgExecCount: 0`、JS フォールバック）                            | **FAIL**（`rgExecCount: 0`、JS フォールバック）                            | `packages/core/src/utils/bundlePaths.ts`: `resolveBundleDir(import.meta.url)` が `/$bunfs/root` に解決し、`path.dirname(process.execPath)` を決してチェックしない                                                                                                                                              |
| Rust `qwen-session-scan`（`qwen serve` + `strace` 経由の 40 セッション JSONL フィクスチャ） | PASS（`execve: 1`、40/40） | PASS（`execve: 1`、40/40） | **FAIL**（`execve: 0`、サイレント JS フォールバック、`native_scanner_unavailable`） | **FAIL**（`execve: 0`、サイレント JS フォールバック、`native_scanner_unavailable`） | 同じ `resolveBundleDir` の根本原因。`QWEN_SESSION_SCAN_BIN` を明示的に設定すると成功する（`execve: 1`、`issues: []`、40/40 が Node と同一）。パス解決が修正されれば Rust バイナリが Bun AOT 下で動作することを証明している。                                                     |
| CLI 再起動（`stream-json` + `.env`）                                            | PASS（`input_tokens: 1`） | PASS（`input_tokens: 1`） | **FAIL**（`/$bunfs/root/cli.js` が引数として注入され、`input_tokens: 2`）   | **FAIL**                                                                 | `packages/cli/src/utils/relaunch.ts` が `process.argv[1]`（`/$bunfs/root/cli.js`）付きで `process.execPath` を spawn し、仮想スクリプトパスを位置指定のプロンプト引数に変換している。                                                                                                    |
| JS ワーカー（`dist/chunks/` レイアウト）                                        | PASS                      | PASS                      | **FAIL**（`TS100082`）                                                   | **FAIL**（`TS100082`）                                                   | `glob.ts` / `fzfWorkerHandle.ts` に一致する最小リプロデューサーが、`chunks/` ファイルから `resolveBundleDir(import.meta.url)` 経由で解決した際に `Error: Cannot find module '/$bunfs/root/glob-search-worker.js'`（終了 1）で失敗する。                                                       |

---

## チェックポイント 3 — デーモンと ACP の動作

`scripts/benchmarks/acp-first-session/fixture.mjs` を再利用（14 拡張機能、90 スキル、3,737 リソースファイル、5 プロンプトフック）。

### 1. `qwen serve --http-bridge` デーモン + `POST /session`

| ランタイム              | デーモン spawn → listen | `POST /session`                                         | プリヒート状態 | 孤立ワーカー | 観測された子 `execve`                                                    |
| -------------------- | --------------------: | ------------------------------------------------------- | -------------- | -------------: | -------------------------------------------------------------------------- |
| Node `v24.22.3`      |                308 ms | HTTP 200                                                | `succeeded`    |              0 | `node --max-old-space-size=7726 --expose-gc dist/cli.js --acp`             |
| Bun canary JIT       |                378 ms | HTTP 200                                                | `succeeded`    |              0 | `bun --max-old-space-size=7726 --expose-gc dist/cli.js --acp`              |
| Bun AOT（未修正）     |    **37 ms（-88.0%）** | **HTTP 500**（`agent channel closed during initialize`） | `failed`       |              0 | `qwen-aot --max-old-space-size=7726 --expose-gc /$bunfs/root/cli.js --acp` |

**ブロッカー:** `packages/acp-bridge/src/spawnChannel.ts`（および `acp-standby-controller.ts`）は `[...launch.nodeArgs, launch.cliEntry, ...launch.cliArgs]` で `process.execPath` を spawn する。コンパイル済み AOT バイナリ下では、V8/Bun フラグと `/$bunfs/root/cli.js` を `qwen-aot` に渡すと、ACP `initialize` 前に子プロセスの起動が失敗する。

### 2. 直接コールド ACP ワーカーライフサイクル（`--acp --experimental-acp`）

`spawnChannel.ts` の argv バグを回避し、`acp-first-session` フィクスチャ上で各ランタイム/実行ファイルを `--acp --experimental-acp` と `QWEN_CODE_NO_RELAUNCH=true` で直接 spawn:

- **全 5 arm がライフサイクルチェックの 100% に合格:** `initialize`、`session/new`、飛行中の `session/cancel`（`stopReason: "cancelled"`）、`session/load`（`ok: true`）、およびグレースフル stdin-EOF シャットダウン（`code: 0`、**孤立 PID 0**）。
- **スタンバイヒットは別途レポート（Node デーモン、同一フィクスチャで 3 ラウンド）:**
  - コールド `POST /session`（`QWEN_SERVE_PREHEAT_BRIDGE=0`）: `2,466 / 2,514 / 2,552 ms`（中央値 **2,514 ms**）
  - ウォームスタンバイヒット（`preheat.status === "succeeded"`）: `160 / 178 / 198 ms`（中央値 **178 ms**）
  - 直接**コールド** Bun AOT ACP ワーカー（スタンバイヒット 0、20 ラウンド P50）: `initialize` **130.0 ms**、`spawn → session/new` **172.5 ms**。アイドルスタンバイプロセスをメモリに保持せずに上記のウォーム Node スタンバイヒットに数値的に近い。境界は異なる: `172.5 ms` は直接ワーカー spawn のみをカバーし、`178 ms` は HTTP とスタンバイディスパッチを含むデーモンの `POST /session` レイテンシであり、AOT arm は HTTP 500 を返すためデーモン経由では計測すらできない（セクション 1）。これは同等なエンドツーエンドパフォーマンスではなく、数値比較として読むこと。

---

## チェックポイント 4 — 20 ラウンド交互ベンチマーク結果

各シナリオは全 5 arm（`node`、`bun-1.4.5-jit`、`bun-canary-jit`、`bun-canary-bytecode`、`bun-canary-aot`）で **20 ラウンド交互** に実行され、ホストドリフトを相殺するために各ラウンドで arm の順序を 1 つ左にローテーションした。**全 arm・全シナリオで失敗カウントは 0/20（500/500 ランが成功）。**

### インタラクティブスタートアップ（`ink`、arm ごとにウォームキャッシュ、ウォームアップ 2 + 20 ラウンド）

| Arm                                       |    `ttiMs` P50 / P95 | `firstContentMs` P50 / P95 |    `rssMb` P50 / P95 | `screenChanged` | 失敗 |
| ----------------------------------------- | -------------------: | -------------------------: | -------------------: | --------------: | ---: |
| Node `v24.22.3`（`cli-entry.js`）         | 1,555.6 / 2,798.4 ms |         903.7 / 1,526.4 ms |     363.5 / 374.9 MB |            0/20 |    0 |
| Bun `1.4.5` JIT（`cli-entry.js`）         | 1,262.1 / 2,469.5 ms |         861.2 / 1,530.1 ms |     354.8 / 379.7 MB |            0/20 |    0 |
| Bun `1.5.0-canary.1` JIT（`cli-entry.js`）| 1,196.8 / 2,491.6 ms |         809.5 / 1,467.2 ms |     333.9 / 346.3 MB |            0/20 |    0 |
| Bun `1.5.0-canary.1` バイトコード\*       |   664.8 / 1,556.2 ms |           214.7 / 437.7 ms |     286.3 / 307.1 MB |            4/20 |    0 |
| **Bun `1.5.0-canary.1` AOT\***            | **283.1 / 536.0 ms** |        **99.7 / 169.4 ms** | **168.3 / 170.9 MB** |        **5/20** |  **0** |

- **P95 の調査:** ラウンド 10～11 は全 5 arm 間で最大の共有ホスト負荷バーストだった（Node は約 1,550 ms から 2,826 ms にスパイク。AOT は約 280 ms から 532～611 ms にスパイク）。ラウンド 7 は同じ形状のより mild なバーストだった — 全 arm がそれぞれの中央値に対して揃って上昇した（Node +13%、Bun 1.4.5 +49%、Bun canary JIT +27%、バイトコード +42%、AOT 376 ms = +33%）— ため、AOT 固有のテールではなくホストの競合と読める。P95 でも、Bun AOT は **Node より 80.8% 高速**、**Bun canary JIT より 78.5% 高速** を維持した。他の 17 ラウンドでは、Bun AOT は 274～305 ms の範囲に収まった。ここでの競合は arm 全体の同期したラウンドごとの上昇から推測される。データセットにはホスト負荷モニターは記録されていない。
- **`screenChanged` の注意:** ハーネスはプロンプトがタイプ可能になった後のテキスト置換を、バイトコード 4/20 ラン、AOT 5/20 ラン、Node 0/20 ランで検出した。このフラグだけでは変更の原因やユーザー入力への影響の有無は判別できない。

### ヘッドレス `qwen -p "say hi"`（各 20 ラウンド、ウォームおよびコールドキャッシュ）

| Arm                           | ウォーム `firstRequestMs` P50 / P95 | ウォーム `totalMs` P50 / P95 | ウォーム `peakRssMb` P50 / P95 | コールド `firstRequestMs` P50 / P95 | コールド `peakRssMb` P50 / P95 |
| ----------------------------- | ------------------------------: | -----------------------: | -------------------------: | ------------------------------: | -------------------------: |
| Node `v24.22.3`               |                616.6 / 808.6 ms |     1,357.3 / 1,757.4 ms |           257.8 / 278.7 MB |                925.7 / 992.4 ms |           258.4 / 280.1 MB |
| Bun `1.4.5` JIT               |                568.9 / 955.7 ms |     1,144.9 / 1,679.0 ms |           460.4 / 510.7 MB |            1,229.7 / 1,297.6 ms |           458.6 / 510.5 MB |
| Bun `1.5.0-canary.1` JIT      |                526.9 / 707.5 ms |     1,082.4 / 1,448.9 ms |           374.4 / 493.7 MB |            1,101.3 / 1,175.7 ms |           409.7 / 485.7 MB |
| Bun `1.5.0-canary.1` バイトコード |                188.9 / 257.9 ms |         616.0 / 970.4 ms |           363.4 / 439.7 MB |                186.2 / 195.7 ms |           358.9 / 442.3 MB |
| **Bun `1.5.0-canary.1` AOT**  |             **74.5 / 127.6 ms** |     **354.6 / 574.7 ms** |       **212.8 / 253.2 MB** |              **75.9 / 86.1 ms** |       **206.7 / 252.1 MB** |

`scripts/cli-entry.js` 経由で起動された Bun JIT は子プロセス `bun --expose-gc dist/cli.js`（Bun プロセス 2 つ）を spawn するため、プロセスツリーの `peakRssMb`（～374～460 MB）が Node の単一プロセス `cli-entry.js` パス（258 MB）や Bun AOT の単一実行ファイル（207～213 MB）と比較して高くなることに注意。

### コールド ACP ワーカー起動（実行ごとにフレッシュキャッシュ、スタンバイヒット 0、各 20 ラウンド）

| Arm                                             | 空 `initialize` P50 / P95 | 空 `initRssMb` P50 | フィクスチャ `initialize` P50 / P95 | フィクスチャ `session/new` P50 | フィクスチャ合計 P50 / P95 | フィクスチャ `initRssMb` P50 / P95 |
| ----------------------------------------------- | ---------------------------: | --------------------: | -----------------------------: | ------------------------: | ----------------------: | ----------------------------: |
| Node `v24.22.3`（`--expose-gc cli.js`）         |         1,185.6 / 1,231.4 ms |              227.1 MB |           1,239.7 / 1,258.8 ms |                   92.3 ms |    1,333.8 / 1,379.4 ms |              239.2 / 260.1 MB |
| Bun `1.4.5` JIT（`--expose-gc cli.js`）         |         1,643.8 / 1,732.9 ms |              211.9 MB |           1,672.4 / 1,748.0 ms |                  103.1 ms |    1,777.7 / 1,851.8 ms |              224.2 / 225.2 MB |
| Bun `1.5.0-canary.1` JIT（`--expose-gc cli.js`）|         1,500.6 / 1,590.8 ms |              201.1 MB |           1,518.0 / 1,585.1 ms |                  102.5 ms |    1,622.6 / 1,693.9 ms |              211.2 / 215.8 MB |
| Bun `1.5.0-canary.1` バイトコード              |             268.3 / 288.9 ms |              177.9 MB |               314.6 / 324.7 ms |                   79.4 ms |        397.5 / 411.0 ms |              197.1 / 198.1 MB |
| **Bun `1.5.0-canary.1` AOT**                    |         **121.9 / 137.0 ms** |          **112.7 MB** |           **130.0 / 137.9 ms** |               **39.6 ms** |    **172.5 / 181.1 ms** |          **118.0 / 118.4 MB** |

`Fixture total` は `totalToSessionNewMs` である。ここでの記録では spawn → `session/new` レスポンスをカバーしているため、2 つのリクエスト間で取得される `/proc` ウォークと RSS 読み取りも含まれる — これは `initialize` と `session/new` の各列が個別に除外している区間である。公開された P50 を減算すると、その区間は 1.8 ms（Node）、2.2 ms（Bun 1.4.5 JIT）、2.1 ms（Bun canary JIT）、3.5 ms（バイトコード）、2.9 ms（AOT）と境界付けられ、各合計値の 0.1%～1.7% に相当する。中央値の差分であるため、サンプルごとの中央値をレポートするのではなく、その大きさを境界付けている。ハーネスは現在 `initializeMs + sessionNewMs` をレポートするため、再実行の合計値はそれだけ低くなる。

### バイトコード vs AOT の帰属

`bun-canary-jit` → `bun-canary-bytecode` → `bun-canary-aot` を比較すると、AOT マシンコードの前にすでにどれだけの総利益が得られるかが分かるが、ソース解析を**単離**するものではない。コンパイル arm に付随する 3 つの観測されたビルドレベルの違いがある:

1. **プロセス形状。** JIT arm は `scripts/cli-entry.js` を起動し、これが 2 番目のプロセス（`bun --expose-gc dist/cli.js`）を spawn する。`qwen-bytecode` と `qwen-aot` は単一のスタンドアロン実行ファイルであるため、差分の一部は 1 つ少ない spawn とその RSS である。
2. **ビルド設定。** コンパイル arm は異なるコマンドから生成される — `bun build --compile --bytecode --format=esm --external @qwen-code/audio-capture`（1,193 モジュール）対 `bun compile`（1,248 モジュール）— どちら も JIT arm が解釈するプレーンな `dist/` ツリーを実行しないため、バンドルの違いが差分に混在している。
3. **インタラクティブ ICU バイパス。** インタラクティブなバイトコードおよび AOT arm は実験専用の `icuSmallNeedsProbe` バイパス付きで実行される（チェックポイント 2）。JIT arm はそうではない。

合計 Bun JIT → AOT レイテンシ削減の計測された P50 比率:

| シナリオ                                 | JIT → バイトコード → AOT   | バイトコード比率 | 残りの AOT 比率 |
| ---------------------------------------- | -------------------------- | -------------: | --------------: |
| インタラクティブ TTI（ウォーム）         | 1,196.8 → 664.8 → 283.1 ms |          58.2% |           57.4% |
| `-p` 初回リクエスト（ウォーム）          | 526.9 → 188.9 → 74.5 ms    |          74.7% |           60.6% |
| `-p` 初回リクエスト（コールド）          | 1,101.3 → 186.2 → 75.9 ms  |          89.3% |           59.2% |
| コールド ACP `initialize`（空）          | 1,500.6 → 268.3 → 121.9 ms |          89.4% |           54.6% |
| コールド ACP `initialize`（フィクスチャ）| 1,518.0 → 314.6 → 130.0 ms |          86.7% |           58.7% |
| コールド ACP spawn → `session/new`（フィクスチャ） | 1,622.6 → 397.5 → 172.5 ms |          84.5% |           56.6% |

上記の 3 つの違いを踏まえ、バイトコード比率（**58.2%～89.4%**）はソース解析のスキップ単独で説明できるものの上限として読むべきであり、解析のみの計測としてではない。AOT はその後、各シナリオで残りの時間のさらに **55%～61%** を削減する。

- **メモリ:** バイトコードは Bun JIT に対する準備 RSS（インタラクティブ `rssMb`、ACP `initRssMb`）を 7%～14% しか削減せず（バイナリサイズは実際 391.8 MB に増加する）一方、AOT は JIT コンパイラ、バイトコードキャッシュ、およびランタイムプロファイリング構造を排除することで、準備 RSS を **Bun JIT 対比 44%～50%**（および **Node 対比 50%～54%**）削減する。

---

## チェックポイント 5 — 決定とフォローアップ計画

**決定: 5 つの互換性ブロッカーを解決し、オプトインの AOT プレビューを提供する前に安定版 Bun でスタンドアロン CLI を検証する。**

具体的なフォローアップ順序（npm インストールとデフォルトの Node.js は変更しない）:

1. **スタンドアロン実行ファイルのランタイム修正（プレビュー前に必須）:**
   - `packages/cli/src/startup/icu-check.ts` をガードし、Bun（full ICU を埋め込む）が Node の `small-icu` サブプロセスプローブをスキップするようにする。
   - `packages/core/src/utils/bundlePaths.ts` を更新し、コンパイル済み Bun スタンドアロン実行ファイル（`Bun.isStandaloneExecutable`）が兄弟アセット参照（`vendor/`、`bundled/`、`locales/`、`opentui-assets/`、`web-shell/`）を `path.dirname(process.execPath)` にアンカーするようにする。
   - `packages/acp-bridge/src/spawnChannel.ts`、`packages/cli/src/serve/acp-standby-controller.ts`、および `packages/cli/src/utils/relaunch.ts` に、`process.execPath` がコンパイル済みスタンドアロン実行ファイルの場合に Node/Bun exec フラグと `argv[1]`（`/$bunfs/...`）を省略するように教える。
   - JS ワーカースクリプト（`glob-search-worker.js`、`fzfWorker.js`、`mod-worker.js`）をコンパイル済みビルド向けに明示的に解決する（静的エントリポイントまたは `--aot-allow-code-from-disk` 付きのディスクワーカー）。
2. **アップストリームの固定とプラットフォーム拡張（残りのチェックポイント 5 の作業）:**
   - 安定版 Bun を固定し、`bun compile` で互換性とパフォーマンスのチェックを再実行する。canary バイナリをリリースパイプラインから除外する。
   - **macOS arm64** で 20 ラウンドのペア評価を繰り返し、クリーンインストール / アップグレード / ロールバックを検証し、プロファイル誘導レイアウト（`--aot-record-order` / `--aot-order`）をプレーン AOT と個別にベンチマークする。
   - **インストールサイズの +139 MB（+48.4%）** のトレードオフ（426.0 MB vs 287.0 MB）がオプトインのスタンドアロンアーティファクトとして許容されるかどうかを評価する。