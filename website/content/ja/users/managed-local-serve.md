# Managed セッションをローカルで実行する


Managed local は永続的な組み込み H2 データベースを使用します。ローカルに Java 21 がインストールされていれば、
最初の Managed 起動時に一致する Java サーバー JAR が自動的にダウンロードされます。
Qwen を実行している Node 実行ファイル、
その Hosted Harness、ネイティブワーカーエントリー、および本番 WebShell を再利用します。ユーザーは
MySQL、Docker、Maven、systemd をインストールする必要はありません。オプションの事前インストール済みバンドルランタイムには
Java が含まれます。デフォルトのダウンロード版および軽量版にはローカルの Java 21 が必要です。

このモードは実験的です。実装は arm64 および x64 のネイティブ macOS と Linux を
サポートしています。プラットフォーム受け入れ結果は別途記録されます。パッケージングターゲットを提供しても、
そのプラットフォームが E2E 検証に合格したことを意味するものではありません。
Managed ランタイムアーカイブは以下で明示的に説明される方法でビルドされます。通常の CLI
パッケージには Java ペイロードが含まれていません。オプションの完全な Managed
スタンドアロンアーカイブはすべてのコンポーネントをバンドルします。

## 開始と停止

Managed local サポートを含む Qwen バージョンを使用してください。古いリリースでは
CLI のアップグレードが必要です。ランタイムのインストールだけではランチャーを追加できません。Java 21 をインストールし、
`JAVA_HOME` をそのホームに設定するか、その実行ファイルを PATH に追加してから、以下を実行します。

```sh
qwen serve --managed --open
```

アプリケーションデータを作成またはサービスを開始する前に、Qwen は Java 21 をチェックし、
`qwen-managed-agent-server-<cli-version>.jar` とそのチェックサムを
公式 Aliyun OSS リリースミラーからダウンロードします。GitHub Release もフォールバックとして使用されます。
チェックサムを検証し、`<Qwen home>/managed-runtime/<cli-version>/<platform>-<arch>/` に
完全なランタイムをアトミックにインストールします。その後の起動では
ネットワークアクセスなしでそのキャッシュを再利用します。通常の Qwen コマンドはそれをダウンロードしません。
サービス JAR のみがダウンロードされます。Qwen は Java をインストールせず、Maven も実行しません。
一致するリリースが利用できない場合、またはダウンロードが失敗した場合、アプリケーションデータ
またはサービスの子プロセスは作成されません。後で再試行するか、一致するランタイムを事前にインストールしてください。

オフライン使用またはバンドル Java の場合、配布ビルダーから一致する
`qwen-code-managed-runtime-<platform>-<arch>.tar.gz` とその `.sha256` ファイルを
取得してください。開始前に検証して展開します。

```sh
shasum -a 256 -c qwen-code-managed-runtime-darwin-arm64.tar.gz.sha256
mkdir -p "${QWEN_HOME:-$HOME/.qwen}"
tar -xzf qwen-code-managed-runtime-darwin-arm64.tar.gz -C "${QWEN_HOME:-$HOME/.qwen}"
qwen serve --managed --open
```

アーカイブは `<Qwen home>/managed-runtime/<cli-version>/<platform>-<arch>/` に
インストールされます。Qwen はその正確なバージョンとプラットフォームのディレクトリを自動的に検出します。
ランタイムには別の Node、CLI、Harness、ワーカー、WebShell のインストールは
含まれていません。

より小さいオフラインペイロードには、`qwen-code-managed-runtime-lite-<platform>-<arch>.tar.gz` を
選択し、同じ方法で検証・展開してください。これにはサーバー JAR と
マニフェストのみが含まれています。新しいバージョン/ターゲットディレクトリに 1 つのエディションをインストールし、
軽量版とバンドル版のアーカイブをオーバーレイしないでください。軽量ランチャーは
JAVA_HOME が空でない場合は `JAVA_HOME/bin/java` を使用し、そうでない場合は PATH 上の最初の
実行可能な `java` を使用します。特に Java 21 を必要とし、アプリケーション状態を作成する前に
実行ファイルをチェックします。PATH に別の動作する Java が含まれていても、不正な JAVA_HOME はエラーになります。例：

