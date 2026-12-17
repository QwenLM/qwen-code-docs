# 能力与协议版本控制

## 概述

`GET /capabilities` 是 daemon 的预检端点。每个 SDK 客户端在调用任何其他路由之前都应读取它，以便了解 daemon 使用的协议版本、启用了哪些 feature tag，以及 daemon 接受哪些 workspace runtime。契约如下：

- **只有一个协议版本：`v1`。** `SERVE_PROTOCOL_VERSION = 'v1'` 且 `SUPPORTED_SERVE_PROTOCOL_VERSIONS = ['v1']`。v1 在内部是增量添加的；破坏性的 frame-shape 更改保留给 v2。
- **每个 tag 都有一个 `since` 版本。** 未来的 v2 daemon 可以同时广播 v1 和 v2 tag。
- **部分 tag 是有条件的。** 列在 `CONDITIONAL_SERVE_FEATURES` 中的 tag 仅在相应的部署开关启用时才会被广播。tag 的存在意味着该行为存在。
- **Capability tag = 行为契约。** 在现有 tag 下添加新行为可能会悄悄破坏预检了旧 tag 的客户端。新行为需要新 tag。

完整的注册表位于 `packages/cli/src/serve/capabilities.ts`。

## 职责

- 声明 daemon 可能广播的每个 feature。
- 根据协议版本和部署开关过滤广播的 features。
- 暴露 `getRegisteredServeFeatures()`（所有 key，未过滤）、`getAdvertisedServeFeatures(version, toggles)`（已过滤）和 `getServeProtocolVersions()`（envelope `{ current, supported }`）。
- 保持“tag 存在意味着行为存在”的不变量。`server.test.ts` 包含一个测试，确保每个 conditional tag 在其开关打开时都会广播；添加没有 predicate 的 conditional tag 会导致该测试失败。

## 架构

### Capability envelope

`/capabilities` 返回：

```ts
{
  v: 1,                    // CAPABILITIES_SCHEMA_VERSION
  mode: 'http-bridge',
  features: ServeFeature[],
  workspaceCwd: string,
  workspaces?: Array<{ id: string, cwd: string, primary: boolean, trusted: boolean }>,
  protocol?: { current: 'v1', supported: ['v1'] },
  policy?: { permission: PermissionPolicy },
}
```

`workspaceCwd` 是规范的主 workspace 路径（参见 [`02-serve-runtime.md`](./02-serve-runtime.md)）。当前 daemon 使用 `workspaces[]` 作为已注册的 runtime 目录；`multi_workspace_sessions` 表示有多个 runtime 处于活跃状态。`policy.permission` 是活动的 mediator policy。

### `ServeCapabilityDescriptor`

```ts
interface ServeCapabilityDescriptor {
  since: ServeProtocolVersion; // current = 'v1'
  modes?: readonly string[]; // lists operation modes when a feature has modes
}
```

有四个 v1 tag 使用了 `modes`：

- `mcp_guardrails: { since: 'v1', modes: ['warn', 'enforce'] }` - 客户端在依赖拒绝行为之前应预检 `'enforce'`。
- `permission_mediation: { since: 'v1', modes: ['first-responder', 'designated', 'consensus', 'local-only'] }` - 这是构建时支持的集合；活动的 policy 在 `policy.permission` 中。
- `workspace_voice_transcription: { since: 'v1', modes: ['batch'] }` - daemon 提供的转录路径。
- `voice_transcribe: { since: 'v1', modes: ['streaming', 'batch'] }` - `/voice/stream` WebSocket 上可用的两种转录路径。

### Conditional tags

