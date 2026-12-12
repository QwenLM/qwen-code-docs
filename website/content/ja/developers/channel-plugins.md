# チャネルプラグイン開発者ガイド

チャネルプラグインは、Qwen Code をメッセージングプラットフォームに接続します。これは [extension](../users/extension/introduction) としてパッケージ化され、起動時にロードされます。プラグインのインストールと設定に関するユーザー向けドキュメントについては、[Plugins](../users/features/channels/plugins) を参照してください。

## 全体像

プラグインは Platform Adapter 層に配置されます。プラットフォーム固有の処理（接続、メッセージの受信、レスポンスの送信）をプラグイン側で処理します。`ChannelBase` はその他のすべて（アクセス制御、セッションルーティング、プロンプトのキューイング、スラッシュコマンド、クラッシュリカバリ）を処理します。

```
Your Plugin  →  builds Envelope  →  handleInbound()
ChannelBase  →  gates → commands → routing → ChannelAgentBridge.prompt()
ChannelBase  →  calls your sendMessage() with the agent's response
```

`ChannelAgentBridge` はアダプター向けのブリッジコントラクトです。現在のスタンドアロンパス `qwen channel start` は `AcpBridge` を提供しますが、同じアダプターが将来的に他のブリッジ実装の背後で実行できるように、プラグインコードではコンストラクタのパラメータを `ChannelAgentBridge` として型指定する必要があります。

既存の TypeScript プラグインの移行に関する注意: アダプターのコンストラクタまたはファクトリで `bridge` を明示的に `AcpBridge` として型指定している場合は、その注釈を `ChannelAgentBridge` に変更し、そのコントラクトで公開されているメソッドのみを使用し続けてください。JavaScript プラグインは実行時に影響を受けず、スタンドアロンの `qwen channel start` は引き続き現在の `AcpBridge` 実装を渡します。

## ランタイムモード

同じプラグインアダプターは、どちらのチャネルランタイムでもホストできます。

- `qwen channel start [name]` は、スタンドアロンの ACP バックドサービスです。引き続き `AcpBridge` を使用し、デーモン外でチャネルを実行するための安定したコマンドであり続けます。
- `qwen serve --channel <name>` および繰り返可能な `--channel` フラグは、実験的なデーモン管理チャネルワーカーを起動します。名前付きチャネルは所有ワークスペースごとにグループ化され、所有ランタイムごとに 1 つのワーカーが配置されます。`--channel all` は意図的にプライマリワークスペースの設定されたチャネルのみを起動します。ワーカーは `qwen serve` によって所有され、SDK を介してそのデーモンに接続し、アダプターに `DaemonChannelBridge` に基づく `ChannelAgentBridge` ファサードを渡します。

デーモン管理チャネルはデーモンのライフサイクルとステータスレポートを継承します。アダプターやプラットフォーム SDK の障害によってデーモンがクラッシュしないように、意図的にプロセス外で実行されます。各名前付きチャネルは、正確に 1 つの登録済みの信頼されたワークスペースに解決される必要があります。そのワーカーはそのランタイムの正規 cwd と環境オーバーレイを受け取ります。cwd を持たないユーザー/システムチャネルは複数のワークスペースが登録されている場合は曖昧ですが、ワークスペースローカルの設定ファイル内のチャネルはデフォルトでそのワークスペースに属します。`--channel all` はプライマリのみに留まり、名前付き選択と組み合わせることはできません。

## プラグインオブジェクト

拡張機能のエントリーポイントは、`ChannelPlugin` に準拠する `plugin` をエクスポートします。

```typescript
import type { ChannelPlugin } from '@qwen-code/channel-base';
import { MyChannel } from './MyChannel.js';

export const plugin: ChannelPlugin = {
  channelType: 'my-platform', // 一意の ID。settings.json の "type" フィールドで使用
  displayName: 'My Platform', // CLI 出力に表示される
  requiredConfigFields: ['apiKey'], // 起動時に検証される（標準の ChannelConfig 以外）
  createChannel: (name, config, bridge, options) =>
    new MyChannel(name, config, bridge, options),
};
```

