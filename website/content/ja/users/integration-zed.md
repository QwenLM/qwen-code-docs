# Zed での Qwen Code

Agent Client Protocol (ACP) を介して、[Zed](https://zed.dev/) で Qwen Code を外部エージェントとして使用します。Agent Panel で ` @` を使ってファイルを参照したり、Threads Sidebar で以前の会話に戻ったりできます。

![Zed Editor Overview](https://img.alicdn.com/imgextra/i1/O1CN01aAhU311GwEoNh27FP_!!6000000000686-2-tps-3024-1898.png)

## ACP レジストリからインストール（推奨）

Zed が Qwen Code パッケージを管理するため、グローバル CLI のインストールは不要です。

1. Zed のコマンドパレットを開き、`zed: acp registry` を実行します。**Agent Settings** → **External Agents** → **Add Agent** → **Install from Registry** から開くこともできます。
2. **Qwen Code** を見つけて **Install** をクリックします。

   ![ACP Registry](https://img.alicdn.com/imgextra/i4/O1CN0186ybL61EeG35fHFjy_!!6000000000376-2-tps-3056-1705.png)

3. Agent Panel で **Qwen Code** を使って新しいスレッドを開始します。サインインを求められたらサインインし、メッセージを送信して返信が届くことを確認します。

   ![Qwen Code ACP Installed](https://img.alicdn.com/imgextra/i1/O1CN01OXHhoR1J8irAvjs8F_!!6000000000984-2-tps-1247-703.png)

## 旧 Zed 拡張機能からの移行

[Zed は v1.5.0 でエージェントサーバー拡張機能を非推奨にしました](https://zed.dev/docs/extensions/agent-servers)。古い Qwen Code 拡張機能は、グローバル CLI を更新しても CLI `0.10.0` を実行します。

Extensions パネルから Qwen Code をインストールした場合は、ACP レジストリにすでにインストール済みとして表示されているか確認してください。必要に応じて、上記の手順でインストールしてください。レジストリのエージェントが新しいスレッドで応答することを確認してから、Extensions パネルから古い拡張機能を削除してください。

## ローカル CLI をカスタムエージェントとして使用

CLI のバージョンを自分で管理したい場合は、このオプションを選択します。[Node.js 22 以降](https://nodejs.org/)をインストールし、ターミナルで以下のコマンドを実行します。

```bash
npm install -g @qwen-code/qwen-code
qwen --version
```

Zed で **Agent Settings** → **External Agents** → **Add Agent** → **Add Custom Agent** を開きます。以下のエントリを設定に追加します。すでに `agent_servers` オブジェクトがある場合は、その中に `Qwen Code (local)` エントリのみを追加します。

```json
{
  "agent_servers": {
    "Qwen Code (local)": {
      "type": "custom",
      "command": "qwen",
      "args": ["--acp"]
    }
  }
}
```

Agent Panel で **Qwen Code (local)** を使って新しいスレッドを開始します。

![Qwen Code Integration](https://img.alicdn.com/imgextra/i1/O1CN013s61L91dSE1J7MTgO_!!6000000003734-2-tps-2592-1234.png)

## トラブルシューティング

- レジストリのエージェントが見つからない場合は、`zed: acp registry` を実行し、**Qwen Code** がインストールされていることを確認してください。
- Zed がローカル CLI を見つけられない場合は、`command` を `qwen` 実行ファイルのフルパスに設定してください。
- エージェントが応答しない場合は、コマンドパレットから `dev: open acp logs` を実行してください。[問題を報告する](https://github.com/QwenLM/qwen-code/issues)際は、Zed のバージョン、インストール方法、および関連するログメッセージ（シークレットを除去したもの）を含めてください。