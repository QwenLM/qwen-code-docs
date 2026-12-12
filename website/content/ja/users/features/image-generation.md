# 画像生成

Qwen Code には組み込みの `image_gen` ツールが付属しており、テキストプロンプトを設定済みの画像モデルを使って PNG 画像に変換します。会話中で画像をリクエストすると — たとえば「リリースパーティーのポスターを描いて」— エージェントがツールを呼び出し、結果をワークスペースに保存して表示します。Web Shell では、生成された画像が Artifacts パネルにアーティファクトとして表示されます。

このツールには選択済みの画像モデルが必要です。また、`--bare` または `--safe-mode` セッション、および `tools.executionSandbox` が設定されている環境では利用できません。

## セットアップ

### 1. 画像対応ルートを設定する

画像生成には、`supportsImageGeneration: true`（またはレガシーの `imageOnly: true`）でマークされた [`modelProviders`](../configuration/model-providers.md) ルートを使用します。ルートは認証情報、クエリ、フラグメントを含まない明示的な HTTPS `baseUrl` と、空でない `envKey` を宣言する必要があります。API キーはその環境変数から読み込まれます。DashScope 互換の画像エンドポイントおよび MiniMax（`api.minimax.io` / `api.minimaxi.com`）がサポートされています。

ツール自体が生成パスを追加するため、`baseUrl` には API ルートを入力してください。DashScope の場合は `https://dashscope.aliyuncs.com/api/v1` を使用します。`compatible-mode/v1` チャットエンドポイントは画像のベース URL ではなく、HTTP 404 で失敗します。MiniMax の場合は `https://api.minimax.io/v1`（または `https://api.minimaxi.com/v1`）を使用します。

Web Shell での最も簡単な手順は **Settings → Models → + Add Model → Custom Provider** で、**Model purpose** を **Image generation** に設定します。エンドポイントと API キー、そしてモデル ID を入力します。Model purpose フィールドは Custom Provider プリセットにのみ存在します。Alibaba/DashScope プリセットにはこのフィールドがなく、MiniMax プリセットには画像ルートが直接同梱されています。画像モデルを追加しても、現在の会話モデルは維持されます。

### 2. 画像モデルを選択する

以下のいずれかの方法で [`imageModel`](../configuration/settings.md#imagemodel) を設定できます。

- Settings の **Image Model** 行で、画像対応ルートのピッカーを開きます（**Disabled** オプションを含む）。
- ターミナルで `/model --image <model-id>` を実行。
- `settings.json` の `imageModel` を設定。

Web Shell の composer では `/model --image` は実装されていないため、Settings のピッカーを使用してください。

1 つのルートが両方の役割を果たせます。`supportsImageGeneration: true` を設定し `imageOnly` を設定しなければ、会話モデルとしても画像モデルとしても選択可能です。`imageOnly: true` はルートを画像生成専用に予約し、通常のモデルセレクターからは非表示にします。完全な設定内容は [Image generation routes](../configuration/model-providers.md#image-generation-routes) を参照してください。

## 画像を生成する

自然言語でリクエストしてください。エージェントがプロンプトを作成し `image_gen` を呼び出します。このツールは他の実行ツールと同様、デフォルトで許可を求めます。

特定のアスペクト比をリクエストできます。ツールは `width*height` 形式でオプションのサイズを受け付けます（例: `1536*864`）。総ピクセル数は `512*512` から `2048*2048` の間である必要があります。

生成された各画像は以下の処理を行います。

- ワークスペース内の `.qwen/generated-images/<session>/<uuid>.png` に保存
- ワークスペースのアーティファクト（"Generated image"）として登録され、Web Shell の Artifacts パネルで表示可能
- 画像入力を受け付ける会話モデルにはフィードバックされるため、エージェントが自身の出力を検査し、リクエストを反復可能

## トラブルシューティング

- **`image_gen` が提供されない / エージェントが画像を生成できない** — `imageModel` は画像対応ルート 1 つに解決される必要があります（`fastOnly` や `voiceOnly` ルートは対象外）。空でない `envKey` と、認証情報・クエリ・フラグメントを含まないプレーンな HTTPS `baseUrl` が必要です。空または解析不能なセレクター、0 または複数の一致ルート、または不足・無効なフィールドがある場合、ツールはエラーメッセージなしに登録されないままになります。ツール全体の拒否ルール（`tools.disabled` を含む）も登録前にツールを削除します。セッション開始時にモデルが有効で、その後無効化された場合、ツール呼び出しは代わりに "Image generation is not configured with a valid endpoint" で失敗します。
- **"Image generation requires the … environment variable"** — ルートの `envKey` がデーモンの環境（または `settings.json` の `env` ブロック）に設定されていません。
- **"Image generation failed with HTTP 404"** — ルートの `baseUrl` がツールが期待する API ルートではありません。DashScope の場合は `compatible-mode/v1` チャットエンドポイントではなく `https://dashscope.aliyuncs.com/api/v1` を使用してください。
- **"Image generation returned an image URL that is not a safe public HTTPS URL"** — 生成リクエストは成功しましたが、エンドポイントが返したダウンロード URL が拒否されました。URL は HTTPS である必要があり、認証情報を含んではならず、パブリックアドレスに解決される必要があります（localhost およびプライベートネットワークのホストは拒否されます）。このチェックは無条件です。セルフホストまたは VPC 内部のゲートウェイは、パブリックな HTTPS 画像 URL を返す必要があります。
- **ピッカーにモデルが表示されない** — ルートには `supportsImageGeneration: true`（または `imageOnly: true`）が必要です。画像入力サポート（`capabilities.vision`）だけではルートの条件を満たしません。ピッカーは書き込み可能な設定スコープ（ユーザー、または信頼されたワークスペース）にあり、認証タイプ・ID・ベース URL の組み合わせが一意のルートのみを表示するため、System スコープまたは重複したルートは画像対応でも表示されません。ターミナルでは、`/model --image <model-id>` はレジストリから一意のルートを解決します（System スコープのものを含む）。重複した ID はここでも拒否されます。引数なしで `/model --image` を実行し、正確なエンドポイントを選択してください。

## 関連項目

- [Model Providers — Image generation routes](../configuration/model-providers.md#image-generation-routes)
- [Settings reference — imageModel](../configuration/settings.md#imagemodel)
- [Commands — /model](./commands.md)