```ts
export const CONDITIONAL_SERVE_FEATURES: ReadonlyMap<
  ServeFeature,
  (toggles: AdvertiseFeatureToggles) => boolean
> = new Map([
  ['require_auth', (t) => t.requireAuth === true],
  ['mcp_workspace_pool', (t) => t.mcpPoolActive === true],
  ['mcp_pool_restart', (t) => t.mcpPoolActive === true],
  ['allow_origin', (t) => t.allowOriginActive === true],
  [
    'prompt_absolute_deadline',
    (t) => typeof t.promptDeadlineMs === 'number' && t.promptDeadlineMs > 0,
  ],
  [
    'writer_idle_timeout',
    (t) =>
      typeof t.writerIdleTimeoutMs === 'number' && t.writerIdleTimeoutMs > 0,
  ],
  ['workspace_settings', (t) => t.persistSettingAvailable === true],
  ['user_language_sync', (t) => t.persistSettingAvailable === true],
  ['workspace_voice', (t) => t.persistSettingAvailable === true],
  [
    'workspace_voice_transcription',
    (t) => t.voiceTranscriptionAvailable === true,
  ],
  ['session_shell_command', (t) => t.sessionShellCommandEnabled === true],
  [
    'multi_workspace_session_rewind',
    (t) => t.multiWorkspaceSessionsEnabled === true,
  ],
  [
    'multi_workspace_session_shell',
    (t) =>
      t.multiWorkspaceSessionsEnabled === true &&
      t.sessionShellCommandEnabled === true,
  ],
  ['rate_limit', (t) => t.rateLimit === true],
  ['workspace_reload', (t) => t.reloadAvailable === true],
  ['voice_transcribe', (t) => t.voiceWsAvailable !== false],
]);
```

`Map` 将成员资格和 predicate 存储在一起。添加新的 conditional tag 需要两个协同更改：

1. 在 `SERVE_CAPABILITY_REGISTRY` 中注册该 tag 及其 `since` 版本。
2. 将其 predicate 添加到 `CONDITIONAL_SERVE_FEATURES`。

Baseline tags 不存在于 `Map` 中，并且是无条件广播的。这是故意通过缺失来表示的，而不是通过单独的 Set。

### v1 tags 按领域分组

基础（Foundation）：`health`, `daemon_status`, `capabilities`。

会话（Sessions）：`session_create`, `session_startup_config`, `session_id_override`, `session_scope_override`, `session_load`, `session_resume`, `unstable_session_resume`, `session_list`, `session_info`, `session_prompt`, `session_mid_turn_message_mutation`, `session_mid_turn_send_now`, `session_mid_turn_reorder`, `session_async_user_questions`, `session_cancel`, `session_events`, `session_events_multiplex`, `session_set_model`, `session_close`, `session_metadata`, `session_archive`, `session_archive_idle_guard`, `session_delete_idle_guard`, `session_storage_conflict_repair`, `session_export`, `session_transcript`, `session_context`, `session_context_usage`, `session_supported_commands`, `session_tasks`, `session_monitor_tool_correlation`, `session_stats`, `session_lsp`, `session_resources`, `session_status`, `session_approval_mode_control`, `session_recap`, `session_mod_rows`, `session_btw`, **`session_btw_stream`** (conditional), **`session_shell_command`** (conditional), `session_language`, **`user_language_sync`** (conditional), `session_rewind`, `session_hooks`, `session_branch`。

流式传输（Streaming）：`slow_client_warning`, `typed_event_schema`。

身份与心跳（Identity and heartbeat）：`client_identity`, `client_heartbeat`。

权限（Permissions）：`session_permission_vote`, `permission_vote`, **`permission_mediation`** (`modes: ['first-responder', 'designated', 'consensus', 'local-only']`)。

Workspace 只读快照（Workspace read-only snapshots）：`workspace_mcp`, `workspace_skills`, `workspace_providers`, `workspace_acp_status`, `workspace_env`, `workspace_preflight`, `workspace_hooks`, `workspace_extensions`。

扩展管理（Extension management）：`extension_management_v2` 添加全局 `/extensions/*` 目录/变更/操作契约以及 workspace 激活投影。它与已发布的 `workspace_extensions` 兼容表面以及 `workspace_qualified_rest_core` 是独立的。

`local_extension_atomic_update_v1` 添加 `POST /extensions/:extensionId/update-local`，用于带有预期已安装版本的受信任本地 ZIP。独立于 `extension_local_path_install` 发现它。

本地 Extension 安装：`extension_local_path_install` 允许在两个 Extension 安装路由的现有 `source` 字段中使用 daemon 主机上的绝对路径。它独立于 `extension_management_v2`，因为主 workspace 兼容性路由也支持它，客户端不应向旧版 daemon 发送本地路径。

V2 Extension 批量激活：`extension_batch_activation_v2` 在 `extension_management_v2` 之上添加全局默认激活队列和选定 workspace 覆盖批次。客户端必须独立预检它，因为旧版 V2 daemon 仅暴露单一激活路由。

