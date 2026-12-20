# 認証・セキュリティモデル

## 概要

`qwen serve` はデフォルトではローカルデーモンであり、設定を誤ると露出対象となります。そのセキュリティモデルは**階層化**されており、設定ミスがあっても fail closed するようになっています。

1. **バインド** — ループバック以外のバインドには常にベアラーが付随します。オペレーターが提供する場合と、起動時に一度だけ生成・表示される一時的な 128-bit ベアラーの場合があります。起動が拒否されるのは、提供されたトークンソースが明示的に空/空白の場合、またはリクエストされた `localhost` がループバック外に解決されトークンソースが解決されない場合のみです（この場合はトークンが生成されません）。
2. **ベアラー認証** — `bearerAuth` ミドルウェアは、定数時間の SHA-256 比較で通常の API ルートを保護します（`/health` を除く）。通常のループバックバインドでは `/health` が例外です（`require_auth` を設定すると、そのエンドポイントもベアラーの背後に配置されます）。チャネル Webhook の入力は、`x-qwen-webhook-secret` で認証される別の pre-bearer ルートです。Web Shell のドキュメントおよびアセットルートは、すべてのモードで pre-auth のままです。
3. **ホストヘッダー許可リスト** — ループバックでは、`localhost`、`127.0.0.1`、`[::1]`、`host.docker.internal`、または正確なバインドされたループバックアドレス（ポート付き）のみが受け入れられます。ポート 80 または 443 でリッスンしている場合は、対応するポートなしの形式も受け入れられます。この許可リストは DNS リバインディングから防御します。Local Control LAN リスナーは例外であり、プライマリバインドに関わらず常にアドバタイズされたオーソリティの Host チェックを強制します。
4. **オリジン制御** — ランタイムアプリは常に可変許可リスト（`MutableOriginAllowlist`）上に `allowOriginCors` をインストールします。`--allow-origin <pattern>` のエントリがシードとなり、Local Control が有効な間は LAN オリジンを追加します。一致しないオリジンには 403 の拒否エンベロープが返されます。無条件の拒否ウォール（`denyBrowserOriginCors`）は、ランタイム起動前にリクエストに応答するブートストラップアプリにのみ残っています。
5. **ルートごとのミューテーションゲート** — strict ルートにはオペレーター権限が必要です。トークンなしのループバックプライマリリスナーは信頼されます。ベアラー認証されたリクエストおよびペアリングされた Local Control リクエストも資格を持ちます。信頼された権限なくこのゲートに到達したトークンなしのプライマリリクエストには、固有の `code: 'token_required'` エラーが返されます。不足または無効な設定済み資格情報およびペアリングされていない Local Control 資格情報は、リスナースコープのベアラーミドルウェアによってプレーンな `401 Unauthorized` で事前に拒否されます。
6. **デバイスフロー認証** — プロバイダー向けの独立した OAuth 面（`POST /workspace/auth/device-flow` + `GET/DELETE /:id`）。

このドキュメントでは、各レイヤーと、起動パスが強制する明示的な不変条件について説明します。

## 責任

- 安全でない構成での起動を拒否する。
- 通常の API リクエストを、設定時のベアラー経由でゲートする（ループバックの `/health` 例外が適用される）。チャネル Webhook の入力は独立した共有シークレットゲートの背後に保持し、ループバックの Host チェックとブラウザの Origin チェックを認証済みルートおよび例外ルートの前に保持する。
- Wave 4 ルートがオプトインするルートごとのミューテーションゲートを提供する。
- SSE イベント経由で可視化されるプロバイダー OAuth フローを駆動するデバイスフローレジストリをホストする。

## アーキテクチャ

### 起動時の拒否ルール

`run-qwen-serve.ts` 内:

```ts
// A non-loopback bind with neither --token nor QWEN_SERVER_TOKEN first
// generates an ephemeral 128-bit base64url bearer (16 random bytes, 22
// URL-safe characters; printed once at startup, rotated per process). The
// first refusal below therefore fires only when a token source was supplied
// but is explicitly empty/whitespace, or when the requested hostname resolves
// off-loopback (localhost pinned to a non-loopback address never generates).
// Generation is loopback-suppressed, so the second refusal is a loopback-only
// fail-fast: on a non-loopback bind the generated token already satisfies
// --require-auth.
if (!isLoopbackBind(opts.hostname) && !token) {
  throw new Error('Refusing to bind <host>:<port> without a bearer token. ...');
}
if (opts.requireAuth && !token) {
  throw new Error(
    'Refusing to start with --require-auth set but no bearer token configured. ...',
  );
}
```

