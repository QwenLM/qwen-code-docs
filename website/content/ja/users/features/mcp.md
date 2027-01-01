# MCP経由でQwen Codeをツールに接続する

Qwen Codeは、[Model Context Protocol (MCP)](https://modelcontextprotocol.io/introduction)を通じて外部ツールやデータソースに接続できます。MCPサーバーにより、Qwen Codeはあなたのツール、データベース、APIにアクセスできるようになります。

## MCPでできること

MCPサーバーを接続すると、Qwen Codeに以下のことを指示できます:

- ファイルやリポジトリの操作（有効化するツールに応じて、読み取り/検索/書き込み）
- データベースのクエリ（スキーマの検査、クエリ実行、レポート作成）
- 内部サービスの統合（APIをMCPツールとしてラップ）
- ワークフローの自動化（ツールやプロンプトとして公開される反復タスク）

> [!tip]
>
> 「まず最初のコマンド」を探している場合は、[クイックスタート](#quick-start)に進んでください。

## クイックスタート

Qwen Codeは、`settings.json`の`mcpServers`からMCPサーバーをロードします。サーバーの設定は以下のいずれかの方法で行えます:

- `settings.json`を直接編集する
- `qwen mcp`コマンドを使用する（[CLIリファレンス](#manage-mcp-servers-with-qwen-mcp)を参照）

### 最初のサーバーを追加する

1. サーバーを追加する（例: リモートHTTP MCPサーバー）:

```bash
qwen mcp add --transport http my-server http://localhost:3000/mcp
```

2. Qwen Codeを起動し、MCP管理ダイアログを開いてサーバーを表示・管理します:

```bash
qwen
```

次に、以下を入力します:

```text
/mcp
```

3. `/mcp`にサーバーが接続済みと表示されたら、モデルにそのツールを使用するよう指示します。`settings.json`からサーバーをロードするインタラクティブセッションでは、再起動せずに`mcpServers`の変更が反映されます（ホットリロード）。プロジェクトの`.mcp.json`を編集した場合は、同じプロジェクトでQwen Codeを再起動して変更をロードしてください。

### サーバーの承認とセッション制限

- [信頼されていないフォルダ](../configuration/trusted-folders.md)では、セッションはMCP接続をスキップします。ユーザースコープで設定されたサーバーも含みます。
- プロジェクトの`.mcp.json`または`.qwen/settings.json`からのサーバーがインタラクティブセッションで承認待ちの場合、承認プロンプトを使用して接続します。シェルから承認するには、そのプロジェクトで`qwen mcp approve <name>`を実行して新しいインタラクティブセッションを開始するか、`qwen mcp reject <name>`で拒否します。
- `--bare`または`--safe-mode`では、Qwen Codeは`settings.json`とプロジェクトの`.mcp.json`からのサーバーを無視します。起動時に`--mcp-config`でサーバーを渡してください。
- [Linuxツール実行サンドボックス](./sandbox.md#linux-tool-execution-sandbox)は、セッション設定にMCPサーバーが含まれている場合、起動を拒否します。このサンドボックスで起動するには、セッションが使用する設定とプロジェクト設定からサーバーエントリを削除し、`--mcp-config`を省略してください。設定されている場合は、`mcp.serverCommand`を解除し、バンドルされているMem0サーバーを登録する`memory.mem0`も削除してください。

セッションが設定ベースのサーバーをサポートしており、設定変更後に対象サーバーが`/mcp`に表示されない場合は、同じプロジェクトでQwen Codeを再起動してください。

## 設定の保存場所（スコープ）

ほとんどのユーザーは、以下の2つのスコープのみで十分です:

- **ユーザースコープ（デフォルト）**: マシン上のすべてのプロジェクトに適用される `~/.qwen/settings.json`
- **プロジェクトスコープ**: プロジェクトルートにある `.qwen/settings.json`

ユーザースコープに書き込む:

```bash
qwen mcp add --scope user --transport http my-server http://localhost:3000/mcp
```

> [!tip]
>
> 高度な設定レイヤー（システムデフォルト/システム設定と優先順位ルール）については、[設定](../configuration/settings)を参照してください。

## サーバーの設定

### トランスポートの選択

| トランスポート | 使用すべき場面                                                       | JSONフィールド                               |
| --------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `http`    | リモートサービスに推奨。クラウドMCPサーバーで良好に動作 | `httpUrl`（+ オプションの `headers`）            |
| `sse`     | Server-Sent Eventsのみをサポートするレガシー/非推奨サーバー    | `url`（+ オプションの `headers`）                |
| `stdio`   | マシン上のローカルプロセス（スクリプト、CLI、Docker）             | `command`, `args`（+ オプションの `cwd`, `env`） |

> [!note]
>
> サーバーが両方をサポートしている場合は、**SSE**よりも**HTTP**を優先してください。

### settings.jsonとqwen mcp addによる設定

どちらのアプローチでも、`settings.json`に同じ`mcpServers`エントリが生成されます。好みの方法を使用してください。

#### Stdioサーバー（ローカルプロセス）

JSON（`.qwen/settings.json`）:

```json
{
  "mcpServers": {
    "pythonTools": {
      "command": "python",
      "args": ["-m", "my_mcp_server", "--port", "8080"],
      "cwd": "./mcp-servers/python",
      "env": {
        "DATABASE_URL": "$DB_CONNECTION_STRING",
        "API_KEY": "${EXTERNAL_API_KEY}"
      },
      "timeout": 15000
    }
  }
}
```

CLI（デフォルトでユーザースコープに書き込み）:

```bash
qwen mcp add pythonTools -e DATABASE_URL=$DB_CONNECTION_STRING -e API_KEY=$EXTERNAL_API_KEY \
  --timeout 15000 python -m my_mcp_server --port 8080
```

#### HTTPサーバー（リモートストリーミングHTTP）

JSON:

```json
{
  "mcpServers": {
    "httpServerWithAuth": {
      "httpUrl": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer your-api-token"
      },
      "timeout": 5000
    }
  }
}
```

CLI:

```bash
qwen mcp add --transport http httpServerWithAuth http://localhost:3000/mcp \
  --header "Authorization: Bearer your-api-token" --timeout 5000
```

#### SSEサーバー（リモートServer-Sent Events）

JSON:

```json
{
  "mcpServers": {
    "sseServer": {
      "url": "http://localhost:8080/sse",
      "timeout": 30000
    }
  }
}
```

CLI:

```bash
qwen mcp add --transport sse sseServer http://localhost:8080/sse --timeout 30000
```

## MCPプロンプトとリソースの使用

ツールに加えて、Qwen Codeは他の2つのMCPプリミティブを検出し、利用できるようにします。

### プロンプト（スラッシュコマンド）

サーバーが`prompts/list`経由で公開するプロンプトは、実行可能な**スラッシュコマンド**になります。検出後、`/`を入力するとプロンプトが一覧表示されます（`MCP: <server>`というラベル付き）。他のコマンドと同様に実行できます:

```text
/my_prompt --arg1="value" --arg2="value"
# 位置引数形式も機能します:
/my_prompt "value" "value"
# プロンプトの引数を表示:
/my_prompt help
```

プロンプトのメッセージはモデルに送信され、モデルがそれに基づいてアクションを実行します。

> 検出は宣言された`prompts`ケーパビリティに対して寛容です: 一部のサーバーは`prompts/list`を実装していますが、`initialize`ケーパビリティから`prompts`を省略しています。Qwen Codeはとにかく`prompts/list`を試行するため、それらのプロンプトも表示されます。プロンプトを本当に持たないサーバーは単に`Method not found`を返しますが、これは無視されます。

### リソース

サーバーが`resources/list`経由で公開するリソースは、サーバーごとに検出されます。`/mcp`で管理ダイアログを開き、サーバーを選択すると、ツールやプロンプトとともに**リソース**の数が表示されます。**View resources**を選択してサーバーのリソースURIを閲覧できます。1つを選択すると、説明とMIMEタイプ、およびメッセージに貼り付けるための正確な`@server:uri`参照が表示されます。プロンプトと同様に、`resources`ケーパビリティの宣言は必須ではありません。

` @server:uri`構文を使用して、メッセージにリソースの内容を挿入します。` @`、次にサーバー名、コロン、リソースURIの順に入力します:

```text
summarize @myserver:file:///docs/spec.md and list the open questions
```

`@myserver:`と入力すると、そのサーバーのリソースのオートコンプリートリストが表示されます。入力を続けると、リソースURIまたはフレンドリ名/タイトルが（大文字小文字を区別せずに）一致するようにフィルタリングされます。URIを暗記する必要はありません。コロンに到達する前にサーバー名の一部を入力するだけで、リソースを公開する一致するサーバーが提案されるため、1つを選択して直接リソースリストに移動できます。送信時、参照されたリソースが読み込まれ、その内容がメッセージに追加されます（テキストはインライン、バイナリブロブは添付ファイルとして）。`@server:uri`参照はプロンプトに保持されるため、モデルは何を見ているかを認識できます。`server`プレフィックスは設定済みのMCPサーバーと一致する必要があります。一致しない場合、トークンは通常のファイルパスとして扱われるため、既存の` @path/to/file`参照は影響を受けません。信頼されないフォルダではリソースの読み取りは無効になります。

## MCPサーバーからのイベント（実験的）

MCPサーバーは**イベント**を提供できます。イベントは、新しいイシューやビルドの完了など、何かが変化したときにサーバーが送信するメッセージです。この機能により、モデルはイベントタイプをサブスクライブでき、後続のイベントがセッションを起動してポーリングなしで反応できるようになります。

この機能はデフォルトでオフであり、インタラクティブターミナルUIでのみ動作します。有効にするには、`experimental.mcpEvents`を設定してQwen Codeを再起動します:

```json
{
  "experimental": { "mcpEvents": true },
  "mcpServers": {
    "tracker": {
      "httpUrl": "https://tracker.example.com/mcp",
      "versionNegotiation": "auto"
    }
  }
}
```

イベントには、`io.modelcontextprotocol/events`拡張をサポートし、2026-07-28プロトコルで接続されたサーバーが必要です。Stdioおよび`httpUrl`サーバーの場合、`"versionNegotiation": "auto"`を意味します（[自動プロトコルネゴシエーション](#自動プロトコルネゴシエーション)を参照）。

動作の仕組み:

- 「bugラベルの付いた新しいイシューが発生したら教えて」のように、_plain words_で必要なものを伝えます。モデルは`mcp_events`ツールでサーバーのイベントタイプを検索し、`subscribe_mcp_event`でサブスクライブします。
- **すべてのサブスクリプションはユーザーが承認します。** ダイアログにはサーバー、イベントタイプ、引数、および目的が表示されます。いかなる権限ルールや承認モードもこれをスキップせず、「常に許可」も存在しません。YOLOモードおよびプランモードではサブスクライブが拒否され、YOLOへの切り替えは実行中のすべてのサブスクリプションを停止します。イベントが誰もレビューしていない間にターンを開始するためです。
- イベントが届くと、セッションには未読イベント数を含む短い通知が送られます。通知にサーバーからのデータが含まれることはありません。その後、モデルは`mcp_events`でイベントを読み込みます。そこではイベントは信頼できないデータとしてマークされ、現在の承認モードの権限で処理されます。
- サブスクリプションはバックグラウンドタスクです。他のバックグラウンドタスクとともに一覧表示され、`[mcp events]`というラベルが付けられ、ユーザーまたはモデルがそこで停止できます（モデルは`task_stop`を使用します）。オプションのタイムアウト経過後、100回の通知後、またはセッション終了時にも停止します。サブスクリプションはセッションを再開しても復元されません。
- サーバーへの接続が失われた場合、サブスクリプションは待機し、サーバーの再接続後に最後の位置から再開します。サーバーが misses をリプレイできない場合、次の通知にイベントが失われた可能性があると表示されます。

制限: 1セッションあたり8サブスクリプション、1サブスクリプションあたり200件の未読イベントまたは256 KiB。バッファがいっぱいになると、Qwen Codeはモデルが読み込むまでサーバーからのイベントの受け取りを停止します。1回の読み取りで最大50件または32 KiBを返します。

サブエージェントはイベントをサブスクライブまたは読み取りできません。

## 段階的な利用可能性と検出タイムアウト

Qwen Codeは、UIがすでにインタラクティブになった後、バックグラウンドでMCPサーバーを検出します。MCPサーバーの1つが数秒かかる場合（または応答しない場合）でも、数ミリ秒以内にCLIの最初のプロンプトが表示され、モデルのツールリストは各サーバーが検出ハンドシェイクを完了する約1フレーム（〜16ミリ秒）ごとに更新されます。

- **インタラクティブモード**: UIはすぐに表示され、右下のMCPステータスピルに検出中の`N/M MCP servers ready`が表示されます。MCPが完了する前にプロンプトを送信した場合、モデルはその時点で準備ができているツールのみを認識します。その後のプロンプトでは、サーバーがオンラインになるにつれてより多くのツールが認識されます。
- **非インタラクティブモード**（`--prompt`、stream-json、ACP）: CLIは最初のプロンプトを送信する前にMCP検出が落ち着くのを待つため、スクリプト/パイプ呼び出しはレガシーな同期動作と同じ完全なツールセットを認識します。

### サーバーごとのdiscoveryTimeoutMs

各MCPサーバーには、初期ハンドシェイク（`connect` + `tools/list` + `prompts/list` + `resources/list`）に許可される時間を制限する、検出専用のタイムアウトが設定されます。デフォルト:

- **stdioサーバー**: 30秒
- **リモートHTTP / SSEサーバー**: 5秒（ネットワークリスクが高いため）

必要に応じてサーバーごとにオーバーライドします:

```jsonc
{
  "mcpServers": {
    "slow-stdio": {
      "command": "node",
      "args": ["./slow-server.js"],
      "discoveryTimeoutMs": 60000,
    },
    "flaky-remote": {
      "httpUrl": "https://example.com/mcp",
      "discoveryTimeoutMs": 10000,
    },
  },
}
```

既存の`timeout`フィールドは**ツール呼び出し**のタイムアウト（各`tools/call`リクエストに使用され、デフォルトは10分）であり、`discoveryTimeoutMs`の影響は受けません。長時間実行されるツール呼び出しはスタートアップの問題ではありません。

### 自動プロトコルネゴシエーション

StdioおよびHTTP（`httpUrl`）サーバーは、デフォルトでレガシーなinitializeフローを使用します。2026-07-28プロトコルのみをサポートするサーバーに接続する場合、またはそのプロトコル経由でツールの変更を受け取る場合は、自動プロトコルネゴシエーションを有効にします:

```jsonc
{
  "mcpServers": {
    "modern-server": {
      "command": "node",
      "args": ["./server.js"],
      "versionNegotiation": "auto",
    },
  },
}
```

自動ネゴシエーションは、セッションプロセスを起動する前に設定されたサーバーの短命なコピーを実行し、検出バジェットのうち最大5秒を使用します。非冪等なスタートアップ副作用を持つサーバー、単一オーナーのロックやPIDファイルを持つサーバー、または遅い初期化ハンドシェイクを持つサーバーには、デフォルトのレガシーポリシーを維持してください。

HTTPサーバーの場合、Qwen Codeはまずサーバーがどのプロトコルをサポートしているかに問い合わせます。サーバーがエラーページを返す、リクエストをドロップする、または検出バジェットの半分超（デフォルトでは2.5秒、上限5秒）に応答に要する場合、Qwen Codeはレガシーハンドシェイクにフォールバックします。2026-07-28のプローブ中にSDKが混合バージョンリストを拒否（`-32022`）する場合、リトライには両者がサポートするレガシーバージョンが必要です。HTTP 401および403はフォールバックをトリガーしません。SSE（`url`）はレガシーハンドシェイクを使用します。`httpUrl`と`url`の両方を設定した場合、Qwen Codeは`httpUrl`を使用し、ネゴシエーション可能です。

2026-07-28接続では、Qwen Codeはchangeストリームが終了した際にそれを再開しようとします。サーバーが明示的に拒否する場合、Qwen Codeは警告をログに記録し、サーバーを接続されたままにします。ストリーム再開中の連続する3回のトランスポート障害後、Qwen Codeはサーバーを切断済みとしてマークします。

### サーバーがツールを変更したとき

サーバーは実行中にツールを追加または削除できます。たとえば、ツールの1つを使用してサインインした後などです。`notifications/tools/list_changed`を送信すると、Qwen Codeはツールを再リスト化し、再接続せずに更新します。サーバーの`trust`とツールフィルターは起動時と同様に適用されます。モデルは同じターン内でツール検索を使用して新しいツールを見つけることができ、インタラクティブUIでは次のプロンプトでどのMCPツールが追加または削除されたかもモデルに伝えられます。ツールの再リスト化が失敗した場合、以前のツールがそのまま残ります。

### 段階的MCPのロールバック

古い同期動作（CLIがUIを表示する前にすべてのMCPサーバーを待つ）が必要な場合は、環境変数に`QWEN_CODE_LEGACY_MCP_BLOCKING=1`を設定してください。これは少なくとも1リリースの間、エスケープハッチとして保持されます。

## 安全性と制御

### 信頼（確認のスキップ）

- **サーバー信頼**（`trust: true`）: 信頼されたワークスペース内でのみ、そのサーバーの確認プロンプトをバイパスします（使用は慎重に）。[Autoモード](./auto-mode.md)では、呼び出しは引き続きクラシファイアを経由します。信頼はそのサーバーが後から追加するツールにも及ぶためです。

### 接続損失時のリプレイ

Qwen Code は、サーバーに `trust: true` が設定され、ワークスペースが信頼されており、ツールが `idempotentHint: true` または一貫した読み取り専用の注釈を明示的に宣言している場合にのみ、現在の MCP ツール呼び出しを再接続してリプレイします。読み取り専用の注釈は `destructiveHint: true` または `idempotentHint: false` と競合し、リプレイされません。

注釈が欠落している場合、注釈が競合している場合、信頼されていないサーバーの場合、または信頼されていないワークスペースの場合は、接続障害後にリプレイされません。Qwen Code は、サーバーが応答が失われる前に操作を完了していた可能性があるため、結果が不明である可能性があることを報告します。再試行する前に結果を確認してください。この保守的な動作は、注釈のないツールを透過的にリトライしていた以前のリリースとは異なる場合があります。

注釈はサーバーが提供する動作のヒントであり、権限や認可の境界ではありません。自身が制御し、注釈を検証したサーバーに対してのみ `trust: true` を設定してください。

### OAuth認証

Qwen CodeはMCPサーバーのOAuth 2.0認証をサポートしています。これは、認証を必要とするリモートサーバーにアクセスする場合に便利です。

#### 基本的な使い方

OAuth認証情報を使用してMCPサーバーを追加すると、Qwen Codeが認証フローを自動的に処理します:

```bash
qwen mcp add --transport sse oauth-server https://api.example.com/sse/ \
  --oauth-client-id your-client-id \
  --oauth-redirect-uri https://your-server.com/oauth/callback \
  --oauth-authorization-url https://provider.example.com/authorize \
  --oauth-token-url https://provider.example.com/token
```

#### 重要: リダイレクトURIの設定

OAuthフローには、認証プロバイダーが認証コードを送信するリダイレクトURIが必要です。

- **ローカル開発**: デフォルトでは、Qwen Codeは`http://localhost:7777/oauth/callback`を使用します。これは、ローカルマシンでローカルブラウザを使用してQwen Codeを実行している場合に機能します。

- **リモート/クラウドデプロイ**: リモートサーバー、クラウドIDE、またはWebターミナルでQwen Codeを実行する場合、デフォルトの`localhost`リダイレクトは機能**しません**。`--oauth-redirect-uri` に `/oauth/callback` で終わる公開 URL を設定し、そのパスを Qwen Code が動作しているマシンの `http://127.0.0.1:7777/oauth/callback` にリバースプロキシしてください。Qwen Code は TLS を終端しません。プロキシが TLS を終端する必要があります。

リモートサーバーの例:

```bash
qwen mcp add --transport sse remote-server https://api.example.com/sse/ \
  --oauth-redirect-uri https://your-remote-server.example.com/oauth/callback
```

例えば、リバースプロキシでこのコールバックパスのみをローカルリスナーに転送できます。

```nginx
location = /oauth/callback {
  proxy_pass http://127.0.0.1:7777;
}
```

#### settings.jsonによる手動設定

`settings.json`を直接編集してOAuthを設定することもできます:

```json
{
  "mcpServers": {
    "oauthServer": {
      "url": "https://api.example.com/sse/",
      "oauth": {
        "enabled": true,
        "clientId": "your-client-id",
        "clientSecret": "your-client-secret",
        "authorizationUrl": "https://provider.example.com/authorize",
        "tokenUrl": "https://provider.example.com/token",
        "redirectUri": "https://your-server.com/oauth/callback",
        "scopes": ["read", "write"]
      }
    }
  }
}
```

OAuth設定プロパティ:

| プロパティ           | 説明                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `enabled`          | このサーバーのOAuthを有効にする（ブール値）                                                                                |
| `clientId`         | OAuthクライアント識別子（文字列、動的登録の場合は省略可能）                                                  |
| `clientSecret`     | OAuthクライアントシークレット（文字列、パブリッククライアントの場合は省略可能）                                                             |
| `authorizationUrl` | OAuth認可エンドポイント（文字列、省略した場合は自動検出）                                                     |
| `tokenUrl`         | OAuthトークンエンドポイント（文字列、省略した場合は自動検出）                                                             |
| `scopes`           | 必要なOAuthスコープ（文字列の配列）                                                                              |
| `redirectUri`      | カスタムリダイレクトURI（文字列）。**リモートデプロイでは重要**。デフォルトは`http://localhost:7777/oauth/callback` |
| `tokenParamName`   | SSE URL内のトークンのクエリパラメータ名（文字列）                                                                  |
| `audiences`        | トークンが有効な対象（文字列の配列）                                                                   |

#### トークン管理

OAuthトークンは自動的に以下のように処理されます:

- **保存**: デフォルトでは`~/.qwen/mcp-oauth-tokens.json`（プレーンテキスト、モード0600）に保存されます。`QWEN_CODE_FORCE_ENCRYPTED_FILE_STORAGE=true`が設定されている場合、Qwen Codeは利用可能な場合はキーチェーンバックのストレージを使用するか、AES-256-GCMで暗号化された`~/.qwen/mcp-oauth-tokens-v2.json`を使用します。
- **更新**: 期限切れになった場合（リフレッシュトークンが利用可能な場合）
- **検証**: 各接続試行の前

> [!WARNING]
> デフォルトでは、OAuthトークンは暗号化されずにディスクに保存されます。共有マシンまたはマルチユーザーマシンでは、`QWEN_CODE_FORCE_ENCRYPTED_FILE_STORAGE=true`を設定して認証情報を保護してください。

Qwen Code内の`/mcp`ダイアログを使用して、MCPサーバーを検査し、認証を対話的に管理します。

### ツールのフィルタリング（サーバーごとのツールの許可/拒否）

`includeTools` / `excludeTools`を使用して、サーバーによって公開されるツールを（Qwen Codeの観点から）制限します。

例: いくつかのツールのみを含める:

```json
{
  "mcpServers": {
    "filteredServer": {
      "command": "python",
      "args": ["-m", "my_mcp_server"],
      "includeTools": ["safe_tool", "file_reader", "data_processor"],
      "timeout": 30000
    }
  }
}
```

### グローバル許可/拒否リスト

`settings.json`の`mcp`オブジェクトは、すべてのMCPサーバーに対するグローバルルールを定義します:

- `mcp.allowed`: MCPサーバー名（`mcpServers`のキー）の許可リスト
- `mcp.excluded`: MCPサーバー名の拒否リスト

どちらのリストもグロブパターンをサポートしています。`*`は任意の文字列に、`?`は1文字にマッチします（例: `"*puppeteer*"`は名前が`puppeteer`を含むすべてのサーバーにマッチ）。グロブ文字を含まないエントリは完全に一致します。サーバーが両方のリストにマッチする場合、`mcp.excluded`が優先されます。

safeモードとbareモード以外では、組み込みのファーストパーティランタイムサーバー`channel_loop`は`mcp.excluded`のグロブワイルカードの対象外です。それを無効にするには、`mcp.excluded`に正確な`"channel_loop"`エントリを追加してください。safeモードとbareモードでは、設定からの`mcp.excluded`がスキップされます。それらのモードでは`--disable-mcp-server channel_loop`を使用してください。`mcp.allowed`リストは設定されたサーバーを通常通りフィルタリングします。

例:

```json
{
  "mcp": {
    "allowed": ["my-trusted-server", "*-internal"],
    "excluded": ["experimental-server"]
  }
}
```

## トラブルシューティング

- **`qwen mcp list`でサーバーが「Disconnected」と表示される**: URLまたはコマンドを確認してください。スタンドアロンのプローブは`timeout`や`discoveryTimeoutMs`に関係なく10秒の固定接続デッドラインを持ちます。サーバーの起動にそれ以上かかる場合は、依存関係を事前にインストールするか、実行中のセッションで`/mcp`を使用して状態を確認してください。セッションの検出もタイムアウトする場合は、[`discoveryTimeoutMs`](#per-server-discoverytimeoutms)を増やしてください。
- **Stdioサーバーが起動しない**: 絶対パスの`command`を使用し、`cwd`/`env`を再確認してください。
- **JSON内の環境変数が解決されない**: Qwen Codeが実行されている環境（シェルとGUIアプリの環境は異なる場合があります）にそれらが存在することを確認してください。

## リファレンス

### settings.jsonの構造

#### サーバー固有の設定（mcpServers）

`settings.json`ファイルに`mcpServers`オブジェクトを追加します:

```json
// ... ファイルには他の設定オブジェクトが含まれます
{
  "mcpServers": {
    "serverName": {
      "command": "path/to/server",
      "args": ["--arg1", "value1"],
      "env": {
        "API_KEY": "$MY_API_TOKEN"
      },
      "cwd": "./server-directory",
      "timeout": 30000,
      "trust": false
    }
  }
}
```

設定プロパティ:

必須（以下のいずれか）:

| プロパティ  | 説明                                            |
| --------- | ------------------------------------------------------ |
| `command` | Stdioトランスポートの実行ファイルへのパス             |
| `url`     | SSEエンドポイントURL（例: `"http://localhost:8080/sse"`） |
| `httpUrl` | HTTPストリーミングエンドポイントURL                            |

オプション:

| プロパティ               | 型/デフォルト                 | 説明                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `args`                 | array                        | Stdioトランスポートのコマンドライン引数                                                                                                                                                                                                                        |
| `headers`              | object                       | `url`または`httpUrl`を使用する場合のカスタムHTTPヘッダー                                                                                                                                                                                                                 |
| `env`                  | object                       | サーバープロセスの環境変数。値は`$VAR_NAME`または`${VAR_NAME}`構文を使用して環境変数を参照できます                                                                                                                                |
| `cwd`                  | string                       | Stdioトランスポートの作業ディレクトリ                                                                                                                                                                                                                             |
| `timeout`              | number<br>(default: 600,000) | ミリ秒単位の要求タイムアウト（デフォルト: 600,000ミリ秒 = 10分）                                                                                                                                                                                                 |
| `versionNegotiation`   | `"auto" \| "legacy"`<br>(default: `"legacy"`) | `"auto"`は接続前に使い捨てのStdioプロセスまたはStreamable HTTPサーバー（`httpUrl`）をプローブします。SSE（`url`）はレガシーハンドシェイクを使用します。`httpUrl`は`url`よりも優先されます。デフォルトの`"legacy"`はネゴシエーションをスキップします。 |
| `trust`                | boolean<br>(default: false)  | `true`の場合、信頼されたワークスペース内でこのサーバーのツール呼び出し確認をバイパスします（デフォルト: `false`）                                                                                                                                                                              |
| `includeTools`         | array                        | このMCPサーバーから含めるツール名のリスト。指定した場合、ここにリストされているツールのみがこのサーバーから利用可能になります（許可リスト動作）。指定しない場合、デフォルトですべてのツールが有効になります。                                       |
| `excludeTools`         | array                        | このMCPサーバーから除外するツール名のリスト。ここにリストされているツールは、サーバーによって公開されていてもモデルが利用できません。<br>注: `excludeTools`は`includeTools`よりも優先されます。ツールが両方のリストにある場合、除外されます。 |
| `targetAudience`       | string                       | アクセスしようとしているIAP保護アプリケーションで許可リストに登録されているOAuthクライアントID。`authProviderType: 'service_account_impersonation'`と併用します。                                                                                                         |
| `targetServiceAccount` | string                       | 偽装するGoogle Cloudサービスアカウントのメールアドレス。`authProviderType: 'service_account_impersonation'`と併用します。                                                                                                                              |

### MCP Appリソース制限

MCP Appは、デフォルトの1 MiBより大きなバンドルHTMLを返したり、デフォルトの10秒より長く読み込みに時間がかかったりすることがあります。`settings.json`で、より多くの余裕が必要なサーバーのみを設定してください:

```json
{
  "mcpServers": {
    "amplitude": {
      "httpUrl": "https://mcp.amplitude.com/mcp",
      "appResourceMaxBytes": 4194304,
      "appResourceTimeoutMs": 120000
    }
  }
}
```

Amplitudeは引き続きOAuth認証を必要とします。これらの設定は、追加のApp bridge機能を有効にしたり、すべてのAppが互換性があることを保証するものではありません。

- `appResourceMaxBytes`: UTF-8バイト単位の最大デコード済みHTMLサイズ。デフォルトは1,048,576（1 MiB）; 1〜4,194,304バイト（4 MiB）にクランプされます。
- `appResourceTimeoutMs`: 明示的に設定された場合、ツール実行とは独立したリソース読み込みのデッドライン; 100〜120,000ミリ秒にクランプされます。オーバーライドがない場合、デッドラインは一般的な`timeout`と10,000ミリ秒の小さい方になります。
- 有限値は切り捨てられ、クランプされます。数値以外または非有限値はデフォルトに戻ります。キャンセルは設定されたどの制限でも有効です。

制限の失敗は、成功したツール結果を保持し、該当する設定キーを含む警告を表示します。大きなHTMLはモデルコンテキストの外に保持され、保持されるトランスクリプトとリプレイサイズが増加します。サイズチェックはSDKがレスポンスを読み込んだ**後**に行われます; ネットワーク転送やピークメモリを制限するものではありません。これら2つの制限設定はサンドボックスやCSPを変更しません。

App HTMLはデーモンが支えるWebShellセッションと、記録されたトランスクリプトのリプレイでのみマウントされます。ターミナルとヘッドレスセッションは代わりにフォールバックテキストをレンダリングするため、これらのキーは警告テキスト、フェッチコストとレイテンシ、および保持されるトランスクリプトサイズのみを変更します。

これらのキーは、サーバーを宣言するのと同じソースに設定してください。設定ソースはフィールドをマージするのではなく、優先順位によってサーバーオブジェクト全体を置き換えるため、別のファイルに追加された同じ名前のエントリは、元のサーバーの制限を調整するのではなく、元のサーバーをシャドウします。

<a id="qwen-mcp-cli"></a>

### qwen mcpによるMCPサーバーの管理

`settings.json`を手動で編集してMCPサーバーを設定することもできますが、CLIを使用する方が通常は高速です。

#### サーバーの追加（qwen mcp add）

```bash
qwen mcp add [options] <name> <commandOrUrl> [args...]
```

| 引数/オプション             | 説明                                                         | デフォルト                                | 例                                                            |
| --------------------------- | ------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| `<name>`                    | サーバーの一意の名前。                                       | —                                      | `example-server`                                                   |
| `<commandOrUrl>`            | 実行するコマンド（`stdio`用）またはURL（`http`/`sse`用）。 | —                                      | `/usr/bin/python` または `http://localhost:8`                          |
| `[args...]`                 | `stdio`コマンドのオプションの引数。                           | —                                      | `--port 5000`                                                      |
| `-s`, `--scope`             | 設定スコープ（`user`または`project`）。                              | `user`                                 | `-s user`                                                          |
| `-t`, `--transport`         | トランスポートタイプ（`stdio`、`sse`、`http`）。                            | `stdio`                                | `-t sse`                                                           |
| `-e`, `--env`               | 環境変数を設定します。                                          | —                                      | `-e KEY=value`                                                     |
| `-H`, `--header`            | SSEおよびHTTPトランスポートのHTTPヘッダーを設定します。                       | —                                      | `-H "X-Api-Key: abc123"`                                           |
| `--timeout`                 | 接続タイムアウトをミリ秒で設定します。                             | —                                      | `--timeout 30000`                                                  |
| `--trust`                   | サーバーを信頼します。信頼されたワークスペースでの確認をスキップします。         | — (`false`)                            | `--trust`                                                          |
| `--description`             | サーバーの説明を設定します。                                 | —                                      | `--description "Local tools"`                                      |
| `--include-tools`           | 含めるツールのカンマ区切りリスト。                         | すべてのツールが含まれる                     | `--include-tools mytool,othertool`                                 |
| `--exclude-tools`           | 除外するツールのカンマ区切りリスト。                         | なし                                   | `--exclude-tools mytool`                                           |
| `--oauth-client-id`         | MCPサーバー認証用のOAuthクライアントID。                      | —                                      | `--oauth-client-id your-client-id`                                 |
| `--oauth-client-secret`     | MCPサーバー認証用のOAuthクライアントシークレット。                  | —                                      | `--oauth-client-secret your-client-secret`                         |
| `--oauth-redirect-uri`      | 認証コールバック用のOAuthリダイレクトURI。                     | `http://localhost:7777/oauth/callback` | `--oauth-redirect-uri https://your-server.com/oauth/callback`      |
| `--oauth-authorization-url` | OAuth認可URL。                                            | —                                      | `--oauth-authorization-url https://provider.example.com/authorize` |
| `--oauth-token-url`         | OAuthトークンURL。                                                    | —                                      | `--oauth-token-url https://provider.example.com/token`             |
| `--oauth-scopes`            | OAuthスコープ（カンマ区切り）。                                     | —                                      | `--oauth-scopes scope1,scope2`                                     |
> `--oauth-*` フラグは `--transport sse` および `--transport http` にのみ適用されます。`--transport stdio` と組み合わせて使用することはできません。

#### サーバーの削除 (`qwen mcp remove`)

```bash
qwen mcp remove <name>
```