版本化 workspace 扩展（Versioned workspace extensions）：`versioned_workspace_extensions` 广播完整的版本化 workspace 扩展 HTTP 契约：带有 workspace 范围 turn-reader 隔离的版本化 workspace 安装（`activation.versioned: true`）、在 `GET /workspaces/:workspace/extensions` 上可选的不透明 `sourceDigest` 持久化及与 `versionKey` 和 `versionSlot` 一起回显、在 `PUT /workspaces/:workspace/extensions/activation` 上进行 workspace 范围的 turn-reader 隔离、在解绑版本化 workspace 扩展时可选的 `suppressGlobalFallback`，以及 `POST /extensions/prune`。跨多个 daemon 版本的客户端在依赖版本化 workspace 安装或剪枝之前必须预检它。

显式 Extension 激活刷新：`extension_activation_explicit_refresh` 表示单一和批量激活操作在持久化策略提交时完成，不会直接刷新活跃会话。需要立即生效的客户端应等待激活成功，然后为每个需要立即应用更改的会话的 workspace 提交 workspace 运行时刷新操作；全局默认批次会更改每个 workspace 继承的默认激活，除非该 workspace 持有该名称的精确覆盖（或匹配遗留路径规则），并且没有单次刷新可以覆盖每个运行时，因此调用者未刷新的 workspace 只会在下一个 30 秒的 generation-reconciler 周期收敛。没有此 tag 的 daemon 已经在激活操作中包含刷新，因此调用者不得在那里提交兼容性刷新。

User Skill 激活（User Skill activation）：`user_skill_activation` 广播 `PUT /skills/activation` 以及 SDK 的 `setUserSkillsActivation`。一个请求保存一个或多个显式 User 偏好，在 settings 锁下计算列表更改，并排队刷新。无需预先读取 settings 或受信任的 workspace。响应报告已保存的偏好和传播调度；有效可用性仍然在 workspace Skill 状态端点上。

会话选定刷新（Session-selected refresh）：`workspace_session_refresh` 广播显式 Skill 刷新路由以及 Skill 和 Extension 刷新上的可选 `sessionIds`。省略表示完整刷新，空数组表示不选择任何会话，未知或外部 workspace 的 ID 在刷新前会失败。SDK 调用者必须在发送选择之前检查此 tag；旧版 daemon 可能会悄悄忽略它。选定的 Extension 刷新不会推进 workspace 范围内已应用的 generation。现有的 toggle 请求、Web Shell 调用和后台调和器保持不变。

Workspace 限定会话读取（Workspace-qualified session reads）：`workspace_persisted_transcript`, `workspace_session_export`, `workspace_archived_session_export`, `workspace_session_live_state`。活跃和已归档的导出 tag 彼此独立，也与 `session_export` 和 `workspace_qualified_rest_core` 独立，因此客户端必须预检其打算导出的确切存储状态。持久化转录分页允许在受限读取策略下的不受信任次级运行时；两条完整导出路径仍然仅限受信任运行时。`workspace_session_live_state` 同样独立于 `workspace_qualified_rest_core` 且仅限受信任运行时：它提供所选运行时的纯内存活跃会话快照和目录版本，不会将不受信任次级运行时的持久化读取策略扩展到活跃 bridge 状态。

批量会话目录（Batch session catalogs）：`session_catalog_batch` 独立地广播 `POST /sessions/catalog`，支持最多 64 个已注册的 workspace，提供每 workspace 游标、显式条目错误和可选的组目录。该 tag 是无条件的，包括单 workspace daemon。发现一次即可，缺失时回退到现有的 workspace 限定 list/group 请求；其支持性不能从 `session_list`、`multi_workspace_sessions` 或 `workspace_qualified_rest_core` 推断。该批量操作不会启动 ACP，并排除内部 workspace。

Workspace 变更（Wave 4+）：`workspace_memory`, `workspace_agents`, `workspace_agent_generate`, `workspace_acp_preheat`, `workspace_tool_toggle`, `workspace_skill_settings_toggle`, `workspace_skill_settings_batch_toggle`, **`workspace_settings`** (conditional), `workspace_permissions`, `workspace_init`, `workspace_github_setup`, `workspace_trust`, `workspace_mcp_restart`, `workspace_mcp_manage`, `workspace_file_read`, `workspace_file_bytes`, `workspace_file_read_cursor`, `workspace_file_write`, `workspace_file_upload`, `workspace_file_delete`, `workspace_directory_create`, `workspace_directory_delete`, **`workspace_reload`** (conditional)。两个 Skill settings tag 取代了已退役的经目录验证的 `workspace_skill_toggle` 和 `workspace_skill_batch_toggle` tag。