```sh
JAVA_HOME=/absolute/java-21-home qwen serve --managed --open
```

macOS では、JAVA_HOME は通常 `Contents/Home` で終わります。Java が見つからないか互換性がない場合、
JAR をダウンロードする前にインストール/設定エラーが発生します。Qwen は Java をダウンロードしません。
バンドル版は常に独自の Java を使用し、ペイロードが破損している場合でも
マシンの Java にフォールバックしません。

オプションの完全な `qwen-code-managed-local-<platform>-<arch>.tar.gz` も
機能します。展開して `./qwen-code/bin/qwen serve --managed --open` を実行してください。

フロントドアデーモンはデフォルトで `127.0.0.1:4170` にバインドします。利用可能なポートには `--port 0` を使用するか、
固定ポートを選択してください。ターミナルを開いたままにします。Ctrl+C で通常の
デーモン、Java サービス、Harness がシャットダウンします。systemd はオペレーター管理の
デプロイメントではオプションであり、このコマンドでは使用されません。
占有されたパブリックポートは通常のデーモンの制限付き近傍ポート
再試行に従います。ランチャーによって表示されるブラウザアドレスを使用してください。

### フロントドアデーモンオプション（リモートバインド、HTTPS、認証、ワークスペース、チューニング）

既存の `qwen serve` フロントドアの呼び出しに `--managed` を直接追加できます。外部リバースプロキシは不要です。例：

```sh
QWEN_SERVER_TOKEN=your-frontdoor-token \
qwen serve --managed \
  --hostname 0.0.0.0 \
  --port 4170 \
  --tls-cert /path/to/cert.pem \
  --tls-key /path/to/key.pem \
  --allow-origin https://app.example \
  --workspace /path/to/primary-repo \
  --workspace /path/to/secondary-repo \
  --max-sessions 64 \
  --memory-budget-mb 8192 \
  --managed-approval-mode auto-edit
```

- **ネットワークと TLS**：`--hostname`（非ループバックの `0.0.0.0`、LAN IP、`::` を含む）、`--tls-cert`、`--tls-key`、`--allow-origin` は統合フロントドアリスナー**のみ**に適用されます。Java コントロールプレーン、Hosted Harness、および埋め込み Runtime Broker は常に `127.0.0.1` ループバックに固定されます。
- **認証**：フロントドアのベアラートークンの優先順位は `--token` > 空でない `QWEN_SERVER_TOKEN` > `state.json` に永続化された `publicToken` です。フロントドアのトークンをオーバーライドしても `state.json` が変更されることはありません。ループバックにバインドされているかリモートインターフェースにバインドされているかに関わらず、統合フロントドアは常に `requireAuth: true` を強制します（`--no-require-auth` は拒否されます）。Java 署名鍵と内部クレデンシャルがフロントドアから外に出ることはありません。
- **マルチワークスペース**：`--workspace`（繰り返し可能。最初がプライマリ、デフォルトは `process.cwd()`）は Local Daemon ワークスペースのみを登録します。Managed ワークスペースは `--workspace` を自動的にインポートしません。既存のディレクトリを UI から明示的に Managed に追加してください。
- **フロントドアのチューニング**：`--event-ring-size`、`--event-ring-max-bytes`、`--compacted-replay-max-bytes`、`--max-journal-events`、`--max-journal-bytes`、`--max-sessions`、`--max-total-sessions`、`--max-sessions-per-child`、`--max-pending-prompts-per-session`、`--max-connections`、`--max-sse-connections`、`--load-admission` / `--no-load-admission`、`--memory-budget-mb`、`--memory-pressure-mode`、`--child-heap-mode`、`--initialize-timeout-ms`、`--session-restore-timeout-ms`、`--session-reap-interval-ms`、`--session-idle-timeout-ms`、`--session-prompt-settled-close-grace-ms`、`--writer-idle-timeout-ms`、`--channel-idle-timeout-ms`、`--prompt-deadline-ms`、`--permission-response-timeout-ms`、`--openai-logging-dir`、`--conversations-dir`、`--mcp-client-budget`、`--mcp-budget-mode`、`--rate-limit*`、`--token-qr` / `--no-token-qr` などの一般的なデーモンオプションはフロントドアデーモンに転送されます。チューニングの境界、ホスト名構文、TLS 証明書/キーの読み取り可能性は、ステートディレクトリがロックされる前、またはプライベートサービスが生成される前に検証されます。
- **承認モード**：`--managed-approval-mode` は Managed Hosted セッションのデプロイメントデフォルトを設定します（`default` または `auto-edit`、デフォルトは `default`）。Managed local は Hosted ワークスペースシェルを有効にするため、`yolo` はデプロイメントデフォルトとして拒否されます。必要に応じて、WebShell でセッションごとに Full Access（`yolo`）を選択してください。
- **拒否される競合モード**：`--profile`、`--no-web`、`--no-require-auth`、`--no-http-bridge`、`--managed-web-config`、`--oauth-config`、`--experimental-paired-engines`、`--managed-runtime-broker-*`、`--local-control`、`--join`、`--agent-host-*`、`--channel`、`--enable-session-shell` は `--managed` と組み合わせることはできません。

