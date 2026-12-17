# Agent Plugins v1

Qwen Code нативно загружает переносимые пакеты [Agent Plugins v1](https://agent-plugins.org/).
Пакет сохраняет свои стандартные файлы `plugin.json`, `mcp.json` и
`SKILL.md`: при установке не генерируется `qwen-extension.json` и
не переписываются переносимые файлы.

Используйте существующие команды расширений с локальной директорией, ссылкой, архивом,
Git-репозиторием, URL архива или npm-пакетом:

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

Корневой манифест выбирает формат через `$schema`. Собственный `version` пакета не зависит от него. Этот пример соответствует опубликованному формату 1.0.0.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## Поддерживаемые возможности

| Возможность                                  | Поддержка                                |
| -------------------------------------------- | ---------------------------------------- |
| `skills/*/SKILL.md` в дочерних директориях   | Да                                       |
| stdio MCP-серверы                            | Да                                       |
| Streamable HTTP MCP-серверы                  | Да                                       |
| Legacy HTTP+SSE MCP-серверы                  | Нет; запись пропускается                 |
| Корневой `hooks.json`                        | Только рабочий черновик 1.1.0            |
| Команды, агенты и хуки                       | Нет; эти директории игнорируются         |
| Рабочие процессы                             | Нет; директория игнорируется             |
| Контекст Qwen, настройки, каналы и приложения | Нет                                      |
| Клиентские неймспейсы `extensions.*`         | Нет; нереализованные неймспейсы игнорируются |

Навыки следуют [спецификации Agent Skills](https://agentskills.io/specification).
Невалидный навык пропускается без отключения валидных соседних навыков.
Экспериментальное поле `allowed-tools` распознаётся как строка, но не предоставляет
предварительно одобренные инструменты Qwen.

Для stdio MCP-серверов Qwen Code раскрывает `${PLUGIN_ROOT}` и `${PLUGIN_DATA}`
однократно в `args`, значениях переменных окружения и `cwd`. `PLUGIN_DATA` — это
доступная для записи директория на установку, содержимое которой сохраняется
при обновлениях и переустановке. Удалённые MCP-эндпоинты должны использовать HTTPS,
за исключением loopback HTTP-эндпоинтов.

## Переносимые хуки в черновике 1.1.0

Чтобы включить [рабочий черновик](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks),
установите схему корневого `plugin.json` в
`https://agent-plugins.org/schemas/1.1.0/plugin.schema.json`. Если пакет
включает `mcp.json`, укажите там же
`https://agent-plugins.org/schemas/1.1.0/mcp.schema.json`. Разместите
`hooks.json` рядом с `plugin.json`. Пакет версии 1.0.0 игнорирует этот файл.
Клиент-специфичные файлы, такие как `hooks/hooks.json`, остаются неактивными
в обеих версиях.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

Например, сохраните это как `check.mjs` в корне плагина.

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

Устанавливайте только хуки, которым доверяете. Каждый обработчик запускается
как новый локальный процесс в корне плагина с прямыми аргументами и без
неявной оболочки. Он получает `PLUGIN_ROOT` и `PLUGIN_DATA` через окружение.
Qwen Code раскрывает `${PLUGIN_ROOT}` и `${PLUGIN_DATA}` однократно в аргументах.

Каждый процесс читает одно JSON-событие из stdin. Завершитесь успешно с пустым
stdout для отсутствия решения или запишите один из следующих JSON-результатов.

| Событие            | Пример результата                                                     |
| ------------------ | --------------------------------------------------------------------- |
| `SessionStart`     | `{"additional_context":"Read the project guide."}`                    |
| `UserPromptSubmit` | `{"decision":"deny","reason":"Private prompt"}` или дополнительный контекст |
| `PreToolUse`       | `{"decision":"allow"}` или `{"decision":"deny","reason":"Read only"}`  |
| `PostToolUse`      | `{"additional_context":"Check the result."}`                          |
| `Stop`             | `{"decision":"continue","reason":"Verify the change."}`               |

Отказ имеет приоритет над разрешением. Разрешение покрывает только текущий
вход инструмента и не может переопределить явную политику или требуемое
взаимодействие с пользователем. События инструментов несут нативные данные
Qwen Code и опускают опциональный `tool_profile`.
Невалидный вывод, таймауты и ненулевые коды завершения не определяют решение.
Headless CLI сообщает причину заблокированного промпта в stderr.