トークンなしの allow-origin 設定はループバック HTTP(S) オリジンに限定されます。
非 HTTP(S) エントリは既存の処理が維持されます。

```ts
const parsed = parseAllowOriginPatterns(opts.allowOrigins);
if (parsed.allowAny && !token) {
  throw new Error(
    "Refusing to start with --allow-origin '*' but no bearer token configured. ...",
  );
}
if (findNonLoopbackHttpOrigin(parsed) && !token) {
  throw new Error(
    'Refusing to start with a non-loopback HTTP(S) --allow-origin but no bearer token configured. ...',
  );
}
```

これらの拒否はすべて明示的な起動失敗であり（stderr で表示されるか、埋め込み側にスローされます）、決して黙って行われることはありません。#3803 の脅威モデルは、デーモンがループバックを超えて無防備にバインドされることを黙認することを明示的に禁止しています。

`runQwenServe()` は `localhost` を一度だけ解決し、そのアドレスにリスナーをピン留めし、trusted-loopback オーソリティを公開する前に実際のリスナーアドレスを検証します。結果が `127.0.0.0/8` または `::1` の外側にある場合、トークンなしの起動は失敗し、リスナーを閉じます。`createServeApp()` はソケットを所有しないため、その呼び出し元は宣言されたループバックホスト名がループバックにのみバインドされることを引き続き保証する責任があります。宣言されたループバック以外の埋め込みは、strict ルート、セッションシェル、および Local Control ペアリングマテリアルを fail closed に保持します。また、構築時に空でないトークンなしで `requireAuth: true` を拒否するため、無効な強化設定の下で非 strict ルートが誤ってオープンのままになることはありません。

### ミドルウェアチェーン（HTTP リクエスト順序）

```mermaid
flowchart LR
    REQ[Request] --> LS["loopback self-origin strip<br/>(server/self-origin.ts)"]
    LS --> LOG["access-log middleware<br/>(DaemonLogger)"]
    LOG --> TID["inbound trace-id capture"]
    TID --> HA["hostAllowlist<br/>(loopback DNS-rebinding defense;<br/>primary gate passes through on<br/>non-loopback binds, Local Control<br/>keeps its own Host gate)"]
    HA --> SO["remote same-origin check<br/>(credential check + Origin strip)"]
    SO --> AO["allowOriginCors<br/>(mutable allowlist: --allow-origin<br/>patterns + Local Control LAN origin)"]
    AO --> H["pre-auth /health<br/>(loopback, unless --require-auth)"]
    H --> WH{"Channel webhook?"}
    WH -->|yes| WS["x-qwen-webhook-secret<br/>+ webhook rate/body limits"]
    WH -->|no| BA["bearerAuth"]
    BA --> RL["rate-limit middleware<br/>(when enabled)"]
    RL --> JSON["express.json<br/>(body parser)"]
    JSON --> TEL["daemonTelemetryMiddleware<br/>(OTel span)"]
    TEL --> MG["per-route: mutationGate<br/>(opt-in strict)"]
    MG --> HANDLER["route handler"]
```