この 1 つのコマンドで通常のデーモンと Managed Agent の両方が開始されます。同じ
WebShell は Workspaces の下に通常のワークスペースと Managed ワークスペースおよびセッションを一緒に表示し、
Managed ワークスペースには Managed ラベルが付き、実行モードタブはありません。新しいセッションは選択された
ワークスペースまたは会話に従います。ローカルセッションは
設定された `--workspace` ディレクトリ（省略時は起動ディレクトリ）を使用し、Managed セッションはアプリケーションで作成された
ワークスペースまたは明示的にインポートされたローカルプロジェクトを使用します。両方とも
同じ認証済みブラウザオリジンを使用します。
2 つ目のデーモンコマンドやブラウザページは必要ありません。

**Add workspace** で、**Local (daemon)** または **Managed (Managed Agent)** を
送信前に選択してください。選択はデフォルトで現在の会話のサービスになります。
ワークスペース行と **New session** にはそのサービスが表示され、新しいセッションは
選択されたワークスペースを継承します。デーモンの既存の SSH ワークスペースサポートは
引き続き利用可能です。Managed SSH 登録はこの共有ダイアログには統合されていません。

ターミナルはトークンフラグメントを含むブラウザ URL を表示します。これをフロントドアの
パスワードとして扱ってください。ブラウザはトークンを使用してすべての API リクエストを認証します。Java 署名鍵と内部クレデンシャルがブラウザに渡されることはありません。リモートバインド（`--hostname 0.0.0.0`）の場合、`--tls-cert` と `--tls-key` を組み合わせて HTTPS / WSS を使用し、ワイヤー上でクレデンシャルを暗号化し、ブラウザのセキュアコンテキスト API を機能させてください。ヘッドレスマシンでは、`--open` を省略して表示された URL を手動で開くか、`--open-with-auth` を渡してフラグメント URL を表示させてください。

フルシェルの Mobile access / Local Control ペアリングリスナー（`--local-control`）は Managed 起動と統合されておらず、`--managed` と組み合わせた場合は拒否されます。別のデバイスから統合ページにアクセスするには、`--hostname` と `--tls-cert`/`--tls-key` を使用してプライマリフロントドアを直接バインドしてください。通常のデーモンは既存の Local Control 動作を維持します。

Harness は通常の Qwen モデル設定とプロバイダークレデンシャルを使用します。
最初のプロンプトを送信する前に、通常の Qwen CLI 設定を使用してモデルを設定してください。
Files と Shell はデフォルトで `default` 承認モードを使用します（`--managed-approval-mode auto-edit` で `auto-edit` に設定可能）。Managed UI は
承認を必要とするアクションの前に承認を求めます。

