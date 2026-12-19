
# Qwen Code 확장

Qwen Code 확장은 프롬프트, MCP 서버, 서브에이전트, skill 및 사용자 정의 명령어를 친숙하고 사용자 친화적인 형식으로 패키징합니다. 확장을 통해 Qwen Code의 기능을 확장하고 그 기능을 다른 사람과 공유할 수 있습니다. 쉽게 설치하고 공유할 수 있도록 설계되었습니다.

[Gemini CLI Extensions Gallery](https://geminicli.com/extensions/) 및 [Claude Code Marketplace](https://claudemarketplaces.com/)의 확장 및 플러그인, Qoder, 그리고 휴대 가능한 [Agent Plugins v1](./agent-plugins.md) 형식을 Qwen Code에 직접 설치할 수 있습니다. 이 크로스 플랫폼 호환성은 확장 작성자가 별도의 버전을 유지 관리할 필요 없이 Qwen Code의 기능을 크게 확장하는 풍부한 확장 및 플러그인 생태계에 대한 접근을 제공합니다.

## 확장 관리

`qwen extensions` CLI 명령어와 인터랙티브 CLI 내의 `/extensions` 슬래시 명령어를 모두 사용하여 확장 관리 도구 세트를 제공합니다.

### 런타임 확장 관리(슬래시 명령어)

인터랙티브 CLI 내에서 `/extensions` 슬래시 명령어를 사용하여 런타임에 확장을 관리할 수 있습니다. 이 명령어는 핫 리로딩을 지원하여 애플리케이션을 재시작하지 않고도 변경 사항이 즉시 적용됩니다.

| 명령어                               | 설명                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `/extensions` 또는 `/extensions manage` | 설치된 모든 확장 관리                                                                            |
| `/extensions install <source>`       | git URL, 로컬 경로 또는 아카이브, 아카이브 URL, npm 패키지 또는 마켓플레이스에서 확장 설치         |
| `/extensions explore [source]`       | 브라우저에서 확장 소스 페이지(Gemini 또는 ClaudeCode) 열기                                       |

#### 인터랙티브 확장 관리자

`/extensions`(또는 `/extensions manage`)를 실행하면 세 개의 탭이 있는 인터랙티브 관리자가 열립니다. `Tab` 또는 `←`/`→` 화살표로 전환합니다.

- **Discover** — 구성된 마켓플레이스 소스에서 플러그인을 탐색합니다. 타이핑하여 검색하고 `Enter`로 플러그인의 세부 정보를 보고 설치합니다(설치 범위를 선택하라는 요청이 표시됩니다). `Ctrl+R`로 목록을 다시 가져오고 `Esc`로 돌아갑니다.
- **Installed** — 설치된 확장, 범위별(**User level**, **Project level** 및 즐겨찾기)로 그룹화. `↑`/`↓`로 탐색하고 `Space`로 확장을 활성화/비활성화하며 `f`로 즐겨찾기에 추가하고 `Enter`로 세부 정보를 엽니다. 확장에 번들된 MCP 서버는 라이브 연결 상태와 함께 부모 확장 아래에 중첩되어 표시됩니다. 각 서버를 개별적으로 활성화 또는 비활성화할 수 있습니다.
- **Sources** — Discover 탭에 데이터를 제공하는 마켓플레이스 소스를 관리합니다. `↑`/`↓`로 탐색하고 `Enter`로 소스를 선택하며 `d`로 제거합니다. 아래에 설명된 `qwen extensions sources` CLI 명령어로 관리되는 소스와 동일합니다.

여기서 수행한 변경 사항은 Qwen Code를 재시작하지 않고도 즉시 핫 리로드됩니다.

### CLI 확장 관리

`qwen extensions` CLI 명령어를 사용하여 확장을 관리할 수도 있습니다. CLI 명령어를 통한 변경 사항은 재시작 시 활성 CLI 세션에 반영됩니다.

### 확장 설치

여러 소스에서 `qwen extensions install`을 사용하여 확장을 설치할 수 있습니다:

#### Claude Code Marketplace에서

Qwen Code는 [Claude Code Marketplace](https://claudemarketplaces.com/)의 플러그인도 지원합니다. 마켓플레이스에서 설치하고 플러그인을 선택하세요:

```bash
qwen extensions install <marketplace-name>
# 또는
qwen extensions install <marketplace-github-url>
```

특정 플러그인을 설치하려면 플러그인 이름과 함께 형식을 사용할 수 있습니다:

```bash
qwen extensions install <marketplace-name>:<plugin-name>
# 또는
qwen extensions install <marketplace-github-url>:<plugin-name>
```

예를 들어 [f/awesome-chatgpt-prompts](https://claudemarketplaces.com/plugins/f-awesome-chatgpt-prompts) 마켓플레이스에서 `prompts.chat` 플러그인을 설치하려면:

```bash
qwen extensions install f/awesome-chatgpt-prompts:prompts.chat
# 또는
qwen extensions install https://github.com/f/awesome-chatgpt-prompts:prompts.chat
```

Claude 플러그인은 설치 시 자동으로 Qwen Code 형식으로 변환됩니다:

- `claude-plugin.json`이 `qwen-extension.json`으로 변환됩니다
- 에이전트 구성이 Qwen 서브에이전트 형식으로 변환됩니다
- Skill 구성이 Qwen skill 형식으로 변환됩니다
- 도구 매핑이 자동으로 처리됩니다

`/extensions explore` 명령어를 사용하여 다양한 마켓플레이스의 확장을 빠르게 탐색할 수 있습니다:

```bash
# Gemini CLI Extensions 마켓플레이스 열기
/extensions explore Gemini

# Claude Code 마켓플레이스 열기
/extensions explore ClaudeCode
```

이 명령어는 기본 브라우저에서 각 마켓플레이스를 열어 Qwen Code 경험을 향상시킬 새 확장을 발견할 수 있습니다.

> **크로스 플랫폼 호환성**: Gemini CLI와 Claude Code의 풍부한 확장 생태계를 활용하여 Qwen Code 사용자에게 사용 가능한 기능을 크게 확장할 수 있습니다.

#### Gemini CLI 확장에서

Qwen Code는 [Gemini CLI Extensions Gallery](https://geminicli.com/extensions/)의 확장을 완전히 지원합니다. git URL을 사용하여 설치하세요:

```bash
qwen extensions install <gemini-cli-extension-github-url>
# 또는
qwen extensions install <owner>/<repo>
```

Gemini 확장은 설치 시 자동으로 Qwen Code 형식으로 변환됩니다:

- `gemini-extension.json`이 `qwen-extension.json`으로 변환됩니다
- TOML 명령어 파일이 자동으로 Markdown 형식으로 마이그레이션됩니다
- MCP 서버, 컨텍스트 파일 및 설정이 보존됩니다

#### Qoder 플러그인에서

Qwen Code는 `.qoder-plugin/plugin.json` 매니페스트를 포함하는 [Qoder 플러그인](https://docs.qoder.com/en/cli/sdk/plugins)을 지원합니다. 로컬 디렉토리, 아카이브, Git 저장소, 아카이브 URL 또는 스코프된 npm 패키지를 기존 `qwen extensions install` 명령어로 설치하세요:

```bash
qwen extensions install ./sample-qoder-plugin
qwen extensions install ./sample-qoder-plugin.zip
qwen extensions install owner/sample-qoder-plugin
```

설치 프로그램은 Qoder 매니페스트를 `qwen-extension.json`으로 변환하고 표준 `commands/`, `agents/`, `skills/` 디렉토리를 보존합니다. 루트 `.mcp.json` 파일에 선언된 MCP 서버는 확장 MCP 서버로 포함됩니다.

Qoder 플러그인에 루트의 `system-prompt.md`가 있으면 Qwen Code가 확장 컨텍스트로 로드합니다. 플러그인에 `QWEN.md`가 있거나 다른 컨텍스트 파일이 선언되어 있으면 모든 컨텍스트 파일이 유지되고 중복이 제거됩니다.

Qoder [command hook](../features/hooks.md)은 `QODER_PLUGIN_ROOT`를 통해 번들 스크립트를 찾을 수 있습니다. 플러그인 매니페스트에 hook을 인라인으로 정의하거나, `hooks`를 상대 JSON 파일로 지정하거나, 기본값으로 `hooks/hooks.json`을 사용합니다. Bash에서는 `bash "${QODER_PLUGIN_ROOT}/hooks/check.sh"`와 같이 경로를 인용합니다. exec 형식에서는 셸 인용을 추가하지 않고 `command` 또는 개별 `args`에 `${QODER_PLUGIN_ROOT}`를 사용합니다.

같은 디렉토리에 지원되는 [Agent Plugins v1](./agent-plugins.md) 매니페스트가 루트에 있으면 직접 설치 시 해당 형식을 사용하며 플러그인 hook을 건너뜁니다.

#### Agent Plugins v1에서

Qwen Code는 휴대 가능한 Agent Plugins v1 패키지를 `plugin.json`, `mcp.json`, `SKILL.md` 파일을 변환하거나 다시 작성하지 않고도 네이티브로 로드합니다:

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

휴대 가능한 런타임은 Agent Skills와 stdio 및 Streamable HTTP MCP 서버를 지원합니다. 1.1.0 워킹 드래프트를 대상으로 하는 패키지는 루트 `hooks.json`을 제공할 수도 있습니다. 전체 지원 매트릭스는 [Agent Plugins v1](./agent-plugins.md)을 참조하세요.

#### npm 레지스트리에서

Qwen Code는 스코프드 또는 언스코프드 패키지 이름을 사용하여 npm 레지스트리에서 확장을 설치하는 것을 지원합니다. 인증, 버전 관리 및 게시 인프라가 이미 갖춰진 프라이빗 레지스트리를 사용하는 팀에 이상적입니다.

```bash
# 최신 버전 설치
qwen extensions install @scope/my-extension

# 언스코프드 패키지 설치
qwen extensions install my-extension

# 특정 버전 설치
qwen extensions install my-extension @1.2.0

# 사용자 정의 레지스트리에서 설치
qwen extensions install @scope/my-extension --registry https://your-registry.com
```

`package-name`과 ` @scope/package-name`이 모두 지원되며, 선택적으로 ` @version` 또는 ` @tag` 접미사를 사용할 수 있습니다. 기존 로컬 파일과 디렉토리가 우선합니다. 로컬 소스가 의도된 경우 `./my-extension`과 같이 명시적 경로를 사용하세요. `owner/repo` 형식은 GitHub 단축으로 계속 유지됩니다.

`owner/repo` GitHub 단축 형식과의 모호성을 피하기 위해 스코프된 패키지(`@scope/package-name`)만 지원됩니다.

**레지스트리 확인**은 다음 우선순위를 따릅니다:

1. `--registry` CLI 플래그(명시적 재정의)
2. `.npmrc`의 스코프된 레지스트리(스코프드 패키지 전용, 예: `@scope:registry=https://...`)
3. `.npmrc`의 기본 레지스트리
4. 폴백: `https://registry.npmjs.org/`

**인증**은 `NPM_TOKEN` 환경 변수 또는 `.npmrc` 파일의 레지스트리별 `_authToken` 항목을 통해 자동으로 처리됩니다.

> **참고:** npm 확장은 패키지 루트에 네이티브 `qwen-extension.json` 또는 Agent Plugins v1 `plugin.json`을 포함해야 합니다. 패키징 세부 정보는 [Extension Releasing](./extension-releasing.md#releasing-through-npm-registry)을 참조하세요.

#### Git 저장소에서

자격 증명이 필요한 비 GitHub, 중첩 마켓플레이스, 서브모듈 및 Git LFS 소스에는 Git 2.37 이상이 필요합니다. Qwen Code는 `http.curloptResolve`를 사용하여 Git 연결을 검증된 DNS 결과에 고정합니다. 이전 Git 버전에서는 Qwen Code가 익명 공개 `https://github.com/{owner}/{repo}[.git]` 루트 저장소만 지원하며, 요청된 ref를 커밋으로 해석하고 동일한 공개 네트워크 및 아카이브 안전 검사로 GitHub의 소스 아카이브를 다운로드합니다.

이전 Git 폴백은 클론이 아닌 소스 아카이브에서 설치하므로 서브모듈이나 Git LFS에 의존하는 저장소는 설치할 수 없으며, 다운로드가 압축 시 100 MiB, 아카이브가 100,000개 항목 / 확장 시 1 GiB / 경로 메타데이터 8 MiB로 제한되며 최대 100개의 심볼릭 링크에서 생성된 파일을 포함합니다. 심볼릭 링크가 저장소 내 일반 파일을 직접 가리키는 경우 심볼릭 링크 생성이 허용되는 시스템에서 지원되며, Windows에서는 Developer Mode 또는 관리자 권한이 필요할 수 있습니다. 폴백은 디렉토리 링크, 체인 링크, 끊어진 링크, 절대 경로 링크, 탈출 링크, 하드 링크 및 POSIX 리터럴 백슬래시 대상 링크를 거부합니다. 다른 Agent Plugin 설치 경로는 심볼릭 링크를 계속 생략합니다. 저장소가 릴리스를 게시하는 경우 릴리스 기반 설치가 여전히 선호됩니다.

```bash
qwen extensions install https://github.com/github/github-mcp-server
```

이렇게 하면 github mcp server 확장이 설치됩니다.

#### 로컬 경로에서

```bash
qwen extensions install /path/to/your/extension
```

로컬 `.zip` 및 `.tar.gz` 아카이브도 지원됩니다:

```bash
qwen extensions install /path/to/your/extension.zip
qwen extensions install /path/to/your/extension.tar.gz
```

아카이브는 루트에 완전한 확장을 포함하거나 확장을 포함하는 단일 최상위 디렉토리를 가져야 합니다.

설치된 확장의 복사본을 생성하므로 로컬에서 정의된 확장과 GitHub의 확장 모두에서 변경 사항을 가져오려면 `qwen extensions update`를 실행해야 합니다.

#### 아카이브 URL에서

```bash
qwen extensions install https://example.com/your/extension.zip
qwen extensions install https://example.com/your/extension.tar.gz
```

아카이브 URL은 URL이 동일한 확장의 더 새 아카이브를 계속 가리키는 한 나중에 업데이트할 수 있습니다.

#### 설치 범위 선택

기본적으로 설치된 확장은 전역(사용자 범위)에서 활성화됩니다. 현재 워크스페이스에서만 활성화하려면 `--scope project`를 전달하세요:

```bash
qwen extensions install <source> --scope project
```

`--scope workspace`는 `--scope project`의 별칭으로 허용됩니다. 이는 `/extensions manage` Discover 탭에서 설치할 때 제공되는 범위 선택과 일치합니다.

### 마켓플레이스 소스 관리

마켓플레이스 소스(Claude 플러그인 마켓플레이스)는 `/extensions manage`의 Discover 탭을 구동합니다. CLI에서도 관리할 수 있습니다:

```bash
# 마켓플레이스 추가(owner/repo, git URL, marketplace.json의 https URL 또는 로컬 경로)
qwen extensions sources add <source>

# 구성된 마켓플레이스 나열
qwen extensions sources list

# 마켓플레이스의 플러그인 목록을 다시 가져오기
qwen extensions sources update <name>

# 마켓플레이스 제거
qwen extensions sources remove <name>
```

### 확장 제거

제거하려면 `qwen extensions uninstall extension-name`을 실행하세요. 설치 예시의 경우:

```
qwen extensions uninstall qwen-cli-security
```

### 확장 비활성화

확장은 기본적으로 모든 워크스페이스에서 활성화됩니다. 확장을 완전히 또는 특정 워크스페이스에 대해 비활성화할 수 있습니다.

예를 들어 `qwen extensions disable extension-name`은 사용자 수준에서 확장을 비활성화하므로 모든 곳에서 비활성화됩니다. `qwen extensions disable extension-name --scope=workspace`는 현재 워크스페이스에서만 확장을 비활성화합니다.

### 확장 활성화

`qwen extensions enable extension-name`을 사용하여 확장을 활성화할 수 있습니다. 해당 워크스페이스 내에서 `qwen extensions enable extension-name --scope=workspace`를 사용하여 특정 워크스페이스에 대해 확장을 활성화할 수도 있습니다.

이는 최상위 수준에서 확장을 비활성화하고 특정 장소에서만 활성화하려는 경우 유용합니다.

### 확장 업데이트

로컬 경로 또는 아카이브, 아카이브 URL, git 저장소 또는 npm 레지스트리에서 설치된 확장의 경우 `qwen extensions update extension-name`으로 명시적으로 최신 버전으로 업데이트할 수 있습니다. 버전 핀 없이 설치된 npm 확장(예: `@scope/pkg`)의 경우 업데이트는 `latest` dist-tag를 확인합니다. 특정 dist-tag(예: `@scope/pkg@beta`)로 설치된 경우 업데이트는 해당 태그를 추적합니다. 정확한 버전으로 고정된 확장(예: `@scope/pkg@1.2.0`)은 항상 최신으로 간주됩니다.

다음으로 모든 확장을 업데이트할 수 있습니다:

```
qwen extensions update --all
```

## 작동 방식

시작 시 Qwen Code는 `<home>/.qwen/extensions`에서 확장을 찾습니다.

네이티브 Qwen 확장은 `qwen-extension.json` 파일을 포함하는 디렉토리로 존재합니다. Agent Plugins v1 패키지는 대신 루트 `plugin.json`을 유지합니다. [Agent Plugins v1](./agent-plugins.md)을 참조하세요.

예를 들어 네이티브 Qwen 확장은 다음 경로에 저장됩니다:

`<home>/.qwen/extensions/my-extension/qwen-extension.json`

### `qwen-extension.json`

`qwen-extension.json` 파일은 확장에 대한 구성을 포함합니다. 파일은 다음 구조를 가집니다:

```json
{
  "name": "my-extension",
  "version": "1.0.0",
  "mcpServers": {
    "my-server": {
      "command": "node my-server.js"
    }
  },
  "channels": {
    "my-platform": {
      "entry": "dist/index.js",
      "displayName": "My Platform Channel"
    }
  },
  "contextFileName": "QWEN.md",
  "commands": "commands",
  "skills": "skills",
  "agents": "agents",
  "workflows": "workflows",
  "settings": [
    {
      "name": "API Key",
      "description": "Your API key for the service",
      "envVar": "MY_API_KEY",
      "sensitive": true
    }
  ]
}
```

- `name`: 확장의 이름. 확장을 고유하게 식별하고 확장 명령어가 사용자 또는 프로젝트 명령어와 같은 이름을 가질 때 충돌 해결에 사용됩니다. 이름은 소문자 또는 숫자여야 하며 밑줄이나 공백 대신 대시를 사용해야 합니다. 사용자가 CLI에서 확장을 참조하는 방식입니다. 이 이름이 확장 디렉토리 이름과 일치해야 합니다.
- `version`: 확장의 버전.
- `mcpServers`: 구성할 MCP 서버의 맵. 키는 서버의 이름이고 값은 서버 구성입니다. 이 서버는 [`settings.json` 파일](../configuration/settings.md)에서 구성된 MCP 서버와 마찬가지로 시작 시 로드됩니다. 확장과 `settings.json` 파일이 동일한 이름의 MCP 서버를 구성하면 `settings.json` 파일에 정의된 서버가 우선합니다.
  - `trust`를 제외한 모든 MCP 서버 구성 옵션이 지원됩니다.
- `channels`: 사용자 정의 채널 어댑터의 맵. 키는 채널 유형 이름이고 값은 `entry`(컴파일된 JS 진입점 경로)와 선택적 `displayName`을 가집니다. 진입점은 `ChannelPlugin` 인터페이스를 따르는 `plugin` 객체를 내보내야 합니다. 전체 가이드는 [Channel Plugins](../features/channels/plugins)를 참조하세요.
- `contextFileName`: 확장 디렉토리에서 컨텍스트로 로드할 파일 이름 또는 정렬된 파일 이름 목록을 허용합니다. 이 필드가 생략되거나 비어 있으면 네이티브 확장은 확장 루트에 `QWEN.md`와 `AGENTS.md` 파일이 있으면 순서대로 로드합니다. 비어있지 않은 선택은 이러한 기본값을 대체합니다.
- `commands`: 사용자 정의 명령어를 포함하는 디렉토리(기본값: `commands`). 명령어는 프롬프트를 정의하는 `.md` 파일입니다.
- `skills`: 사용자 정의 skill을 포함하는 디렉토리(기본값: `skills`). Skill은 자동으로 발견되어 `/skills` 명령어를 통해 사용 가능해집니다.
- `agents`: 사용자 정의 서브에이전트를 포함하는 디렉토리(기본값: `agents`). 서브에이전트는 특수화된 AI 어시스턴트를 정의하는 `.yaml` 또는 `.md` 파일입니다.
- `workflows`: 워크플로우 스크립트를 포함하는 디렉토리 또는 디렉토리와 `.js` 파일의 목록(기본값: `workflows`). [사용자 정의 워크플로우](#사용자-정의-워크플로우)를 참조하세요.
- `settings`: 확장에 필요한 설정 배열. 설치 시 사용자는 이러한 설정에 대한 값을 제공하라는 프롬프트를 받습니다. 값은 안전하게 저장되고 환경 변수로 MCP 서버에 전달됩니다.
  - 각 설정에는 다음 속성이 있습니다:
    - `name`: 설정의 표시 이름
    - `description`: 이 설정의 용도에 대한 설명
    - `envVar`: 설정될 환경 변수 이름
    - `sensitive`: 값을 숨겨야 하는지 나타내는 불리언(예: API 키, 비밀번호)

### 확장 설정 관리

확장은 설정(예: API 키 또는 자격 증명)을 통해 구성을 요구할 수 있습니다. 이러한 설정은 `qwen extensions settings` CLI 명령어로 관리할 수 있습니다:

**설정 값 설정:**

```bash
qwen extensions settings set <extension-name> <setting-name> [--scope user|workspace]
```

**확장의 모든 설정과 현재 값 나열:**

```bash
qwen extensions settings list <extension-name>
```

설정은 두 수준에서 구성할 수 있습니다:

- **사용자 수준**(기본값): 설정은 모든 프로젝트에 적용됩니다(`~/.qwen/.env`)
- **워크스페이스 수준**: 설정은 현재 프로젝트에만 적용됩니다(`.qwen/.env`)

워크스페이스 설정이 사용자 설정보다 우선합니다. 민감한 설정은 안전하게 저장되며 절대 일반 텍스트로 표시되지 않습니다.

Qwen Code가 시작되면 모든 확장을 로드하고 구성을 병합합니다. 충돌이 있으면 워크스페이스 구성이 우선합니다.

### 사용자 정의 명령어

확장은 확장 디렉토리 내의 `commands/` 하위 디렉토리에 Markdown 파일을 배치하여 [사용자 정의 명령어](../features/commands.md#4-custom-commands)를 제공할 수 있습니다. 이 명령어는 사용자 및 프로젝트 사용자 정의 명령어와 동일한 형식을 따르며 표준 명명 규칙을 사용합니다.

> **참고:** 명령어 형식이 TOML에서 Markdown으로 업데이트되었습니다. TOML 파일은 지원 중단되었지만 여전히 지원됩니다. TOML 파일이 감지될 때 나타나는 자동 마이그레이션 프롬프트를 사용하여 기존 TOML 명령어를 마이그레이션할 수 있습니다.

**예시**

`gcp`라는 확장이 다음 구조를 가집니다:

```
.qwen/extensions/gcp/
├── qwen-extension.json
└── commands/
    ├── deploy.md
    └── gcs/
        └── sync.md
```

다음 명령어를 제공합니다:

- `/deploy` - 도움말에 `[gcp] Custom command from deploy.md`로 표시
- `/gcs:sync` - 도움말에 `[gcp] Custom command from sync.md`로 표시

### 사용자 정의 Skill

확장은 확장 디렉토리 내의 `skills/` 하위 디렉토리에 skill 파일을 배치하여 사용자 정의 skill을 제공할 수 있습니다. 각 skill은 skill의 이름과 설명을 정의하는 YAML 프론트매터가 있는 `SKILL.md` 파일을 가져야 합니다.

**예시**

`gcp`라는 확장이 다음 구조를 가집니다:

```
.qwen/extensions/gcp/
├── qwen-extension.json
└── skills/
    └── pdf-processor/
        └── SKILL.md   # frontmatter: name: pdf-processor
```

하나의 skill을 제공하며, `gcp:pdf-processor`로 등록됩니다 — 확장의 `name`, 콜론, 그리고 `SKILL.md` 작성자가 지정한 이름입니다. `/gcp:pdf-processor`로 실행합니다. `/skills`는 이를 목록에 표시하고 확장의 표시 이름으로 레이블을 지정하며, 매니페스트에 표시 이름이 없으면 `name`으로 대체합니다.

확장의 사용자 정의 명령어(위에서 `/deploy`와 `/gcs:sync`이며, 충돌 시에만 접두사가 추가됨 — 아래 충돌 해결 참조)와 달리, 확장 skill은 항상 소유자를 포함합니다. 두 확장이 모두 `pdf-processor`를 제공하면 하나가 다른 하나를 가리는 대신 두 개의 skill이 제공됩니다. 접두사는 skill이 로드될 때 추가되므로 `SKILL.md`의 `name`은 디스크에서 다시 작성되지 않습니다.

이름으로 skill을 참조하는 설정은 두 가지 표기법을 비대칭적으로 처리합니다. `skills.disabled`는 두 이름 모두에서 skill을 차단하고, `skills.enabled`는 접두사가 붙은 이름에서만 옵트인합니다. [Extension Skills](../features/skills.md#extension-skills)를 참조하세요.

### 사용자 정의 서브에이전트

확장은 확장 디렉토리 내의 `agents/` 하위 디렉토리에 에이전트 구성 파일을 배치하여 사용자 정의 서브에이전트를 제공할 수 있습니다. 에이전트는 YAML 또는 Markdown 파일로 정의됩니다.

**예시**

```
.qwen/extensions/my-extension/
├── qwen-extension.json
└── agents/
    └── testing-expert.yaml
```

확장 서브에이전트는 서브에이전트 관리자 대화상자의 "Extension Agents" 섹션에 나타납니다.

매니페스트의 `mcpServers`와 마찬가지로, 확장 서브에이전트의 `mcpServers` 프론트매터에서 `trust`는 지원되지 않으며 서브에이전트 로드 시 제거됩니다.

### 사용자 정의 워크플로우

확장은 `workflows/` 하위 디렉토리에 `.js` 파일을 배치하거나 매니페스트의 `workflows`에 나열된 디렉토리와 파일에 배치하여 워크플로우 스크립트를 제공할 수 있습니다. 워크플로우는 [`tools.workflowsEnabled`](../configuration/settings.md) 설정으로 Workflows가 활성화된 경우에만 표시되며, 기본적으로 꺼져 있습니다. 설치 동의 프롬프트에는 어쨌든 나열됩니다.

**예시**

다음 구조의 `gcp`라는 확장이:

```
.qwen/extensions/gcp/
├── qwen-extension.json
└── workflows/
    └── deep-research.js
```

스크립트가 `name: 'deep-research'`를 포함한 정적 `meta` 객체를 선언하면 하나의 워크플로우를 제공하며, `gcp:deep-research`로 등록됩니다 — 확장의 `name`, 콜론, 그리고 `meta.name`입니다. `/gcp:deep-research`로 실행하고, 다른 워크플로우에서 `workflow('gcp:deep-research')`로 호출하거나, 모델이 `Workflow({ name: 'gcp:deep-research' })`로 이름으로 실행하도록 합니다. 확장 skill과 마찬가지로 확장 워크플로우는 항상 소유자를 포함하므로 프로젝트나 사용자 워크플로우를 가리지 않습니다. 같은 확장이 같은 이름의 skill도 제공하면 skill이 `/gcp:deep-research`를 유지하고 워크플로우의 슬래시 명령어는 `/gcp.gcp:deep-research`로 변경됩니다(충돌하는 확장 명령어와 동일). `slashCommands.disabled` 항목이 `gcp:deep-research`로 작성되면 둘 다 제거합니다. 같은 이름의 사용자 또는 프로젝트 사용자 정의 명령어(예: `commands/gcp/deep-research.md`)가 마지막에 로드되어 슬래시 명령어를 가져가며, 워크플로우는 `workflow('gcp:deep-research')`로 계속 접근할 수 있습니다.

각 스크립트는 정적 `export const meta = { name, description }` 블록을 선언해야 합니다. `description`은 설치 동의 프롬프트와 명령어 목록에 표시됩니다. 파일 이름은 `meta.name`과 다를 수 있으며, 호출은 항상 메타데이터 이름을 사용합니다. 여러 스크립트가 같은 `meta.name`을 선언하면 처음 발견된 스크립트가 유지됩니다. 500자를 초과하는 `description`은 표시되는 곳에서 짧아집니다.

스크립트는 워크플로우가 언제 적용되는지를 설명하는 `whenToUse`도 선언할 수 있습니다:

```js
export const meta = {
  name: 'deep-research',
  description: 'Researches a question across the codebase and the web',
  whenToUse:
    'When the user asks for a sourced, multi-angle answer to an open question',
};
```

`whenToUse`를 선언한 워크플로우만 설명과 함께 모델에 나열되어 요청이 일치할 때 모델이 시작할 수 있지만, 각 실행은 여전히 워크플로우 승인을 거칩니다. 이것이 없으면 모델은 워크플로우를 보지 못하며, 직접 호출하거나 이름으로 요청하거나 다른 워크플로우가 호출할 때 실행됩니다. `whenToUse`도 500자를 초과하면 `description`과 마찬가지로 짧아지며, 스크립트에 있으므로 변경하면 다음 업데이트에서 다시 동의를 요청합니다.

대화형 UI에서는 `/gcp:deep-research`가 워크플로우를 직접 시작합니다. 헤드리스 모드와 ACP에서는 같은 명령어가 모델에게 이름으로 실행하도록 요청하며 승인이 뒤따릅니다.

모델이 확장 워크플로우를 시작하도록 허용하면서 자체 스크립트를 작성하고 실행하는 것은 방지하려면 [`tools.workflowNameOnly`](../configuration/settings.md)(또는 `QWEN_CODE_WORKFLOW_NAME_ONLY=1`)로 배포하고 이름으로 워크플로우를 허용하세요(예: `Workflow(name:gcp:deep-research)`). 잠금은 모델이 시작하는 모든 실행을 이러한 규칙으로 주소 지정 가능하게 만들지만, 자체적으로 어떤 것도 승인하지는 않으므로 허용하지 않은 이름은 계속 요청해야 합니다.

발견은 의도적으로 제한적입니다:

- 각 디렉토리 바로 안의 `.js` 파일만 읽으며 하위 디렉토리는 무시됩니다.
- `meta.name`은 소문자, 숫자, 하이픈만 사용해야 하며 문자로 시작하고 최대 41자까지 포함할 수 있습니다.
- 선언된 모든 경로는 확장 디렉토리 안에 있어야 합니다. 링크된 확장(`qwen extensions link`)은 심볼릭 링크된 워크플로우 파일과 디렉토리를 건너뜁니다. 설치된 확장은 각 심볼릭 링크가 가리키는 파일로 이미 대체된 복사본입니다.
- 256 KiB보다 큰 스크립트나 유효한 `meta` 블록이 없는 스크립트는 경고와 함께 건너뛰어집니다.

확장 설치는 동의 프롬프트에 워크플로우를 나열합니다. 업데이트는 워크플로우를 추가하거나 제거하거나, 워크플로우의 이름이나 설명을 변경하거나, 스크립트의 코드를 변경할 때 다시 요청합니다. 코드만 변경된 경우 프롬프트가 변경된 스크립트의 이름을 지정합니다. 확장 워크플로우는 사용자가 저장한 워크플로우와 동일한 규칙을 따릅니다. 신뢰할 수 없는 폴더와 베어 모드에서 숨겨지며, 각 실행은 스크립트의 시작을 보여주는 일반적인 워크플로우 승인을 거칩니다. 이름이나 경로로 실행되는 워크플로우에 대한 "항상 허용"은 스크립트의 콘텐츠에 고정된 규칙으로 저장됩니다(예: `Workflow(name:gcp:deep-research,sha256:3f2a9c1d0b4e5f67)`). 따라서 스크립트가 변경되면 적용이 중지됩니다. `sha256` 없이 작성한 규칙(예: `Workflow(name:gcp:deep-research)`)은 스크립트의 모든 버전을 허용합니다.

기본 `workflows/` 디렉토리의 파일 편집은 자동으로 감지됩니다. 다른 선언된 경로의 변경 사항은 `/reload-plugins` 또는 재시작 후에 적용됩니다.

워크플로우를 제공하는 Claude Code 플러그인은 설치 시 변환됩니다. `workflows`를 선언하지 않은 플러그인은 `workflows/` 디렉토리를 유지하며 기본값으로 발견됩니다. 플러그인이 `workflows`를 선언하면 선언된 파일은 상대 경로를 유지하며 변환된 확장의 매니페스트에 명시적으로 나열되고 해당 파일만 발견됩니다. 다른 디렉토리의 같은 기본 이름을 가진 파일은 `meta.name` 값 아래에서 구분되며, 플러그인이 제공하는 `workflows/` 디렉토리는 복사되지만 읽히지 않습니다. 선언된 디렉토리 안의 심볼릭 링크는 대상이 플러그인 안에 있으면 일반 파일로 복사됩니다.

### 충돌 해결

확장 명령어는 가장 낮은 우선순위를 가집니다. 사용자 또는 프로젝트 명령어와 충돌이 발생하면:

1. **충돌 없음**: 확장 명령어는 자연스러운 이름을 사용합니다(예: `/deploy`)
2. **충돌 있음**: 확장 명령어는 확장 접두사와 함께 이름이 변경됩니다(예: `/gcp.deploy`)

예를 들어 사용자와 `gcp` 확장이 모두 `deploy` 명령어를 정의하면:

- `/deploy` - 사용자의 deploy 명령어 실행
- `/gcp.deploy` - 확장의 deploy 명령어 실행(`[gcp]` 태그로 표시)

## 변수

Qwen Code 확장은 `qwen-extension.json`에서 변수 치환을 허용합니다. 예를 들어 MCP 서버를 실행하기 위해 현재 디렉토리가 필요한 경우 `"cwd": "${extensionPath}${/}run.ts"`에 유용할 수 있습니다.

**지원되는 변수:**

| 변수                     | 설명                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `${extensionPath}`       | 사용자 파일 시스템에서 확장의 전체 경로. 예: '/Users/username/.qwen/extensions/example-extension'. 심볼릭 링크를 풀지 않습니다.                              |
| `${workspacePath}`       | 현재 워크스페이스의 전체 경로.                                                                                                                              |
| `${/} 또는 ${pathSeparator}` | 경로 구분자(OS마다 다름).                                                                                                                                  |
