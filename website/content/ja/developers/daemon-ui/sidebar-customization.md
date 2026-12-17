# WebShell サイドバー — カスタマイズガイド

`WebShellSidebar` は、web-shell の `App` コンポーネント内で描画されるセッションリストおよびナビゲーションパネルです。本文書では、各視覚領域を現在のカスタマイズ機能に対応させ、外部注入ポイントを持たない領域を特定します。

## サイドバーの有効化

サイドバーはデフォルトで**Homeのみ**です: 下部に折りたたみコントロール付きの300pxセッションカラムです。`sidebar` を省略するか、`true` または `{}` を渡すとこのデフォルトが使用されます。非表示にするには `sidebar={false}` または `{ enabled: false }` を渡します。

```tsx
import { WebShellWithProviders } from '@qwen-code/web-shell';

<WebShellWithProviders
  baseUrl="http://localhost:4170"
  sidebar={true} // Home-only default
  // or with fine-grained options:
  // sidebar={{ enabled: true, defaultCollapsed: false, ... }}
/>;
```

## レイアウト概要

Homeのみのホストでは、ブランディング、New session、ワークスペース、アーカイブされたセッション、折りたたみコントロールが1つのカラムに表示されます。利用可能な別のプライマリエントリ（組み込みまたは `primaryNav.customItems`）またはフッターアクションを設定すると、デフォルトの300pxセカンダリカラムの横に56pxのアイコンレールが追加されます。プライマリエントリはレールに配置され、垂直スペースが不足すると自動的に More に折りたたまれます。Settings は More と折りたたみコントロールのすぐ上のレール下部に直接配置されます。残りのフッターアクションとバージョンは More に表示されます。カスタムレンダラーは広いHomeカラムに残ります。公開のレイアウトオプションはありません。

**破壊的変更:** 以前は、`sidebar` を省略するとサイドバーが非表示になり、サイドバーが有効な状態でナビゲーション/フッターのアイテムリストを省略するとすべての組み込みアイテムが公開されていました。ホストは以前の非表示デフォルトを維持するために `sidebar={false}` を渡すか、必要なエントリを明示的にリストする必要があります。スタンドアロンWeb Shellはフルメニューを明示的に設定します。`branding.hideWhenCompact` のデフォルトは `false` になりました。コンパクトドロワーで非表示のブランドを維持するには `true` に設定します。

## カスタマイズ可能な領域

### ① ブランディング — `branding`

```ts
interface WebShellSidebarBranding {
  render?: () => ReactNode; // replace the entire branding row
  hideWhenCompact?: boolean; // hide branding in the compact drawer (default: false)
}
```

| 値                               | 効果                                                      |
| -------------------------------- | --------------------------------------------------------- |
| `undefined`（デフォルト）         | 解決されたブランド: `brand` prop → デーモン `GET /brand` → 組み込みの Qwen ロゴ + "Qwen Code" テキスト |
| `false`                          | ブランディング行全体を非表示                                |
| `{ render: () => <MyHeader /> }` | カスタムコンテンツで全面置換                                |
| `{ hideWhenCompact: false }`     | コンパクトドロワーでもブランディングを表示（デフォルト）    |

デフォルト行はデータ駆動であり、固定ではありません。`ui.brand` 設定を配信するデーモンはテキストを変更し、マークを差し替えます。また、埋め込みホストはシェルコンポーネントの `brand` prop で両方をオーバーライドできます（`onBrandResolved` はホスト自身のクローム用の結果を報告します）。`branding.render` は引き続き最高優先度のオーバーライドであり、prop やデーモンで解決された値に優先します（以前と同様です）。

```tsx
sidebar={{
  branding: {
    render: () => (
      <div style={{ display: 'flex', gap: 8 }}>
        <img src="/my-logo.svg" alt="" width={24} />
        <span>My App</span>
      </div>
    ),
  },
}}
```

### ② プライマリナビゲーション — `primaryNav`

