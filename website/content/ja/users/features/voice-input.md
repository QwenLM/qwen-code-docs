# 音声入力

Qwen Code は音声をプロンプトテキストに文字起こしできます。Web Shell では、composer の
マイクボタンが音声を録音し、ASR モデルで文字起こしして、composer にトランスクリプトを
挿入します。送信前に確認できます。インタラクティブターミナルでも `Space` キーで
ディクテーションを利用できます（[キーボードショートカット](../reference/keyboard-shortcuts.md)を参照）。
ただし 1 つ違いがあります。ターミナルの tap モードでは録音停止時にプロンプトが送信されます
（[プロンプトをディクテーションする](#dictate-a-prompt)を参照）。

音声入力はディクテーションであり、会話ではありません。現在のプロンプト用のテキストを生成します。
エージェントとのリアルタイム音声会話については、[Qwen Live](./qwen-live.md)を参照してください。

## 要件

- Web Shell が有効になっているデーモン（`--no-web` なしで `qwen serve`）。
- [`voiceModel`](../configuration/settings.md#voicemodel) で選択された文字起こしモデル。
  サポートされる ASR モデル ID は、トランスポート別に以下の通りです。
  - `qwen3-asr-flash`（日付スナップショット付きオプション） — DashScope などの
    OpenAI 互換 Chat Completions エンドポイント経由のバッチ文字起こし。
  - `qwen3-asr-flash-realtime`、`fun-asr-*realtime` ファミリー、および
    `paraformer-realtime-*` ファミリー（例：`fun-asr-realtime`、
    `paraformer-realtime-v2`） — ルートの `baseUrl` から派生した DashScope スタイルの
    WebSocket 経由のストリーミング文字起こし（`/api-ws/v1/realtime` または
    `/api-ws/v1/inference`）。エンドポイントがこれらの WebSocket パスを提供する必要があります。
    汎用の OpenAI 互換 HTTP ゲートウェイでは提供できません。音声は 16 kHz で
    キャプチャされるため、8 kHz のみのモデル（`fun-asr-flash-8k-realtime` など）は
    キャプチャレートに一致しません。
- `general.voice.enabled: true` で音声ディクテーションが有効になっていること。
- [セキュアコンテキスト](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)：
  Web Shell は `localhost` / `127.0.0.1` または HTTPS 経由で開いてください。ブラウザーは
  LAN IP 上のプレーン HTTP でマイクアクセスをブロックします —
  [HTTPS / TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access)を参照。
- サイトに対するマイクの許可（および OS のプライバシー設定でのブラウザーに対する許可）。

上記のデーモン、セキュアコンテキスト、ブラウザー許可の要件は Web Shell に適用されます。
インタラクティブターミナルはデーモンなしでローカルにディクテーションを実行しますが、
選択された音声モデルと `general.voice.enabled` は依然として必要です。

## セットアップ

### 1. 音声モデルを追加して選択する

音声対応ルートがまだない場合は、**Settings → Models → + Add Model → Custom Provider**
経由で追加し、**Model purpose** を **Voice transcription** に設定します（Model purpose
フィールドは Custom Provider プリセットにのみ存在します）。プロバイダーの OpenAI 互換
ベース URL と API キー、次に ASR モデル ID を入力します。これにより音声専用ルートが
登録されますが、現在の会話モデルは保持されます。まだ文字起こしモデルは選択されません。
ここに入力した API キーは設定の `env` ブロックに平文で保存されます。

次に、以下のいずれかの方法で文字起こしモデルを選択します。

- composer に `/model --voice` と入力して音声モデルピッカーを開くか、
  `/model --voice <model-id>` で直接設定します。
- Settings の **Voice Model** 行でも同じピッカーが開きます。
- `settings.json` で `voiceModel` を設定します（
  [設定リファレンス](../configuration/settings.md#voicemodel)を参照）。

DashScope の場合、音声ルートの `baseUrl` は OpenAI 互換ルートの
`https://dashscope.aliyuncs.com/compatible-mode/v1` です。バッチモデルはここで
Chat Completions を呼び出し、ストリーミングモデルは同じホストから WebSocket を
派生させます。画像生成 API ルート（`.../api/v1`、
[画像生成](./image-generation.md)ガイドに記載）は音声ベース URL ではなく、
両方のトランスポートを壊します。

ルートの `baseUrl` は HTTPS でなければなりません。ループバックエンドポイント
（`http://localhost`、`http://127.0.0.1`、`http://[::1]`）は許可され、
信頼されたマネージド HTTP またはプライベートネットワークエンドポイントは、
その正確な完全 URL を `security.allowedInsecureVoiceBaseUrls` にリストすることで
免除されます（ユーザー、システム、またはシステムデフォルトスコープからのみ尊重されます。
[設定リファレンス](../configuration/settings.md)を参照）。メタデータ、リンクローカル、
およびトランジションレンジのアドレス、およびループバックに解決されるホスト名は、
リストされていてもブロックされたままです。

### 2. ディクテーションを有効にする

ユーザーまたはワークスペースの `settings.json` で `general.voice.enabled` を `true` に
設定します。

```json
{
  "general": {
    "voice": {
      "enabled": true,
      "mode": "hold"
    }
  }
}
```

ターミナルの [`/voice`](./commands.md) コマンドでも同じ設定を管理します
（`/voice hold`、`/voice tap`、`/voice off`、`/voice status`）。

有効にすると、composer ツールバーにマイクボタンが表示されます。
マルチワークスペースデーモンでは、各信頼されたワークスペースが独自の音声モデルと
設定を解決します。信頼されていないセカンダリワークスペースでは音声入力は提供されません。

## プロンプトをディクテーションする [#dictate-a-prompt]

- **Hold モード**（デフォルト）：マイクボタンを長押しして話し、離して停止します。
- **Tap モード**（`general.voice.mode: "tap"`）：1 回クリックで録音開始、
  再度クリックで停止します。

録音中は、ボタンにライブウェーブフォームと経過時間が表示されます。ストリーミング
ASR モデルでは、中間トランスクリプトテキストもその隣に表示されます。停止すると、
最終トランスクリプトが composer に挿入されます。必要に応じて編集してから、
通常通り送信してください。何も認識されなかった場合、「No speech detected」
通知で再試行できます。トランスポートおよび許可エラーは、再試行アクション付きで
インラインに表示されます。

インタラクティブターミナルでも、hold モードは同様にトランスクリプトを挿入しますが
送信はしません。tap モードは異なる動作をします。録音を停止してプロンプトを
**送信**します。2 回目の `Space` キー押下時、またはオーディオバックエンドが
無音検出をサポートしている場合は持続的な無音の後に自動的に実行されます
（ネイティブレコーダーと SoX はサポートします。`arecord` フォールバックは
サポートしないため、そこで tap モードは再度 `Space` を押すまで録音します）。
これにより、ツール実行や許可プロンプトをすぐに開始できます。

## 文字起こしのチューニング

すべての設定は `general.voice` 配下に存在します（デフォルトについては
[設定リファレンス](../configuration/settings.md)を参照）。

| 設定                               | 効果                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `general.voice.mode`               | `"hold"`（長押しで話す）または `"tap"`（タップで開始、再度タップで停止）。                                                                                                              |
| `general.voice.language`           | 優先される話し言葉。例：`"english"` または `"chinese"`。空欄だと自動検出。                                                                                                              |
| `general.voice.keytermsFile`       | キーワードファイルへのパス（1 行に 1 つの用語、`#` コメント）。認識バイアスリストにドメイン用語を追加します。ユーザー/システムスコープのみ。内容は ASR プロバイダーに送信されます。        |
| `general.voice.refineTranscript`   | 挿入前に高速モデルでトランスクリプトをクリーンアップします（デフォルトはオン）。インタラクティブターミナルのみ。Web Shell は ASR トランスクリプトをそのまま挿入します。                    |

`qwen3-asr-*` のディクテーションごとに、組み込みの開発者用語集（`Qwen`、`MCP`、
`grep`、`TypeScript` などの用語）が認識バイアスのために ASR プロバイダーに送信されます。
キーワードファイルで用語を追加できます。ファイルは存在する場合のデフォルトが
`.qwen/voice-keyterms.txt` で、信頼されたワークスペースでのみ読み取られ、
Qwen ASR モデルにのみ適用されます。`keytermsFile` 設定はユーザー/システム設定からのみ
尊重されます（ワークスペースの値は無視されます）。ファイルの内容は組み込みリストと
一緒にプロバイダーに送信されます。

インタラクティブターミナルでは、トランスクリプトの洗練により、意味を保持しつつ
フィラーワードが除去され、認識エラーが修正されます。失敗時には生のトランスクリプトに
フォールバックし、高速モデルが設定されていない場合はスキップされます。Web Shell は
トランスクリプトを洗練しません。

## トラブルシューティング

- **マイクボタンが表示されない** — `general.voice.enabled` がオフになっているか、
  デーモンが音声機能をアドバタイズしていません（例：ACP HTTP サーフェスが
  `QWEN_SERVE_ACP_HTTP=0` で無効になっている場合）。
- **"Microphone needs a secure context"** — Web Shell を
  `localhost`/`127.0.0.1` 経由で開くか、[TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access)を
  設定してください。
- **"Microphone blocked"** — サイト（アドレスバーのカメラ/ロックアイコン）および
  OS のプライバシー設定でブラウザーに対するマイクを許可してください。
- **"No voice model is configured for this workspace"** — `/model --voice` または
  Settings ピッカーでモデルを選択してください。
- **"must use an https baseUrl" / "must not use a private-network baseUrl"** —
  音声ルートのエンドポイントが平文 HTTP またはプライベートネットワーク上にあります。
  HTTPS またはループバックアドレスを使用するか、エンドポイントの正確な完全 URL を
  `security.allowedInsecureVoiceBaseUrls` に追加してください（ユーザー、システム、
  またはシステムデフォルトスコープのみ）。メタデータ、リンクローカル、および
  トランジションレンジのアドレス、およびループバックに解決されるホスト名は、
  リストされていてもブロックされたままです。
- **"Streaming voice transcription requires native audio capture"（ターミナル）** —
  ストリーミング ASR モデルにはネイティブレコーダーが必要です。
  `@qwen-code/audio-capture` をインストール/再ビルドするか、`voiceModel` を
  `qwen3-asr-flash` に切り替えてバッチ文字起こしを使用してください。
- **リモートデプロイメント** — 音声 WebSocket には一部のプロキシ設定で明示的な
  `--allow-origin` エントリが必要です。[デーモンモード](../qwen-serve.md)を参照。

## 関連

- [Qwen Live](./qwen-live.md) — リアルタイム音声会話。
- [モデルプロバイダー](../configuration/model-providers.md) — プロバイダールートと
  認証情報。
- [設定リファレンス](../configuration/settings.md) — `voiceModel` と
  `general.voice.*`。
