# Qwen Live（リアルタイム音声）

Qwen Live は Web Shell の実験的なリアルタイム音声会話機能です。あなたが話し、`qwen3.5-omni-plus-realtime` などの Realtime（音声対音声）モデルが声で応答します。プッシュトゥトークもタイピングも不要です。ツールやより深い作業が必要なリクエストの場合、Realtime モデルはタスクを Qwen Code エージェントに引き渡し、エージェントの進捗がアクティブな通話にストリーミングされます。話し続けて、作業を誘導したり中断したりできます。

Qwen Live はディクテーションではありません。Realtime モデルが会話を管理し、バックエンドの実行が有用なタイミングを判断します。音声からテキストへのプロンプト入力については、[Voice Input](./voice-input.md) を参照してください。

## 要件

- Web Shell が有効（`--no-web` なしの `qwen serve`）で、ACP HTTP サーフェスが有効（デフォルトでオン。`QWEN_SERVE_ACP_HTTP=0` または `hosted-harness` プロファイルで無効）になっているデーモン。
- Web Shell を `https` または `localhost` で開くこと。ブラウザタブがマイクとスピーカーになり、ブラウザは[セキュアコンテキスト](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)でのみマイクアクセスを許可します。LAN やリモートアクセスの場合は、[TLS](../qwen-serve-security.md#https--tls) を設定してください。
- DashScope Realtime API キー、または `envKey` がキーを提供する設定済みの [`realtimeOnly` モデルルート](../configuration/model-providers.md#live-voice-routes)。
- 信頼されたプライマリワークスペース。

ブラウザエンドポイントはすべてのプラットフォームで動作します。ネイティブ macOS [Qwen Live Host](#native-macos-host-optional) アプリはオプションです。

## セットアップ

Web Shell サイドバーの **Live** セクションを開きます。設定ページに **Qwen Live** カード（Experimental と表示）が表示されます。

1. **Enable Qwen Live** をオンにします。
2. **Realtime endpoint** — キーのリージョンまたは専用ドメインの OpenAI 互換ベース URL。例: `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`。空欄の場合、Live は北京（`https://dashscope.aliyuncs.com/compatible-mode/v1`）を使用します。別のリージョンのキーは `401` で拒否されます。`realtimeOnly` ルートが Realtime モデルとして選択されている場合、このフィールドはルートの `baseUrl` に従います。
3. **DashScope Realtime API key** — キーを貼り付けるか、ステップ 4 で設定済みの `realtimeOnly` ルートを **Realtime model** として選択してこのフィールドをスキップします。ルートがエンドポイント（`baseUrl` から派生）とキー（`envKey` から読み取り）の両方を提供し、この行にキーが選択したモデルから来ることが表示されます。ここに貼り付けたキーは、ユーザー設定ファイルに平文で保存されます。設定に保存しない場合は、デーモンの環境で変数をエクスポートし、`envKey` がそれを参照する `realtimeOnly` ルートを Realtime モデルとして選択してください。ルートはまずデーモン環境を読み取り、次に `settings.json` の平文 `env` ブロックにフォールバックするため、そのブロックに残ったキーは引き続き設定に保存されます。
4. **Realtime model** — 設定済みの `realtimeOnly` ルートの 1 つを選択するか、**Other model id…** を選択して任意の Realtime モデル ID を入力します。デフォルトは `qwen3.5-omni-plus-realtime` です。
5. **Voice** — 選択したモデルの出力音声名（デフォルト `Tina`）。Live がオンの間にプロバイダーで検証されます。
6. **Save**。モデルと音声の変更は次の通話から適用されます。

ルートベースの設定は、ユーザーまたはシステムレベルの設定でのみ宣言されます。プロジェクトの `.qwen/settings.json` で Live ルートを追加したりリダイレクトしたりすることはできません。`modelProviders` の形状と `experimental.liveVoice.*` キーについては、[Live Voice ルート](../configuration/model-providers.md#live-voice-routes) を参照してください。

## 通話を開始する

composer ツールバーの Live ボタンをクリックし、**Talk in this browser** を選択して、マイクアクセスを許可します。通話パネルには以下が表示されます。

- 接続状態 — _Listening_、_Thinking_、_Speaking_
- マイクレベルメーター、およびマイクとスピーカーのミュートコントロール
- 会話テキストの **Captions** トグル

ヘッドフォンが最適な結果を提供します。応答がマイクに入るのを防ぎます。

### 画面を共有する

通話パネルの **Share screen** を使用して、画面またはウィンドウをモデルにストリーミングし、表示されている内容について質問できます。Qwen が通話中に画面を表示するよう要求する場合もあります（「Qwen が画面の表示を要求しました」）— 共有して確認させます。画面共有がアクティブな間は、ページと通話を開いたままにしてください。

### タスクの引き渡し

自己完結した質問は Realtime モデルが直接回答します。実行が必要な何かを要求した場合 — ファイルの読み取り、コマンドの実行、コードの編集 — Live はタスクを通常のターンとして永続的な Live セッションのエージェントに引き渡し、通常のツールサーフェスと権限プロンプトが使用されます。Web Shell で通常通り権限リクエストに回答してください。エージェントが作業している間も音声会話はアクティブなままで、新しい音声が同じターンを誘導または中断します。

### 同時に使用できるマイクは 1 つ

Live 通話を保持できるエンドポイントは 1 つだけです。別の Web Shell タブがすでに接続されている場合、パネルは **Take over in this tab** を提供します。ネイティブ Host は常にブラウザタブより優先され、ブラウザタブがネイティブ Host を置き換えることはできません。

## ネイティブ macOS Host（オプション） [#native-macos-host-optional]

デフォルトでは、Live は完全にブラウザで実行されます。macOS では、ネイティブ **Qwen Live Host** アプリを有効にできます。これにより、システム全体のグローバルショートカット（デフォルト `Command+E`）と Appshot 画面キャプチャが追加されます。

1. `QWEN_SERVE_LIVE_NATIVE_HOST=1` でデーモンを起動します。
2. Live セクションで Qwen Live を有効にすると、カードが署名済み Host アプリをダウンロード、検証、インストールします。
3. リクエストされた macOS 権限を許可します。マイク、アクセシビリティ、および画面収録です。すべての権限が準備できるまで、Live は利用できません。

環境変数がない場合、すでにインストールされた Host アプリは接続できません。デプロイの詳細については、デーモンガイドの [Qwen Live (experimental)](../qwen-serve.md#qwen-live-experimental) を参照してください。

## トラブルシューティング

- **開始時に `401`** — API キーがエンドポイントと異なるリージョンのものです。エンドポイントをキーのリージョンまたは専用ドメインに設定してください。
- **「Live Voice is turned off, or this workspace is not trusted」** — Live セクションで Qwen Live を有効にし、信頼されたプライマリワークスペースを使用してください。
- **マイクを開けませんでした** — サイト権限とブラウザの OS マイク権限を確認してください。`https` または `localhost` を使用してください。
- **Live ボタンがない** — デーモンは Web Shell を（`--no-web` なしで）提供し、ACP HTTP サーフェスが有効（`QWEN_SERVE_ACP_HTTP=0` と `hosted-harness` プロファイルはそれを無効にする）で、Live サポートをアドバタイズする必要があります。古いデーモンにはブラウザエンドポイントがない場合があります。

## 関連

- [Voice Input](./voice-input.md) — 音声からテキストへのディクテーション。
- [Model Providers — Live Voice ルート](../configuration/model-providers.md#live-voice-routes)
- [デーモンモード — Qwen Live](../qwen-serve.md#qwen-live-experimental)
