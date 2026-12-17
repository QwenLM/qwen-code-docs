# Agent Plugins v1

Qwen Code は、ポータブルな [Agent Plugins v1](https://agent-plugins.org/) パッケージをネイティブに読み込みます。パッケージは標準の `plugin.json`、`mcp.json`、`SKILL.md` ファイルをそのまま保持します。インストール時に `qwen-extension.json` が生成されたり、ポータブルファイルが書き換えられたりすることはありません。

既存の拡張機能コマンドをローカルディレクトリ、リンク、アーカイブ、Git リポジトリ、アーカイブ URL、または npm パッケージに対して使用します。

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

ルートマニフェストは `$schema` でフォーマットを選択します。パッケージ自身の `version` は独立しています。この例は公開された 1.0.0 フォーマットをターゲットにしています。

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## サポートされている機能

| 機能                                         | サポート                                 |
| -------------------------------------------- | ---------------------------------------- |
| 直下の子 `skills/*/SKILL.md`                 | はい                                      |
| stdio MCP サーバー                           | はい                                      |
| Streamable HTTP MCP サーバー                 | はい                                      |
| レガシー HTTP+SSE MCP サーバー               | なし。エントリはスキップされます          |
| ルート `hooks.json`                          | 1.1.0 ワーキングドラフトのみ             |
| コマンド、エージェント、フックディレクトリ   | 無視されます                              |
| ワークフロー                                 | なし。ディレクトリは無視されます          |
| Qwen コンテキスト、設定、チャネル、アプリ    | なし                                      |
| `extensions.*` クライアント名前空間          | なし。未実装の名前空間は無視されます      |

スキルは [Agent Skills 仕様](https://agentskills.io/specification) に従います。無効なスキルはスキップされますが、有効な兄弟スキルが無効になることはありません。実験的な `allowed-tools` フィールドは文字列として認識されますが、Qwen ツールの事前承認は行いません。

stdio MCP サーバーの場合、Qwen Code は `args`、環境変数の値、および `cwd` 内で `${PLUGIN_ROOT}` と `${PLUGIN_DATA}` を一度だけ展開します。`PLUGIN_DATA` は書き込み可能なインストールごとのディレクトリで、その内容はアップデートや再インストールをまたいで保持されます。リモート MCP エンドポイントは HTTPS を使用する必要があります。ただし、ループバック HTTP エンドポイントは例外です。

## 1.1.0 ドラフトのポータブルフック

[ワーキングドラフト](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks) をオプトインするには、ルートの `plugin.json` のスキーマを `https://agent-plugins.org/schemas/1.1.0/plugin.schema.json` に設定します。パッケージに `mcp.json` が含まれる場合は、そこでも `https://agent-plugins.org/schemas/1.1.0/mcp.schema.json` を使用してください。`hooks.json` を `plugin.json` と同じ場所に配置します。1.0.0 パッケージはこのファイルを無視します。`hooks/hooks.json` などのクライアント固有のファイルは、どちらのバージョンでもアクティブになりません。

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

例えば、これをプラグインルートに `check.mjs` として保存します。

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

信頼できるフックのみをインストールしてください。各ハンドラは、プラグインルートで直接引数を持ち、暗黙のシェルなしの新しいローカルプロセスとして実行されます。環境変数に `PLUGIN_ROOT` と `PLUGIN_DATA` を受け取ります。Qwen Code は引数内の `${PLUGIN_ROOT}` と `${PLUGIN_DATA}` を一度だけ展開します。

各プロセスは stdin から 1 つの JSON イベントを読み取ります。意見がない場合は空の stdout で正常に終了するか、以下の JSON 結果のいずれかを書き出します。

| イベント            | 結果の例                                                             |
| ------------------- | -------------------------------------------------------------------- |
| `SessionStart`      | `{"additional_context":"Read the project guide."}`                   |
| `UserPromptSubmit`  | `{"decision":"deny","reason":"Private prompt"}` または additional context |
| `PreToolUse`        | `{"decision":"allow"}` または `{"decision":"deny","reason":"Read only"}` |
| `PostToolUse`       | `{"additional_context":"Check the result."}`                         |
| `Stop`              | `{"decision":"continue","reason":"Verify the change."}`              |

拒否は承認に優先します。承認は現在のツール入力のみに適用され、明示的なポリシーや必要なユーザーインタラクションをオーバーライドできません。ツールイベントは Qwen Code のネイティブデータを運び、オプションの `tool_profile` は省略されます。無効な出力、タイムアウト、および 0 以外の終了コードは判断を提供しません。ヘッドレス CLI はブロックされたプロンプトの理由を stderr に報告します。
