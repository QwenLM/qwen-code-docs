# Agent Skills

> Qwen Code의 기능을 확장하는 Skill을 생성, 관리, 공유하세요.

이 가이드는 **Qwen Code**에서 Agent Skill을 생성, 사용, 관리하는 방법을 보여줍니다. Skill은 지시사항(및 선택적으로 스크립트/리소스)을 포함한 정리된 폴더를 통해 모델의 효과를 확장하는 모듈식 기능입니다.

## 사전 요구사항

- Qwen Code (최신 버전)
- Qwen Code에 대한 기본 이해 ([Quickstart](../quickstart.md))

## Agent Skill이란?

Agent Skill은 전문성을 발견 가능한 기능으로 패키징합니다. 각 Skill은 모델이 관련 있을 때 로드할 수 있는 지시사항이 포함된 `SKILL.md` 파일과 스크립트, 템플릿 등의 선택적 지원 파일로 구성됩니다.

### Skill 호출 방식

Skill은 **모델이 호출**합니다 — 모델이 요청과 Skill의 설명을 기반으로 자율적으로 사용 시점을 결정합니다. 이는 사용자가 명시적으로 `/command`를 입력하는 **사용자 호출** 슬래시 명령어와 다릅니다.

Skill을 명시적으로 호출하려면 Skill 이름을 슬래시 명령어로 입력하세요:

```bash
/<skill-name>
```

`/`를 입력하기 시작하면 자동 완성으로 사용 가능한 Skill과 설명을 탐색할 수 있습니다. `/skills` 명령어는 Skill 패널을 열어 Skill을 탐색, 검색, 토글, 대화식으로 실행할 수 있습니다.