シェル機能を備えた Managed セッションは **Terminal** も提供します。ブラウザはワンタイムチケットを取得し、同じ認証済みローカルフロントドアを通じて接続します。これは人間用のシェルであり、モデルツールではありません。認可されたオペレーターは、コマンドごとのモデル承認なしに、サーバー OS アカウントとして任意のコマンドを実行できます。ローカルワーカーにはコンテナ分離がないため、このランチャーはそのアカウントを信頼できるオペレーター専用です。このローカルランチャーは常に Terminal を有効にし、オプトアウトは提供されません。残りのローカル制御は、表示されたページとそのベアラートークンにアクセスできるユーザーであり、Terminal が有効かどうかではありません。モデルアクションのシェル承認はターミナル認可ではありません。

再起動後、既存のセッションの継続はその前の SQL
ライターリースの有効期限が切れるまで待機する場合があります（デフォルトでは 60 秒）。元のデータディレクトリを保持し、
その間隔後に再試行してください。プロセスを再起動しても所有権はクリアされません。

## ワークスペースと永続データ

デフォルトのプライベートデータディレクトリは `<Qwen home>/managed-local` で、通常は
`~/.qwen/managed-local` です。以下でオーバーライドできます。

```sh
qwen serve --managed --managed-data-dir /absolute/private/data --open
```

ディレクトリはすべてのプロジェクト Git ワークツリーの外部にある必要があり（`~/` パスはホームディレクトリに対して展開されます）、ホームディレクトリや Qwen ホームディレクトリ自体にはできず、`.git` メタデータディレクトリの内部にもできず、プラットフォームのパスリストセパレータ（POSIX では `:`、Windows では `;`）を含んではなりません。ホームディレクトリ自体（`~/.git`）または非シンボリックリンクの `~/.qwen`（`~/.qwen/.git`）に Git メタデータ（たとえば dotfiles リポジトリ）が含まれている場合、その下の未追跡のデータディレクトリは許可され、プライベートな `.gitignore`（`*`）と `GIT_CEILING_DIRECTORIES` によって自動的に隔離されます。インデックス、`HEAD`、任意のブランチ、タグ、リモート参照、到達可能な履歴、または疑似参照（たとえば `git reset --hard` で復元できるパス）で追跡されているデータ、およびプロジェクトリポジトリは引き続き拒否されます。現在の追跡を削除しても到達可能な履歴は消去されません。そのパスがかつてそこにコミットされていた場合は、その履歴を書き換えるか、別のデータディレクトリを選択してください。1 つのランチャーが一度に
それを使用できます。Java も排他的なデータベースファイルロックを保持します。プライベートサービスポートと
クレデンシャルは再起動を通じて安定しています。別のアプリケーションによって占有されたプライベートポートは
起動の失敗を引き起こします。競合するサービスを停止するか、異なる新しいデータ
ディレクトリを選択してください。永続化されたファクトを編集しないでください。

起動時に既存の冪等 Workspace API を介してアプリケーション所有のデフォルトワークスペースとその
OWNER 権限が作成されます。既存のローカルプロジェクトを使用するには、
**Workspace → Choose existing directory** を開き、その絶対
パスを参照または入力してから、フォルダを追加します。サービスは OWNER アクセスを付与し、既存のファイルをそのまま保持します。新しいタスクは
選択されたプロジェクトで開始されます。新しいインポートは共有外部ディレクトリです。独立したローカルインストールは、親を転送したり既存のグローバルストレージマーカーを置き換えたりせずに、同じプロジェクトをインポートできます。親は各インストール内で共有ナビゲーションおよびワークツリーレイアウト境界のままです。空のワークスペースを作成することもできます。

起動ディレクトリ（またはコマンドラインで渡された `--workspace` ディレクトリ）はローカルセッションでのみ利用可能であり、Managed ストレージには自動的にインポートされません。Managed のローカルプロジェクトは UI で明示的に選択してください。新しいインポートメタデータは `runtime/imported-projects/<storage ID>/.qwen-managed-storage.json` の下のインストールにプライベートです。完全な Managed データディレクトリと一緒に保持してください。既存のインポートとアプリケーション所有のストレージは以前のマーカー契約を保持します。それらのマーカーを編集、削除、スタッシュ、コミットしないでください。インポートされた
プロジェクトファイルはプライベート Managed データディレクトリの外部に残り、独自の
バックアップが必要です。