## チャネルアダプター

`ChannelBase` を継承し、3 つのメソッドを実装します。

```typescript
import { ChannelBase } from '@qwen-code/channel-base';
import type {
  ChannelBaseOptions,
  ChannelAgentBridge,
  ChannelConfig,
  Envelope,
  SessionTarget,
} from '@qwen-code/channel-base';

export class MyChannel extends ChannelBase {
  constructor(
    name: string,
    config: ChannelConfig,
    bridge: ChannelAgentBridge,
    options?: ChannelBaseOptions,
  ) {
    super(name, config, bridge, options);
  }

  async connect(): Promise<void> {
    // プラットフォームに接続し、メッセージハンドラを登録
    // メッセージが届いたら:
    const envelope: Envelope = {
      channelName: this.name,
      senderId: '...', // 安定した、一意のプラットフォームユーザー ID
      senderName: '...', // 表示名
      chatId: '...', // チャット/会話 ID（DM とグループで区別）
      text: '...', // メッセージテキスト（@メンションを除去）
      isGroup: false, // 正確に設定 — GroupGate で使用
      isMentioned: false, // 正確に設定 — GroupGate で使用
      isReplyToBot: false, // 正確に設定 — GroupGate で使用
    };
    this.handleInbound(envelope);
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    // マークダウンをプラットフォーム形式にフォーマットし、必要に応じて分割して配信
  }

  disconnect(): void {
    // 接続をクリーンアップ
  }
}
```

ほとんどのアダプターは `options` を変更せずにそのまま渡す必要があります。アダプターが独自の `SessionRouter` を作成し、そのルーターを `super()` に渡す場合は、`ChannelBaseOptions` で `registerBridgeEvents: true` を設定し、`ChannelBase` が `toolCall` および `sessionDied` イベントを直接受信できるようにします。チャネルゲートウェイによって提供されるルーターの場合は、設定しないままにします。

アダプターがシェルコマンドまたは BTW サイドクエスションの動作を公開する場合は、有効にする前に `bridge.shellCommand` / `bridge.btw` メソッドがそれぞれ存在することを確認してください。デーモン管理ワーカーは、デーモンが対応する `session_shell_command` / `session_btw` ケイパビリティをアドバタイズしない限り、それらのオプションメソッドを省略します。これらのチャネルアダプターメソッドは、既存の JSON サイドクエスション API をカバーします。SSE を使用する直接デーモンクライアントは、`streamSessionBtw` を呼び出す前に `session_btw_stream` を個別に確認する必要があります。デーモンは、登録されたすべてのランタイム ACP セッションブリッジが `generateSessionBtwStream` を実装している場合にのみこれをアドバタイズします。既存の `bridge.btw` アダプターコントラクトはストリーミングサポートを意味するものではありません。

## エンベロープ

プラットフォームデータから構築する正規化されたメッセージオブジェクト。ブール値フラグはゲートロジックを制御するため、正確である必要があります。

| フィールド       | 型           | 必須     | 備考                                                                       |
| ---------------- | ------------ | -------- | -------------------------------------------------------------------------- |
| `channelName`    | string       | Yes      | `this.name` を使用                                                         |
| `senderId`       | string       | Yes      | メッセージ間で安定している必要がある（セッションルーティング + アクセス制御に使用） |
| `senderName`     | string       | Yes      | 表示名                                                                     |
| `chatId`         | string       | Yes      | DM とグループを区別する必要がある                                          |
| `chatName`       | string       | No       | プラットフォームから提供されるグループ/会話名                              |
| `text`           | string       | Yes      | ボットの @メンションを除去                                                 |
| `threadId`       | string       | No       | `sessionScope: "thread"` の場合                                            |
| `messageId`      | string       | No       | プラットフォームのメッセージ ID — レスポンスの相関付けに有用               |
| `isGroup`        | boolean      | Yes      | GroupGate がこれに依存                                                     |
| `isMentioned`    | boolean      | Yes      | GroupGate がこれに依存                                                     |
| `isReplyToBot`   | boolean      | Yes      | GroupGate がこれに依存                                                     |
| `referencedText` | string       | No       | 引用メッセージ — コンテキストとして先頭に追加                              |
| `imageBase64`    | string       | No       | Base64 エンコードされた画像（レガシー — `attachments` を推奨）             |
| `imageMimeType`  | string       | No       | 例: `image/jpeg`（レガシー — `attachments` を推奨）                        |
| `attachments`    | Attachment[] | No       | 構造化されたメディア添付ファイル（下記参照）                               |

