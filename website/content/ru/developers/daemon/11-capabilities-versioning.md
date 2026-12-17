# Возможности и версионирование протокола

## Обзор

`GET /capabilities` — это preflight-эндпоинт демона. Каждый клиент SDK должен вызывать его перед обращением к любому другому маршруту, чтобы узнать, какую версию протокола поддерживает демон, какие теги функций включены и какие runtime рабочих пространств принимает демон. Контракт:

- **Существует только одна версия протокола: `v1`.** `SERVE_PROTOCOL_VERSION = 'v1'` и `SUPPORTED_SERVE_PROTOCOL_VERSIONS = ['v1']`. v1 внутренне аддитивна; критические изменения формы фрейма зарезервированы для v2.
- **У каждого тега есть версия `since`.** Будущие демоны v2 могут анонсировать как теги v1, так и v2.
- **Некоторые теги являются условными.** Теги из `CONDITIONAL_SERVE_FEATURES` анонсируются только при включении соответствующего переключателя развертывания. Наличие тега означает, что поведение существует.
- **Тег возможности = контракт поведения.** Добавление нового поведения под существующим тегом может незаметно сломать клиенты, которые делали preflight старого тега. Новое поведение требует нового тега.

Полный реестр находится в `packages/cli/src/serve/capabilities.ts`.

## Обязанности

- Объявлять каждую функцию, которую демон может анонсировать.
- Фильтровать анонсируемые функции по версии протокола и переключателям развертывания.
- Предоставлять `getRegisteredServeFeatures()` (все ключи, без фильтрации), `getAdvertisedServeFeatures(version, toggles)` (с фильтрацией) и `getServeProtocolVersions()` (обертка `{ current, supported }`).
- Сохранять инвариант "тег присутствует — поведение присутствует". `server.test.ts` включает тест, проверяющий, что каждый условный тег анонсируется при включении его переключателя; добавление условного тега без предиката провалит этот тест.

## Архитектура

### Обертка возможностей

`/capabilities` возвращает:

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

`workspaceCwd` — это канонический путь основного рабочего пространства (см. [`02-serve-runtime.md`](./02-serve-runtime.md)). Текущие демоны используют `workspaces[]` как каталог зарегистрированных runtime; `multi_workspace_sessions` указывает, что активно более одного runtime. `policy.permission` — это активная политика медиатора.

### `ServeCapabilityDescriptor`

```ts
interface ServeCapabilityDescriptor {
  since: ServeProtocolVersion; // current = 'v1'
  modes?: readonly string[]; // lists operation modes when a feature has modes
}
```

Четыре тега v1 используют `modes`:

- `mcp_guardrails: { since: 'v1', modes: ['warn', 'enforce'] }` — клиенты должны делать preflight для `'enforce'` перед тем как полагаться на поведение отказа.
- `permission_mediation: { since: 'v1', modes: ['first-responder', 'designated', 'consensus', 'local-only'] }` — это набор, поддерживаемый на этапе сборки; активная политика находится в `policy.permission`.
- `workspace_voice_transcription: { since: 'v1', modes: ['batch'] }` — путь транскрибации, который предлагает демон.
- `voice_transcribe: { since: 'v1', modes: ['streaming', 'batch'] }` — два пути транскрибации, доступных в WebSocket `/voice/stream`.

### Условные теги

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

`Map` хранит принадлежность и предикат вместе. Добавление нового условного тега требует двух согласованных изменений:

1. Зарегистрировать тег и его версию `since` в `SERVE_CAPABILITY_REGISTRY`.
2. Добавить его предикат в `CONDITIONAL_SERVE_FEATURES`.

Базовые теги отсутствуют в `Map` и анонсируются безусловно. Это намеренно представлено отсутствием, а не отдельным Set.

### Теги v1 по доменам

Базовые: `health`, `daemon_status`, `capabilities`.