共有プロジェクトは、独立したターミナルと同じ編集競合を許可します。編集を分離するには独立したワークツリーを使用してください。新しい共有インポートでは、ストレージ全体の移行、物理回復、および排他的なファイル履歴の rewind は利用できません。このインストール自身の Runtime プロセスの回復は引き続き利用可能です。以前のインポートは自動的には変換されません。[共有プロジェクト設計](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-28-managed-local-shared-projects.md)を参照してください。

ローカルセッション履歴は通常の Qwen ストレージを引き続き使用します。これは Managed データディレクトリとは
別であり、Managed のみのバックアップには含まれません。

`state.json`、`database/`、`runtime/`、`worker-home/`、`workspaces/` を含めて、
完全なデータディレクトリを一緒に保持してください。アクティブな作業を完了またはキャンセルし、
セッションを閉じてから、ファイルシステムバックアップを作成する前にアプリケーションを停止してください。
永続的な元のワーカーはコントロールプレーンの終了よりも長く存続する場合があります。すべてのワークスペース
ライターが停止したことを確認してください。不明な実行には、オフラインバックアップの前に
既存の元の所有者回復手順が必要です。
クレデンシャル、データベース、ワーカー履歴、ワークスペース ID は同じ
インストールに属します。サブセットのみを復元すると
回復受け入れが制限される可能性があります。起動時に欠落したマーカーの再作成や
破損したクレデンシャルの置換は行われません。サービス診断は `logs/` にあります。

macOS はネイティブワーカーと同じブート後の永続的な採用をサポートしています。ホスト全体の
信頼された再起動回復はローカルランチャーでは無効のままです。不明なツールの結果は
既存の元の所有者回復ルールを保持し、盲目にリプレイされることはありません。
このモードは自動ログイン時起動やラップトップのスリープ防止を追加しません。

## 配布のビルド

これらのコマンドはリリースビルダー用であり、エンドユーザー用ではありません。Node 22+、Java 21、Maven 3.8.9+ を使用して、
同じチェックアウトから CLI と Java
サーバーをビルドします。

```sh
corepack pnpm install --frozen-lockfile
npm run build
npm run typecheck
npm run bundle
npm run prepare:package
mvn -f packages/sdk-java/qwencode/pom.xml -DskipTests -Dgpg.skip=true install
mvn -f packages/managed-agent-server/pom.xml verify
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --jre-home /verified/java-21-home \
  --out-dir /output/managed-runtime
```

ランタイムビルダーにはこのチェックアウトからの一致するサーバー JAR、Java ランタイム、CLI
バージョンのみが必要です。ビルド済みの CLI アセットや Node
アーカイブは必要ありません。デフォルトでは
CLI の `dist/` アセット外の `packages/managed-agent-server/server/target/managed-runtime` に
書き込みます。ランタイムアーカイブとアーカイブごとの `.sha256` ファイルを出力します。
通常の CLI は個別にビルド/リリースされます。

`--jre-home` の代わりに `--without-jre` を使用して、同じサーバー JAR で
軽量ランタイムをビルドします。

```sh
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --without-jre \
  --out-dir /output/managed-runtime
```

これにより `qwen-code-managed-runtime-lite-darwin-arm64.tar.gz` とそのチェックサムが出力されます。
軽量ビルダーには Java 入力は必要ありません。オプションの完全な配布の場合：

```sh
npm run package:standalone -- \
  --target darwin-arm64 \
  --node-archive /verified/node-v22-darwin-arm64.tar.gz \
  --managed-server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --managed-jre-home /verified/java-21-home \
  --out-dir /output/managed-local
```