```ts
type WebShellSidebarPrimaryNavItem =
  | 'newTask' // ✏️ New session button
  | 'plugins' // 🧩 Plugins button
  | 'channels' // Channel sessions and settings
  | 'live' // Live sessions and settings; requires showLive
  | 'workflows' // Requires workflow support
  | 'managed' // Requires a managed-agent provider
  | 'scheduledTasks' // 📅 Scheduled Tasks button
  | 'goals'; // 🎯 Goals button

interface WebShellSidebarCustomPageContext {
  close: () => void; // close the custom panel and return to chat
  compact: boolean; // whether the shell is currently in compact layout
}

interface WebShellSidebarCustomItem {
  id: string; // stable unique host-defined id
  label: string; // accessible name & rail tooltip / overflow label
  icon: ReactNode; // 16-17px icon rendered in the rail and More menu
  renderContent?: (context: WebShellSidebarCustomPageContext) => ReactNode; // renders full-pane custom content in the main area
  panelKey?: string; // optional shared mount key to preserve subtree/iframe state across custom entries
  onClick?: () => void; // optional click handler
  active?: boolean; // controlled active state for items without renderContent
  disabled?: boolean; // disables the item in both rail and More menu
}

interface WebShellSidebarPrimaryNavOptions {
  items?: readonly WebShellSidebarPrimaryNavItem[]; // which built-in buttons to show (default: ['newTask'])
  customItems?: readonly WebShellSidebarCustomItem[]; // host-registered primary rail entries
  render?: () => ReactNode; // additional custom content after built-in buttons
}
```

プライマリナビゲーション領域には、`items` で制御される組み込みボタンが含まれます。

- `items` を指定しない場合は New session のみ表示されます。Home は常に存在します
- `items` を指定した場合、リストされたボタンのみ表示されます
- カスタムコンテンツは `render()` で組み込みボタンの後に追加できます

| 値                                         | 効果                                                |
| ------------------------------------------ | --------------------------------------------------- |
| `undefined`（デフォルト）                   | New session を含む Home                                 |
| `{ items: ['plugins'] }`                   | Home と Plugins。New session ボタンなし                 |
| `{ items: ['plugins', 'scheduledTasks'] }` | Home + Plugins + Scheduled Tasks                     |
| `{ items: [], render: () => ... }`         | カスタムコンテンツを含む Home。組み込みプライマリボタンなし |

```tsx
sidebar={{
  primaryNav: {
    items: ['plugins', 'scheduledTasks'],  // hide newTask and goals
    render: () => (
      <button onClick={() => console.log('custom action')}>
        🔗 Data Sync
      </button>
    ),
  },
}}
```

### ④ フッター — `footer`

```ts
type WebShellSidebarFooterItem =
  | 'settings' // ⚙ Settings panel
  | 'update' // Update action when supported
  | 'localFiles' // Local-files bridge when available
  | 'desktopRelay' // Use this computer through the existing desktop relay
  | 'workspacesOverview' // Workspace management when unlocked
  | 'version' // version label (e.g. "v0.19.10")
  | 'theme' // ☀/🌙 light/dark toggle
  | 'sessionsOverview' // ▦ session overview panel
  | 'splitView' // ◧ split view (shell containers at least 1024px wide)
  | 'daemonStatus' // 📊 daemon status panel
  | 'collapse'; // ◁/▷ collapse/expand toggle

interface WebShellSidebarFooterOptions {
  items?: readonly WebShellSidebarFooterItem[]; // which built-in items to show (default: ['collapse'])
  customItems?: readonly WebShellSidebarCustomItem[]; // custom items shown in More (rail) or footer (single-column)
  onOpenSettings?: () => void; // optional click override for the Settings button
  render?: () => ReactNode; // custom content in the Home footer
}
```

| 値                                           | 効果                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------- |
| `undefined`（デフォルト）                     | 折りたたみ/展開のみ                                                      |
| `false`                                      | フッター非表示。モバイルドロワーはクローズコントロールのみ保持            |
| `{ items: ['settings', 'theme', 'collapse'] }` | リストされたアイテムのみ表示。モバイルドロワーは常にクローズコントロールを保持 |

レールレイアウトでは、Settings は More と折りたたみ/展開コントロールのすぐ上のレール下部に直接昇格されます（`footer.onOpenSettings` をサポートします）。残りのフッターアクション、バージョン、およびオーバーフローしたプライマリレールエントリは More に表示されます。Homeのみのモードでは、既存のコンパクトフッター動作が維持されます。

```tsx
sidebar={{
  footer: { items: ['theme', 'collapse'] },  // minimal footer
}}
```

`render()` によるカスタムコンテンツは、広いHomeフッターに表示されます。

