# セッションライフサイクルとID

## 概要

デーモンの**セッション**は、1つのACP `sessionId` に紐付けられた1つの論理的な会話です。ブリッジはセッションごとに `SessionEntry` を維持し（[`03-acp-bridge.md`](./03-acp-bridge.md) を参照）、ACP子プロセス接続とHTTP側の状態管理（プロンプトFIFO、モデル変更FIFO、イベントバス、保留中の権限、アタッチされたクライアント、ハートビート、復元状態、ターミナルフレームのトームストーン）を結合します。

デーモンの**クライアント**は `X-Qwen-Client-Id` によって識別されます。これは、HTTP呼び出し元がリクエストに付与する、デーモンによって検証される不透明な文字列です。ブリッジはどのクライアントがどのセッションにアタッチされているかを追跡し、発信元クライアントIDを使用して `designated` 権限ポリシー、監査証跡、およびイベントの属性付けを制御します。

本ドキュメントでは、すべてのセッションライフサイクルの遷移（create / attach / load / resume / close / die / evict）と、デーモンが公開するすべてのID関連インターフェースについて説明します。

## 責務

- セッションの作成、アタッチ、復元、および回収。
- `X-Qwen-Client-Id` を検証し、不正な形式のIDを拒否する。
- セッションごとに複数のアタッチされたクライアントを追跡する（`clientIds: Map<string, count>`、`attachCount`）。
- 送信イベントに `originatorClientId` を付与する。
- ダッシュボードでどのクライアントがまだ接続されているかを把握できるようにハートビートを実行する。
- オペレーターが `PATCH /session/:id/metadata` を介して設定するセッションメタデータ（`displayName`）を公開する。
- ターミナルフレームの発行（`session_died`、`session_closed`、`client_evicted`、`stream_error`）を制御する。

## アーキテクチャ

| 懸念事項                   | ソース                                                       | 備考                                                                                     |
| ------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `SessionEntry`            | `packages/acp-bridge/src/bridge.ts`                          | セッションごとの構造体。全フィールド一覧は [`03-acp-bridge.md`](./03-acp-bridge.md) を参照。  |
| `BridgeSession` (public)  | `packages/acp-bridge/src/bridgeTypes.ts`                     | HTTPハンドラに返される `{ sessionId, workspaceCwd, attached, clientId?, createdAt? }`。 |
| `BridgeSessionState`      | `packages/acp-bridge/src/bridgeTypes.ts`                     | エントリに `restoreState` としてキャッシュされる `LoadSessionResponse \| ResumeSessionResponse`。     |
| `DaemonSession` (SDK)     | `packages/sdk-typescript/src/daemon/types.ts`                | `{ sessionId, workspaceCwd, attached, clientId?, createdAt? }`。                           |
| Client-id validation      | `packages/acp-bridge/src/bridge.ts` (around `spawnOrAttach`) | パターン `[A-Za-z0-9._:-]{1,128}`。不正な形式の場合は `InvalidClientIdError`。                    |
| Session disconnect-reaper | `packages/cli/src/serve/server.ts`                           | `attachCount` + `spawnOwnerWantedKill` を使用して、スポーンオーナーの切断を追跡する。               |

### 状態マシン

```mermaid
stateDiagram-v2
    [*] --> SpawnInProgress: POST /session
    SpawnInProgress --> Live: newSession 成功
    SpawnInProgress --> [*]: 初期化失敗 / スポーンエラー
    Live --> Live: attach (sessionScope=single、attachCount を増加)
    Live --> Live: detach (attachCount を減少)
    Live --> RestoreInProgress: POST /session/:id/load または /resume
    RestoreInProgress --> Live: restoreState がエントリにキャッシュされる
    RestoreInProgress --> Live: RestoreInProgressError (待機者を統合)
    Live --> Closed: DELETE /session/:id (最後のクライアント) または確認済みワークスペースランタイムの停止
    Live --> Died: 確認済みワークスペース停止外のACP子プロセスの終了 / channel.exited、またはデーモンシャットダウン
    Closed --> [*]: session_closed ターミナルフレーム
    Died --> [*]: session_died ターミナルフレーム
```

### アタッチ vs スポーン

`sessionScope: 'single'`（デフォルト）では、ブリッジの `defaultEntry` は接続するすべてのクライアントで共有されます。`defaultEntry` が既に存在する状態で `POST /session` が到着した場合、新しいACP子プロセスをスポーンせずに `attached: true` を返します。ブリッジは同期的に `attachCount` を増加させ、呼び出し元の `X-Qwen-Client-Id` を `clientIds` に登録します。

`sessionScope: 'thread'` では、各スレッドが個別のセッションを作成できます。呼び出し元は引き続き `maxSessions` を遵守する必要があります。

### ID

`X-Qwen-Client-Id` は**任意**ですが、**強く推奨**されます。デーモンは呼び出し元に代わってこれを生成しません。クライアントは自分で選択し、リクエスト間で再利用することで、デーモンが投票の属性付け、イベントの監査、再接続の検出を行えるようにします。