Сессии: `session_create`, `session_startup_config`, `session_id_override`, `session_scope_override`, `session_load`, `session_resume`, `unstable_session_resume`, `session_list`, `session_info`, `session_prompt`, `session_mid_turn_message_mutation`, `session_mid_turn_send_now`, `session_mid_turn_reorder`, `session_async_user_questions`, `session_cancel`, `session_events`, `session_events_multiplex`, `session_set_model`, `session_close`, `session_metadata`, `session_archive`, `session_archive_idle_guard`, `session_delete_idle_guard`, `session_storage_conflict_repair`, `session_export`, `session_transcript`, `session_context`, `session_context_usage`, `session_supported_commands`, `session_tasks`, `session_monitor_tool_correlation`, `session_stats`, `session_lsp`, `session_resources`, `session_status`, `session_approval_mode_control`, `session_recap`, `session_recap_cached`, `session_mod_rows`, `session_btw`, **`session_btw_stream`** (условный), **`session_shell_command`** (условный), `session_language`, **`user_language_sync`** (условный), `session_rewind`, `session_hooks`, `session_branch`.

Стриминг: `slow_client_warning`, `typed_event_schema`.

Идентификация и heartbeat: `client_identity`, `client_heartbeat`.

Разрешения: `session_permission_vote`, `permission_vote`, **`permission_mediation`** (`modes: ['first-responder', 'designated', 'consensus', 'local-only']`).

Read-only снимки рабочего пространства: `workspace_mcp`, `workspace_skills`, `workspace_providers`, `workspace_acp_status`, `workspace_env`, `workspace_preflight`, `workspace_hooks`, `workspace_extensions`.

Управление расширениями: `extension_management_v2` добавляет глобальный контракт каталога/мутации/операций `/extensions/*` и проекцию активации рабочего пространства. Он отделён от опубликованной поверхности совместимости `workspace_extensions` и от `workspace_qualified_rest_core`.

`local_extension_atomic_update_v1` добавляет `POST /extensions/:extensionId/update-local` для доверенного локального ZIP с ожидаемой установленной версией. Обнаруживайте его независимо от `extension_local_path_install`.

Локальная установка расширений: `extension_local_path_install` разрешает абсолютный путь на хосте демона в существующем поле `source` обоих маршрутов установки расширений. Он отделён от `extension_management_v2`, поскольку маршрут совместимости основного рабочего пространства также поддерживает его, и клиенты не должны отправлять локальные пути старым демонам.

Пакетная активация расширений V2: `extension_batch_activation_v2` добавляет очередь глобальной активации по умолчанию и пакетов переопределения для выбранных рабочих пространств к `extension_management_v2`. Клиенты должны делать pre-flight независимо, поскольку старые демоны V2 предоставляют только одиночные маршруты активации.

Версионированные расширения рабочего пространства: `versioned_workspace_extensions` анонсирует полный версионированный HTTP-контракт расширений рабочего пространства: версионированные установки рабочего пространства (`activation.versioned: true`) с изоляцией turn-reader в scope рабочего пространства, опциональное непрозрачное сохранение и эхо `sourceDigest` вместе с `versionKey` и `versionSlot` в `GET /workspaces/:workspace/extensions`, изоляция turn-reader в scope рабочего пространства в `PUT /workspaces/:workspace/extensions/activation`, опциональный `suppressGlobalFallback` при отвязке версионированного расширения рабочего пространства и `POST /extensions/prune`. Клиенты, работающие с разными версиями демонов, должны делать pre-flight перед использованием версионированных установок или pruning.

Активация пользовательских навыков: `user_skill_activation` анонсирует `PUT /skills/activation` и `setUserSkillsActivation` из SDK. Один запрос сохраняет одно или несколько явных пользовательских предпочтений, вычисляет изменения списка под блокировкой настроек и ставит обновления в очередь. Предварительное чтение настроек или доверенное рабочее пространство не требуется. Ответ сообщает о сохранённых предпочтениях и планировании распространения; фактическая доступность остаётся на эндпоинтах статуса навыков рабочего пространства.