`bin/java`、`lib/modules`、`release`、`legal/` を含む完全な展開されたランタイムホームを
使用してください。macOS JRE はこれを `Contents/Home` に配置する場合があります。
ビルダーは Java メジャーバージョン、OS、アーキテクチャをチェックし、その
ライセンスを含め、サーバー SHA-256 と一致する CLI バージョンを
ペイロードマニフェストに記録します。完全なスタンドアロンは `lib/managed-runtime/` を使用し、
`SHA256SUMS` を出力します。ビルド前にランタイム入力の発行元チェックサムを検証してください。
Windows と Bun の Managed 実行は拒否されます。ランチャーには Node 22+ が必要です。

明示的なランタイムロケーションの場合、
`QWEN_MANAGED_LOCAL_RUNTIME_DIR=/absolute/managed-runtime` はローカル
CLI を `manifest.json` と `server.jar`（バンドル版の場合は
`jre/` も）を含むディレクトリに直接指定します。
これは同じ場所に配置されたペイロードおよびバージョン付き Qwen-home インストールよりも優先されます。
既存の同じ場所に配置されたペイロードは Qwen-home インストールよりも優先されます。
選択された無効または不完全なペイロードが別のものに置き換えられることはありません。
明示的に選択されたペイロードが見つからない場合、CLI バージョンが間違っている場合、ターゲット、
Java メジャーバージョン、またはサーバーチェックサムが間違っている場合、子が開始する前に失敗します。デフォルト
キャッシュが見つからない場合のみ JAR インストールがトリガーされます。既存の破損したペイロードは置き換えられません。
Maven はアプリケーション起動時に決して実行されません。

## 初回使用 JAR の公開

`Release Managed server runtime` ワークフローはすでに公開された
CLI リリースタグからビルドし、その正確なソースリビジョンから SDK とサーバーを使用します。
手動実行は `main` からディスパッチする必要があり、デフォルトではドライランです。CLI と Java モジュールを
検証し、`central-release` プロファイルをビルドし、JAR とチェックサムを
パブリックリポジトリを変更せずにワークフローアーティファクトとして保持します。ワークフローは `-exec.jar` ビルド出力が存在する場合はそれを選択し、古いタグの場合はメイン JAR にフォールバックします。公開されたバージョン付き JAR 名は変更されません。

ドライランを検証した後、リリースオペレーターは保護された `production-release` 環境を介して
`dry_run=false` で同じタグを実行できます。
ワークフローはサーバーアーティファクトバージョンを CLI バージョンに設定し、
検証済みの実行可能 JAR とその `.sha256` をその GitHub Release および既存のバージョン付き OSS ミラーを通じて公開し、
両方のパブリックダウンロードチャネルをステージされたバイトに対してチェックします。既存
アセットはバイト単位で比較され、異なるコンテンツで置き換えられることはありません。
公開された CLI リリースイベントもこのワークフローを自動的に実行します。

ランタイム配布には既存の OSS アップロードクレデンシャルと GitHub リリースアクセスが必要です。Central 公開クレデンシャルや GPG 秘密鍵は必要なく、Central でサーバー座標をチェック、公開、待機することはありません。Maven は引き続き SDK とサーバーを完全にビルドおよび検証し、通常の依存関係解決を含みます。既存の `central-release` プロファイルは、必要に応じて署名付き Maven 公開に個別に使用できます。その操作はランタイム配信を制限しません。

CLI は Maven Central ではなく OSS/GitHub からダウンロードします。
SDK を別のユーザー依存関係として解決しません。実行可能なサーバー JAR にはその Java
依存関係が含まれています。ランタイムアセットは初回使用ダウンロードが成功する前に、
正確な CLI リリースに対して存在する必要があります。この PR のローカル検証はそれらの
アセットを公開せず、本番リリース環境をバイパスしません。

所有権境界と検証基準については、バイリンガルの[設計](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-20-managed-local-serve.md)を
参照してください。オペレーター向けの MySQL デプロイメントについては
[Java サーバーリファレンス](https://github.com/QwenLM/qwen-code/blob/main/packages/managed-agent-server/README.md)を参照してください。