各独立したコントローラーは、個別の安定した ID を使用する必要があります。Web Shell は互換性のために歴史的な `webui_` プレフィックスを保持しています。ホストと埋め込み WebShell は、意図的に 1 つの論理コントローラーとして動作する場合のみ ID を共有すべきです。一度共有すると、デーモンログはどちらがリクエストを発信したかを区別できなくなります。

検証ルール:

- 文字セット: `[A-Za-z0-9._:-]`。
- 長さ: 1〜128。
- このセット外: `InvalidClientIdError` (`400`)。

デーモンは、以下の条件を満たす場合に送信SSEイベントへ `originatorClientId` を付与します。

1. イベントをトリガーしたリクエストに `X-Qwen-Client-Id` が含まれており、かつ
2. そのIDが現在セッションの `clientIds` セットに登録されており、かつ
3. セッションに `activePromptOriginatorClientId` が設定されている（インラインの `sessionUpdate` と `permission_request` は、アクティブなプロンプトから発信元を継承します）。

匿名の呼び出し元（`X-Qwen-Client-Id` なし）は `first-responder` ポリシーで正常に動作します。`designated` は `permission_forbidden{ reason: 'designated_mismatch' }` で投票を拒否します。`consensus` は、投票者が発行時の `votersAtIssue` スナップショットに含まれていないため、同じ `forbidden` 理由で拒否します。匿名のループバック投票者を受け入れる唯一のポリシーは `local-only` です。

## ワークフロー

### 作成またはアタッチ

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant R as POST /session
    participant B as Bridge.spawnOrAttach
    participant CH as ACP child

    C->>R: POST /session<br/>X-Qwen-Client-Id: alice<br/>{cwd, sessionScope?}
    R->>R: clientId パターンの検証
    R->>B: spawnOrAttach({cwd, sessionScope, clientId})
    alt single スコープ + defaultEntry が存在
        B->>B: attachCount を増加; clientId を登録
        B-->>R: {sessionId, attached: true, restoreState?}
    else cold
        B->>CH: spawn + ACP initialize + newSession
        CH-->>B: sessionId
        B->>B: SessionEntry を構築; byId に登録
        B-->>R: {sessionId, attached: false}
    end
    R-->>C: 200 { sessionId, attached, ... }