Явное обновление активации расширений: `extension_activation_explicit_refresh` означает, что одиночные и пакетные операции активации завершаются на стойком коммите политики без прямого обновления активных сессий. Клиенты, которым требуется немедленное применение, должны дождаться успешной активации и отправить операцию обновления runtime рабочего пространства для каждого рабочего пространства, сессии которого должны немедленно применить изменение; глобальный пакет по умолчанию изменяет активацию по умолчанию, которую наследует каждое рабочее пространство, если только это рабочее пространство не содержит точного переопределения для имени (или не соответствует устаревшему правилу пути), и не имеет единого обновления, охватывающего каждый runtime, поэтому рабочие пространства, которые вызывающий не обновляет, сходятся только при следующем 30-секундном проходе согласователя поколений. Демоны без этого тега уже включают обновление в операцию активации, поэтому вызывающие не должны отправлять там обновление для совместимости.

Активация пользовательских навыков: `user_skill_activation` анонсирует `PUT /skills/activation` и `setUserSkillsActivation` из SDK. Один запрос сохраняет одно или несколько явных пользовательских предпочтений, вычисляет изменения списка под блокировкой настроек и ставит обновления в очередь. Предварительное чтение настроек или доверенное рабочее пространство не требуется. Ответ сообщает о сохранённых предпочтениях и планировании распространения; фактическая доступность остаётся на эндпоинтах статуса навыков рабочего пространства.

Обновление выбранных сессий: `workspace_session_refresh` анонсирует явные маршруты обновления навыков и опциональный `sessionIds` для обновления навыков и расширений. Пропуск сохраняет полное обновление, пустой массив не выбирает сессий, а неизвестные ID или ID из другого рабочего пространства вызывают ошибку до обновления. Вызывающие из SDK должны проверять этот тег перед отправкой выбора; старые демоны могут его игнорировать. Выборочное обновление расширений не продвигает применённое поколение по всему рабочему пространству. Существующие запросы переключателей, вызовы Web Shell и фоновые согласователи остаются без изменений.

Пакетные каталоги сессий: `session_catalog_batch` независимо анонсирует `POST /sessions/catalog` для до 64 зарегистрированных рабочих пространств, с курсорами для каждого рабочего пространства, явными ошибками записей и опциональными групповыми каталогами. Тег безусловный, включая демоны с одним рабочим пространством. Обнаружьте его один раз и используйте существующие запросы списков/групп с квалификацией рабочего пространства при отсутствии; поддержка не может быть выведена из `session_list`, `multi_workspace_sessions` или `workspace_qualified_rest_core`. Пакет никогда не запускает ACP и исключает внутренние рабочие пространства.

Read-операции сессии с квалификацией рабочего пространства: `workspace_persisted_transcript`, `workspace_session_export`, `workspace_archived_session_export`, `workspace_session_live_state`. Теги активного и архивного экспорта независимы друг от друга, а также от `session_export` и `workspace_qualified_rest_core`, поэтому клиенты должны делать pre-flight точного состояния хранилища, которое они намерены экспортировать. Постраничный просмотр сохранённого транскрипта допускает недоверенный вторичный клиент в рамках его политики ограниченного чтения; оба пути полного экспорта остаются только для доверенных. `workspace_session_live_state` также независим от `workspace_qualified_rest_core` и является только для доверенных: он отдаёт снимок live-сессии только из памяти и версию каталога выбранного runtime и не расширяет политику сохранённого чтения недоверенного вторичного клиента на состояние live-bridge.

Мутации рабочего пространства (Wave 4+): `workspace_memory`, `workspace_agents`, `workspace_agent_generate`, `workspace_acp_preheat`, `workspace_tool_toggle`, `workspace_skill_settings_toggle`, `workspace_skill_settings_batch_toggle`, **`workspace_settings`** (условный), `workspace_permissions`, `workspace_init`, `workspace_github_setup`, `workspace_trust`, `workspace_mcp_restart`, `workspace_mcp_manage`, `workspace_file_read`, `workspace_file_bytes`, `workspace_file_read_cursor`, `workspace_file_write`, `workspace_file_upload`, `workspace_file_delete`, `workspace_directory_create`, `workspace_directory_delete`, **`workspace_reload`** (условный). Два тега настроек Skill заменяют устаревшие теги `workspace_skill_toggle` и `workspace_skill_batch_toggle`, проверявшиеся по каталогу.