`mutationGate` はルートごとのミドルウェアファクトリです（`createMutationGate` が `mutate()` を返します）。ルートは登録時に `mutate()` または `mutate({strict: true})` を呼び出します。グローバルな `app.use()` ミドルウェアではありません。アクセスログと inbound trace-id キャプチャはオリジンウォールと同じオリジン資格情報チェックの前に登録されるため、それらの 403/401 ショートサーキットは他の拒否と同様にログに記録され、ログ行は呼び出し元の trace id に結合されます。これらはどちらも `bearerAuth` よりも前にあるため、401 拒否もログに記録されます。ループバック Host 許可リストは pre-auth health ルートより前に登録されるため、DNS リバインディング防御がそれをカバーします。pre-auth `/health` はオリジンウォールの下に配置されます（クロスオリジンのプローブは CORS ヘッダーを持ちます）。アクセスログは finish ロガーをアタッチする前にパスによって `GET /health` と `POST */heartbeat` を例外処理するため、正確なパスの `GET /health` と `POST */heartbeat` プローブはどのマウント位置でもログに記録されず、それらの例外パスでのウォール拒否も同様にログに記録されません（`HEAD /health` と `GET /health/` は他のリクエストと同様にログに記録されます）。通常の API レート制限は `bearerAuth` の後、`express.json()` の前で実行されるため、認証済みのリクエストのみがカウントされ、制限を超えた場合は大きなボディがパースされる前に拒否されます。チャネル Webhook の入力はベアラー認証の前に分岐し、独自の共有シークレットチェック、ミューテーションティアレートチェック、および 1 MiB パーサーを適用します。

同一オリジン面は `server/self-origin.ts` 内の 2 つのミドルウェアで、別々にマウントされます。ループバックのみの `Origin` 削除はアクセスログより前にインストールされ（一致する `Origin` を削除するだけで、拒否することはありません）、`installRemoteSelfOriginMiddleware` は設定されたトークンを持つループバック以外のプライマリリスナー上で `allowOriginCors` の直前に実行されます。リモートの方は正規化された `Origin` を直接ソケットスキームと正規化された `Host` オーソリティに対して照合します（転送ヘッダーは参照されません）。一致する場合はベアラー認証してから `Origin` を削除するため、組み込み Web Shell の同一オリジン HTTP ミューテーションには `--allow-origin` が不要です。その pre-auth 述語（`web-shell-preauth.ts`）は、ブラウザのモジュールスクリプトフェッチが `Authorization` なしで `Origin` を持つため、シェルのエントリーポイント（`/`、`//`、`/assets*`、`/manifest.webmanifest`、`/sw.js`、`/mcp-app-sandbox`、正確な `/session/:id`、`/plugins`、`/channels`、`/channel-events`、`/live`、`/scheduled-tasks`、`/pr-watches`、`/goals`、`/artifacts`、および `/settings` ドキュメントナビゲーション）を資格情報チェックから例外化します。WebSocket アップグレードと TLS フロントプロキシの `https` オリジンはカバーされません。アップグレードゲートは独自の CSWSH ポリシー（ループバックオリジン、`--allow-origin` エントリ、または Local Control リスナー独自のオリジン）を保持し、プロキシの `https` オリジンはプレーンソケットのスキームと一致することはありません。

### `bearerAuth`

- **トークン未設定** → ミドルウェアは何もしません（ループバック開発者のデフォルト）。例外: Local Control **LAN リスナー**はリスナースコープであり、常にペアリングされた資格情報を要求します（`CredentialStore.isOpen` は `local-control` に対して true にならないため）、トークンなしのデーモンでもオープンになることはありません。
- **トークン設定済み** → 設定されたトークンを構築時に SHA-256 で一度ハッシュ化し、リクエストごとに候補をハッシュ化して `timingSafeEqual` で比較します。文字列の等価性によるショートサーキットはありません。タイミング漏洩もありません。
- **スキーム解析**: RFC 7235 §2.1 に従い、大文字小文字を区別しない `Bearer`。RFC 7230 §3.2.6 BWS に従い、スキームと資格情報の間の `SP\tHTAB` を許容します。HTAB のみを区切り文字として使用する場合は拒否します。
- **CodeQL による強化**: 手書きの `indexOf` パースを使用し、正規表現の `\s+` / `.+` の重複を避けています（多項式正規表現のリスクなし）。

### `hostAllowlist`

ループバックのみ。ポートをキーとする `Set<string>` を維持します。許可されるホスト:

- `localhost:<port>`、`127.0.0.1:<port>`、`[::1]:<port>`、`host.docker.internal:<port>`、および同じポートを持つ正確なバインドされたループバックアドレス。最後の形式は、サポートされる IPv4 ループバック範囲全体（`127.0.0.0/8`）をカバーし、無関係なホストを許可しません。
- さらに、ポート 80 または 443 にバインドされている場合に**限り**、対応するポートなしの形式も許可されます（RFC 7230 §5.4 のデフォルトポート省略による）。