```

### ロード / 再開

`POST /session/:id/load` — 永続化されたセッションを復元し、現在のバウンドされたリプレイスナップショットウィンドウを返します（`session/load` 通知またはレスポンスモードのリプレイは、レスポンスが返る前にシードされます）。
`POST /session/:id/resume` — リプレイなしで復元します（`connection.unstable_resumeSession`。安定版の `session_resume` デーモンケーパビリティの下で公開されます。`unstable_session_resume` は非推奨のエイリアスとして残っています）。

両者とも:

1. チャネル上のセッションごとの `pendingRestoreIds` セットを使用して、並行する復元呼び出しを統合します（`RestoreInProgressError`）。
2. エントリに `restoreState` をキャッシュし、後からアタッチするクライアントが元の復元者と同じペイロードを取得できるようにします。

永続化された Part 4A ワークツリーセッションでは、復元はこのライフサイクルの整合性ガード付き拡張となります。サイドカーは要求されたワークスペースルートを明示的に識別し、チェックアウトは対応する `.qwen/worktrees/` ディレクトリ以下に正規に包含されている必要があり、そのマーカーは復元されたセッション ID と正確に一致する内容を持つシングルリンクの通常ファイルでなければなりません。デーモンは、これらのチェックを経た後でのみ、アイドル状態の復元済み子プロセスを再配置します。アクティブな子プロセスは、報告された cwd がすでにワークツリーと等しい場合にのみ受け入れられます。報告された cwd が存在しないか他の場所にあるアクティブな子プロセスは、プロンプト実行中に再配置される代わりに fail closed となります。ただし、復元プロンプトを遅延できなかったコールドリストア（`suppressWorktreeContextRestore` がオフのため、ブリッジが質問をパークせず再発行した場合）は例外であり、pre-4B の結果を保持します。つまり、`worktreeState` なしで正規のワークツリーメタデータを返し、再配置されずにセッションは存続します。再配置および受け入れのレスポンスは、`worktreeState: "persisted-v1"` を含む正規のワークツリーメタデータを返します。`supersededBy` を持つサイドカーは復元されません。ルートは置換セッション ID とともに `409 worktree_session_superseded` を返します。この分類はマーカーの読み取り前にそのリンクのみから決定されるため、呼び出し元はその ID のロードが成功して初めてリダイレクトし、状態管理を修復します。プレコミット段階で中断された転送は、マーカーオーナーではない置換を指名します。この置換は自身を復元できず、リトライされたリセットによって回収されます。`supersedes` リンクが古いサイドカーと一致するもののマーカーが移動していない（または存在しない）復元済みの置換は、`409 worktree_reset_interrupted` を返します。その修復方法は、置換されたセッションに対してリセットをリトライすることです。一致するリンクペアがない状態でマーカーが存在しない場合は、`409 worktree_marker_missing` を返します。その修復方法は、復元の再トライではなくタスクのリセットです。どの復元パスもマーカーを再作成しないためです。中断の分類が最初にチェックされます。復元は、ブリッジ復元の前に、最初のサイドカー読み取りからキーイングされた、チェックアウトごとの所有権ロック（以下のリセットが保持するルートロック）を取得します。セッション自身のサイドカーに対する後のルート読み取りで、別のチェックアウトを指名する Part 4A サイドカーが見つかった場合、または最初の読み取りがロックを取得しなかった場合（サイドカーが当時存在しなかった、レガシー、または無効だったため）に任意の Part 4A サイドカーが見つかった場合は、その読み取りからの分類や証明ではなく `500` で復元が fail closed となります。マーカーが読み取られる時点でロックされたパス以外に解決されるチェックアウトも同様に失敗します。その `500` は型付きの `code` を保持せず、リトライは読み取りが一致した時点でロックの下で分類を行います。レガシーサイドカーを見つける後の読み取りはこのチェックによって拒否されません。無効な Part 4A 状態は、既存のアタッチをデタッチするか、`requireZeroAttaches` によってコールドリストアをキルします。サイドカーが存在しない場合も同様に証明を提供しません。有効な復元ソースが Channel 所有である場合、ルートは Part 4A または分類不可能なサイドカー状態に対する ACP エージェントのベストエフォートクリーンアップを抑制し、検証失敗時に不確実なチェックアウト証拠を保持します。永続化されたソースメタデータが優先されます。存在しない場合は、load/resume リクエストが有効なソースを提供します。`workspaceCwd` を持たない構造的に有効なレガシーサイドカーは、代わりに既存のベストエフォートエージェントリストアを保持します。これは要求されたワークスペースルートまたはその Git リポジトリのトップレベルのいずれかを識別する必要があり、マーカー証明なしで包含チェックされ、エージェントによってクリーンアップされる場合があり、`worktreeState` なしで `worktree` を返す場合があります。この明示的なレガシー互換性のケースを除き、有効な復元ソースが Channel 所有でないセッションのみが、ルート検証前に既存のベストエフォートクリーンアップを保持します。

ワークツリー所有権の移転（`POST /session/:id/worktree-reset`、`session_worktree_reset_v1` でアドバタイズされる）は、Channel タスクのリセットのためにこのライフサイクルを拡張します。デーモンはルートワークスペースに新しいスレッドスコープの置換をスポーンし、検証済みのチェックアウト内に再配置し、サイドカーペアをリンクします（まず古いセッションに `supersededBy`、次に置換に `supersedes`）。その後、チェックアウトごとのルートロックと、プロンプトの受け入れおよびチェックアウト内で作業を開始またはセッション cwd を移動する他の7つのライター（rewind、cwd 変更、branch、fork、shell、goal control、workflow-task action）をフェンスする受け入れバリアの下で（リリースと停止パスは設計上フェンスされないままです）、マーカーを置換に切り替え、置換されたセッションのクライアント登録とインメモリワークツリー関連を切断します。切断は、置換されたセッションが実際に消えたかどうかを報告します。子プロセスがまだバックグラウンド作業を保持している生存者は、バリアを armed 状態のまま保持し、ログに記録され、成功レスポンスで覆い隠されるのではなく `supersededSessionLive: true` として呼び出し元に報告されます。転送中に置換されたセッションで受け入れられたフェンス済みライターは、`409 worktree_reset_active` で拒否されます。リトライがどのクラッシュウィンドウをロールバックし、どれがオペレーター修復のために fail closed となるかを含む完全な失敗分類は、`qwen-serve-protocol.md` のルートとともにドキュメント化されています。

### ハートビート

`POST /session/:id/heartbeat` は `clientId` に関係なく `sessionLastSeenAt` を更新します。リクエストに登録済みの `X-Qwen-Client-Id` が含まれている場合、`clientLastSeenAt.set(clientId, Date.now())` も更新されます。クライアントごとのエビクトはv1では**実装されていません**。取り消しはF-series Wave 5で予定されています。現在、ハートビートはダッシュボードと、PR 24で予定されている今後の取り消しポリシーに対する可観測性を提供します。

### メタデータ

`PATCH /session/:id/metadata` は `{displayName?}` を受け付けます。検証:

- 最大長: `MAX_DISPLAY_NAME_LENGTH = 256`。
- 制御文字を含めてはなりません（`hasControlCharacter` はコードポイント ≤ 0x1f または == 0x7f を拒否します）。
- 違反した場合は `InvalidSessionMetadataError` (`400`)。

更新が成功すると、`session_metadata_updated` がすべてのサブスクライバーに配信されます。

### 終了

ワークスペースの drain または置換中、セッションオーナーのルーティングは、古いランタイムのシャットダウンが完了するまで `503 workspace_runtime_unavailable` を返します。早期のブリッジ削除イベントやベストエフォートのキルシグナルでは、そのオーナーシップはクリアされません。すでにランタイムを解決済みのクローズリクエストも、ブリッジのシャットダウンが開始されている場合は、ブリッジがセッションマップをクリアした後でも `503 workspace_draining` を返します。シャットダウンの失敗はオーナーを unavailable のままにします。コミット前の drain をキャンセルすると通常のルーティングが復元されます。

`DELETE /session/:id` はクローズが成功すると `204` を返します。`404 session_not_found` は現在のデーモンに存在しないことのみを示し、以前のデーモンプロセスの子プロセスが終了したことの証明にはなりません。`404 session_closing` は別のクローズがまだ進行中であることを意味します。

| ターミナルフレーム   | トリガー                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session_closed` | `DELETE /session/:id`（client_close）、プログラムによるクローズ、または確認済みワークスペースランタイムの停止（`cause: workspace_runtime_stop`）。停止関連の致命的な終了は `persistenceUnconfirmed: true` も保持します。                                                                       |
| `session_died`   | 確認済みワークスペース停止外の `channel.exited`（クラッシュまたはデーモン開始のキル、例: unknown-close-outcome リカバリ）、またはデーモンシャットダウン（`reason: daemon_shutdown`、チャネル終了なしで発行）。OS の終了パスが使用された場合は `exitCode?` + `signalCode?` を保持します。 |
| `client_evicted` | EventBusでのサブスクライバーごとのキューオーバーフロー（[`10-event-bus.md`](./10-event-bus.md) を参照）。セッションレベルの終了ではなく、このサブスクライバーのみがクローズされます。 |
| `stream_error`   | SubscriberLimitExceededError またはその他のルートレベルのストリーム障害。                                                                                             |

