# 外出先からスマートフォンで Qwen Code を使う


[Wi-Fi ペアリングリンク](./qwen-serve-mobile.md) では、携帯電話回線経由でホームネットワークへのルートは提供されません。両方のデバイスを、相互に通信できる**プライベート VPN** に接続してください。VPN 内では HTTPS を使用します。スマートフォン 1 台の場合は直接接続します。すでにプライベートリバースプロキシを運用している場合は、ドメイン名を使用し、代わりに OAuth でサインインしてください。

> 認可されたブラウザは、あなたのコンピューターでコマンドを実行できます。ルーターのポート転送、パブリックトンネルの有効化、`0.0.0.0` へのバインドは行わないでください。ドメイン名と HTTPS だけではアクセス制限にはなりません。

## VPN 経由で直接接続する

1. VPN クライアントでコンピューターの VPN アドレスを確認します。以下の `10.8.0.12` を置き換えてください。TCP ポート `4170` を VPN ポリシーとホストファイアウォールでスマートフォンにのみ許可します。コンピューターをスリープ状態にしないでおきます。
2. **その VPN アドレス**用の、スマートフォンが信頼する証明書を取得します。Wi-Fi IP の代わりに VPN IP を使用して [Set up HTTPS](./qwen-serve-mobile.md#set-up-https) に従うことができます。秘密鍵はコンピューター上に保持します。Local Control の再起動ステップの手前で止めてください。
3. アクティブなタスクが完了した後、`Ctrl+C` で古いフォアグラウンドデーモンを停止します。プロジェクトディレクトリで以下を実行します:

   ```sh
   qwen serve --hostname 10.8.0.12 --port 4170 --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem" --allow-origin https://10.8.0.12:4170
   ```

4. スマートフォンで `https://10.8.0.12:4170/` を開きます。デーモントークンを入力する前にアドレスと証明書を確認してください。`--token` または `QWEN_SERVER_TOKEN` を指定しない場合、このリスナーは起動時に新しいトークンを表示します。トークンと QR コードは非公開にしてください。モデル API キーや古い Local Control トークンは使用しないでください。

スマートフォンの Wi-Fi をオフにし、VPN を接続したまま**Reply with OK. Do not use tools.** を送信します。返信を確認してください。これで [このアドレスをホーム画面に追加](./qwen-serve-mobile.md#add-qwen-code-to-your-home-screen) できます。

## 代替案: プライベートドメイン、リバースプロキシ、OAuth

`qwen.example.com` のような専用名を使用します。全体で置き換えてください。プライベート DNS をコンピューターの VPN アドレスに向けます。そのコンピューターで、VPN インターフェース上でのみ HTTPS を受け付け、その名前用の信頼された証明書を持つようにプロキシを設定します。ポート `443` をスマートフォンにのみ許可します。デーモンはループバックに保持します。

- `/` およびすべてのパスを `http://127.0.0.1:4170` にプロキシします。アップストリームの `Host` を `127.0.0.1:4170` に設定します。ブラウザの `Origin`、Cookie、クエリ文字列を保持します。Cookie や OAuth コールバックパラメーターをログに記録しないでください。
- WebSocket アップグレードを転送し、Server-Sent Events (SSE) のレスポンスバッファリングを無効にします。レスポンスをキャッシュしないでください。`--allow-origin` にはブラウザの origin をパスや末尾のスラッシュなしで正確に使用します。

GitHub OAuth アプリをコールバック URL `https://qwen.example.com/auth/oauth/callback/github` で登録します。以下をプロジェクト外の `$HOME/qwen-oauth.json` として保存します。クライアント ID と**数値の GitHub ユーザー ID** を置き換えてください。OIDC や DingTalk については [built-in OAuth](./qwen-serve-security.md#built-in-third-party-oauth-login-github--oidc--dingtalk) を参照してください。

```json
{
  "enabled": true,
  "publicOrigin": "https://qwen.example.com",
  "allowBearer": false,
  "persistSessions": false,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "clientId": "YOUR_CLIENT_ID",
      "clientSecretEnv": "QWEN_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["YOUR_NUMERIC_USER_ID"]
    }
  ]
}
```

`QWEN_GITHUB_CLIENT_SECRET` はシークレットマネージャー経由で供給します。`QWEN_SERVER_TOKEN` が必要なのは Bearer ログインが有効な場合（`allowBearer: true`）のみです。`allowBearer: false` の場合、ブラウザは OAuth 経由でのみサインインします。`--allow-origin` に明示されていなくても、デーモンは `publicOrigin` を OAuth の HTTP リクエストと WebSocket アップグレードのブラウザ origin として信頼します。`--allow-origin` にブラウザの origin を正確に指定することで、設定されたブラウザのアクセス範囲を明示的に保ちます。ホストが GitHub や OIDC プロバイダーに HTTP プロキシ経由でアクセスする場合は、デーモンの環境変数に `HTTPS_PROXY` または `HTTP_PROXY`（除外用の `NO_PROXY`）を設定します。OAuth の検出、トークン、JWKS、userinfo のリクエストはこれらに従います。このデーモンを起動する前に、直接接続のデーモンを停止します:

```sh
qwen serve --hostname 127.0.0.1 --port 4170 --require-auth --allow-origin https://qwen.example.com --oauth-config "$HOME/qwen-oauth.json"
```

起動レポートで `allowBearer=false` が確認できた後にのみプロキシルートを有効にします。デーモンを停止する前にルートを無効にします。そうしないと、同じポートで後から認証なしのサービスが起動した場合にプロキシが公開してしまう可能性があります。

スマートフォンで `https://qwen.example.com/` を開き、ペアリング QR コードではなく GitHub でサインインします。上記の携帯電話回線テストを繰り返します。

## アクセスの取り消し

スマートフォンを紛失した場合は、VPN でデバイスを失効し、デーモンを停止します。再起動すると生成されたトークンがローテーションされます。設定済みトークンは自分で置き換えてください。上記の `persistSessions: false` 設定により、再起動するとこのデーモン実行で発行されたすべての OAuth セッションが終了します。再度アクセスを許可する前に、ID プロバイダーのアカウントを保護してください。ホーム画面のアイコンを削除しても、Local Control を切断しても、これらのプライマリリスナーは閉じられません。

## トラブルシューティング

- **タイムアウト:** 両方の VPN 接続、コンピューターの現在のアドレス、プライベート DNS、選択したポートのファイアウォールルールを確認します。
- **証明書の警告:** 停止してください。スマートフォンの信頼設定と、証明書が開いた IP アドレスや名前を正確にカバーしているかを確認します。
- **403 またはログイン失敗:** `Invalid Host header` の場合はアップストリームの `Host` とポートを確認します。origin エラーの場合はブラウザの origin と `--allow-origin` および `publicOrigin` を比較します。GitHub がリダイレクト戻りしたがアクセスが失敗する場合は、コールバックとアカウント ID を確認します。
- **チャットの更新がまとめて届く、または音声が失敗する:** SSE バッファリング、WebSocket アップグレード、許可された origin、マイクの権限を確認します。