Мутации локальных каталогов: выполните preflight для `workspace_qualified_rest_core` и соответствующего тега `workspace_directory_create` или `workspace_directory_delete` для `POST /workspaces/:workspace/directory/create` или `POST /workspaces/:workspace/directory/delete`. Теги анонсируют контракты, а не авторизацию: оба требуют строгого права на мутацию и доверенного активного локального runtime. Создание эксклюзивно под существующим родителем; удаление рекурсивно удаляет содержимое каталога, включая записи symlink без перехода по их целям. Устаревших маршрутов мутации каталогов для основного рабочего пространства не существует. Используйте `WorkspaceDaemonClient.createWorkspaceDirectory` и `WorkspaceDaemonClient.deleteWorkspaceDirectory`; оба используют REST даже при настроенном транспорте ACP.

MCP guardrails: **`mcp_guardrails`** (`modes: ['warn', 'enforce']`), `mcp_guardrail_events`, `mcp_server_runtime_mutation`, **`mcp_workspace_pool`** (условный), **`mcp_pool_restart`** (условный).

Управление промптами: **`prompt_absolute_deadline`** (условный), **`writer_idle_timeout`** (условный), `non_blocking_prompt`.

Аутентификация: `auth_provider_install`, `auth_device_flow`, **`require_auth`** (условный), **`allow_origin`** (условный).

Голос: **`workspace_voice`** (условный), **`workspace_voice_transcription`** (условный, `modes: ['batch']`), **`voice_transcribe`** (условный, `modes: ['streaming', 'batch']`).

Ограничение частоты запросов: **`rate_limit`** (условный).

Маршрутизация сессий с несколькими рабочими пространствами: **`multi_workspace_sessions`** (условный), **`multi_workspace_session_rewind`** (условный) и **`multi_workspace_session_shell`** (условный). Клиент может использовать rewind для основной сессии с `session_rewind`; для вторичной живой сессии дополнительно требуется `multi_workspace_session_rewind`. Shell использует эквивалентную пару `session_shell_command` + `multi_workspace_session_shell` для вторичной сессии. ACP-нативные клиенты продолжают использовать `_qwen.methods`, возвращаемые при initialize; никакой ACP rewind vendor method не анонсируется.

Теги, выделенные жирным шрифтом, имеют `modes` или являются условными.

## Процесс

### Сторона демона: сборка обертки

```mermaid
flowchart LR
    A["GET /capabilities"] --> B["getAdvertisedServeFeatures(version, toggles)"]
    B --> C["фильтрация через isFeatureAvailableInProtocol"]
    C --> D["для каждой функции проверка CONDITIONAL_SERVE_FEATURES"]
    D --> E["да: predicate(toggles) ? включить : пропустить"]
    D --> F["нет: включить безусловно"]
    E --> G["возврат ServeFeature[]"]
    F --> G
    G --> H["обертка в envelope:<br/>{ v: 1, mode, features, workspaceCwd, protocol, policy }"]
```

### Сторона клиента: preflight функций

```mermaid
sequenceDiagram
    autonumber
    participant C as Клиент
    participant D as GET /capabilities
    participant R as Маршрут

    C->>D: GET /capabilities
    D-->>C: { v, mode, features, workspaceCwd, protocol, policy }
    C->>C: features.includes('mcp_workspace_pool')?
    alt yes
        C->>R: использование pool-aware форм ответа<br/>(например, entries[] из /workspace/mcp/:server/restart)
    else no
        C->>R: устаревшая форма ответа с одной записью
    end
```

## Состояние и жизненный цикл

- `CAPABILITIES_SCHEMA_VERSION` — это версия формы обертки в сети, в настоящее время `1`. Увеличивайте её только при критическом изменении обертки.
- `SERVE_PROTOCOL_VERSION = 'v1'` — это версия протокол-функций. Добавление функций внутри v1 аддитивно; старые клиенты не увидят нового поведения, если не сделают preflight нового тега. Исправленное поведение может заменить возможность внутри v1: заменяющий тег вытесняет старый тег, старый тег перестаёт анонсироваться, и клиенты должны делать preflight замены. Удаление возможности без замены — это критическое изменение для v2.
- `EVENT_SCHEMA_VERSION = 1` — это поле `v` фрейма SSE (см. [`09-event-schema.md`](./09-event-schema.md)). Это независимая ось версий; увеличение версии схемы событий не подразумевает увеличения версии протокола, и наоборот.
- `session_resume` — это стабильная возможность демона для `POST /session/:id/resume`. `unstable_session_resume` продолжает анонсироваться как устаревший псевдоним, поскольку базовый метод ACP по-прежнему называется `connection.unstable_resumeSession`; новые клиенты должны делать feature-detect для `session_resume`.