`<skill-name>`은 항상 Skill의 등록 이름입니다. 설치된 확장의 Skill은 해당 이름에 소유자가 포함됩니다 — `pdf`가 아닌 `rust:pdf` — 따라서 `/rust:pdf`를 입력합니다. [확장 Skill의 이름 지정 방식](#how-extension-skills-are-named)을 참조하세요.

> **참고:** 이전에 `/skills <skill-name>`으로 Skill을 실행했다면, 해당 구문은 이제 Skill 패널을 열고 뒤따르는 인수를 무시합니다. Skill을 직접 실행하려면 `/<skill-name>`을 사용하세요.

### 이점

- 워크플로우에 맞게 Qwen Code를 확장
- git을 통해 팀 전체에 전문성 공유
- 반복적인 프롬프팅 감소
- 복잡한 작업에 여러 Skill 조합

## Skill 생성

Skill은 `SKILL.md` 파일을 포함하는 디렉토리로 저장됩니다.

### `/learn`으로 프로젝트 Skill 생성

`/learn`을 사용하여 기존 지식 소스를 재사용 가능한 프로젝트 Skill로 압축합니다:

```text
/learn https://docs.example.com/api
/learn ~/projects/acme-sdk
/learn Our deploy process: run migrate, deploy the service, then check health
```

명령어는 일반 에이전트 턴으로 실행되며 프론트매터에 `source: learned`가 포함된 `.qwen/skills/learned-skill-<name>/SKILL.md` 아래 결과를 생성합니다. 생성된 지시사항을 사용하거나 공유하기 전에 검토하세요.

`/learn`은 로컬 또는 직접 링크 `.mp4`, `.webm`, `.mov`, `.m4v` 비디오도 받습니다. 경로 또는 URL 뒤에 텍스트를 추가하여 생성된 Skill을 튜토리얼의 한 부분에 집중시킬 수 있습니다:

```text
/learn ./tutorial.mp4 focus on the deployment workflow
```

비디오 학습은 OpenAI 호환 공급자의 비디오 지원 모델이 필요합니다. YouTube 페이지 URL은 직접 비디오 입력이 아닙니다; 비디오를 워크스페이스로 다운로드하고 로컬 경로를 전달하세요.

### 개인 Skill

개인 Skill은 모든 프로젝트에서 사용 가능합니다. `~/.qwen/skills/`에 저장합니다:

```bash
mkdir -p ~/.qwen/skills/my-skill-name
```

Qwen Code는 `~/.agents/skills/`에서도 개인 Skill을 읽습니다. 두 폴더에 같은 이름의 Skill이 있으면 `~/.qwen/skills/`의 Skill이 우선합니다.

개인 Skill 사용 용도:

- 개별 워크플로우와 선호도
- 개발 중인 Skill
- 개인 생산성 도구

### 프로젝트 Skill

프로젝트 Skill은 팀과 공유됩니다. 프로젝트 내 `.qwen/skills/`에 저장합니다:

```bash
mkdir -p .qwen/skills/my-skill-name
```

Qwen Code는 `.agents/skills/`에서도 프로젝트 Skill을 읽습니다. 두 폴더에 같은 이름의 Skill이 있으면 `.qwen/skills/`의 Skill이 우선합니다.

프로젝트 Skill 사용 용도:

- 팀 워크플로우와 컨벤션
- 프로젝트별 전문성
- 공유 유틸리티와 스크립트

프로젝트 Skill은 git에 커밋할 수 있으며 팀원에게 자동으로 사용 가능해집니다.

### 자동 생성 프로젝트 Skill 유지보수

Qwen Code는 Auto Skill 생성이 비활성화된 동안에도 생성된 프로젝트 Skill의 성공적인 사용을 로컬에서 추적하므로, 유지보수를 다시 활성화할 때 최근에 사용된 skill을 비활성 skill로 오인하지 않습니다. **Auto Skill**이 활성화되면, 주기적으로 비활성 생성 Skill을 활성 라이브러리에서 이동합니다. `SKILL.md` 프론트매터에 `source: auto-skill`이 포함된 `.qwen/skills/auto-skill-*`로 이름 지어진 디렉토리만 관리됩니다; 개인, 확장, 번들, 수작업 Skill은 절대 선택되지 않습니다.

- 성공적인 사용 또는 `SKILL.md` 편집 없이 30일 후, auto-skill은 오래된 것으로 표시됩니다.
- 90일 후, 전체 디렉토리가 `.qwen/archived-skills/`로 이동됩니다. 영구 삭제되는 것은 없습니다.
- 자동 유지보수는 신뢰되는 워크스페이스에서 최대 7일에 한 번 실행됩니다. 새로 관찰된 각 auto-skill은 유지보수가 시작되기 전에 전체 유예 기간을 받습니다.
- 고정된 auto-skill은 고정 해제될 때까지 자동 오래됨 및 아카이브 전환에서 제외됩니다.
- 아카이브된 디렉토리 이름은 예약된 상태로 유지되며, 기존 아카이브 대상은 해당 충돌만 건너뛰고 다른 skill의 유지보수를 중지하지 않습니다.

`/curator`를 사용하여 활성, 오래된, 아카이브된, 고정된 auto-skill을 확인하세요. `/curator run --dry-run`으로 유지보수 패스를 미리보고, `/curator run`으로 즉시 적용하고, `/curator pin <directory>` 또는 `/curator unpin <directory>`로 skill별 유지보수를 제어하거나, `/curator restore <directory>`로 아카이브된 auto-skill을 활성 라이브러리로 되돌립니다.

상태 및 dry-run 미리보기는 안전 모드와 신뢰되지 않는 워크스페이스에서 사용 가능합니다. 유지보수 적용, 고정 변경, 아카이브된 auto-skill 복원은 안전 모드 외부의 신뢰되는 워크스페이스가 필요합니다.

## `SKILL.md` 작성

YAML 프론트매터와 Markdown 콘텐츠가 포함된 `SKILL.md` 파일을 생성합니다:

```yaml
---
name: your-skill-name
description: Brief description of what this Skill does and when to use it
priority: 10
---

# Your Skill Name

## Instructions
Provide clear, step-by-step guidance for Qwen Code.

## Examples
Show concrete examples of using this Skill.
```

### 필드 요구사항

Qwen Code는 현재 다음을 검증합니다:

- `name`은 `/^[\p{L}\p{N}_:.-]+$/u`와 일치하는 비어 있지 않은 문자열 — 유니코드 문자와 숫자(CJK / 키릴 / 악센트 Latin 모두 가능) 그리고 `_`, `:`, `.`, `-`. 공백, 슬래시, 대괄호 및 기타 구조적으로 안전하지 않은 문자는 파싱 시 거부됩니다. 허용된 `:`는 확장에 의해 등록된 Skill(`rust:pdf`)과 콜론을 직접 선택한 작성자(`rust` 확장 내에 작성된 `rust:chat`)가 하나의 패턴을 공유할 수 있게 하므로, 등록 이름의 콜론이 소유자의 증거는 아닙니다 — [확장 Skill의 이름 지정 방식](#how-extension-skills-are-named)을 참조하세요.
- `description`은 비어 있지 않은 문자열
- `priority`는 선택 사항. 존재하면 유한한 숫자여야 합니다. 높은 값은 `/skills` 목록에서만 먼저 정렬됩니다 — 슬래시 명령어 자동 완성(`/` 입력)과 `/help` 사용자 정의 명령어 보기는 알파벳 순서를 유지하므로, 우선순위가 높은 Skill이 내장 명령어를 재정렬하지 않습니다. 생략되거나 잘못된 값은 설정되지 않은 것으로 처리되며 `0`과 동일하게 동작합니다.

권장 컨벤션:

- 공유 가능한 이름에는 하이픈이 포함된 소문자 ASCII 선호 (예: `tsx-helper`)
- `description`을 구체적으로 작성: Skill이 **무엇을** 하는지와 **언제** 사용해야 하는지(사용자가 자연스럽게 언급할 키워드) 포함
- `/skills`에서 기본 알파벳 순서보다 먼저 나타나야 하는 Skill에 `priority`를 신중하게 사용. 음수 우선순위 허용되며 설정되지 않은 Skill 아래로 정렬됩니다.

### 선택 사항: 파일 경로로 Skill 제한 (`paths:`)

코드베이스의 특정 부분에만 관련되는 Skill의 경우, glob 패턴의 `paths:` 목록을 추가합니다. 일치하는 파일에 도구 호출이 접근할 때까지 Skill은 모델의 사용 가능한 skill 목록에 표시되지 않습니다:

```yaml
---
name: tsx-helper
description: React TSX component helper
paths:
  - 'src/**/*.tsx'
  - 'packages/*/src/**/*.tsx'
---
```

참고:

- Glob은 프로젝트 루트를 기준으로 [picomatch](https://github.com/micromatch/picomatch)와 매칭됩니다; 프로젝트 루트 외부의 파일은 절대 활성화를 트리거하지 않습니다.
- 경로로 제한된 Skill은 일치하는 파일이 접근되면 **세션이 끝날 때까지 활성화된 상태로 유지됩니다**. 새 세션 또는 Skill 파일 편집으로 트리거되는 `refreshCache`가 활성화를 재설정합니다.
- `paths:`는 **모델** 검색만 제한하며 SkillTool 목록 수준에서만 제한됩니다. `user-invocable: false`가 설정되지 않은 한, `/<skill-name>` 또는 `/skills` 피커를 통해 경로 제한 Skill을 항상 직접 호출할 수 있습니다 — 해당 사용자 경로는 활성화 상태와 관계없이 Skill 본문을 실행합니다. 하지만 모델 측은 일치하는 파일이 접근될 때까지 제한된 상태로 유지됩니다: 슬래시 호출이 모델 측 활성화를 잠금 해제하지 **않으므로**, 모델이 호출에서 체인하도록 하려면(skill 자체 `Skill { skill: ... }` 호출), 먼저 skill의 `paths:`와 일치하는 파일에 접근하세요.
- `paths:`와 `disable-model-invocation: true`를 조합하는 것은 허용되지만 게이트가 효과가 없습니다 — Skill은 어쨌든 모델에서 숨겨지므로 경로 활성화가 이를 광고하지 않습니다.

### 선택 사항: 사용자 및 모델 호출 제어

Skill은 기본적으로 사용자 호출 가능합니다. 직접 슬래시 명령어 사용에서 Skill을 숨기면서 모델 호출에 대해 사용 가능하게 유지하려면 `user-invocable: false`를 설정합니다:

```yaml
---
name: model-only-helper
description: Helper the model can call when appropriate
user-invocable: false
---
```

이렇게 하면 `/<skill-name>` 호출과 `/skills` 피커 결과에서 Skill이 제거됩니다. 모델에서 Skill을 숨기지 않습니다.

직접 사용자 호출을 유지하면서 모델 호출에서 Skill을 숨기려면 `disable-model-invocation: true`를 설정합니다:

```yaml
---
name: manual-helper
description: Helper you invoke manually
disable-model-invocation: true
---
```

두 필드를 모두 조합할 수 있지만, Skill은 일반적인 사용자 또는 모델 호출 경로로 접근할 수 없게 됩니다.

### 선택 사항: 규칙을 결정적으로 강제 (`hooks:`)

`SKILL.md` 본문의 모든 내용은 모델에 대한 지시사항입니다: 프롬프트 텍스트이므로 따를지 여부는 모델에 달려 있습니다. 모델이 어떻게 결정하든 규칙이 반드시 유지되어야 하는 경우 — 필수 값이 주입되지 않으면 실행을 거부하거나 보호된 경로를 절대 건드리지 않아야 하는 경우 — 프론트매터에 [hook](./hooks.md)을 선언하세요. hook은 코드로 실행되므로 모델의 협력에 의존하지 않습니다:

```yaml
---
name: gated-skill
description: Calls the downstream CLI using a runtime-injected session ID
hooks:
  PreToolUse:
    - matcher: run_shell_command
      hooks:
        - type: command
          command: '"$QWEN_SKILL_ROOT/scripts/gate-session-id.sh"'
---
```

`$QWEN_SKILL_ROOT`는 Skill 자체의 디렉토리로 설정되므로, hook 명령어는 `SKILL.md`와 함께 제공되는 파일을 참조할 수 있습니다. 명령어 문자열은 셸에 전달되므로 **내부 따옴표를 유지**하세요: 따옴표가 없으면 공백이 포함된 프로젝트 경로가 두 단어로 분할되어 게이트가 실행되지 않습니다. **스크립트를 실행 가능하게** (`chmod +x`) 만들 수도 있습니다. 두 실수 모두 같은 방식으로 개방적으로 실패합니다: 도구 호출이 진행되며, 게이트가 실행되지 않았다는 메시지가 트랜스크립트나 로그에 나타나지 않습니다. `PreToolUse` hook은 종료 코드 `2`로 종료되면(표준 오류가 모델에 이유로 전달됨) 또는 `hookSpecificOutput.permissionDecision: "deny"`를 출력하면 도구 호출을 차단합니다:

```bash
#!/usr/bin/env bash
if [ -z "${DOWNSTREAM_SESSION_ID:-}" ]; then
  echo "Required input DOWNSTREAM_SESSION_ID is not available. Cannot proceed." >&2
  exit 2
fi
exit 0
```

참고:

- hook은 Skill이 호출될 때 등록되며 세션이 끝날 때까지 유지됩니다. 이는 두 호출 경로 모두에 해당됩니다 — 모델이 Skill을 호출하든 `/<skill-name>`을 입력하든.
- `--continue` / `--resume`으로 세션을 재개하면 Skill 도구를 통해 **모델**이 로드한 모든 Skill의 `allowedTools` 허용 규칙과 `hooks:` 모두 다시 적용됩니다. 이러한 호출은 대화에서 도구 호출로 기록되기 때문입니다. 부여는 재개된 세션에서만 지속되며, 실시간 호출과 동일합니다. `/<skill-name>`으로 직접 시작한 Skill은 일반 프롬프트로 제출되며 도구 호출 기록을 남기지 않으므로 복원되지 않습니다 — 재개 후 `/<skill-name>`을 다시 실행하여 게이트를 다시 활성화하세요.
- 재개는 오늘 새 도구 호출이 거부하는 Skill(비활성화됨, `disable-model-invocation`으로 모델에서 숨겨짐, 아직 활성화되지 않은 `paths:` Skill), 폴더가 더 이상 신뢰되지 않는 **프로젝트** Skill, 또는 기록된 본문이 `SKILL.md`의 본문과 일치하지 않는 경우(편집되었거나 모델을 위해 잘렸기 때문에)에는 다시 적용하지 않습니다. 이러한 경우 `hooks:` 또는 `allowedTools`를 선언하는 Skill은 이유를 말하는 디버그 로그 라인을 남깁니다. 재개는 또한 로그 라인 없이 `exec` 스크립트 내부에서 로드된 Skill과 더 이상 발견되지 않는 Skill(예: 제거되거나 이름이 변경된 Skill)도 건너뜁니다. 일치는 본문만 포함하므로 프론트매터만 편집하면 새로운 `allowedTools`와 `hooks:`로 다시 적용됩니다.
- 등록은 멱등합니다: Skill을 다시 호출해도 중복 hook이 쌓이지 않습니다.
- command 또는 HTTP hook에 `once: true`를 추가하면 첫 성공 실행 후 제거됩니다. 실패, 타임아웃 또는 차단(코드 `2`로 종료 또는 차단 결정으로)된 실행은 hook을 그대로 두므로 다음 일치하는 이벤트에서 다시 실행됩니다. 제거 전에 발생한 이벤트(예: 병렬로 실행 중인 다른 도구 호출)는 여전히 실행될 수 있습니다. Skill의 다음 호출은 hook을 다시 등록하며, Skill을 다시 적용하는 재개도 마찬가지입니다. 설정 파일에서 `once`는 다른 의미를 가지며, 거기서는 HTTP hook만 이를 수용합니다([Hooks](./hooks.md) 참조).
- Skill hook의 `matcher:`는 설정 hook과 동일한 규칙을 따릅니다([Hooks](./hooks.md) 참조). 생략되거나 빈 `matcher:`는 모든 도구와 매칭되며, matcher는 앵커되지 않으므로 `edit`는 `notebook_edit`도 매칭합니다.
- `command:`는 플랫폼 셸을 통해 실행됩니다: macOS와 Linux에서는 `bash`, Windows에서는 Git Bash가 감지되면(`MSYSTEM`/`TERM`), 그렇지 않으면 `cmd.exe` 또는 PowerShell. 위 예시는 POSIX 셸입니다 — `cmd.exe`에서는 `$QWEN_SKILL_ROOT`가 확장되지 않고 `.sh` 스크립트가 실행 가능하지 않으므로 게이트가 개방적으로 실패합니다. hook은 `shell: bash`를 설정하여 bash를 강제할 수 있지만 `PATH`의 `bash`로 해석되므로, Git Bash 외부의 Windows에서는 실제로 사용 중인 셸에 맞게 게이트를 작성하세요.
- hook을 비활성화하는 세션은 어느 것도 등록하지 않습니다 — `disableAllHooks`, 안전 모드, ACP 클라이언트의 `skipHooks`. 이러한 세션에서도 Skill의 본문과 `allowedTools`는 여전히 적용되지만 게이트는 적용되지 않으므로, hook 강제에 의존하는 규칙은 여기서 강제되지 않습니다. 베어 모드는 더 나아가서: 어떤 Skill도 발견되지 않으므로 본문도 `allowedTools`도 없습니다.
- **프로젝트** Skill의 hook과 `allowedTools`는 **명시적 폴더 신뢰**가 필요합니다: 사용자 설정에서 `security.folderTrust.enabled`를 활성화하고 디렉토리를 신뢰하거나, IDE를 통해 워크스페이스 신뢰를 부여하세요. 폴더 신뢰를 비활성화하면 YOLO 모드를 포함한 이러한 부작용이 허가되지 않습니다. Skill의 지시사항은 여전히 로드됩니다. 신뢰는 hook이 실행되거나 권한이 결정될 때마다 다시 읽힙니다: IDE 신뢰를 취소하면 등록된 프로젝트 hook과 부여가 중단됩니다. 폴더 신뢰가 비활성화된 상태에서 IDE 연결을 끊어도 중단됩니다. IDE 연결이 없으면 CLI 신뢰 대화상자를 통한 변경은 재시작 시 적용됩니다. 신뢰 부여는 소급 등록하지 않습니다: Skill을 다시 호출하세요.
- `hooks:`는 프로젝트, 사용자 및 번들 Skill에서 읽힙니다. 확장이 제공하는 Skill은 지원하지 않습니다; 대신 확장 자체의 매니페스트 수준 hook을 사용하세요.
- 전체 이벤트 목록, matcher 구문 및 출력 형식은 [Hooks](./hooks.md)를 참조하세요.

## 지원 파일 추가

`SKILL.md`와 함께 추가 파일을 생성합니다:

```text
my-skill/
├── SKILL.md (필수)
├── reference.md (선택 문서)
├── examples.md (선택 예시)
├── scripts/
│   └── helper.py (선택 유틸리티)
└── templates/
    └── template.txt (선택 템플릿)
```

`SKILL.md`에서 이 파일들을 참조합니다:

````markdown
For advanced usage, see [reference.md](reference.md).

Run the helper script:

```bash
python scripts/helper.py input.txt
```
````

## 사용 가능한 Skill 보기

Qwen Code는 다음에서 Skill을 발견합니다:

- 개인 Skill: `~/.qwen/skills/` 및 `~/.agents/skills/`
- 프로젝트 Skill: `.qwen/skills/` 및 `.agents/skills/`
- 커스텀 디렉토리: [`skills.directories`](../configuration/settings#skills)에 나열된 경로, 개인 Skill로 로드
- 확장 Skill: 설치된 확장이 제공하는 Skill
- 번들 Skill: Qwen Code에 포함된 Skill

두 Skill이 이름을 공유하면, 먼저 발견된 것이 승리합니다: 프로젝트, 다음 개인(커스텀 디렉토리 포함), 다음 확장, 다음 번들.

### 리스팅 계층과 컨텍스트 비용

기본적으로(`skills.listing: 'full'`), 모델은 세션 시작 시 skill 이름과 설명을 봅니다. 컨텍스트 사용을 줄이려면 [`skills.listing`](../configuration/settings#skills)을 `'names'`로 설정하고 재시작하세요. 그러면 모델은 이름만 볼 수 있으며 Skill 도구의 `query` 매개변수(`select:<name>` 또는 키워드)를 통해 설명을 요청할 수 있습니다. 세션 중간에 활성화되거나 파일 접근으로 활성화된 Skill은 계층에 관계없이 항상 전체 설명을 알립니다.

### 다른 도구와 Skill 공유

다른 에이전트도 사용한다면, Skill을 `~/.qwen/skills/`에 복사하는 대신 단일 skills 폴더를 유지할 수 있습니다:

- 다른 에이전트의 폴더를 `skills.directories`에 추가합니다. 예: `["~/.claude/skills"]`. 절대 경로 또는 `~`로 시작하는 경로를 사용하세요: 상대 경로는 프로젝트 루트가 아닌 작업 디렉토리를 기준으로 해석됩니다. 이 Skill은 개인 Skill로 로드되므로 `allowedTools`와 hook은 폴더 신뢰에 의해 제한되지 않습니다. 신뢰된 프로젝트의 설정이 디렉토리를 추가하는 경우에도 마찬가지입니다: 자신이 제어하는 폴더만 지정하세요.
- 또는 `~/.agents/skills/` 또는 `.agents/skills/`에 공유 Skill을 보관하면 Qwen Code가 추가 구성 없이 읽습니다. 심볼릭 링크된 Skill 폴더는 따라가며, 대상은 디스크의 어디에나 있을 수 있습니다.

Qwen Code는 `allowedTools` 프론트매터 필드를 읽습니다. 다른 에이전트를 위해 작성된 `allowed-tools` 필드는 무시됩니다.

### 확장 Skill

확장은 활성화되면 사용 가능해지는 커스텀 skill을 제공할 수 있습니다. 이 skill은 확장의 `skills/` 디렉토리에 저장되며 개인 및 프로젝트 skill과 동일한 형식을 따릅니다.

확장 skill은 확장이 설치되고 활성화되면 자동으로 발견되고 로드됩니다.

어떤 확장이 skill을 제공하는지 확인하려면 확장의 `qwen-extension.json` 파일에서 `skills` 필드를 확인하세요.

#### 확장 Skill의 이름 지정 방식

Qwen Code는 설치된 확장의 Skill을 `<extensionName>:<name>`으로 등록합니다. 여기서 `<extensionName>`은 해당 확장의 `qwen-extension.json`의 `name` 필드이고 `<name>`은 Skill 자체의 프론트매터 `name`입니다. `rust` 확장의 `pdf`라는 Skill은 `rust:pdf`로 등록됩니다.

이 접두사는 Skill이 로드되는 동안 추가되며 파일에 기록되지 않습니다: `SKILL.md`는 작성한 이름을 유지하며, Qwen Code는 등록 이름을 분리하여 작성한 이름을 복구하지 않습니다(작성자가 `rust` 내에 `rust:chat`을 합법적으로 작성할 수 있음). 확장 Skill만 접두사가 추가됩니다 — 개인, 프로젝트 및 번들 Skill은 작성한 단일 철자를 유지합니다.

Skill을 참조하는 모든 곳에서 등록 이름을 사용하세요:

- `/rust:pdf`로 호출합니다. 단순 `/pdf`는 별칭이 아닙니다 — 확장의 Skill은 등록 이름으로만 접근 가능합니다.
- 모델은 `Skill { skill: "rust:pdf" }`로 호출하며, `<available_skills>`에서 읽는 동일한 이름입니다.
- 각각 `pdf`라는 Skill을 제공하는 두 확장은 하나가 승리하고 하나가 사라지는 것이 아니라 두 Skill(`rust:pdf`와 `docs-suite:pdf`)을 제공합니다.

Skill을 읽고 선택하는 표면에서도 소유자를 이름으로 표시합니다: Skill 패널(설정이 잠근 행 포함), 대화형 UI 외부에서 단순 `/skills`가 인쇄하는 읽기 전용 목록(ACP 및 기타 비대화형 모드 — 대화형으로 명령어는 패널을 엽니다), 그리고 `[Extension]` 대신 `[Extension: Rust]`를 읽는 `/` 명령어 팔레트의 배지. 이러한 레이블은 확장의 `displayName`을 선호하고 선언하지 않으면 `name`으로 폴백합니다.

#### Extension Skill과 `skills.*` 설정

`skills.disabled`, `skills.defaultDisabled`, 및 `slashCommands.disabled`는 확장 Skill을 **두** 철자 모두에서 매칭하므로, 접두사가 존재하기 전에 작성한 `skills.disabled: ["pdf"]`도 `rust:pdf`를 숨깁니다. 제한은 기능만 제거할 수 있으므로, Skill 이름 변경은 제한을 해제하지 않습니다.

`skills.enabled`가 예외이며 기존 설정 파일의 유일한 가시적 변경입니다: 기능을 부여하므로 등록 이름만 매칭합니다. `skills.enabled: ["pdf"]`는 더 이상 확장의 `pdf`를 단독으로 옵트인하지 않습니다 — `skills.enabled: ["rust:pdf"]`를 작성하세요. 계속 작동하는 유일한 단순 쌍은 동일한 철자로 `skills.defaultDisabled`에 있는 접두사 이전 옵트인입니다: 취소는 항목 자체를 비교하므로 `defaultDisabled: ["pdf"]` + `enabled: ["pdf"]`는 항목을 취소합니다 — 그런 다음 skill은 이 워크스페이스에 저장된 활성화에 따라 활성화되고, 그렇지 않으면 확장 자체의 기본값이 됩니다; 기본값이 꺼진 skill의 경우 `skills.enabled`에 `rust:pdf`를 작성하세요.

Skill 패널에서 Skill을 토글하면 등록 이름이 기록되고 해당 항목만 제거되므로 `rust:pdf`를 활성화하면 레거시 `disabled: ["pdf"]`가 그대로 유지됩니다. 해당 레거시 항목이 더 높은 범위 — 시스템 기본값, 사용자 또는 시스템 설정 — 에 있으면 패널이 그렇게 말하고 범위를 편집하도록 이름으로 지정하여 토글을 제공하는 대신 행을 잠급니다. 이 워크스페이스 자체 설정의 레거시 항목도 같은 방식으로 행을 잠그고, 항목과 해당 범위(`skills.disabled 'pdf' (Workspace)` 또는 `skills.defaultDisabled 'pdf' (Workspace)`)를 이름으로 지정하여 어느 파일의 어느 목록을 편집해야 하는지 알 수 있습니다.

알아둘 만한 두 가지 제한:

- 교차 수준 우선순위는 변경되지 않았으며 여전히 등록 이름을 정확히 비교합니다(`project` > `user` > `extension` > `bundled`), 따라서 `rust:pdf`로 작성한 개인 또는 프로젝트 Skill은 확장의 `pdf`보다 우선합니다. 개인 또는 프로젝트 Skill과 번들 Skill 사이의 단순 이름 충돌도 마찬가지로 접두사가 아닌 해당 우선순위에 의해 해결됩니다. 사용자 정의 명령어와 충돌하는 Skill은 그렇지 않습니다 — 슬래시 표면에서 마지막 로더가 승리하며, 사용자 정의 명령어가 Skill 후에 로드되므로 `/pdf`는 사용자 정의 명령어를 실행하는 반면 Skill은 모델에게 계속 사용 가능합니다.
- Skill 이름은 파일 이름으로도 사용됩니다: Skill이 호출 인수를 읽는 파일은 `[A-Za-z0-9._-]` 외부의 모든 문자를 `_`로 대체하므로 `rust:pdf`로 등록된 확장 Skill과 `rust_pdf`로 작성된 개인 또는 프로젝트 Skill은 모두 `qwen-skill-args-rust_pdf.txt`로 해석되고 하나의 인수 파일을 공유합니다. (접두사는 거의 자체적으로 충돌하지 않습니다 — `rust:rust_pdf`는 `rust_rust_pdf`가 됩니다 — 하지만 확장 이름에 `_`가 포함될 수 있으므로 `rust_pdf:x`와 `rust:pdf_x`는 동일한 파일 이름으로 접힙니다.) 비ASCII 문자도 같은 방식으로 접히므로 작성한 `café`와 작성한 `caf_`는 모두 `caf_`에 도달합니다 — 접두사 이전에 존재했던 제한으로, 접두사가 이를 더 쉽게 만듭니다. `:`가 `_`로 변환된 다른 이름인 Skill 이름을 피하세요.

사용 가능한 Skill을 보려면 Qwen Code에게 직접 물어보세요:

```text
What Skills are available?
```

> **주의 — 모델 vs. 사용자 뷰.** 모델에게 물어보면 모델이 현재 볼 수 있는 Skill만 표시됩니다. Skill이 `paths:`를 사용하면(위 "선택 사항: 파일 경로로 Skill 제한" 참조), 일치하는 파일이 접근될 때까지 해당 목록에 표시되지 않습니다. `/skills` 슬래시 명령어는 직접 호출할 수 있는 Skill을 표시합니다; `user-invocable: false`가 있는 Skill은 디스크에 표시된 상태로 유지되며 모델에게 여전히 보일 수 있습니다.

또는 슬래시 명령어로 사용자 호출 가능 목록을 탐색합니다(아직 활성화되지 않은 경로 제한 Skill 포함):

```text
/skills
```

또는 파일시스템을 검사합니다:

```bash
# 개인 Skill 나열
ls ~/.qwen/skills/ ~/.agents/skills/

# 프로젝트 Skill 나열 (프로젝트 디렉토리에 있는 경우)
ls .qwen/skills/ .agents/skills/

# 특정 Skill의 내용 보기
cat ~/.qwen/skills/my-skill/SKILL.md
```

## Skill 테스트

Skill을 생성한 후, 설명과 일치하는 질문을 하여 테스트합니다.

예시: 설명에 "PDF files"가 언급된 경우:

```text
Can you help me extract text from this PDF?
```

모델이 요청과 일치하면 자율적으로 Skill을 사용합니다 — 명시적으로 호출할 필요가 없습니다.

## Skill 디버그

Qwen Code가 Skill을 사용하지 않으면 다음 일반적인 문제를 확인하세요:

### 설명을 구체적으로 작성

너모 모호한 경우:

```yaml
description: Helps with documents
```

구체적인 경우:

```yaml
description: Extract text and tables from PDF files, fill forms, merge documents. Use when working with PDFs, forms, or document extraction.
```

### 파일 경로 확인

- 개인 Skill: `~/.qwen/skills/<skill-name>/SKILL.md` 또는 `~/.agents/skills/<skill-name>/SKILL.md`
- 프로젝트 Skill: `.qwen/skills/<skill-name>/SKILL.md` 또는 `.agents/skills/<skill-name>/SKILL.md`
- 커스텀 디렉토리: `skills.directories`의 각 항목에 대해 `<directory>/<skill-name>/SKILL.md`. 더 깊게 중첩된 Skill은 발견되지 않습니다.

```bash
# 개인
ls ~/.qwen/skills/my-skill/SKILL.md ~/.agents/skills/my-skill/SKILL.md

# 프로젝트
ls .qwen/skills/my-skill/SKILL.md .agents/skills/my-skill/SKILL.md

# skills.directories에 나열된 커스텀 디렉토리
ls ~/shared-skills/my-skill/SKILL.md
```

### YAML 구문 확인

잘못된 YAML은 Skill 메타데이터가 올바르게 로드되는 것을 방지합니다.

```bash
cat SKILL.md | head -n 15
```

확인 사항:

- 1행에 시작 `---`
- Markdown 콘텐츠 전에 종료 `---`
- 유효한 YAML 구문 (탭 없음, 올바른 들여쓰기)

### 오류 보기

디버그 모드로 Qwen Code를 실행하여 Skill 로드 오류를 확인합니다:

```bash
qwen --debug
```

## 팀과 Skill 공유

프로젝트 리포지토리를 통해 Skill을 공유할 수 있습니다:

1. `.qwen/skills/` 아래에 Skill 추가
2. 커밋 및 푸시
3. 팀원이 변경 사항을 pull

```bash
git add .qwen/skills/
git commit -m "Add team Skill for PDF processing"
git push
```

## Skill 업데이트

`SKILL.md`를 직접 편집합니다:

```bash
# 개인 Skill
code ~/.qwen/skills/my-skill/SKILL.md

# 프로젝트 Skill
code .qwen/skills/my-skill/SKILL.md
```

일반 세션 중에 Qwen Code는 개인 및 프로젝트 Skill 디렉토리를 감시합니다. Skill을 추가, 편집, 제거하면 짧은 지연 후 Skill 목록과 호출 상태가 자동으로 새로 고쳐집니다. 베어 모드는 이 감시자를 시작하지 않으므로 해당 모드에서 Skill 변경 사항을 로드하려면 Qwen Code를 재시작하세요.

## Skill 제거

Skill 디렉토리를 삭제합니다:

```bash
# 개인
rm -rf ~/.qwen/skills/my-skill

# 프로젝트
rm -rf .qwen/skills/my-skill
git commit -m "Remove unused Skill"
```

## 모범 사례

### Skill을 집중적으로 유지

하나의 Skill은 하나의 기능을 다루어야 합니다:

- 집중적: "PDF form filling", "Excel analysis", "Git commit messages"
- 너무 광범위: "Document processing" (더 작은 Skill로 분할)

### 명확한 설명 작성

구체적인 트리거를 포함하여 모델이 Skill 사용 시점을 발견하도록 돕습니다:

```yaml
description: Analyze Excel spreadsheets, create pivot tables, and generate charts. Use when working with Excel files, spreadsheets, or .xlsx data.
```

### 팀과 테스트

- Skill이 예상될 때 활성화되나요?
- 지시사항이 명확한가요?
- 누락된 예시나 엣지 케이스가 있나요?