ホスト比較は**大文字小文字を区別しません** — Express はヘッダー名を正規化しますが、値は正規化しないため、ホストを大文字にする Docker プロキシ（`Localhost:4170`、`HOST.docker.internal`）は、完全一致比較では 403 になります。

ループバック以外のバインドはプライマリゲートをバイパスします（オペレーターが攻撃面を選択したものであり、ベアラートークンがホストスプーフィングを防ぎます）。Local Control LAN リスナーは例外です: プライマリバインドに関わらず、常にアドバタイズされたオーソリティの Host チェックを強制します。

### `denyBrowserOriginCors`（ブートストラップアプリのみ）

`Origin` ヘッダーを持つリクエストをすべて拒否します。CLI/SDK は Origin を設定しません。ブラウザのみが設定します。`cors` パッケージのエラーコールバックが生成する 500 HTML ではなく、決定論的な `403 { error: 'Request denied by CORS policy' }` を返します。ランタイムアプリはこのウォールをインストールしなくなりました — 可変許可リスト上の `allowOriginCors` を実行します（下記参照）。一致しないオリジンの拒否動作は、マッチしなかったオリジンの分岐としてそこに残っています。このウォールはランタイム起動前にリクエストに応答するブートストラップアプリ（run-qwen-serve.ts）に残っています。