本地目录变更（Local directory mutations）：预检 `workspace_qualified_rest_core` 以及相应的 `workspace_directory_create` 或 `workspace_directory_delete` tag，用于 `POST /workspaces/:workspace/directory/create` 或 `POST /workspaces/:workspace/directory/delete`。这些 tag 广播的是契约而非授权：两者都需要严格的变更权限和受信任的活跃本地运行时。创建仅在现有父目录下排他进行；删除递归移除目录内容，包括符号链接条目但不跟随其目标。没有遗留主 workspace 的目录变更路由。使用 `WorkspaceDaemonClient.createWorkspaceDirectory` 和 `WorkspaceDaemonClient.deleteWorkspaceDirectory`；即使配置了 ACP 传输，两者也使用 REST。

MCP 防护栏（MCP guardrails）：**`mcp_guardrails`** (`modes: ['warn', 'enforce']`), `mcp_guardrail_events`, `mcp_server_runtime_mutation`, **`mcp_workspace_pool`** (conditional), **`mcp_pool_restart`** (conditional)。

Prompt 控制（Prompt control）：**`prompt_absolute_deadline`** (conditional), **`writer_idle_timeout`** (conditional), `non_blocking_prompt`。

认证（Auth）：`auth_provider_install`, `auth_device_flow`, **`require_auth`** (conditional), **`allow_origin`** (conditional)。

语音（Voice）：**`workspace_voice`** (conditional), **`workspace_voice_transcription`** (conditional, `modes: ['batch']`), **`voice_transcribe`** (conditional, `modes: ['streaming', 'batch']`)。

速率限制（Rate limiting）：**`rate_limit`** (conditional)。

多 workspace 会话路由（Multi-workspace session routing）：**`multi_workspace_sessions`** (conditional)、**`multi_workspace_session_rewind`** (conditional) 和 **`multi_workspace_session_shell`** (conditional)。客户端可以使用 `session_rewind` 对主会话进行回退；次级活跃会话还需要 `multi_workspace_session_rewind`。Shell 使用等效的 `session_shell_command` 加上 `multi_workspace_session_shell` 配对来处理次级会话。ACP 原生客户端继续使用 initialize 返回的 `_qwen.methods`；不广播 ACP 回退供应商方法。

加粗的 tags 具有 `modes` 或是 conditional 的。

## 流程

### Daemon 端：组装 envelope

```mermaid
flowchart LR
    A["GET /capabilities"] --> B["getAdvertisedServeFeatures(version, toggles)"]
    B --> C["通过 isFeatureAvailableInProtocol 过滤"]
    C --> D["对每个 feature，检查 CONDITIONAL_SERVE_FEATURES"]
    D --> E["是: predicate(toggles) ? 包含 : 丢弃"]
    D --> F["否: 无条件包含"]
    E --> G["返回 ServeFeature[]"]
    F --> G
    G --> H["封装在 envelope 中:<br/>{ v: 1, mode, features, workspaceCwd, protocol, policy }"]
```

### 客户端：feature 预检

```mermaid
sequenceDiagram
    autonumber
    participant C as 客户端
    participant D as GET /capabilities
    participant R as 路由

    C->>D: GET /capabilities
    D-->>C: { v, mode, features, workspaceCwd, protocol, policy }
    C->>C: features.includes('mcp_workspace_pool')?
    alt yes
        C->>R: 依赖 pool-aware 的响应结构<br/>(例如来自 /workspace/mcp/:server/restart 的 entries[])
    else no
        C->>R: 遗留的单条目响应结构
    end
```

## 状态与生命周期

