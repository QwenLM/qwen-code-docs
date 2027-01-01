# ACP Bridge

## Обзор

`packages/acp-bridge/` отвечает за границу между HTTP-слоем демона и дочерним процессом ACP. Он используется в `packages/cli/src/serve/` (демон `qwen serve`) и был вынесен в #4175 F1 шаг 3, чтобы будущие потребители (`channels/base/AcpBridge.ts`, компаньон VS Code IDE) могли использовать то же ядро моста, не обращаясь напрямую к пакету CLI.

Каждая активная `WorkspaceRuntime` владеет одним экземпляром `HttpAcpBridge`. Продакшен пытается выполнить прогрев доверенного первичного дочернего процесса для совместимости; доверенные вторичные открывают свой `AcpChannel` при первой команде среды выполнения или Session, а недоверенные вторичные не могут запустить ACP. Устаревшие маршруты первичного процесса сохраняют свое существующее поведение совместимости. Внутри среды выполнения bridge предоставляет мультиплексированные сессии через канал, `EventBus` для каждой сессии (`EventBus`es), `MultiClientPermissionMediator`, адаптер `BridgeFileSystem` и ACP-ориентированные помощники (`spawnOrAttach`, `loadSession`, `resumeSession`, `sendPrompt`, `cancelSession`, `respondToPermission`, а также RPC-вызовы extMethod для статуса рабочего пространства и перезапуска MCP). Bridge и дочерние процессы никогда не используются совместно между средами выполнения рабочих пространств (workspace runtimes).

## Обязанности

- Запуск или подключение к дочернему процессу ACP через подключаемую `ChannelFactory`. Фабрика по умолчанию: `defaultSpawnChannelFactory` (подпроцесс `qwen --acp`). В тестах используется `inMemoryChannel`.
- Поддержание `aliveChannels` (реестр каналов) и `byId` (реестр сессий).
- Мультиплексирование N сессий на стороне HTTP в один дочерний процесс ACP через `connection.newSession()`.
- Сериализация промптов для каждой сессии через `promptQueue` (ACP требует только один активный промпт на сессию).
- FIFO-очередь для вызовов `setSessionModel` в каждой сессии, чтобы одновременные подключения с разными моделями не создавали гонку у агента.
- `EventBus` для каждой сессии, который обслуживает `GET /session/:id/events` (см. [`10-event-bus.md`](./10-event-bus.md)).
- Поток разрешений: `BridgeClient.requestPermission` → `MultiClientPermissionMediator.request` → рассылка → сбор голосов → ответ ACP (см. [`04-permission-mediation.md`](./04-permission-mediation.md)).
- Файловый ввод-вывод: адаптер `BridgeFileSystem` для чтений и записей ACP; среды выполнения демона на одном хосте объявляют `readTextFile: false`, чтобы обычное чтение текста оставалось в дочернем процессе, а итоговые записи текста по-прежнему делегировались (см. [`07-workspace-filesystem.md`](./07-workspace-filesystem.md)).
- RPC-вызовы extMethod для статуса на уровне рабочего пространства (`/workspace/mcp`, `/workspace/skills`, `/workspace/providers`), перезапуска MCP и опционального приватного управляемого Tool Guard callback.
- Жизненный цикл: корректный `shutdown()` с `KILL_HARD_DEADLINE_MS` (10 с) на канал; синхронный `killAllSync()` для принудительного завершения по второму сигналу.

## Архитектура

**Публичная точка входа**: `createHttpAcpBridge(opts: BridgeOptions): HttpAcpBridge` в `packages/acp-bridge/src/bridge.ts`.

**Ключевые типы**:

| Type                            | File                    | Role                                                                                                                                                                                                                  |
| ------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HttpAcpBridge`                 | `bridgeTypes.ts`        | Публичный интерфейс: `spawnOrAttach`, `loadSession`, `resumeSession`, `sendPrompt`, `cancelSession`, `subscribeEvents`, `respondToPermission`, `getWorkspaceMcpStatus`, `restartMcpServer`, `shutdown`, `killAllSync`, … |
| `BridgeSession`                 | `bridgeTypes.ts`        | `{ sessionId, workspaceCwd, attached, clientId?, createdAt? }`, возвращается HTTP-обработчикам.                                                                                                                             |
| `BridgeOptions`                 | `bridgeOptions.ts`      | Конфигурация на этапе создания (см. [Конфигурация](#configuration)).                                                                                                                                                       |
| `AcpChannel`                    | `channel.ts`            | `{ stream, kill(), killSync(), exited }` — один NDJSON-канал ACP.                                                                                                                                                    |
| `ChannelFactory`                | `channel.ts`            | `(workspaceCwd, childEnvOverrides?) => Promise<AcpChannel>`.                                                                                                                                                          |
| `BridgeClient`                  | `bridgeClient.ts`       | Обертка над одним ACP `ClientSideConnection`; реализует ACP `Client` (`requestPermission`, `readTextFile`, `writeTextFile`, `sessionUpdate`, `extNotification`).                                                             |
| `EventBus`                      | `eventBus.ts`           | In-memory pub/sub для каждой сессии. См. [`10-event-bus.md`](./10-event-bus.md).                                                                                                                                            |
| `MultiClientPermissionMediator` | `permissionMediator.ts` | Медиатор с четырьмя политиками. См. [`04-permission-mediation.md`](./04-permission-mediation.md).                                                                                                                               |

**Внутреннее состояние (замыкается в `createHttpAcpBridge`)**:

| State           | Shape                           | Purpose                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aliveChannels` | `Map<string, ChannelInfo>`      | Реестр каналов по id канала. Каждый `ChannelInfo` содержит `channel`, `connection`, `client` (один `BridgeClient` на канал), `sessionIds: Set<string>`, `pendingRestoreIds`, `statusClosedReject?`, `isDying: boolean`.                                                                                                                                                                            |
| `byId`          | `Map<string, SessionEntry>`     | Реестр сессий по sessionId. Каждый `SessionEntry` содержит `channel`, `connection`, `events: EventBus`, `promptQueue: Promise<void>`, `modelChangeQueue: Promise<void>`, `pendingPermissionIds: Set<string>`, `clientIds: Map<string, count>`, `activePromptOriginatorClientId?`, `attachCount`, `spawnOwnerWantedKill`, `restoreState?`, `sessionLastSeenAt?`, `clientLastSeenAt: Map<string, ms>`. |
| `defaultEntry`  | `SessionEntry \| null`          | "Единственная" сессия, используемая при `sessionScope: 'single'`.                                                                                                                                                                                                                                                                                                                                                 |
| `defaultPolicy` | `PermissionPolicy`              | Настраивается через `BridgeOptions.permissionPolicy`.                                                                                                                                                                                                                                                                                                                                                         |
| `mediator`      | `MultiClientPermissionMediator` | Один на экземпляр моста.                                                                                                                                                                                                                                                                                                                                                                                 |
| Constants       | —                               | `DEFAULT_INIT_TIMEOUT_MS = 10_000`, `MCP_RESTART_TIMEOUT_MS = 300_000`, `DEFAULT_MAX_SESSIONS = 128`, `MAX_EVENT_RING_SIZE = 1_000_000`, `DEFAULT_PERMISSION_TIMEOUT_MS = 0`, `DEFAULT_MAX_PENDING_PER_SESSION = 64`.                                                                                                                                                                                     |

**Инвариант `isDying`**: любой путь завершения должен синхронно устанавливать `ChannelInfo.isDying = true` **до** ожидания `channel.kill()`. `ensureChannel` считает умирающий канал отсутствующим и создает новый. Без этого флага параллельный `spawnOrAttach`, поступающий во время окна корректного завершения SIGTERM (до 10 с), подключится к транспорту, который вот-вот закроется, и sessionId вызывающего будет возвращать 404 при всех последующих запросах. Завершение включает сбои инициализации, неудачные попытки запуска на пустом канале, истечение времени простоя рабочего пространства и shutdown; закрытие последней Session только освобождает её аренду и планирует политику простоя рабочего пространства.