### 添付ファイル

画像、ファイル、オーディオ、ビデオには `attachments` 配列を使用します。`handleInbound()` はそれらを自動的に解決します。base64 の `data` を持つ画像はビジョン入力としてモデルに送信され、`filePath` を持つファイルはパスがプロンプトに追加され、エージェントが読み取れるようになります。

```typescript
interface Attachment {
  type: 'image' | 'file' | 'audio' | 'video';
  data?: string; // base64 エンコードされたデータ（画像、小さなファイル）
  filePath?: string; // ローカルファイルへの絶対パス（ディスクに保存された大きなファイル）
  mimeType: string; // 例: 'application/pdf', 'image/jpeg'
  fileName?: string; // プラットフォームからの元のファイル名
}
```

例 — アダプターでのファイルアップロードの処理:

```typescript
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const buf = await downloadFromPlatform(fileId);
const dir = join(tmpdir(), 'channel-files');
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
const filePath = join(dir, fileName);
writeFileSync(filePath, buf);

envelope.attachments = [
  {
    type: 'file',
    filePath,
    mimeType: 'application/pdf',
    fileName,
  },
];
```

レガシーな `imageBase64`/`imageMimeType` フィールドは後方互換性のために引き続き機能しますが、新しいコードでは `attachments` が推奨されます。

## 拡張機能マニフェスト

`qwen-extension.json` でチャネルタイプを宣言します。キーはプラグインオブジェクトの `channelType` と一致する必要があります。

```json
{
  "name": "my-channel-extension",
  "version": "1.0.0",
  "channels": {
    "my-platform": {
      "entry": "dist/index.js",
      "displayName": "My Platform Channel"
    }
  }
}
```

## オプションの拡張ポイント

**カスタムスラッシュコマンド** — コンストラクタで登録します。

```typescript
this.registerCommand('mycommand', async (envelope, args) => {
  await this.sendMessage(envelope.chatId, 'Response');
  return true; // 処理済み、エージェントに転送しない
});
```

**処理中インジケーター** — `onPromptStart()` と `onPromptEnd()` をオーバーライドして、プラットフォーム固有のタイピングインジケーターを表示します。これらのフックは、プロンプトが実際に処理を開始したときにのみ発生し、バッファリングされたメッセージ（コレクトモード）やゲート/ブロックされたメッセージでは発生しません:

```typescript
protected override onPromptStart(chatId: string, sessionId: string, messageId?: string): void {
  this.platformClient.sendTyping(chatId); // プラットフォームの API
}

protected override onPromptEnd(chatId: string, sessionId: string, messageId?: string): void {
  this.platformClient.stopTyping(chatId);
}
```

**ツール呼び出しフック** — `onToolCall()` をオーバーライドして、エージェントのアクティビティ（例: 「シェルコマンドを実行中...」）を表示します。

**ストリーミングフック** — チャンクごとの段階的な表示（例: メッセージをその場で編集）のために `onResponseChunk(chatId, chunk, sessionId, segment)` をオーバーライドします。最終的な配信をカスタマイズするには `onResponseComplete(chatId, fullText, sessionId, segment)` をオーバーライドします。デーモン管理の名前付きタスクモードでは、`segment.sourceLabel` はそのセグメントの不変な配信メタデータです。独立して表示される各メッセージまたはカード（個別に表示される最終レスポンスを含む）に一度だけレンダリングしますが、生バッファやモデルテキストには追加しないでください。アダプター所有のセグメント状態は `onOutputSegmentEnd()` からクリアします。