- `CAPABILITIES_SCHEMA_VERSION` 是 wire envelope shape 版本，当前为 `1`。仅在 envelope 发生破坏性更改时才增加它。
- `SERVE_PROTOCOL_VERSION = 'v1'` 是 protocol-feature 版本。在 v1 内部添加 features 是增量添加的；旧客户端不会看到新行为，除非它们预检了新 tag。修正后的行为可以取代 v1 内的某个 capability：取代 tag 接替旧 tag，旧 tag 停止广播，客户端必须预检取代 tag。没有取代项地移除 feature 是 v2 的破坏性更改。
- `EVENT_SCHEMA_VERSION = 1` 是 SSE frame 的 `v` 字段（参见 [`09-event-schema.md`](./09-event-schema.md)）。它是一个独立的版本轴；增加 event schema 并不意味着增加 protocol version，反之亦然。
- `session_resume` 是 `POST /session/:id/resume` 的稳定 daemon capability。`unstable_session_resume` 仍然作为已弃用的别名被广播，因为底层的 ACP 方法仍然命名为 `connection.unstable_resumeSession`；新客户端应该进行 `session_resume` 的 feature-detect。

## 依赖

- 在构建 `/capabilities` 响应时由 `packages/cli/src/serve/server.ts` 读取。
- 开关输入来自 `runQwenServe` / `createServeApp`，包括认证、MCP、origin、prompt、settings、shell、rate-limit、reload 以及活跃 workspace runtime 数量的状态。
- envelope 中活动的 `permission` policy 来自 `BridgeOptions.permissionPolicy`，它本身读取 `settings.json` 的 `policy.permissionStrategy`。

## 配置

| 来源                       | 配置项                                                          | 对 capabilities 的影响                                                                                                        |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| CLI flag                   | `--require-auth`                                                | 广播 `require_auth`。                                                                                                         |
| Env                        | `QWEN_SERVE_NO_MCP_POOL=1`                                      | 停止广播 `mcp_workspace_pool` 和 `mcp_pool_restart`；MCP 事件不再标记 `scope: 'workspace'`。                                  |
| CLI flag                   | `--mcp-client-budget=N`, `--mcp-budget-mode={off,warn,enforce}` | 不改变 tag 集合（`mcp_guardrails` 始终被广播），但改变每个 server 的预留和拒绝行为。                                          |
| CLI flag / env             | `--rate-limit` / `QWEN_SERVE_RATE_LIMIT=1`                      | 广播 `rate_limit`。                                                                                                           |
| Embedded option            | `persistSettingAvailable`                                       | 广播 `workspace_settings`、`user_language_sync` 和 `workspace_voice`。                                                                              |
| Embedded option            | `voiceTranscriptionAvailable`                                   | 广播 `workspace_voice_transcription`。                                                                                        |
| CLI flag / embedded option | `--enable-session-shell` / `sessionShellCommandEnabled`         | 广播 `session_shell_command`。                                                                                                |
| Runtime state              | 多个已注册的 workspace runtime                                   | 广播 `multi_workspace_sessions` 和 `multi_workspace_session_rewind`；当 session shell 有效启用时还广播 `multi_workspace_session_shell`。 |
| Embedded option            | `reloadAvailable`                                               | 广播 `workspace_reload`。                                                                                                     |
| Embedded option            | `voiceWsAvailable`                                              | 广播 `voice_transcribe`。                                                                                                     |
| `settings.json`            | `policy.permissionStrategy`                                     | 设置 envelope 的 `policy.permission`。                                                                                        |

## 注意事项与已知限制

- **`--require-auth` 隐藏预检。** 使用 `--require-auth` 时，所有路由（包括 `/capabilities`）都需要 bearer auth。未经认证的客户端无法预检 `caps.features.require_auth`；401 响应体是发现表面。`require_auth` tag 是针对加固部署审计 UI 的认证确认。
- **Tag 存在意味着行为存在。** 如果未来的贡献者在现有 tag 下添加行为而不增加 `since`，预检了旧 tag 的客户端可能会悄悄接收到新行为。约定是：新行为获得新 tag。
- **`unstable_*` tags 可以在版本之间改变 shape**，而无需增加 protocol。依赖它们时请固定 SDK 版本。
- 路由目录位于 [`../qwen-serve-protocol.md`](../qwen-serve-protocol.md)；本页面故意不重复它。

## 参考

- `packages/cli/src/serve/capabilities.ts`
- `packages/cli/src/serve/types.ts` (`ServeOptions`, `CapabilitiesEnvelope`)
- `packages/cli/src/serve/server.ts`（envelope 组装）
- `packages/acp-bridge/src/eventBus.ts` (`EVENT_SCHEMA_VERSION`)
- Wire 参考：[`../qwen-serve-protocol.md`](../qwen-serve-protocol.md)
- 认证与部署防护栏：[`12-auth-security.md`](./12-auth-security.md)