例外: **ループバック**バインドでの Web Shell の同一オリジン XHR は、別のミドルウェア（`server/self-origin.ts` 内）で処理され、ループバックの自己オリジン（`127.0.0.1`、`localhost`、`[::1]`、`host.docker.internal`）または正確なバインドされたループバックアドレスのいずれかと一致する場合に `Origin` を削除します。スキーム一致のポートなしオリジンは、そのデフォルトポート（80 の `http`、443 の `https`）の場合のみ受け入れられます。ループバック以外のバインドでは、2 番目のミドルウェア（同じファイル内の `installRemoteSelfOriginMiddleware`）がシェルの XHR を代わりにカバーします。正規化された `Origin` が直接ソケットスキームと正規化された `Host` オーソリティに等しいリクエストをベアラー認証し（転送ヘッダーは信頼されません）、ウォールの前にその `Origin` を削除するため、それらのリクエストには `--allow-origin` エントリが不要です。クロスオリジンと `null` オリジンは引き続き拒否され、WebSocket アップグレードルートと TLS フロントプロキシの `https` オリジンは引き続き `--allow-origin` を必要とします（[ミドルウェアチェーン](#ミドルウェアチェーンhttp-リクエスト順序)を参照）。

### `allowOriginCors`（ランタイムアプリ、常にインストール）

ランタイムアプリは `allowOriginCors(originAllowlist)` を無条件にインストールします。
許可リストは `MutableOriginAllowlist` であり、`--allow-origin <pattern>` のエントリ（ない場合もあります）からシードされ、Local Control が有効な間に実行時に拡張されます（LAN オリジンがリスナーとともに追加/削除されます）。

- 一致する `Origin` 値には、`Access-Control-Allow-Origin`、`Access-Control-Allow-Headers`、`Access-Control-Allow-Methods` が付与されます。`OPTIONS` プリフライトは `204` を返します。
- 一致しない `Origin` 値には `403 { error: 'Request denied by CORS policy', code: 'cors_origin_denied' }` が返されます。ランタイムウォールは、この一定の pre-auth ボディに `Access-Control-Allow-Origin: <rejected origin>`（`Vary: Origin` 付き）をエコーするため、シンプルなクロスオリジンリクエストは拒否を読み取れます。`Origin: null` とブートストラップの `denyBrowserOriginCors` ウォールは `Access-Control-*` ヘッダーなしのプレーンなボディを保持し、プリフライトの拒否は CORS 仕様によりスクリプトから不透明です。
- `--allow-origin '*'` にはベアラートークンが必要です。ループバックバインドではトークンが設定されていない場合に起動を拒否し、ループバック以外では生成された一時的トークンがガードを満たします（拒否はループバックのみ）。
- トークンなしでは、HTTP(S) の `--allow-origin` 値はループバックバインド上のループバックホストに限定されます。ループバック以外では生成されたトークンが同じガードを満たします。ループバック以外のブラウザオリジンは、すべての API ルートでベアラー認証されます。そうでなければ、デーモンユーザーとしてのコード実行を含む、オペレーター API 全体を実行できてしまうからです。pre-auth の例外は、Web Shell のドキュメント/アセットルートと MCP App サンドボックス（`/`、`/assets*`、`/manifest.webmanifest`、`/sw.js`、`/mcp-app-sandbox`、正確な `/session/:id` ナビゲーション）、およびチャネル Webhook の入力です。チャネル Webhook の入力は `bearerAuth` の前に分岐し、ベアラーの代わりに独自の `x-qwen-webhook-secret` で認証します。また、ループバックバインドの場合のみ `/health` も例外です（それ以外ではベアラーゲートされます）。
- 明示的なブラウザ拡張オリジンは、トークンなしのローカル自動化パスを保持します。起動ログは、トークンなしの許可されたブラウザオリジンがフルオペレーター権限を受け取ることを記録します。
- `parseAllowOriginPatterns()` は起動時にパターン構文を検証します。
- `allow_origin` 機能タグは、このモードが設定されている場合のみアドバタイズされます。

### `createMutationGate`

ルートごとのオプトインゲート。動作マトリクス:

| daemon/request authority                                      | route opts      | result                           |
| ------------------------------------------------------------- | --------------- | -------------------------------- |
| token 設定済み                                                 | any             | パススルー¹                       |
| trusted-loopback プライマリリスナー                            | any             | パススルー                        |
| ペアリングされた Local Control リスナー                        | `strict: true`  | パススルー                        |
| trusted-loopback 権限のないトークンなしプライマリリクエスト    | `strict: true`  | `401 { code: 'token_required' }` |
| 任意のトークンなしデプロイメント                               | `strict: false` | パススルー                        |

¹ 任意のトークン設定により、グローバル `bearerAuth` が通常の API ルートでゲートより前にベアラー認証を強制します（ループバックの `/health` は `--require-auth` が設定されていない限り例外）。チャネル Webhook の入力は、このミドルウェアの前に独自の共有シークレットで認証します。ゲートは保護するルートでは冗長ですが無害です。`--require-auth` 自体は認証ではなく、トークンがある場合にのみ有効です。

trusted-loopback モードは `loopback bind && no configured token && !requireAuth` から一度だけ導出されます。プライマリリスナー経由で到着するリクエストのみを許可します。内部のベアラー認証済みマーカーをスタンプしないため、リスナー資格情報とデプロイメント権限は引き続き区別された事実として残ります。`code: 'token_required'` の形式は、strict ゲートに到達する古いデーモンとトークンなしの非 trusted 埋め込みのために保持され、SDK クライアントが汎用的な 401 の代わりに設定ヒントを表示できるようにします。設定済みトークンと Local Control 資格情報の失敗は、以前のプレーンな `401 Unauthorized` レスポンスを保持します。

Local Control のステータスと enable レスポンスは、オペレーター権限を持つ呼び出し元（trusted プライマリリスナー呼び出し元、ベアラー認証されたプライマリ呼び出し元、すでにペアリングされた LAN クライアント）にのみペアリング URL と QR を公開します。ペアリングされていない LAN 呼び出し元と非 trusted 埋め込みはそれを取得できません。有効化には引き続きプライマリリスナーが必要です。LAN クライアントはペアリング後にアクセスするか、既存のルールに従って無効化をリクエストできます。

**Wave 4+ の strict ルート**: `/workspace/memory`、`/workspace/agents/*`、
`/workspace/agents/generate`、`/file/write`、`/file/edit`、
`/workspace/tools/:name/enable`、`/workspace/mcp/:server/restart`、
`/workspace/mcp/:server/{enable,disable,authenticate,clear-auth}`、
`/workspace/mcp/servers`（POST/DELETE）、`/workspace/auth/device-flow`、
`/workspace/init`、`/session/:id/approval-mode`、`/session/:id/rewind`、および
`/session/:id/shell`。

rewind は、ACP トランスポートが設定されている場合でも、TypeScript SDK では
REST のみです。これにより、strict ミューテーションゲートとベアラー/クライアント
ID ヘッダーが保持されます。ACP ルートテーブルには意図的に rewind マッピングが
ありません。オーナールーティングは、rewind と shell の両方がセカンダリ
ランタイムブリッジに到達する前に、ワークスペースの信頼を再チェックします。
重複したライブセッション ID は、プライマリランタイムにフォールバックする
のではなく、`ambiguous_session_owner` として fail closed します。

### `/health` の例外

ループバックバインドの場合、`/health` はベアラーミドルウェアの**前に**登録されるため、Pod 内の liveness probe がトークンを運ぶ必要はありません。ループバック以外のバインドでは、`/health` も他のルートと同様にベアラーで保護されます。`--require-auth` はこの例外を無効にします。ループバックでも `/health` に `Authorization: Bearer <token>` が必要になります。チャネル Webhook の入力は、すべてのモードでベアラー認証の外部に残り、独自の `x-qwen-webhook-secret` を必要とします。

### v1 クライアント ID（`X-Qwen-Client-Id`）は自己申告

デーモンは `X-Qwen-Client-Id` の形式（`[A-Za-z0-9._:-]{1,128}`）のみを検証し、セッションごとにアタッチされたクライアント ID を追跡します。現在のところ、Proof-of-Possession（所持証明）は行いません。SSE で `originatorClientId` を観測したクライアントは、同じ ID を再登録し、後続のリクエストでそのオリジネーターを偽装できます。

影響:

- `designated` — リモートの呼び出し元がオリジネーターを偽装し、プロンプトのオリジネーターのみを対象としたリクエストに投票できます。
- `consensus` — 偽装された ID が既に `votersAtIssue` スナップショットに含まれていた場合、投票できます。
- `local-only` は影響を受けません。デーモンが接続のリモートアドレスからスタンプする `fromLoopback` でゲートしているためです。
- `first-responder` は影響を受けません。アイデンティティに依存しないためです。

将来のペアトークン機構では、`POST /session` からセッションごとの秘密を発行する予定です。`designated` / `consensus` の投票はそれを提示する必要があります。それまでは、強化された designated ポリシーが必要なデプロイメントでは、ループバックにバインドするか、認証済みリバースプロキシの背後で実行してください。ポリシーレベルの詳細については、[`04-permission-mediation.md`](./04-permission-mediation.md) を参照してください。

### デバイスフロー認証

プロバイダー認証のための独立した OAuth 面。v1 プロバイダー識別子は `qwen-oauth` ですが、Qwen OAuth の無料ティアは 2026-04-15 に廃止されました。新しいセットアップでは、利用可能な場合、現在サポートされている認証プロバイダーを使用してください。

- `POST /workspace/auth/device-flow` — フローを開始します。`{deviceFlowId, providerId, expiresAt, verificationUrl, userCode}` を返します。
- `GET /workspace/auth/device-flow/:id` — 状態をポーリングします。
- `DELETE /workspace/auth/device-flow/:id` — キャンセルします。
- `GET /workspace/auth/status` — 現在のアカウント / プロバイダーのスナップショットを返します。

SSE イベント `auth_device_flow_{started, throttled, authorized, failed, cancelled}` はフロー状態をすべてのサブスクライバーにファンアウトし、マルチクライアント UI の同期を維持します。[`09-event-schema.md`](./09-event-schema.md) を参照してください。

実装: `packages/cli/src/serve/auth/device-flow.ts` + `qwen-device-flow-provider.ts`

**ログインジェクション / Trojan Source 対策**: `sanitizeForStderr(value)`（`device-flow.ts`）は、ASCII 制御文字と Unicode 制御文字を `?` に置き換えます。悪意のある IdP は、そうしないとログ行を偽造したりペイロードを隠したりする可能性があります。

| 範囲                              | 削除理由                                                                                                                                                                                                                                                              |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `\x00–\x1f`、`\x7f`、`\x80–\x9f` | ASCII C0 / DEL / C1 制御文字、ターミナルエスケープ、ログ行偽造。                                                                                                                                                                                                      |
| U+200B-U+200F                    | ゼロ幅文字 + LRM / RLM。不可視ですが、ターミナルの表示を変更できます。                                                                                                                                                                                                |
| U+2028-U+2029                    | LINE / PARAGRAPH SEPARATOR。多くの Unicode 対応ターミナルはこれを行区切りとして扱います。                                                                                                                                                                               |
| U+202A-U+202E                    | 双方向の EMBEDDING / OVERRIDE 制御文字。                                                                                                                                                                                                                              |
| U+2066-U+2069                    | 双方向の ISOLATE 制御文字（LRI / RLI / FSI / PDI）。主要な [CVE-2021-42574 "Trojan Source"](https://trojansource.codes/) ベクター。U+202D（LRO）の代わりに U+2066（LRI）を使用する IdP は、EMBEDDING/OVERRIDE のみのフィルターをバイパスし、同様の視覚的な並び替えが可能です。 |
| U+FEFF                           | BOM / ゼロ幅ノーブレークスペース。                                                                                                                                                                                                                                    |

長さは削除する代わりに各文字を `?` で置き換えることで保持されるため、オペレーターはそのインデックスに何かが存在したことを確認できます。両方のレイヤーでサニタイザーを使用します。`qwenDeviceFlowProvider` は IdP の `oauthError` をサニタイズし、レジストリの遅延ポーリングオブザーバーは監査ヒントに補間されるプロバイダー制御の値（`latePollResult.kind` / `lateErr.name`）をサニタイズします。

`auth_device_flow` 機能タグは**無条件に**アドバタイズされます。ルート自体は、デーモンが特定のプロバイダーをサポートできない場合、`400 unsupported_provider` を返します。サポートされているプロバイダーのリストは、`/capabilities` ではなく `/workspace/auth/status` にあります。これにより、記述子の形状を統一しています。

## ワークフロー

### ベアラー認証成功リクエスト

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant BA as bearerAuth
    participant R as Route

    C->>BA: Authorization: Bearer abc...
    BA->>BA: parse scheme (case-insensitive), strip BWS
    BA->>BA: SHA-256(candidate)
    BA->>BA: timingSafeEqual(candidate, expected)
    BA->>R: next()
    R-->>C: 200 ...
```

### ベアラー認証失敗モード

すべて `401 { error: 'Unauthorized' }` を返します（`missing header` / `wrong scheme` / `wrong token` で統一されており、プロービングで区別できません）。

### `--require-auth` のシャドウ

```mermaid
sequenceDiagram
    autonumber
    participant C as Unauth client
    participant CAPS as GET /capabilities
    participant BA as bearerAuth

    C->>CAPS: GET /capabilities (no Authorization)
    CAPS->>BA: pass through middleware
    BA-->>C: 401 Unauthorized
    Note over C,BA: client cannot preflight require_auth tag<br/>before authenticating. Discovery surface is the 401 body.
```

認証後、`caps.features.includes('require_auth')` でデプロイメントが強化されていることを確認できます。

### trusted loopback での strict ミューテーション

```mermaid
sequenceDiagram
    autonumber
    participant C as Local client
    participant BA as bearerAuth (no-op, no token)
    participant MG as mutationGate({strict: true})
    participant R as Handler

    C->>BA: POST /workspace/memory (no Authorization)
    BA->>MG: passthrough
    MG->>MG: primary listener + trusted-loopback mode
    MG->>R: next()
    R-->>C: route result
```

## 状態とライフサイクル

- ベアラートークンは起動時に読み取られ、トリミングされます（`cat token.txt` からの改行が、そうしないと静かに比較を破壊するため）。
- CLI 専用の `--open-with-auth` モードはブート前に実行されます。決定論的なループバック/Web Shell チェックの後、同じオプション優先環境変数選択を適用し、空でない選択トークンが存在しない場合にのみ、base64url でエンコードされた 32 ランダムバイトで `ServeOptions.token` を埋めます。生成された資格情報はプロセス生存期間を持ち、`process.env` に書き込まれたりデーモンによって永続化されたりせず、既存の URL フラグメントを通じてブラウザに渡されます。Web Shell はブラウザのコピーをタブごとの `sessionStorage` に保持します。素の `--open` と直接の `runQwenServe()` 呼び出し元は決して生成しません。
- Allowed-Host セットはポートごとにキャッシュされ、ポート変更時に再構築されます（一時的な `0` → `listen` 後の実際のポート）。
- ミューテーションゲートは `passthrough` と `strictDenier` をアプリビルドごとに一度構築し、ルートごとの呼び出しはキャッシュされたクロージャを返します（リクエストごとのアロケーションはありません）。
- デバイスフローレジストリは `shutdown()` フェーズ 1 で破棄され、保留中のフローは HTTP ティアダウンの前に `cancelled` として解決されます。

## 依存関係

- `node:crypto` — `createHash`、`timingSafeEqual`。
- `packages/cli/src/serve/loopback-binds.ts` — `isLoopbackBind`。
- `packages/cli/src/serve/auth/device-flow.ts` — デバイスフローのステートマシン。
- `@qwen-code/acp-bridge` — デバイスフローイベントをセッションごとの SSE バスに送信します。

## 設定

| ソース         | ノブ                                                                                   | 効果                                                                  |
| -------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Env            | `QWEN_SERVER_TOKEN`                                                                     | ベアラートークン（トリミング済み）。                                   |
| フラグ         | `--token`                                                                               | ベアラートークン（環境変数を上書き）。                                 |
| CLI フラグ     | `--open-with-auth`                                                                      | デーモンブート前にループバック Web Shell のベアラートを再利用または生成。 |
| フラグ         | `--require-auth`                                                                        | ベアラーをループバックと `/health` に拡張。トークンがないと起動しない。 |
| フラグ         | `--hostname`                                                                            | ループバック以外のバインドには常にベアラーが付随します — `--token`、`QWEN_SERVER_TOKEN`、または生成された一時的なトークン。明示的に空のソースは拒否されます。 |
| フラグ         | `--allow-origin <pattern>`                                                              | CORS 許可リストモードに切り替え。ワイルドカードおよびループバック以外の HTTP(S) オリジンにはトークンが必要です。                                                     |
| 機能タグ       | `require_auth`（条件付き）、`auth_device_flow`（常時）、`allow_origin`（条件付き）       | [`11-capabilities-versioning.md`](./11-capabilities-versioning.md) 参照。 |

## 注意事項と既知の制限

- **`--require-auth` は機能プリフライトをシャドウする**。未認証のクライアントは `require_auth` タグを発見できません。発見面は 401 ボディそのものです。
- **ミューテーションゲートのボディパーサー順序**: `mutationGate({strict: true})` の 401 レスポンスは、`express.json()` がボディをパースした**後に**発生します。飽和したリスナーでの最悪のケース: `--max-connections × express.json({limit: '10mb'})` ≈ 2.5 GB の一時的なメモリ。ループバック以外の本番エントリーポイントはすでに通常の API パーサーの前にベアラー認証を必要とします。チャネル Webhook の入力は代わりに、独自の 1 MiB パーサーの前に共有シークレットをチェックします。直接の非 trusted 埋め込みはリスナーの露出を自分で管理します。
- **同一オリジンの Origin 削除**は `server.ts` 内で `allowOriginCors` の**前**に行われます。将来の変更で削除位置が変わると、Web Shell が機能しなくなります。
- **トークン比較は SHA-256 ダイジェストに対して行われます**。生のトークンではありません。可変長のトークン比較を固定長のダイジェスト比較にすることで、タイミング漏洩を低減します。
- デーモンは現在、mTLS、リクエスト署名、ペアトークンの Proof-of-Possession を**サポートしていません**。`--rate-limit` はクライアント ID / IP キーによる HTTP レート制限を提供しますが、クライアント ID 認証ではありません。

## 参考

- `packages/cli/src/serve/auth.ts`（ファイル全体）
- `packages/cli/src/serve/run-qwen-serve.ts`（拒否ルール）
- `packages/cli/src/serve/loopback-binds.ts`
- `packages/cli/src/serve/auth/device-flow.ts`
- `packages/cli/src/serve/auth/qwen-device-flow-provider.ts`
- ユーザー向け脅威モデル: [`../../users/qwen-serve-security.md`](../../users/qwen-serve-security.md#default-deployment-threat-model)
- ワイヤーリファレンス: [`../qwen-serve-protocol.md`](../qwen-serve-protocol.md)