**名前付きタスクの属性** — `sendThreadMessage(chatId, threadId, text, sourceLabel)` は、ワンショットおよびプロアクティブ配信の境界に対して同じオプションのプレーンテキストラベルを受け取ります。デフォルト実装はプレーンメッセージを処理します。配信をオーバーライド、メッセージの分割、カードの出力、またはフォールバック送信を行うアダプターは、独立して表示されるすべての境界でラベルを繰り返し、ターゲットのマークアップ方言に対してラベルのみをエスケープし、そのレンダリングサイズをプラットフォームの制限に含める必要があります。プレゼンテーションの前に、生レスポンスに対して未返信チェック、メディアマーカーのプロジェクション、監査ハッシング、トランスクリプトの永続化、およびリトライボディのキャプチャを実行してください。配信が再起動安全なリトライのために永続化される場合は、キャプチャされたラベルを別途永続化してください。

インタラクティブな `ChannelUserInputRequestContext` も `sourceLabel` を保持します。カード、ターミナルの置換、およびプレーンなフォールバックは、既存のリクエスト、セッション、実行、オーナー、およびターゲットのチェックを弱めることなく、それを保持する必要があります。

**プロアクティブ配信** — アダプターがアクティブなインバウンドリクエストなしに送信できる場合は、`supportsProactiveSend()` をオーバーライドして `true` を返します。`ChannelBase` はこのケイパビリティを永続チャネルループ、Webhook タスク、バックグラウンドエージェントの結果、およびデーモン配信に使用します。デフォルトのターゲットポリシーはスレッドターゲットを拒否します。プラットフォームが安全に配信できるターゲット形状に対してのみ、保護されたターゲットチェックをオーバーライドしてください。

```typescript
override supportsProactiveSend(): boolean {
  return true;
}

protected override supportsProactiveTarget(target: SessionTarget): boolean {
  return target.threadId === undefined;
}

protected override async pushProactive(
  target: SessionTarget,
  text: string,
  sourceLabel?: string,
): Promise<void> {
  await this.sendThreadMessage(
    target.chatId,
    target.threadId,
    text,
    sourceLabel,
  );
}
```

汎用デーモン配信が異なるターゲット形状を受け入れる場合は `supportsProactiveDeliveryTarget()` を使用し、Webhook 配信がループやバックグラウンドの結果と異なる場合は `supportsProactiveWebhookTarget()` を使用します。サポートされていないターゲットは、別の会話にフォールバックするのではなく、拒否されたままにしてください。

`onResponseChunk` からチャンクをストリーミングするアダプターは、`isProactivePromptTurn(sessionId)` も確認する必要があります。これはループおよび Webhook ターンで `true` となり、その結果は `ChannelBase` によって `pushProactive` を介して一度に完全に配信され、`onResponseComplete` が呼び出されることはありません。それらのターンに対して段階的な出力を投稿すると同じテキストが 2 回投稿されることになるため、チャンクフラッシングシンクはそれらを抑制する必要があります。

**メディア** — `envelope.attachments` に画像/ファイルを入力します。上記の[添付ファイル](#attachments)を参照してください。

## 参考実装

- **プラグインの例** (`packages/channels/plugin-example/`) — 最小限の WebSocket ベースのアダプター。良い出発点となります。
- **Telegram** (`packages/channels/telegram/`) — フル機能: 画像、ファイル、フォーマット、タイピングインジケーター
- **DingTalk** (`packages/channels/dingtalk/`) — リッチテキスト処理を備えたストリームベース
- **Microsoft Teams** (`packages/channels/msteams/`) — SDK 認証 Webhook、プライベート/グループテキストおよびスレッド返信。永続化を所有するアプリケーション向けに、待機ホスト受け入れとガードされた配信も公開します。スタンドアロンおよびホスト型のコントラクトについては、[パッケージガイド](https://github.com/QwenLM/qwen-code/blob/main/packages/channels/msteams/README.md)を参照してください。