**Инвариант сохранения `channelInfo`**: **не** очищайте `channelInfo` при установке `isDying = true`. `killAllSync` все равно должен найти канал во время окна корректного завершения SIGTERM, чтобы отправить SIGKILL при `process.exit(1)`. `aliveChannels` хранит умирающую запись до тех пор, пока не сработает `channel.exited`.

**Ограниченная буферизация BridgeClient**: фреймы ACP `extNotification`, поступающие в `BridgeClient` для sessionId, которого еще нет в `byId` (поскольку ответ `connection.newSession` еще не вернулся, но обнаружение MCP внутри `newSession` уже сгенерировало события бюджета), буферизуются в очередь ранних событий, ограниченную `MAX_EARLY_EVENT_SESSIONS = 64` × `MAX_EARLY_EVENTS_PER_SESSION = 32` × `EARLY_EVENT_TTL_MS = 60_000`. В худшем случае это около 400 КБ памяти. Без буферизации первый слот кольца повторной передачи SSE для новой сессии не содержал бы событий, сгенерированных во время её создания.

## Рабочий процесс

### `spawnOrAttach` (основная точка входа)

```mermaid
sequenceDiagram
    autonumber
    participant R as Обработчик маршрута
    participant B as Замыкание createHttpAcpBridge
    participant CF as ChannelFactory
    participant CH as AcpChannel
    participant ACP as Дочерний процесс ACP
    participant M as Медиатор

    R->>B: spawnOrAttach({cwd?, sessionScope?, clientId?})
    B->>B: проверка cwd vs boundWorkspace<br/>(WorkspaceMismatchError)
    alt sessionScope=single и defaultEntry существует
        B->>B: увеличение attachCount<br/>регистрация clientId
        B-->>R: {sessionId, attached: true, restoreState?}
    else холодный путь
        B->>CF: factory(workspaceCwd, childEnvOverrides)
        CF->>ACP: запуск qwen --acp + каналы
        CF-->>B: AcpChannel
        B->>ACP: инициализация ACP (timeout=DEFAULT_INIT_TIMEOUT_MS)
        ACP-->>B: ответ инициализации
        B->>ACP: connection.newSession({cwd})
        ACP-->>B: {sessionId}
        B->>B: создание SessionEntry<br/>регистрация в byId / defaultEntry
        B-->>R: {sessionId, attached: false}
    end
```

Ключевые моменты:

- `sessionScope='single'` при существующем `defaultEntry` только увеличивает `attachCount`, регистрирует `clientId` и возвращает `attached: true`.
- Холодный путь запускает ChannelFactory, выполняет инициализацию ACP (`DEFAULT_INIT_TIMEOUT_MS=10s`), вызывает `connection.newSession({cwd})`, затем регистрирует новый `SessionEntry`.
- `SessionLimitExceededError` выбрасывается, когда `byId.size >= maxSessions`.
- `InvalidClientIdError` выбрасывается, если `X-Qwen-Client-Id` выходит за пределы `[A-Za-z0-9._:-]{1,128}`.
- Сборщик отключений в `server.ts` отслеживает владельца процесса запуска через `attachCount`/`spawnOwnerWantedKill`, чтобы не сносить сессию, владелец которой отключился, но к ней уже подключились другие клиенты (см. #3889 BQ9tV).

### Сериализация промптов

```mermaid
sequenceDiagram
    autonumber
    participant R as Маршрут
    participant E as SessionEntry
    participant Q as promptQueue (FIFO)
    participant BC as BridgeClient
    participant ACP as Дочерний процесс ACP

    R->>E: sendPrompt(sessionId, body, clientId)
    E->>E: установка activePromptOriginatorClientId = clientId
    E->>Q: добавление в конец очереди
    Q->>BC: client.sendPrompt(sessionId, body)
    BC->>ACP: ACP prompt JSON-RPC
    ACP-->>BC: ответ (после потенциально нескольких циклов requestPermission)
    BC-->>E: результат
    E->>E: очистка activePromptOriginatorClientId
    E-->>R: результат
```

Ошибки в конце очереди **проглатываются**, чтобы отклонение предыдущего промпта не отравило последующие; исходный вызывающий все равно получит отклонение в своем возвращенном промисе. `transportClosedReject`, кэшированный в сессии, сравнивает промис промпта с `channel.exited`, чтобы сбой дочернего процесса проявился немедленно, а не привел к зависанию.

### Метаданные промпта с resource-link

Когда дочерний процесс ACP преобразует `resource_link` с URI, отличным от `file://`, во входные данные модели, он сохраняет ссылку ` @URI` и включает предоставленное клиентом `name` как исходное имя файла. Например, `{ "type": "resource_link", "uri": "https://example.com/objects/7f9a2c", "name": "季度报告.csv" }` становится:

```text
 @https://example.com/objects/7f9a2c (original filename: "季度报告.csv")
```

Имя заключается в JSON-кавычки, чтобы кавычки и переводы строк оставались однозначными метаданными. Пустые имена и устаревшие входные данные без имени сохраняют текст только с URI. Это преобразование не загружает не-файловые ресурсы и не выводит имена файлов из путей URI; ссылки `file://` продолжают обрабатываться через существующий путь разрешения файлов.

### Поток разрешений (высокоуровнево)

```mermaid
sequenceDiagram
    autonumber
    participant ACP as Дочерний процесс ACP (агент)
    participant BC as BridgeClient.requestPermission
    participant E as SessionEntry
    participant M as Медиатор
    participant EB as EventBus

    ACP->>BC: requestPermission(requestId, options)
    BC->>E: запись requestId в pendingPermissionIds
    BC->>M: request({requestId, sessionId, originatorClientId, allowedOptionIds}, timeoutMs)
    M->>EB: публикация permission_request (рассылка подписчикам)
    Note over M: ожидание голоса / таймаута / отмены
    M-->>BC: PermissionResolution
    BC-->>ACP: RequestPermissionResponse (выбрано или отменено)
    BC->>E: очистка requestId
```

`InvalidPermissionOptionError` выбрасывается до медиатора, если попытка голоса по сети пытается внедрить `CANCEL_VOTE_SENTINEL` через обычное поле `optionId` — этот сентинел является единственным механизмом моста для прерывания запроса как `cancelled / agent_cancelled`, и к нему не должно быть случайного доступа из сети. См. [`04-permission-mediation.md`](./04-permission-mediation.md).

### Завершение работы

```mermaid
sequenceDiagram
    autonumber
    participant Op as runQwenServe
    participant B as Мост
    participant CHs as Каналы
    participant M as Медиатор

    Op->>B: shutdown()
    B->>CHs: отметка каждого ChannelInfo isDying = true (массово)
    B->>M: forgetSession для каждого sessionId (pending → cancelled/session_closed)
    par для каждого канала
        B->>CHs: channel.kill() (ожидание до KILL_HARD_DEADLINE_MS = 10s)
        CHs-->>B: exited
    end
    B-->>Op: готово
    Note over Op,B: Второй сигнал → killAllSync()<br/>(синхронная отправка SIGKILL каждому живому дочернему процессу)
```

## Фабрика каналов

`AcpChannel` (`channel.ts`) — это транспортная абстракция моста. В продакшене используется `defaultSpawnChannelFactory` в `spawnChannel.ts`, которая запускает `qwen --acp` как подпроцесс с парой stdio-каналов. В тестах внедряется `inMemoryChannel` для запуска агента внутри процесса. Мост ничего не знает о базовом механизме — ему нужны только `{ stream, kill, killSync, exited }`.

`ChannelFactory` принимает `childEnvOverrides`, чтобы каждый дескриптор демона мог передавать свои переменные окружения бюджета MCP (`QWEN_SERVE_MCP_CLIENT_BUDGET`, `QWEN_SERVE_MCP_BUDGET_MODE`) без изменения `process.env` (что вызвало бы гонку при работе двух встроенных демонов в одном процессе Node).

## Состояние и жизненный цикл

- Создание моста синхронно. Вызывающий может выполнить прогрев канала перед первой сессией; в противном случае первый `spawnOrAttach` холодно запускает дочерний процесс ACP. Неудачный прогрев позволяет первой попытке повторить запуск.
- `defaultEntry` — это переиспользуемая логическая Session при `sessionScope: 'single'`. Закрытие Session удаляет только её аренду Session. После завершения дренирования всей работы Session, восстановления, управления рабочим пространством, обнаружения, аутентификации и операций среды выполнения и отсутствия ожидающего окна поддержания явного ensure, пропущенный или нулевой `channelIdleTimeoutMs` завершает дочерний процесс немедленно. Простой прогрев сохраняется для первого использования и сам по себе не активирует немедленное завершение. Положительное значение или активное окно поддержания задерживает завершение; побеждает большая оставшаяся задержка.
- `MAX_EVENT_RING_SIZE = 1_000_000` — это мягкий верхний предел для `BridgeOptions.eventRingSize`, чтобы отловить опечатки оператора до того, как они приведут к OOM (~500 МБ на сессию).
- `DEFAULT_PERMISSION_TIMEOUT_MS = 0` позволяет человеческим разрешениям и вопросам ожидать бесконечно по умолчанию. `permissionResponseTimeoutMs` включает ограничение по настенным часам, когда операторам это необходимо; отмена голосующим, отмена сессии и завершение работы остаются доступными без него.
- `DEFAULT_MAX_PENDING_PER_SESSION = 64` зеркально отражает `DEFAULT_MAX_SUBSCRIBERS`; избыточные вызовы `requestPermission` разрешаются как отмененные с предупреждением в stderr.

## Зависимости

| Upstream                                                                                     | Downstream                                     |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `@agentclientprotocol/sdk` — `ClientSideConnection`, `PROTOCOL_VERSION`, типы ACP           | `packages/cli/src/serve/` (демон)         |
| `@qwen-code/qwen-code-core` — `ApprovalMode`, `TrustGateError` | `packages/channels/base/` (запланировано, F4)        |
| `node:crypto`, `node:fs`, `node:path`                                                        | `packages/vscode-ide-companion/` (запланировано, F4) |

## Конфигурация

`BridgeOptions` (`bridgeOptions.ts`):

| Key                                           | Default                                            | Purpose                                                                                                               |
| --------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `boundWorkspace`                              | (required)                                         | Канонический путь к рабочему пространству, который применяет мост.                                                                         |
| `sessionScope`                                | `'single'`                                         | `'single'` разделяет одну сессию между всеми клиентами; `'thread'` создает отдельную сессию для каждого потока разговора. |
| `channelFactory`                              | `defaultSpawnChannelFactory`                       | Подключаемая фабрика дочерних процессов ACP.                                                                                          |
| `initializeTimeoutMs`                         | `DEFAULT_INIT_TIMEOUT_MS = 10_000`                 | Таймаут рукопожатия `initialize` ACP.                                                                                   |
| `sessionRestoreTimeoutMs`                     | `60_000`                                           | Таймаут ACP `loadSession` / `unstable_resumeSession`; по умолчанию 60 с, явно настроенный таймаут инициализации может увеличить его, но не уменьшить.      |
| `maxSessions`                                 | `DEFAULT_MAX_SESSIONS = 128`                       | Ограничение на `byId.size`. `0` / `Infinity` = без ограничений; NaN/отрицательное значение вызывает ошибку.                                                |
| `eventRingSize`                               | `DEFAULT_RING_SIZE` (из `eventBus.ts`)           | Кольцо событий для каждой сессии; мягко ограничено `MAX_EVENT_RING_SIZE`.                                                         |
| `permissionResponseTimeoutMs`                 | `DEFAULT_PERMISSION_TIMEOUT_MS = 0`                | Настенное время ожидания медиатора на каждый запрос; `0` отключает его.                                                                                                     |
| `maxPendingPermissionsPerSession`             | `DEFAULT_MAX_PENDING_PER_SESSION = 64`             | Обратное давление для агентов с высокой нагрузкой.                                                                                   |
| `childEnvOverrides`                           | `{}`                                               | Добавления / очистки переменных окружения для каждого дескриптора дочернего процесса ACP.                                                                  |
| `externalToolGuard`                           | (none)                                             | Опциональный обработчик для приватного решения дочернего процесса родителю перед выполнением. Мост принимает его только от владеющего канала для текущего активного промпта. |
| `persistApprovalMode`, `persistDisabledTools` | —                                                  | Хуки записи настроек для маршрутов мутации Wave 4.                                                                                                         |
| `statusProvider`                              | (none)                                             | Предварительные проверки хоста демона (`DaemonStatusProvider`).                                                                 |
| `delegateReadTextFileToClient`                | `true`                                             | Установите `false` только для сред выполнения на одном хосте, чтобы каждый потребитель `FileSystemService.readTextFile` в дочернем процессе использовал обычный сервис файловой системы CLI.                    |
| `fileSystem`                                  | (none)                                             | Адаптер `BridgeFileSystem` для ACP `readTextFile` / `writeTextFile`.                                                  |
| `permissionPolicy`                            | из `policy.permissionStrategy` в `settings.json` | Одно из `first-responder` / `designated` / `consensus` / `local-only`.                                                 |
| `permissionConsensusQuorum`                   | из `settings.json`                               | N для политики консенсуса.                                                                                               |
| `permissionAudit`                             | `createNoOpPermissionAuditPublisher()`             | Подключение к `PermissionAuditRing` для журнала аудита.                                                                    |
| `channelIdleTimeoutMs`                        | `0`                                                | Задержка автоматического завершения; простой прогрев переживает первое чтение статуса, а активное поддержание может его продлить.                                    |

Таймауты восстановлений не могут быть отменены в текущем ACP SDK. Поэтому мост сохраняет ограждение урегулирования (settlement fence) и допуск возможности (capacity admission) до тех пор, пока реальный запрос не урегулируется или его транспорт не закроется. Поздний результат закрывается ровно один раз и никогда не регистрируется. Неопределённость очистки помещает в карантин только новую работу сессии в этом рабочем пространстве; существующий трафик сессии и управления рабочим пространством продолжается до тех пор, пока канал не дренируется и не будет переработан.

## Дополнительные методы bridge

В дополнение к основным вызовам `spawnOrAttach`, `sendPrompt`, `cancelSession`,
`respondToPermission`, `loadSession` и `resumeSession`, интерфейс
`HttpAcpBridge` теперь включает следующие вспомогательные методы для взаимодействия с демоном:

| Метод                                                        | Назначение                                  |
| ------------------------------------------------------------ | ------------------------------------------- |
| `generateSessionRecap(sessionId, context?)`                  | Генерация краткого описания сессии в одну строку. |
| `generateSessionBtw(sessionId, question, signal?, context?)` | Ответ на побочный вопрос / prompt "btw".    |
| `executeShellCommand(sessionId, command, signal?, context?)` | Выполнение shell-команды на хосте демона.   |
| `getSessionContextUsageStatus(sessionId, opts?)`             | Возврат информации об использовании context-window. |
| `getSessionSupportedCommandsStatus(sessionId)`               | Возврат списка доступных slash-команд.      |
| `getSessionTasksStatus(sessionId)`                           | Возврат снимка состояния фоновых задач.     |
| `getSessionStatsStatus(sessionId)`                           | Возврат статистики использования сессии.    |
| `setSessionApprovalMode(sessionId, mode, opts, context?)`    | Обновление режима подтверждения (approval mode) для сессии. |
| `detachClient(sessionId, clientId?)`                         | Явное отключение клиента.                   |
| `addRuntimeMcpServer(name, config, originatorClientId)`      | Добавление MCP-сервера в runtime.           |
| `removeRuntimeMcpServer(name, originatorClientId)`           | Удаление MCP-сервера в runtime.             |
| `manageMcpServer(serverName, action, originatorClientId)`    | Включение / отключение / аутентификация / сброс аутентификации. |
| `generateWorkspaceAgent(description, originatorClientId)`    | Генерация определения subagent с помощью ИИ.|
| `preheat()`                                                  | Прогрев дочернего процесса ACP перед первой сессией. |
| `getSessionLastEventId(sessionId)`                           | Чтение монотонного id события сессии.       |
| `getWorkspaceToolsStatus()`                                  | Возврат снимка встроенного реестра инструментов. |
| `getWorkspaceMcpToolsStatus(serverName)`                     | Возврат инструментов для конкретного MCP-сервера. |

Поле `BridgeSpawnRequest.sessionScope` было переименовано из `'per-client'` в
`'thread'`. `BridgeRestoredSession` теперь содержит `compactedReplay`,
`liveJournal`, опциональные `lifecycleReplay` и `lifecycleReplayIncomplete`, а также
`lastEventId`. Дополнение жизненного цикла содержит не более 1024 фреймов только с метаданными
из окна воспроизведения в памяти при обновлении сохранённой страницы; оно может
пересекаться с этой страницей. Истинный флаг incomplete означает недоступное, деградированное
или усечённое покрытие жизненного цикла. Ни дополнение, ни ложный флаг не обещают
полной истории или текущего статуса выполнения. Эти поля воспроизведения представляют
ограниченное окно в памяти для live-сессий, ограниченное `BridgeOptions.compactedReplayMaxBytes`
(по умолчанию 4 МиБ, жёсткий потолок 256 МиБ). `liveJournal` в полёте
отдельно ограничен `BridgeOptions.maxJournalEvents` (по умолчанию 10 000 записей воспроизведения) и
`BridgeOptions.maxJournalBytes` (по умолчанию 8 МиБ сериализованных исходных событий). Последовательные совместимые фрагменты текста или мыслей разделяют одну запись воспроизведения, с не более чем 256 исходными событиями на запись; другие границы событий и атрибуции остаются нетронутыми. Если более старые сохранённые
данные повторного воспроизведения были отброшены, `compactedReplay[0]` является
маркером `history_truncated` без id; если записи журнала были отброшены,
`liveJournal[0]` содержит маркер `history_truncated` с `scope: 'live_journal'`. Его подсчёты сохранённых и усечённых событий описывают исходные события, а не записи воспроизведения. Полный сохранённый транскрипт остаётся на диске и не раскрывается этим ответом bridge.

Страничная загрузка пропускает обновление сохранённых страниц, пока активен ход foreground, background или Goal, или ожидается взаимодействие, вместо этого отдавая доступное воспроизведение из памяти. Если активность начинается во время чтения, мост сохраняет live-воспроизведение и избегает дальнейших чтений обновления, включая обход пустых страниц. Заполнения якоря пагинации для усечённого окна воспроизведения остаются отдельными от этого обновления.

`BridgeClientRequestContext` — это контекст запроса,
передаваемый через вызовы bridge; он включает `clientId`,
`fromLoopback: boolean` и `promptId`.

## Ограничения и известные проблемы

- `MCP_RESTART_TIMEOUT_MS = 300_000` (5 мин) — таймаут bridge для `/workspace/mcp/:server/restart` намеренно сделан большим, так как `McpClientManager.MAX_DISCOVERY_TIMEOUT_MS` для stdio-серверов может достигать 5 минут. Более короткий дедлайн приводил бы к ложным таймаутам, пока дочерний процесс ACP продолжает переподключение в фоне.
- `BridgeOptions.eventRingSize > 1_000_000` вызывает исключение при создании.
- `connection.unstable_resumeSession` предоставляется через стабильную возможность (capability) демона `session_resume`; `unstable_session_resume` по-прежнему объявляется как устаревший алиас для обратной совместимости со старыми SDK. Клиентам следует использовать feature-detection для `session_resume`.
- Пакет bridge — это `@qwen-code/acp-bridge`. Текущий код импортирует примитивы event-bus и status напрямую из подпутей пакета; `serve/acp-session-bridge.ts` остается как локальный для CLI фасад совместимости для более широкой поверхности bridge.

## Ссылки

- `packages/acp-bridge/src/bridge.ts` (в частности, `createHttpAcpBridge` на строке 350+)
- `packages/acp-bridge/src/bridgeClient.ts`
- `packages/acp-bridge/src/bridgeTypes.ts`
- `packages/acp-bridge/src/bridgeOptions.ts`
- `packages/acp-bridge/src/channel.ts`
- `packages/acp-bridge/src/spawnChannel.ts`
- `packages/acp-bridge/src/bridgeErrors.ts`
- Задачи: [#3803](https://github.com/QwenLM/qwen-code/issues/3803), [#4175](https://github.com/QwenLM/qwen-code/issues/4175).