保留中の権限は、すべての終了パスで `mediator.forgetSession(sessionId)` を介して `{kind:'cancelled', reason:'session_closed'}` として解決されます。

### 切断レパーガード

スポーンを所有するクライアントのHTTPレスポンスを書き込めない場合（ハンドシェイク中にTCPリセットが発生した場合など）、ルートは `killSession({ requireZeroAttaches: true })` を呼び出します。他のクライアントがすでにアタッチされている場合（`attachCount > 0`）、ガードはショートサーキットし、セッションは存続します。`spawnOwnerWantedKill = true` を設定すると意図が保持されるため、後で `attachCount` を 0 に戻す `detachClient()` が遅延回収を完了します。これがなければ、高速に切断されるスポーンオーナーは、再接続のたびに正常なセッションを破棄してしまうことになります。

## 状態とライフサイクル

ライフサイクルに重要な `SessionEntry` フィールド:

| フィルダ                            | 型                  | 意味                                                                          |
| -------------------------------- | --------------------- | -------------------------------------------------------------------------------- |
| `clientIds`                      | `Map<string, number>` | 登録済みクライアントID → 登録参照カウント。                                  |
| `attachCount`                    | `number`              | このエントリに対して `spawnOrAttach` が `attached: true` を返した回数。                  |
| `activePromptOriginatorClientId` | `string?`             | 現在実行中のプロンプトの発信元。                                     |
| `restoreState`                   | `BridgeSessionState?` | 遅れてアタッチするクライアントが一貫したペイロードを参照できるようにキャッシュされた load/resume レスポンス。           |
| `spawnOwnerWantedKill`           | `boolean`             | 遅延回収のトームストーン（上記のdisconnect-reaperを参照）。                           |
| `sessionLastSeenAt`              | `number?`             | 任意のクライアントからの最新のハートビート（エポックミリ秒）。                              |
| `clientLastSeenAt`               | `Map<string, number>` | クライアントごとのハートビート。                                                            |
| `pendingPermissionIds`           | `Set<string>`         | 現在保留中のACP requestIds。キャンセル/クローズ時に cancelled として解決するために使用されます。 |

## 依存関係

- ACPレイヤー: `connection.newSession`、`connection.unstable_resumeSession`、`connection.loadSession`。
- 周辺のブリッジアーキテクチャについては [`03-acp-bridge.md`](./03-acp-bridge.md) を参照。
- 発信元 + ID がどのようにポリシー決定を駆動するかについては [`04-permission-mediation.md`](./04-permission-mediation.md) を参照。
- ターミナルフレームの配信については [`10-event-bus.md`](./10-event-bus.md) を参照。

## 追加のセッションエンドポイント

これらのエンドポイントは基本のライフサイクルインターフェースを拡張します:

### ノンブロッキングプロンプト（`non_blocking_prompt` 機能タグ）

`POST /session/:id/prompt` は、プロンプトが完了するまでブロックするのではなく、`{ promptId, lastEventId }` を含むHTTP **202** を返すようになりました。実際の結果はSSE上で `turn_complete` / `turn_error` として到着し、`promptId` フィールドがそれらのイベントと202レスポンスを関連付けます。`DaemonSessionClient.prompt()` は、アクティブなイベントサブスクリプションを持っている場合に自動的にノンブロッキングパスを使用し、SSEストリームからの結果を透過的にマッチングします。

### セッションリキャップ（`session_recap`、`session_recap_cached` 機能タグ）

