# Agent Plugins v1

Qwen Code는 휴대 가능한 [Agent Plugins v1](https://agent-plugins.org/) 패키지를 네이티브로 로드합니다. 패키지는 표준 `plugin.json`, `mcp.json`, `SKILL.md` 파일을 그대로 유지합니다. 설치 시 `qwen-extension.json`이 생성되거나 휴대 가능한 파일이 다시 작성되지 않습니다.

기존 확장 명령어를 로컬 디렉토리, 링크, 아카이브, Git 저장소, 아카이브 URL 또는 npm 패키지와 함께 사용합니다:

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

루트 매니페스트는 `$schema`로 형식을 선택합니다. 패키지의 자체 `version`은 독립적입니다. 이 예시는 게시된 1.0.0 형식을 대상으로 합니다.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## 지원되는 기능

| 기능                                       | 지원                                     |
| ------------------------------------------ | ---------------------------------------- |
| 직접 자식 `skills/*/SKILL.md`              | 예                                       |
| stdio MCP 서버                             | 예                                       |
| Streamable HTTP MCP 서버                   | 예                                       |
| 레거시 HTTP+SSE MCP 서버                   | 아니오; 항목이 건너뛰어짐               |
| 루트 `hooks.json`                          | 1.1.0 워킹 드래프트만 해당               |
| Commands, agents 및 hook 디렉토리          | 무시됨                                   |
| Workflows                                  | 아니오; 디렉토리가 무시됨                |
| Qwen 컨텍스트, 설정, 채널 및 앱            | 아니오                                   |
| `extensions.*` 클라이언트 네임스페이스      | 아니오; 미구현 네임스페이스는 무시됨     |

Skill은 [Agent Skills 명세](https://agentskills.io/specification)를 따릅니다. 잘못된 skill은 유효한 형제 skill을 비활성화하지 않고 건너뛰어집니다. 실험적 `allowed-tools` 필드는 문자열로 인식되지만 사전 승인된 Qwen 도구를 부여하지는 않습니다.

stdio MCP 서버의 경우 Qwen Code는 `args`, 환경 값 및 `cwd`에서 `${PLUGIN_ROOT}`와 `${PLUGIN_DATA}`를 한 번씩 확장합니다. `PLUGIN_DATA`는 쓰기 가능한 설치별 디렉토리이며 내용은 업데이트 및 재설치 간에도 유지됩니다. 원격 MCP 엔드포인트는 루프백 HTTP 엔드포인트를 제외하고 HTTPS를 사용해야 합니다.

## 1.1.0 드래프트의 휴대 가능한 hook

[워킹 드래프트](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks)를 옵트인하려면 루트 `plugin.json` 스키마를 `https://agent-plugins.org/schemas/1.1.0/plugin.schema.json`로 설정합니다. 패키지에 `mcp.json`이 포함되어 있으면 여기에도 `https://agent-plugins.org/schemas/1.1.0/mcp.schema.json`를 사용하세요. `hooks.json`을 `plugin.json` 옆에 배치합니다. 1.0.0 패키지는 이 파일을 무시합니다. `hooks/hooks.json`과 같은 클라이언트별 파일은 두 버전 모두에서 비활성 상태로 유지됩니다.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

예를 들어, 이를 플러그인 루트에 `check.mjs`로 저장합니다.

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

신뢰하는 hook만 설치하세요. 각 핸들러는 플러그인 루트에서 직접 인수와 암시적 셸 없이 새로운 로컬 프로세스로 실행됩니다. 환경에 `PLUGIN_ROOT`와 `PLUGIN_DATA`를 받습니다. Qwen Code는 인수에서 `${PLUGIN_ROOT}`와 `${PLUGIN_DATA}`를 한 번씩 확장합니다.

각 프로세스는 stdin에서 하나의 JSON 이벤트를 읽습니다. 의견이 없으면 빈 stdout으로 정상 종료하거나, 다음 JSON 결과 중 하나를 작성합니다.

| 이벤트             | 예시 결과                                                             |
| ------------------ | --------------------------------------------------------------------- |
| `SessionStart`     | `{"additional_context":"Read the project guide."}`                    |
| `UserPromptSubmit` | `{"decision":"deny","reason":"Private prompt"}` 또는 추가 컨텍스트    |
| `PreToolUse`       | `{"decision":"allow"}` 또는 `{"decision":"deny","reason":"Read only"}`  |
| `PostToolUse`      | `{"additional_context":"Check the result."}`                          |
| `Stop`             | `{"decision":"continue","reason":"Verify the change."}`               |

거부는 승인을 우선합니다. 승인은 현재 도구 입력에만 적용되며 명시적 정책이나 필수 사용자 상호작용을 재정의할 수 없습니다. 도구 이벤트는 Qwen Code의 네이티브 데이터를 전달하며 선택적 `tool_profile`은 생략합니다. 잘못된 출력, 타임아웃 및 0이 아닌 종료 코드는 결정에 기여하지 않습니다. 헤드리스 CLI는 차단된 프롬프트의 이유를 stderr에 보고합니다.