```tsx
sidebar={{
  footer: {
    items: ['collapse'],
    render: () => (
      <button onClick={() => openHelpCenter()}>
        ❓ Help
      </button>
    ),
  },
}}
```

**注:** `'scheduledTasks'` と `'goals'` はプライマリナビゲーション領域（②）に移動されており、埋め込みホストでは明示的な設定が必要です。これらは `footer.items` ではなく `primaryNav.items` で制御されます。

### その他のトップレベルオプション

```ts
interface WebShellSidebarOptions {
  enabled?: boolean; // show/hide sidebar (default: true, including when sidebar is omitted)
  defaultCollapsed?: boolean; // initial collapsed state (persisted in localStorage)
  showCompactToggle?: boolean; // show the collapse button in the chat area (default: true)
  showSessionSourceSwitch?: boolean; // show the Tasks/Channels switch (default: true)
  showLive?: boolean; // show daemon-owned Live conversations (default: false)
  branding?: false | WebShellSidebarBranding;
  primaryNav?: WebShellSidebarPrimaryNavOptions;
  hideProjectHeader?: boolean; // hide "Workspaces" header row (default: false = shown)
  sessionActions?: WebShellSidebarSessionActionsOptions;
  footer?: false | WebShellSidebarFooterOptions;
}
```

### セッションソーススイッチ — `showSessionSourceSwitch`

埋め込みホストで通常のタスクセッションのみを表示する場合は、`showSessionSourceSwitch` を `false` に設定します。

```tsx
sidebar={{
  showSessionSourceSwitch: false,
}}
```

これにより Tasks/Channels スイッチが削除され、アクティブ、アーカイブ、プライマリ、セカンダリのすべてのセッションクエリが `sourceType: "default"` に固定されます。このオプションを省略すると、チャネルセッションへのアクセスが維持されます。専用 Channels レールエントリが利用可能な場合、それはソースタブを置き換えます。そうでない場合、タブは残ります。

### Live コンバセーション — `showLive`

Live コンバセーションは、デフォルトでは埋め込みホストから非表示です。ホストがデーモン所有の Live コンバセーションを公開する必要がある場合はオプトインしてください。

以前のリリースでは明示的なオプションなしでこのグループが表示されていたため、これに依存するホストはアップグレード時に `showLive: true` を設定する必要があります。

```tsx
sidebar={{
  showLive: true,
  primaryNav: { items: ['newTask', 'live'] },
}}
```

`live` プライマリエントリがない場合、`showLive: true` は Home の既存 Live グループと Experimental 配下の設定を保持します。エントリがある場合、Live は独自のセッションカラムと設定ページを開きます。

### ③ ワークスペースヘッダー — `hideProjectHeader`

「Workspaces」ヘッダー行（折りたたみトグル、検索アイコン、ワークスペース追加ボタンを含む行）の表示/非表示を制御します。デフォルトは `false`（表示）です。

```tsx
sidebar={{
  hideProjectHeader: true,  // hide the "工作区 ▼ [🔍] [＋]" row
}}
```

非表示にしても、セッションリストエントリとアーカイブされたセッションは引き続き表示されます。アクションボタンとセッション検索バーを含むヘッダー行のみが削除されます。

### セッション行アクション — `sessionActions`

```ts
type WebShellSidebarSessionActionItem =
  | 'details' // 📝 Details (dropdown sub-menu)
  | 'rename' // ✏️ Rename (dropdown menu)
  | 'bindPr' // 🔗 Bind a GitHub PR (dropdown menu)
  | 'group' // 📁 Group/Move to folder (dropdown menu)
  | 'export' // 📤 Export chat history (dropdown menu)
  | 'delete' // 🗑 Delete session (dropdown menu)
  | 'pin' // 📌 Pin/Unpin (More by default)
  | 'archive' // 📦 Archive (dropdown menu)
  | 'split'; // ◫ Add to Split View (dropdown menu)

/** Subset with working inline (hover-button) handlers. */
type WebShellSidebarSessionInlineActionItem =
  | 'pin'
  | 'rename'
  | 'export'
  | 'delete';

interface WebShellSidebarSessionActionsOptions {
  items?: readonly WebShellSidebarSessionActionItem[]; // which actions to show (default: all)
  inlineItems?: readonly WebShellSidebarSessionInlineActionItem[]; // which items appear as inline buttons (default: [])
}
```