`POST /session/:id/recap` は、高速モデルに対して「どこまでやったか」を要約した1行のサマリーを要求します。これは `{ sessionId, recap: string | null, outcome?, contentVersion? }` を返します。`null` は可視履歴が短すぎるか、モデルが利用できなかったか、モデルが一時的に失敗したか、リクエストがキャンセルされたことを意味します。このエンドポイントはベストエフォート型です。`session_recap_cached` をアドバタイズするデーモンでは、`{ "trigger": "automatic" }` を送信すると、変更されていない可視ダイアログに対して前回の成功結果を再利用し、並行する生成を統合します。手動でリフレッシュする場合は `trigger` を省略します。ジェネレーターは、指示を含む8192 UTF-8バイトの入力テキストWithinで、最新の可視メッセージ最大30件を保持します。

### セッション BTW / 追加質問 (`session_btw` capability tag)

`POST /session/:id/btw` は、メインの会話フローを中断することなく、セッションコンテキストに対して一度限りの質問を行います。これはキャッシュパス上で `runForkedAgent` を使用して、ツールを使用しないシングルターンの LLM 呼び出しを行い、`{ sessionId, answer: string | null }` を返します。実装では `BTW_MAX_INPUT_LENGTH`、セッション間漏洩ガード、およびタイムアウト処理が強制されます。

### ストリーミング BTW（`session_btw_stream` 機能タグ）

`POST /session/:id/btw/stream` は `{ question, requestId, resume? }` を受け付け、蓄積された `answer` スナップショットと終端の `done` または `error` イベントを出力します。呼び出し前にこの独立したケーパビリティを確認してください。フラグがない場合は既存の JSON BTW API が使用されます。ストリーミングが開始されると、エラーは2回目の JSON リクエストをトリガーしてはなりません。ルートはライブセッションオーナーとその信頼境界を解決します。

