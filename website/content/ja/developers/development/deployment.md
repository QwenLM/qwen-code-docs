# Qwen Code の実行とデプロイメント

このドキュメントでは、Qwen Code の実行方法と、Qwen Code が使用するデプロイメントアーキテクチャについて説明します。

## Qwen Code の実行

Qwen Code を実行する方法はいくつかあります。選択する方法は、使用方法によって異なります。

---

### 1. 標準インストール（一般的なユーザー向け）

これはエンドユーザーが Qwen Code をインストールするための推奨方法です。NPM レジストリから Qwen Code パッケージをダウンロードします。

- **グローバルインストール:**

  ```bash
  npm install -g @qwen-code/qwen-code
  ```

  その後、任意の場所から CLI を実行します:

  ```bash
  qwen
  ```

- **NPX 実行:**

  ```bash
  # グローバルインストールせずに NPM から最新バージョンを実行
  npx @qwen-code/qwen-code
  ```

---

### 2. サンドボックスでの実行 (Docker/Podman)

セキュリティと分離のため、Qwen Code はコンテナ内で実行できます。これは CLI が副作用を及ぼす可能性のあるツールを実行するデフォルトの方法です。

- **レジストリから直接実行:**
  公開されているサンドボックスイメージを直接実行できます。これは Docker しかなく、CLI を実行したい環境で便利です。
  ```bash
  # 公開されているサンドボックスイメージを実行
  docker run --rm -it ghcr.io/qwenlm/qwen-code:0.0.11
  ```
- **`--sandbox` フラグの使用:**
  Qwen Code をローカルにインストールしている場合（上記の標準インストールを使用）、サンドボックスコンテナ内で実行するように指示できます。
  ```bash
  qwen --sandbox -y -p "your prompt here"
  ```

---

### 3. ソースから実行 (Qwen Code コントリビューター向け)

プロジェクトのコントリビューターは、ソースコードから直接 CLI を実行したい場合があるでしょう。

- **開発モード:**
  この方法はホットリロードを提供し、活発な開発に役立ちます。
  ```bash
  # リポジトリのルートから
  npm run start
  ```
- **プロダクションライクモード（リンクされたパッケージ）:**
  この方法は、ローカルパッケージをリンクすることでグローバルインストールをシミュレートします。プロダクションワークフローでローカルビルドをテストするのに便利です。

  ```bash
  # ローカルの cli パッケージをグローバル node_modules にリンク
  npm link packages/cli

  # これで `qwen` コマンドを使用してローカルバージョンを実行可能
  qwen
  ```

---

### 4. GitHub から最新の Qwen Code コミットを実行

GitHub リポジトリから直接、最新のコミットバージョンの Qwen Code を実行できます。これはまだ開発中の機能をテストするのに便利です。

```bash
# GitHub のメインブランチから直接 CLI を実行
npx https://github.com/QwenLM/qwen-code
```

## デプロイメントアーキテクチャ

上記の実行方法は、以下のアーキテクチャコンポーネントとプロセスによって実現されています。

**NPM パッケージ**

Qwen Code プロジェクトは、コアパッケージを NPM レジストリに公開するモノレポです。

- `@qwen-code/qwen-code-core`: バックエンド。ロジックとツール実行を処理します。
- `@qwen-code/qwen-code`: ユーザー向けフロントエンド。

これらのパッケージは、標準インストール時およびソースから Qwen Code を実行する際に使用されます。

**ビルドおよびパッケージングプロセス**

配布チャネルに応じて、2 つの異なるビルドプロセスが使用されます。

- **NPM 公開:** NPM レジストリに公開する場合、`@qwen-code/qwen-code-core` と `@qwen-code/qwen-code` の TypeScript ソースコードが TypeScript コンパイラ (`tsc`) を使用して標準の JavaScript にトランスパイルされます。生成された `dist/` ディレクトリが NPM パッケージとして公開されます。これは TypeScript ライブラリの標準的なアプローチです。

- **GitHub `npx` 実行:** GitHub から最新バージョンの Qwen Code を直接実行する場合、`package.json` の `prepare` スクリプトによって異なるプロセスがトリガーされます。このスクリプトは `esbuild` を使用して、アプリケーション全体とその依存関係を単一の自己完結型 JavaScript ファイルにバンドルします。このバンドルはユーザーのマシン上でオンザフライで作成され、リポジトリにはチェックインされません。