セッション行に表示されるアクションボタンを制御します。

- **`items`**: インラインとドロップダウンの両方のアクションのマスター可用性制御。標準行はこのリストから除外されたアイテムを非表示にします。Recent は固定アクションスロットを保持し、除外されたアイテムを有効化する代わりに無効なコントロールとして表示します。
- **`inlineItems`**: 標準セッション行で**インラインボタン**（ホバー時）として表示されるアイテムを制御します。デフォルトは `[]` で、Pin などのオプションアクションはデフォルトで More メニューに表示されます。インラインハンドラーが動作するアイテムのみ使用可能です: `'pin'`、`'rename'`、`'export'`、`'delete'`。コースポインターデバイスでは、このオプションに関係なくすべてのオプションアクションが More に残ります。`'details'`、`'bindPr'`、`'group'`、`'archive'`、`'split'` は標準行ではドロップダウン専用です。
- **`bindPr` の組み込み条件**: セッションがメタデータの変更をサポートしている場合にのみ表示されます — プライマリまたはロックされたワークスペースの現在のセッション、または `workspace_session_metadata` ケーパビリティを持つ他のセッション（そのセッションがロックまたは制限されたセカンダリワークスペースにある場合は `workspace_qualified_rest_core` も必要） — かつ、行がスタンドアロンセッション（最近の行を含む）ではない場合 — スタンドアロンのメタダルートは表示名のみを受け付けます。これは `rename` アイテムとは独立しています: ホストは `rename` なしで `bindPr` をホワイトリストに登録できます。

**標準行の表示優先度**: インラインボタンを表示するには、`items` とアイテムの組み込み条件と `inlineItems` のすべてを満たす必要があります。たとえば、`delete` をインラインで表示するには、`items` に `'delete'` が含まれ、かつ `inlineItems` に `'delete'` が含まれている必要があります。

設定内のアーカイブ行では、Export conversation と Restore がインラインボタンとして使用され、Rename と Delete は More に配置されます。これらのアクションも `items` と組み込みの可用性制限に従い、`inlineItems` はこのレイアウトを変更しません。既存のスタイルは、ホバーまたはキーボードフォーカスでこれらのボタンを表示し、タッチデバイス上でも表示を維持します。Recent セクションで読み込まれた行は、デスクトップで専用の Pin と Archive ボタンを保持します。コースポインターデバイスでは、同じアクションと無効状態ガードを持つ More メニューを使用します。Recent はその固定アクションスロットを予約し、除外または利用不可のアクションをスロットを非表示にする代わりに無効としてレンダリングします。

| 値                                       | 効果                                         |
| ---------------------------------------- | -------------------------------------------- |
| `undefined`（デフォルト）                 | すべてのオプションアクションが More に表示 |
| `{ inlineItems: ['pin', 'delete'] }`     | Pin + delete をインラインボタンとして表示       |
| `{ inlineItems: [] }`                    | 標準行ではインラインボタンなし                  |
| `{ inlineItems: ['rename', 'export'] }` | Rename + export をインラインボタンとして表示    |

ドロップダウンアイテムが有効になっていない場合、ドロップダウントリガー（⋮）は自動的に非表示になります。インラインボタンは、ケーパビリティ条件と `items` の両方を満たす場合にのみ表示されます。アーカイブは、現在のセッションおよび実行中のターンを持つセッションでは無効になります。デーモンはアーカイブ時にライブセッションをクローズするためです。

`'split'` は他のアイテムと同様にデフォルトで有効ですが、ホストが `onAddSessionToSplitView` を配線した場合にのみ効果を持ちます。サイドバーはキャパシティのために `splitSessionIds` prop も読み取ります。スプリットで既に開いているセッションは、説明付きのタイトルでアイテムを無効にしてレンダリングします。ペイン制限の場合や、スプリットが閉じられている間の現在のセッションも同様です。

```tsx
sidebar={{
  sessionActions: {
    items: ['details', 'rename', 'export', 'delete', 'pin'],  // which actions to show (master control)
    inlineItems: ['pin', 'delete'],  // pin + delete as inline buttons
  },
}}
```

## カスタマイズ不可の領域

### ワークスペース（セッションリスト内）

セッションリストが表示されている場合、以下のサブ領域は描画されますが**個別にカスタマイズはできません**。