## Зависимости

- Читается `packages/cli/src/serve/server.ts` при формировании ответов `/capabilities`.
- Входные данные переключателей поступают из `runQwenServe` / `createServeApp`, включая аутентификацию, MCP, origin, промпт, настройки, shell, rate-limit, reload и состояние количества активных runtime рабочих пространств.
- Активная политика `permission` в обертке берется из `BridgeOptions.permissionPolicy`, который, в свою очередь, читает `policy.permissionStrategy` из `settings.json`.

## Конфигурация

| Источник | Параметр | Влияние на возможности |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| CLI флаг | `--require-auth` | Анонсирует `require_auth`. |
| Переменная окружения | `QWEN_SERVE_NO_MCP_POOL=1` | Прекращает анонсирование `mcp_workspace_pool` и `mcp_pool_restart`; события MCP больше не добавляют `scope: 'workspace'`. |
| CLI флаг | `--mcp-client-budget=N`, `--mcp-budget-mode={off,warn,enforce}` | Не изменяет набор тегов (`mcp_guardrails` анонсируется всегда), но изменяет резервирование для каждого сервера и поведение отказа. |
| CLI флаг / переменная окружения | `--rate-limit` / `QWEN_SERVE_RATE_LIMIT=1` | Анонсирует `rate_limit`. |
| Встроенная опция | `persistSettingAvailable` | Анонсирует `workspace_settings`, `user_language_sync` и `workspace_voice`. |
| Встроенная опция | `voiceTranscriptionAvailable` | Анонсирует `workspace_voice_transcription`. |
| CLI флаг / встроенная опция | `--enable-session-shell` / `sessionShellCommandEnabled` | Анонсирует `session_shell_command`. |
| Состояние среды выполнения | Более одного зарегистрированного runtime рабочего пространства | Анонсирует `multi_workspace_sessions` и `multi_workspace_session_rewind`; также анонсирует `multi_workspace_session_shell`, если session shell фактически включён. |
| Встроенная опция | `reloadAvailable` | Анонсирует `workspace_reload`. |
| Встроенная опция | `voiceWsAvailable` | Анонсирует `voice_transcribe`. |
| `settings.json` | `policy.permissionStrategy` | Устанавливает `policy.permission` в обертке. |

## Оговорки и известные ограничения

- **`--require-auth` скрывает preflight.** При использовании `--require-auth` все маршруты, включая `/capabilities`, требуют bearer-аутентификации. Неаутентифицированный клиент не может сделать preflight для `caps.features.require_auth`; тело ответа 401 является поверхностью обнаружения. Тег `require_auth` — это аутентифицированное подтверждение для UI аудита защищенных развертываний.
- **Наличие тега означает существование поведения.** Если будущий контрибьютор добавит поведение под существующим тегом без увеличения `since`, клиенты, сделавшие preflight старого тега, могут незаметно получить новое поведение. Соглашение таково: новое поведение получает новый тег.
- **Теги `unstable_*` могут изменять свою форму между версиями** без увеличения версии протокола. Фиксируйте версию SDK при зависимости от них.
- Каталог маршрутов находится в [`../qwen-serve-protocol.md`](../qwen-serve-protocol.md); эта страница намеренно не дублирует его.

## Ссылки

- `packages/cli/src/serve/capabilities.ts`
- `packages/cli/src/serve/types.ts` (`ServeOptions`, `CapabilitiesEnvelope`)
- `packages/cli/src/serve/server.ts` (сборка обертки)
- `packages/acp-bridge/src/eventBus.ts` (`EVENT_SCHEMA_VERSION`)
- Справочник по wire-протоколу: [`../qwen-serve-protocol.md`](../qwen-serve-protocol.md)
- Аутентификация и guardrails развертывания: [`12-auth-security.md`](./12-auth-security.md)