**Docker サンドボックスイメージ**

Docker ベースの実行方法は、`qwen-code-sandbox` コンテナイメージによってサポートされています。このイメージはコンテナレジストリに公開されており、事前にインストールされたグローバル版の Qwen Code が含まれています。

## リリースプロセス

リリースプロセスは GitHub Actions によって自動化されています。リリースワークフローは以下のアクションを実行します。

1.  `tsc` を使用して NPM パッケージをビルドします。
2.  NPM パッケージをアーティファクトレジストリに公開します。
3.  バンドルされたアセットを含む GitHub リリースを作成します。

**OpenTUI プレビューフレーバー**

スタンドアロンアーカイブは、デフォルトでクラシック Node.js フレーバーで提供されます。リポジトリ変数 `OPENTUI_PREVIEW_RELEASE_ENABLED` を `true` に設定すると、bun/OpenTUI プレビューフレーバーもビルドされます。このフレーバーのアーカイブには `-opentui-preview` サフィックスが付き、ランチャーは `QWEN_TUI_RENDERER` のデフォルトを `opentui` に設定します。この変数を未設定のままにすると、そのフレーバーは無効になります。

この変数は、新しいリリースで何をビルドするかだけを決定します。リリースを Aliyun OSS にミラーリングするワークフローはこれを読み取りません。そのワークフローは任意のタグに対して再ディスパッチでき、フレーバーが存在する前にカットされたタグには検証するプレビューアーカイブがないため、そのリリースが実際に出荷したアーカイブからフレーバーを導出します。

**Bun AOT プレビューフレーバー（オプトイン）**

Bun AOT プレビューは別のオプトイン評価チャネル（`qwen-code-<target>-bun-aot-preview.tar.gz`）です。メンテナーは手動の `.github/workflows/bun-aot-preview-release.yml` ワークフローを通じて Linux x64 アーカイブをステージングします（デフォルトは `dry_run: true` で、それ以外の場合は隔離された `bun-aot-preview-v<version>` GitHub **ドラフト**プレリリースを `--latest=false` で作成します。該当アーカイブの #21268 検証チェックにパスした後にのみドラフトを公開に昇格させます）。これにより、このフレーバーがデフォルトの npm パッケージ、クラシック Node.js スタンドアロンアーカイブ、OpenTUI プレビュービルド、または Aliyun OSS ミラーリングをトリガーしたり置き換えたりすることはありません。`scripts/installation/install-bun-aot-preview.sh` を使用してサイドバイサイドでインストールします（デフォルトは `~/.qwen-aot-preview` で、`PATH` やシェルプロファイルは編集しません）。

- **サポートされるプラットフォームと制限事項**: Linux x64（glibc が必要。musl/非 glibc は拒否）が主要なプレビューターゲットです。macOS arm64 は署名と公証の検証が完了するまでローカル検証用です。Windows は Bun PTY サポートが有効になるまで Node.js のままです。強制される ACP V8 ヒープ制限により Node.js CLI が必要です。

**更新とロールバック**

AOT インストールは自動 npm 更新検出をスキップします。プレビューの更新とロールバックには同じツールを使用します。2 つのツールは別々のバックアップを保存するため、ツールを切り替えると古いビルドが復元されるか、バックアップが見つからない場合があります。同じディレクトリでは 1 度に 1 つの操作のみ実行してください。

- **インストーラー** — `scripts/installation/install-bun-aot-preview.sh --tag <tag> --dir <dir>`（例: `--tag bun-aot-preview-v0.30.8`）または `--archive <file> --sha256 <digest> --dir <dir>` を再度実行してアップグレードします。`<dir>/qwen-code.previous` を復元するには、`scripts/installation/install-bun-aot-preview.sh --rollback --dir <dir>` を実行します。
- **CLI** — 一致するプレビューリリースが利用可能な場合、`<dir>/qwen-code/bin/qwen update --target-version <version>` を実行します。`<dir>/qwen-code.old` を復元するには、`<dir>/qwen-code/bin/qwen` を対話的に起動し、`/doctor rollback` を実行します。

オプトアウトするには、既存の `qwen` コマンドに戻ります。プレビューを削除する場合は、そのインストールとバックアップのみを削除します。`<dir>` 全体を削除するのは、プレビュー専用に使用していた場合のみです。