| 側面                   | 詳細                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| データソース            | `useSessions()` フック → デーモン API（`/sessions` エンドポイント）        |
| セッションリストのソート  | 作成時刻の降順                                                            |
| セッション行の描画      | 内部の `renderSessionRow` `useCallback` — 注入不可                         |
| 検索 / フィルタ         | クライアントサイドのテキストマッチングによる組み込み検索バー                |
| セッショングループ       | `SessionGroupSection` コンポーネント（6 色のプリセット + カスタム hex）    |
| ワークスペースセクション | デーモンワークスペースごとの `WorkspaceSection`、置換不可                  |
| ワークスペース追加ダイアログ | 組み込みの `AddWorkspaceDialog`                                      |

### ⑤ リサイズハンドル

- サイドバー幅をリサイズするための右端のドラッグハンドル
- 幅は localStorage にサイドバーの合計幅として永続化されます。デフォルトは Homeのみで300px、レール付きで356pxです。復元された幅は Homeのみで最小220px、レール付きで276pxにクランプされます。古い値が盲目的に56px増加されることはありません。折りたたみ閾値以下にドラッグしてもサイドバーは折りたたまれます。
- 環境パネルのドックブレークポイントはレールの56pxを無視します（メッセージ領域がそれらを譲るため）、パネルは Homeのみのサイドバーと同じウィンドウ幅でドッキングを続けます（例: 1440pxウィンドウ）。
- 設定不可

## ランタイム動作 prop

以下の `WebShellProps` はサイドバーの動作に間接的に影響します。

| Prop                            | 効果                                   |
| ------------------------------- | -------------------------------------- |
| `onNewSession`                  | 新規セッションハンドラーをオーバーライド   |
| `onLoadSession`                 | セッション読み込みロジックをオーバーライド |
| `onSessionIdChange`             | セッション切替に反応する                 |
| `splitSessionIds`               | スプリットビューセッションを外部から制御   |
| `theme` / `onThemeChange`       | テーマの制御 / 監視                     |
| `language` / `onLanguageChange` | UI 言語の制御 / 監視                    |
| `activeCustomSidebarItemId` / `onActiveCustomSidebarItemChange` | アクティブな `renderContent` カスタムサイドバーパネルをプログラムで制御または監視 |

## 折りたたみ状態とモバイル状態

| 状態       | 動作                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| 展開状態    | テキストラベル付きの完全なサイドバー                                                                                |
| 折りたたみ  | Homeのみ: 既存の56pxストリップとホバーセッション。レール付き: 56pxプライマリレールのみ                              |
| モバイル    | タッチドロワーは幅制限内でコンテナの85%を使用します。制約付きの非タッチドロワーは70%のままです |

折りたたみ状態は `qwen-code-web-shell-sidebar-collapsed` キーで `localStorage` に永続化されます。

サイドバー、そのコンパクトドロワー、および空のチャットのウェルカムクロームはシェルコンテナ幅（760pxでコンパクト）に従います。チャットメッセージコンテンツはビューポートベースのブレークポイントを保持します。スプリット可用性は1024pxを使用し、スプリットサイドバールームは1200pxを使用します。キーボード折りたたみは、非表示のセカンダリカラムからフォーカスをレールコントロールに移動します。

リサイズされたデスクトップ幅は展開レイアウトでのみ復元されます。モバイルドロワーを開閉しても、その幅や永続化されたデスクトップの折りたたみ設定は上書きされません。

## ソースコードの場所

| コンポーネント       | ファイル                                                                    |
| -------------------- | --------------------------------------------------------------------------- |
| WebShellSidebar      | `packages/web-shell/client/components/sidebar/WebShellSidebar.tsx`          |
| SessionGroupSection  | `packages/web-shell/client/components/sidebar/SessionGroupSection.tsx`      |
| WorkspaceSection     | `packages/web-shell/client/components/sidebar/WorkspaceSection.tsx`         |
| Sidebar styles       | `packages/web-shell/client/components/sidebar/WebShellSidebar.module.css`   |
| App integration      | `packages/web-shell/client/App.tsx`（`WebShellSidebar` を検索）              |
| Entry point (dev)    | `packages/web-shell/client/main.tsx`（明示的なプライマリおよびフッターアイテムリスト） |