サブスクライバーの切断は生成を継続します。同じリクエスト ID、質問、およびクライアント ID を再利用して、最新の保持されたスナップショットを受信します。SDK は、成功した HTTP レスポンスが観測されるまで `resume` なしでリトライし、その後 `resume: true` を使用します。再開時に保持された状態がない場合は 410 を返し、別の生成を開始することはできません。保持は最大 60 秒で、ランタイムキャッシュは最大 32 エントリを保持し、必要時に最も早く登録された終端エントリをエビクトします。アクティブなエントリはエビクトされません。`DELETE /session/:id/btw/stream/:requestId` は一致する生成を明示的にキャンセルします。どちらのルートもメインプロンプトを中断しません。入力制限、デッドライン、およびエラーコードについては[ワイヤ契約](../qwen-serve-protocol.md#post-sessionidbtwstream)を参照してください。

サイドリクエスト（レガシー BTW、リキャップ、ステートレス生成を含む）はローカル作業としてカウントされ、解決までアイドルクリーンアップや required-idle クローズを防止します。これは各ルートの既存のアーカイブ受け入れルールを変更するものではありません。ストリーミング BTW は、リクエスト登録中にのみ共有アーカイブ受け入れを保持するため、放棄されたサブスクライバーが生成ライフタイムの間その受け入れを保持し続けることはありません。

### シェルコマンドの実行

`POST /session/:id/shell` は、デーモンホスト上で直接シェルコマンドを実行し、LLM を経由しません。`user_shell_command` / `user_shell_result` イベントを介してセッション SSE バス上で出力をストリーミングし、コマンドと結果を LLM の会話履歴に注入します。レスポンスは `{ exitCode, output, aborted }` です。ライブのセカンダリワークスペースセッションの場合、単一の REST ルートはセッションオーナーを解決し、そのランタイムのブリッジ上で実行するため、コマンドは所有ワークスペースの cwd で開始されます。このルートはパスサンドボックスを提供しません。ワークスペース限定の ACP クライアントは、所有ワークスペース接続上で `_qwen/session/shell` を引き続き使用できます。

### セッションリワインド

`GET /session/:id/rewind/snapshots` と `POST /session/:id/rewind` は、所有するライブワークスペースランタイムを解決します。永続化されたセッションは、rewind 前にロードまたは再開する必要があります。Rewind は会話履歴を切り詰め、`edit` と `write_file` によって追跡されたファイルを選択的に復元します。シェルコマンド、Git、スクリプト、または手動の変更は元に戻しません。ファイルの復元はベストエフォート型のため、レスポンスは会話履歴がすでに移動した後でも `rewound: false` と `filesFailed[]` を報告する可能性があります。SDK の rewind 呼び出しは、クライアントがそうでない場合でも ACP トランスポートを使用している場合でも、常にオーナー認識 REST を使用します。これは、ミューテーションが厳格な REST 認証を保持する必要があるためです。

### セッションのデタッチ

`POST /session/:id/detach` は、`attachCount` をデクリメントすることで、クライアントをセッションから明示的にデタッチします。これ単体ではセッションを閉じません。デタッチ中の `X-Qwen-Client-Id` の残りのアタッチ参照カウントがゼロに達すると、デーモンは同じ `X-Qwen-Client-Id` でサブスクライブされた SSE イベントストリームもクローズします（匿名のサブスクライバー、残りのエコーされたアタッチ、および個別の兄弟クライアントは影響を受けません）。登録されたクライアント、ライブ SSE サブスクライバー、またはアクティブ/バックグラウンドの作業が残らなくなると（デタッチ直後または trailing サブスクライバーが切断された直後のいずれか）、アイドルセッションは自動クローズの対象となり、ワークスペース ACP 子プロセスは設定された `channelIdleTimeoutMs` ポリシーの下でアイドル回収の対象となります。`qwen serve` では、それ以外のアイドル状態のデタッチ済みセッション（trailing サブスクライバーが切断して登録済みクライアントが残っていない場合を含む）は、代わりに最大 `sessionPromptSettledCloseGraceMs`（デフォルト 300 秒 / 5 分）まで保持され、`maxDetachedRetainedSessions`（`qwen serve` では `clamp(Math.floor(maxSessions / 4), 4, 16)` から適応的に導出され、デフォルトの `maxSessions: 128` または `--max-sessions 64` で 16 を返す）によってキャップされます。再アタッチするとデタッチ保持マークがクリアされるため、次回のデタッチは新しいウィンドウから開始されます。デタッチ保持セットが満杯の場合、所有チャネルが破棄予定の場合、または `maxSessions` カウントが容量に達している場合は、即時クローズが維持されます。`maxSessions` での新しいスポーン、ロード、またはブランチは、`session_limit_exceeded` を返す前に、最も古いデタッチ保持対象のエントリをエビクトする場合があります。アクティブな作業または子プロセスから報告されたバックグラウンド作業は保持をブロックします。`observe` モードでのハード/クリティカルなメモリプレッシャーは、条件付きクローズガードを介してデタッチ保持エントリのみを解放します。明示的なクローズ/削除/アーカイブ、リセット、キル、およびランタイムシャットダウンは、即時のティアダウンセマンティクスを保持します。エンドポイントは 204 を返します。

### セッションの一括削除

`POST /sessions/delete` は `{ sessionIds: string[] }`（最大 100 個の ID）を受け取り、ブリッジセッションを閉じて、アクティブまたはアーカイブされたトランスクリプトファイルを削除します。同じ ID に対してアクティブな JSONL ファイルとアーカイブされた JSONL ファイルの両方が存在する場合、ハード削除は両方を削除するため、オペレーターは競合を解消できます。アクティブおよびアーカイブされたワークツリーのサイドカーをクリーンアップしますが、ファイル履歴のスナップショット、サブエージェントのトランスクリプト、およびランタイムのサイドカーはそのまま残します。回復力のために `Promise.allSettled` を使用し、`{ removed, notFound, errors }` を返します。

### セッションのアーカイブ

`POST /sessions/archive` は、非アクティブなセッションの JSONL ファイルを `chats/` から `chats/archive/` に移動します。対象のセッションがライブの場合、デーモンはまずセッションごとのアーカイブゲートに入り、ACP 子プロセスが `ChatRecordingService` をフラッシュする必要がある厳格なクローズを実行します。クローズまたはフラッシュが失敗した場合、アーカイブは JSONL をそのまま残します。

`POST /sessions/unarchive` は、アーカイブされた JSONL ファイルを `chats/` に戻します。これはストレージ状態の遷移に過ぎないため、クライアントはその後 `session/load` または `session/resume` を呼び出す必要があります。アーカイブされたセッションは load/resume に対して `409 session_archived` を返し、アーカイブ遷移と競合するミューテーションは `409 session_archiving` を返します。

空、破損、および孤立した通常のトランスクリプトファイルは、会話としてロードできない場合でも、これらのライフサイクル操作の対象となります。所有権の安全性チェックは意図的に fail closed となり、オペレーターの介入を要求することがあります。ライターが認定ハンドオフ証明をシールした後に変更されたファイルは、オペレーターがシールされたロックと変更されたバイトを解決するまで `SessionTranscriptChangedError` で失敗します。バウンドされた所有権読み取りウィンドウを超える JSON 形式の最初の物理レコードは、レコードが修復または削減されるまで `SessionTranscriptIdentityUnavailableError` で失敗します。非オブジェクト接頭辞を持つサイズ超過の破損レコードは対象のままです。解析可能な回復レコードには文字列の `sessionId` と `cwd` 所有権フィールドを含める必要があり、ローカル/外部のアーカイブ状態が混在する場合も fail closed となります。`session_storage_conflict_repair` がアドバタイズされている場合、アーカイブとアンアーカイブは `resolveConflicts: true` を受け付けます。アーカイブはアーカイブされたコピーを保持し、アンアーカイブはアクティブなコピーを保持します。このオプションがない場合、アクティブ/アーカイブの競合はどちらの永続化されたコピーも移動、削除、上書きせず、バッチの `errors` 配列で返されます。アーカイブは引き続き、競合を分類する前にライブセッションを厳格にクローズし、キューに入れられたレコードをアクティブなトランスクリプトにフラッシュする可能性があります。ワークスペース限定のライフサイクルルートは、以前の HTTP `409 session_conflict` レスポンスの代わりに、HTTP `200` バッチエンベロープを使用するようになりました。

`session_archive_idle_guard` がアドバタイズされている場合、アーカイブは `requireIdle: true` も受け付けます。所有ランタイムは、クローズ遷移に入る直前にセッションがアイドルであることを確認します。アクティブ、不明、またはサポートされていない作業はアクティブのまま残り、バッチの `errors` 配列で返されます。ライブ子プロセスがすでに回収されている永続化セッションは引き続きアーカイブできます。`session_delete_idle_guard` がアドバタイズされている場合、delete も同じ `requireIdle: true` ガードを受け付け、アクティブ、不明、またはサポートされていないセッションを `errors` 内でそのまま残します。バッチ全体の2つのリクエスト拒否が、セッションごとの削除開始前にバッチを失敗させることがあります。アクティブな Live Voice セッションは、3つのルートすべてで `409 live_session_active` で失敗します（バッチング前に除外）。受け入れ時に ID がすでにアーカイブ遷移中であるバッチは、どのセッションも削除せずに失敗します。`POST /sessions/delete` と `POST /workspaces/:workspace/sessions/delete` では `409 session_archiving` と `Retry-After: 5` を返し、`_qwen/sessions/delete` では `data.errorKind: "session_archiving"` を持つ JSON-RPC エラー（`httpStatus` や `Retry-After` なし）を返します。その受け入れ前チェック後にアーカイブ遷移が開始された場合、その ID は `200` レスポンスの `errors` 配列で報告されますが、バッチ内のそれ以前の ID はすでに削除されている可能性があるため、呼び出し元は `errors` 内の失敗した ID のみをリトライする必要があります。

### コンテキスト使用量 (`session_context_usage` capability tag)

`GET /session/:id/context-usage` は構造化されたコンテキストウィンドウの使用量を返します。`?detail=true` は、ツール、メモリ、およびスキルごとにグループ化された、より詳細な使用量を含みます。

### セッション統計 (`session_stats` capability tag)

`GET /session/:id/stats` は使用統計を返します。モデルメトリクス（入出力トークン、キャッシュの読み書き、総コスト）、ツールごとの呼び出し回数とレイテンシ、ファイル編集回数、およびライブセッションのスキルごとの呼び出し回数です。`skills` ブロックは、このセッション内のスキル本体のロードとスキルスラッシュコマンドのみを反映し、セッションをまたいだアクティビティの集計ではありません。

### セッションタスク (`session_tasks` capability tag)

`GET /session/:id/tasks` は、エージェントタスク、シェルタスク、モニタータスク、およびそれらのライフサイクル状態のバックグラウンドタスクのスナップショットを返します。別のサブエージェントによって生成されたエージェントエントリには、オプションの系統フィールド（`parentAgentId`、`parentName`、`depth`）が含まれるため、クライアントはネストされたサブエージェントをツリーとしてレンダリングできます。ペイロードの例は `qwen-serve-protocol.md` を参照してください。

`session_monitor_tool_correlation` ケーパビリティは、モニターエントリが `toolUseId` を持つことを追加で保証し、クライアントがトランスクリプトのツール呼び出しとそのタスク詳細を関連付けられるようにします。

### セッション LSP ステータス (`session_lsp` capability tag)

`GET /session/:id/lsp` は、デーモンクライアント向けにサニタイズされたセッションごとの LSP ステータスを返します。これには、有効化状態、集計されたサーバー数、利用不可/初期化状態、およびサーバーごとの `name`、`status`、`languages`、`transport`、`command`、`error` が含まれます。無効または利用不可の LSP は、トランスポートエラーではなく HTTP 200 のステータスデータとして表現されます。

### コンパクトリプレイ

`POST /session/:id/load` は、`compactedReplay?: BridgeEvent[]`、`liveJournal?: BridgeEvent[]`、`lifecycleReplay?: BridgeEvent[]`、`lifecycleReplayIncomplete?: boolean`、および `lastEventId?: number` を含むことができる `BridgeRestoredSession` を返すようになりました。オプションのライフサイクル補足は、永続化されたページをリフレッシュする際にインメモリリプレイウィンドウから最大1024のメタデータのみのフレームを含み、そのページと重複する場合があります。不完全フラグは、利用不可、degradation、または切り詰められたライフサイクルカバレッジを報告します。クライアントはリプレイされたライフサイクルレコードを冪等に適用しなければならず、開始を現在実行中の作業の証明とみなしてはなりません。誤ったフラグは完全な履歴を確立するものではありません。これらのフィールドは、ライブセッションのためのデーモンのバウンドされたインメモリリプレイウィンドウであり、完全なトランスクリプト API ではありません。デフォルトのウィンドウキャップはライブセッションあたり 4 MiB（`--compacted-replay-max-bytes`）で、起動は無効なキャップを拒否します。ハード上限は 256 MiB です。`compactedReplay` は `TurnBoundaryCompactionEngine` によって生成されます。ターンの境界で、連続するテキスト/思考ブロックを折りたたみ、ツール呼び出しシーケンスを最終状態に圧縮し、一時的なシグナルを破棄して、O(tokens) ログではなく O(turns) リプレイログを生成します（通常 25〜30 倍の削減）。古いリプレイエントリがそのバイトウィンドウから削除された場合、`compactedReplay[0]` は合成の ID なし `history_truncated` マーカーであり、`{reason: 'replay_window_exceeded', truncatedEvents, retainedEvents, maxBytes, truncatedTurns?, fullTranscriptAvailable: boolean}` を持ちます。`fullTranscriptAvailable` はケーパビリティフラグです。`true` はクライアントが `GET /session/:id/transcript` で完全な永続化トランスクリプトをページングできることを意味し、`false` はバウンドされたリプレイのみが利用可能であることを意味します。クライアントはそれをステータスとしてレンダリングし、保持されたリプレイを通常通り適用する必要があります。再同期ループをトリガーしてはなりません。

### ACP 子プロセスのプレヒート

`bridge.preheat()` は明示的な埋め込み利用者に引き続き提供されますが、`qwen serve` は互換性のため起動後に信頼されたプライマリ子プロセスのプリヒートも試みます。プリヒートの失敗は致命的ではなく、次のランタイムコマンドまたはセッションがリトライします。信頼されたセカンダリは初回使用時に起動します。ワークスペースランタイムは作業がアクティブな間子プロセスを所有します。すべてのセッションおよび管理リースが drain した後、`channelIdleTimeoutMs` が省略または 0 の場合子プロセスは即座に回収されます。プレーンなプリヒート自体は初回使用のために保持され、そのリパーを起動しません。正の設定遅延またはアクティブなキープアライブは、より長い残りのウィンドウの間子プロセスを再利用可能に保ちます。公開のワークスペースランタイムの `ensure` コマンドは更新可能な10分のワークスペースリースを追加します。成功した呼び出しごとに、チャネルがすでにライブな場合も含め、そのウィンドウがリセットされます。

## 設定

- `BridgeOptions.maxSessions`（デフォルト 128）— 上限。
- `BridgeOptions.sessionScope`（デフォルト `'single'`、オプションで `'thread'`）。
- `BridgeOptions.initializeTimeoutMs`（デフォルト 10s）— ACP 子プロセスの起動デッドライン（Channel ファクトリ + `initialize` ハンドシェイク）およびデフォルトのリクエストタイムアウト。
- `BridgeOptions.sessionRestoreTimeoutMs`（デフォルト 60s）— ACP `loadSession` / `unstable_resumeSession` のデッドライン。デフォルトは 60 秒で、明示的に設定された initialize タイムアウトはこれを上げることができますが、下げることはできません。
- `BridgeOptions.channelIdleTimeoutMs`（未設定または `0` はランタイムワークの drain 後に回収。ただしプレーンなプリヒートは初回使用のために保持される。正の値またはアクティブなキープアライブは回収を遅延させ、より長い遅延が優先される）。
- 機能タグ: `session_create`、`session_startup_config`、`session_id_override`、`session_scope_override`、`session_load`、`session_resume`、`unstable_session_resume`（非推奨のエイリアス）、`session_list`、`session_info`、`session_close`、`session_metadata`、`session_set_model`、`client_identity`、`client_heartbeat`、`session_recap`、`session_recap_cached`、`session_mod_rows`、`session_generation`、`session_btw`、`session_btw_stream`、`session_context_usage`、`session_tasks`、`session_monitor_tool_correlation`、`session_stats`、`session_lsp`、`session_resources`、`session_status`、`non_blocking_prompt`。

### ステートレス生成（`session_generation` 機能タグ）

`POST /session/:id/generate` は `{ "prompt": string }` を受け付け、`started`、オプションの `thinking`、`delta`、`done`、または `error` イベントを含むリクエストスコープの SSE ストリームを返します。リクエストは会話履歴を読み取らず、ターンを記録せず、ツールも公開しません。ACP 子プロセスは、利用可能な場合は有効な設定済みの高速モデルを使用し、そうでない場合はセッションのメインモデルを使用します。

## 注意点および既知の制限

- `connection.unstable_resumeSession` は ACP レイヤーではまだ不安定な場合がありますが、デーモンは `session_resume` でコミットされた v1 ルート契約を公開します。`unstable_session_resume` は、非推奨の互換性エイリアスとしてのみ保持されています。
- v1 には**クライアントごとのエビクションはありません**。セッションごとおよびサブスクライバーごとの終了のみです。取り消しポリシーは F-series Wave 5 / PR 24 です。
- `client_evicted` はセッションごとではなくサブスクライバーごとです。SSE サブスクライバーがエビクトされたクライアントは再接続できます。
- 匿名クライアント（`X-Qwen-Client-Id` なし）は、`designated` または `consensus` ポリシーの下で投票できません。

## 参照

- `packages/acp-bridge/src/bridge.ts`（SessionEntry の定義）
- `packages/acp-bridge/src/bridgeTypes.ts`（`HttpAcpBridge`、`BridgeSession`、`BridgeSessionState`）
- `packages/sdk-typescript/src/daemon/types.ts`（`DaemonSession`）
- `packages/sdk-typescript/src/daemon/DaemonSessionClient.ts`
- Wire 参照: [`../qwen-serve-protocol.md`](../qwen-serve-protocol.md)（ルートカタログ）。