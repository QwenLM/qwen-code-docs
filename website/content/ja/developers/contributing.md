# コントリビューション方法

このプロジェクトへのパッチやコントリビューションを歓迎します。

## コントリビューションプロセス

### コードレビュー

プロジェクトメンバーによる提出を含むすべての投稿はレビューが必要です。そのために [GitHub pull requests](https://docs.github.com/articles/about-pull-requests) を使用しています。

### プルリクエストのガイドライン

迅速なレビューとマージのために、以下のガイドラインに従ってください。これらの基準を満たさない PR はクローズされる場合があります。

#### 1. 既存の Issue にリンクする

すべての PR は、トラッカーの既存の Issue にリンクされている必要があります。これにより、コードを書く前にすべての変更が議論され、プロジェクトの目標に沿っていることが保証されます。

- **バグ修正の場合:** PR はバグレポートの Issue にリンクする必要があります。
- **機能追加の場合:** PR は、メンテナーに承認された機能リクエストまたは提案の Issue にリンクする必要があります。

変更に対する Issue が存在しない場合は、まず **Issue を作成**し、コーディングを始める前にフィードバックを待ってください。

#### 2. 小さく焦点を絞る

単一の Issue に対処する、または単一の自己完結型の機能を追加する、小さくアトミックな PR を推奨します。

- **良い例:** 1 つの特定のバグを修正する、または 1 つの特定の機能を追加する PR を作成する。
- **悪い例:** 複数の無関係な変更（例：バグ修正、新機能、リファクタリング）を 1 つの PR にまとめる。

目安として、変更行数が約 1,200 行を超えたら PR の分割を検討してください。約 2,000 行を超える PR は、独立してレビューおよびマージできる一連の小さな論理的な PR に分割するか、PR の説明でなぜその変更をまとめて取り込む必要があるのかを説明してください。

#### 3. 作業途中の PR には Draft PR を使用する

作業中の早期フィードバックを得たい場合は、GitHub の **Draft Pull Request** 機能を使用してください。これにより、メンテナーに対して PR が正式なレビューの準備ができていないが、議論や初期フィードバックのために公開されていることを示します。

#### 4. すべてのチェックが合格していることを確認する

PR を提出する前に、`npm run preflight` を実行してすべての自動チェックが合格していることを確認してください。このコマンドは、すべてのテスト、リンター、その他のスタイルチェックを実行します。

#### 5. ドキュメントを更新する

PR がユーザーフェーシングな変更（新しいコマンド、変更されたフラグ、動作の変更など）を導入する場合は、`/docs` ディレクトリ内の関連ドキュメントも更新する必要があります。

新規または更新された設計ドキュメントには、同じディレクトリおよび PR 内に完全な英語版（`<name>.md`）と簡体字中国語版（`<name>.zh-CN.md`）を含める必要があります。構造、決定事項、制約、受け入れ基準を一致させ、相互の言語リンクを追加してください。設計ドキュメントの要件については、[英語](https://github.com/QwenLM/qwen-code/blob/main/docs/design/README.md) または [简体中文](https://github.com/QwenLM/qwen-code/blob/main/docs/design/README.zh-CN.md) を参照してください。

#### 6. 明確なコミットメッセージと適切な PR 説明を書く

PR には、明確で説明的なタイトルと、変更内容の詳細な説明が必要です。コミットメッセージは [Conventional Commits](https://www.conventionalcommits.org/) 標準に従ってください。

- **良い PR タイトル:** `feat(cli): Add --json flag to 'config get' command`
- **悪い PR タイトル:** `Made some changes`

PR の説明では、変更の「理由」を説明し、関連する Issue にリンクしてください（例：`Fixes #123`）。

#### 7. レビューを依頼する前にマージゲートを満たす

PR がマージされるには、自動レビューに未解決の **Critical** 発見がないこと、深度検証が **`merge-ready`** を報告していること、そして CI がグリーンでメンテナーの承認があることが必要です。どちらの結果も、プロジェクトに付属するスキルから得られます。`/review` は CLI にバンドルされており、`/verify-pr` は `.qwen/skills/verify-pr/` にあります。

深度検証は実行可能な変更にのみ適用されます。PR が `n/a` として扱われ、検証ラウンドが不要になるのは、変更されたすべてのファイル（リネームの以前のパスを含む）がいずれも小文字の拡張子 `.md`、`.txt`、`.png`、`.jpg`、`.jpeg`、`.gif`、`.svg` のいずれかで終わり、かつ変更されたパスのいずれも `.qwen/`、`.github/workflows/`、または `scripts/` ディレクトリをどの深さにも含まない場合のみです。自動ラウンドはこのような PR にはコメントを投稿しません。` @qwen-code /verify` コメントは投稿します。

**このリポジトリへの書き込みアクセスがある場合**、CI が両方を自動的に生成します。レビューボットは PR で自動的に実行され、ブランチがこのリポジトリにあり draft でない PR への push ごとに深度検証ラウンドが実行されます。ローカルで実行する必要はありません。

**書き込みアクセスのないフォークからコントリビューションしている場合**（または共有/組織フォークから）、検証レーンは書き込みアクセスを持つ人のみが発行できるため、各ラウンドはメンテナー待ちになります。レビューを依頼する前に自分で両方のスキルを実行するのが、マージへの最短経路です。ボットの往復を待つ代わりに、自分のループで発見を修正できます。

クローンで CLI をインストール、ビルド、起動します:

```bash
corepack pnpm install --frozen-lockfile
npm run build
npm start
```

次に、セッションでスキルを呼び出します:

```text
/review <pr-number>
/verify-pr <pr-number> --repo QwenLM/qwen-code
```

- `/review` は Critical と Suggestion の発見を報告します。すべての Critical を修正し、なくなるまで再実行してください。
- `/verify-pr` は `tmp/pr<n>-verify-<ts>/report.md` と判定（`merge-ready`、`findings`、`blocked`、`inconclusive`）を書き出します。`merge-ready` を目指してください。
- `QwenLM/qwen-code` を指す `upstream` remote を保持し、`/verify-pr` に `--repo` を渡してください。フォーク構成では `origin` はあなたのフォークであり、同じ PR 番号は別の PR になります。

`/verify-pr` には認証不要のコンテナと 2 つの別々のチェックアウトが必要です。スクリプトを提供する信頼されたチェックアウトと、実行用の PR head のクリーンなクローンです。[ローカルコンテナのレシピ](https://github.com/QwenLM/qwen-code/blob/main/.qwen/skills/verify-pr/SKILL.md#local-container-recipe-docker--model-proxy)に従ってください。このセットアップがない場合は、メンテナーに検証の実行を依頼してください。

デフォルトでは、ローカルの `/verify-pr` 実行はレポートをディスクに保持します（`--publish` はメンテナー用のパスです）。判定とレポートのサマリーを PR の説明に貼り付けて、変更がすでに検証済みであることをレビューアーが確認できるようにしてください。`/review` は別です。`--comment` を渡すか `review.comment` 設定を有効にすると、PR にコメントを投稿します。

<details>
<summary>中文说明</summary>

**7. 提评审前先达到合并门禁**

PR 能合入的条件是：自动评审没有未解决的 **Critical** 发现，深度验证给出 **`merge-ready`**，再加上 CI 全绿和维护者批准。这两个结果都来自随项目一起发布的 skill：`/review` 内置在 CLI 里，`/verify-pr` 位于 `.qwen/skills/verify-pr/`。

深度验证只针对它能执行的改动。只有当每个改动文件（包括重命名文件的原路径）都以小写扩展名 `.md`、`.txt`、`.png`、`.jpg`、`.jpeg`、`.gif` 或 `.svg` 结尾，且没有改动路径在任意层级包含 `.qwen/`、`.github/workflows/` 或 `scripts/` 目录时，PR 才会被视为 `n/a`，不需要再跑一轮验证。自动轮次不会为这类 PR 发布评论；评论 ` @qwen-code /verify` 触发的轮次会。

**如果你对本仓库有 write 权限**，CI 会替你产出这两个结果——评审 bot 会自动评审你的 PR，只要分支在本仓库或你自己的个人 fork 中且 PR 不是 draft，每次 push 都会自动跑一轮深度验证。你不需要在本地跑。

**如果你没有 write 权限且从 fork 提交贡献**（或从共享/组织 fork 提交），验证 lane 只能由有 write 权限的人发起，因此每一轮都要等维护者。在请求评审之前自己先跑这两个 skill，是最快的合入路径：你在自己的循环里修掉发现，而不是等 bot 往返。

在你的 clone 里安装、构建并启动 CLI：

```bash
corepack pnpm install --frozen-lockfile
npm run build
npm start
```

然后在会话里调用：

```text
/review <pr-number>
/verify-pr <pr-number> --repo QwenLM/qwen-code
```

- `/review` 给出 Critical 与 Suggestion 发现。修掉每一条 Critical，重跑直到没有为止。
- `/verify-pr` 产出 `tmp/pr<n>-verify-<ts>/report.md` 和一个判定——`merge-ready`、`findings`、`blocked` 或 `inconclusive`。目标是 `merge-ready`。
- 保留指向 `QwenLM/qwen-code` 的 `upstream` remote，并给 `/verify-pr` 传 `--repo`：fork 布局下 `origin` 是你的 fork，同一个 PR 编号在那里是另一个 PR。

`/verify-pr` 需要一个无凭据容器和两个独立检出：一个可信检出提供脚本，另一个是 PR head 的干净 clone 供运行。按[本地容器配方](https://github.com/QwenLM/qwen-code/blob/main/.qwen/skills/verify-pr/SKILL.md#local-container-recipe-docker--model-proxy)操作。没有这套环境时，请维护者代为发起验证。

默认情况下，本地 `/verify-pr` 只把报告留在磁盘上（`--publish` 是维护者路径）。把判定和报告摘要贴进 PR 描述，让评审者看到改动已经被实际验证过。`/review` 则不同：传 `--comment` 或启用 `review.comment` 设置时，它会向 PR 发布评论。

</details>

## 開発環境のセットアップとワークフロー

このセクションでは、このプロジェクトの開発環境をビルド、変更、理解する方法を説明します。

### 開発環境のセットアップ

**前提条件:**

1. **Node.js**:
   - **開発:** Node.js `>=22` を使用してください。TUI が使用する Ink 7 は Node 22 を必要とし、`react@^19.2.0` が対応するピアです。[nvm](https://github.com/nvm-sh/nvm) などのツールを使用して Node.js のバージョンを管理できます。
   - **本番環境:** CLI を本番環境で実行する場合、Node.js `>=22` の任意のバージョンで問題ありません。
2. **Git**

### ビルドプロセス

リポジトリをクローンするには:

```bash
git clone https://github.com/QwenLM/qwen-code.git # または自分のフォークのURL
cd qwen-code
```

`package.json` に定義された依存関係とルートの依存関係をインストールするには:

```bash
corepack pnpm install --frozen-lockfile
```

プロジェクト全体（すべてのパッケージ）をビルドするには:

```bash
npm run build
```

このコマンドは通常、TypeScript を JavaScript にコンパイルし、アセットをバンドルし、パッケージを実行用に準備します。ビルド中に何が行われるかの詳細については、`scripts/build.js` および `package.json` のスクリプトを参照してください。

### サンドボックスの有効化

[サンドボックス化](#sandboxing) は強く推奨されており、少なくとも `~/.env` に `QWEN_SANDBOX=true` を設定し、サンドボックスプロバイダー（例：`macOS Seatbelt`、`docker`、`podman`）が利用可能である必要があります。詳細は [サンドボックス化](#sandboxing) を参照してください。

`qwen` CLI ユーティリティとサンドボックスコンテナの両方をビルドするには、ルートディレクトリから `build:all` を実行します:

```bash
npm run build:all
```

サンドボックスコンテナのビルドをスキップするには、代わりに `npm run build` を使用できます。

### 実行

ビルド後、ソースコードから Qwen Code アプリケーションを起動するには、ルートディレクトリから次のコマンドを実行します:

```bash
npm start
```

qwen-code フォルダ外でソースビルドを実行したい場合は、`npm link path/to/qwen-code/packages/cli` を使用して（[ドキュメント](https://docs.npmjs.com/cli/v9/commands/npm-link)参照）、`qwen` で実行できます。

### テストの実行

このプロジェクトには、単体テストと統合テストの 2 種類のテストがあります。

#### 単体テスト

プロジェクトの単体テストスイートを実行するには:

```bash
npm run test
```

これにより、`packages/core` および `packages/cli` ディレクトリにあるテストが実行されます。変更を提出する前にテストが合格していることを確認してください。より包括的なチェックには、`npm run preflight` を実行することをお勧めします。

#### 統合テスト

統合テストは、Qwen Code のエンドツーエンドの機能を検証するように設計されています。これらはデフォルトの `npm run test` コマンドの一部としては実行されません。

統合テストを実行するには、次のコマンドを使用します:

```bash
npm run test:e2e
```

統合テストフレームワークの詳細については、[統合テストのドキュメント](./development/integration-tests.md) を参照してください。

### リンターと事前チェック

コード品質とフォーマットの一貫性を確保するために、事前チェックを実行します:

```bash
npm run preflight
```

このコマンドは、ESLint、Prettier、すべてのテスト、およびプロジェクトの `package.json` で定義されたその他のチェックを実行します。

_ProTip_

クローン後、コミットを常にクリーンに保つために git precommit hook ファイルを作成してください。

```bash
echo "
# npm build を実行し、エラーをチェック
if ! npm run preflight; then
  echo "npm build に失敗しました。コミットを中断します。"
  exit 1
fi
" > .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
```

#### フォーマット

コードを個別にフォーマットするには、ルートディレクトリから次のコマンドを実行します:

```bash
npm run format
```

このコマンドは Prettier を使用して、プロジェクトのスタイルガイドに従ってコードをフォーマットします。

#### リンター

コードを個別にリンターにかけるには、ルートディレクトリから次のコマンドを実行します:

```bash
npm run lint
```

### コーディング規約

- 既存のコードベース全体で使用されているコーディングスタイル、パターン、規約に従ってください。
- **インポート:** インポートパスに特に注意してください。このプロジェクトでは ESLint を使用して、パッケージ間の相対インポートに関する制限を適用しています。

### プロジェクト構造

- `packages/`: プロジェクトの個々のサブパッケージが含まれます。
  - `cli/`: コマンドラインインターフェース。
  - `core/`: Qwen Code のコアバックエンドロジック。
- `docs/`: すべてのプロジェクトドキュメントが含まれます。
- `scripts/`: ビルド、テスト、開発タスクのためのユーティリティスクリプト。

より詳細なアーキテクチャについては、`docs/architecture.md` を参照してください。

## ドキュメント開発

このセクションでは、ドキュメントをローカルで開発およびプレビューする方法について説明します。

### 前提条件

1. Node.js（バージョン 22+）がインストールされていることを確認してください。
2. npm または yarn が利用可能であること。

### ドキュメントサイトのローカルセットアップ

ドキュメントを作成し、変更をローカルでプレビューするには:

1. `docs-site` ディレクトリに移動します:

   ```bash
   cd docs-site
   ```

2. 依存関係をインストールします:

   ```bash
   npm install
   ```

3. メインの `docs` ディレクトリからドキュメントコンテンツをリンクします:

   ```bash
   npm run link
   ```

   これにより、`../docs` から `docs-site` プロジェクトの `content` へのシンボリックリンクが作成され、Next.js サイトでドキュメントコンテンツを提供できるようになります。

4. 開発サーバーを起動します:

   ```bash
   npm run dev
   ```

5. ブラウザで [http://localhost:3000](http://localhost:3000) を開き、変更を加えるとライブ更新されるドキュメントサイトを確認します。

メインの `docs` ディレクトリ内のドキュメントファイルに加えられた変更は、ドキュメントサイトに即座に反映されます。

## デバッグ

### VS Code:

0. `F5` で VS Code で対話的にデバッグするために CLI を実行します。
1. ルートディレクトリからデバッグモードで CLI を起動します:
   ```bash
   npm run debug
   ```
   このコマンドは `packages/cli` ディレクトリ内で `node --inspect-brk dist/index.js` を実行し、デバッガーがアタッチされるまで実行を一時停止します。その後、Chrome ブラウザで `chrome://inspect` を開いてデバッガーに接続できます。
2. VS Code では、"Attach" 起動構成（`.vscode/launch.json` にあります）を使用します。

または、VS Code の "Launch Program" 構成を使用して、現在開いているファイルを直接起動することもできますが、一般的には 'F5' が推奨されます。

サンドボックスコンテナ内でブレークポイントにヒットするには、次を実行します:

```bash
DEBUG=1 qwen
```

**注:** プロジェクトの `.env` ファイルに `DEBUG=true` を設定しても、自動的に除外されるため `qwen` には影響しません。`qwen` 固有のデバッグ設定には `.qwen/.env` ファイルを使用してください。

### React DevTools

CLI の React ベースの UI をデバッグするには、React DevTools を使用できます。CLI のインターフェースに使用されるライブラリ Ink は、React DevTools バージョン 4.x と互換性があります。

1. **開発モードで Qwen Code アプリケーションを起動します:**

   ```bash
   DEV=true npm start
   ```

2. **React DevTools バージョン 4.28.5（または互換性のある最新の 4.x バージョン）をインストールして実行します:**

   グローバルにインストールする場合:

   ```bash
   npm install -g react-devtools@4.28.5
   react-devtools
   ```

   または、npx を使用して直接実行する場合:

   ```bash
   npx react-devtools@4.28.5
   ```

   実行中の CLI アプリケーションが React DevTools に接続されます。

## サンドボックス化

> TBD

## 手動パブリッシュ

コミットごとに内部レジストリにアーティファクトをパブリッシュしています。ただし、ローカルビルドを手動でカットする必要がある場合は、次のコマンドを実行します:

```
npm run clean
corepack pnpm install --frozen-lockfile
npm run auth
npm run prerelease:dev
npm publish --workspaces
```