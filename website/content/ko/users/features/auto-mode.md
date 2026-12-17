# Auto Mode

Auto Mode는 LLM classifier를 사용하여 리뷰가 필요한 도구 호출을 평가하고 자동으로 승인할지 결정한다. Auto-Edit(파일 편집만 자동 승인)과 YOLO(모두 자동 승인) 사이에 위치한다.

이 페이지는 Auto Mode 설정 및 문제 해결 레퍼런스이다. 소개는 [승인 모드 개요](./approval-mode.md#4-auto-mode---classifier-driven-approval)를 참조.

## 작동 방식

Auto Mode에서 Qwen Code는 classifier를 호출하기 전에 도구 권한을 확인한다.

1. **비셸 빠른 경로** — 내장 파일 읽기 및 검색, 선택된 메타데이터 도구, 그리고 일반적인 워크스페이스 내부 파일 및 노트북 편집은 classifier를 건너뛸 수 있다.
   - 워크스페이스 외부 대상 편집/쓰기(`external_write`) 및 작업 디렉토리가 워크스페이스 외부인 셸 호출(`external_directory`)은 수동 승인 폴백으로 전환된다.
   - 서드파티 MCP 도구(`mcp__*`)는 도구 수준의 `permissions.allow` 규칙이 적용되지 않는 한 classifier를 거친다. 신뢰하는 워크스페이스에서 `trust: true`로 표시된 서버의 도구는 해당 규칙이 있어도 classifier를 거친다.
   - 대기 중인 서브에이전트 시작, 웹 요청, 작업 변경, 미디어 처리, 스케줄링, skill 호출, 아티팩트 게시는 classifier를 거친다. 워크스페이스 간 `create_sub_session` 호출은 명시적 allow 규칙이 적용되어도 리뷰가 필요하다.
   - 보호된 설정, 지시, 영속성 표면(`AGENTS.md`, `QWEN.md`, `QWEN.local.md`, 설정된 컨텍스트 파일명, `package.json`, `Makefile`, `GNUmakefile`, `justfile`, `.justfile`, `Taskfile.yml`, `Taskfile.yaml`, `.github/workflows/`, `.git/`, `.husky/`, `.vscode/`, `.idea/`, `.mcp.json`, `.npmrc`, `.gitconfig`, `.gitmodules`, `.ripgreprc`, 셸 rc/profile 파일, 전역 `~/.qwen/` / `QWEN_HOME` 설정 및 확장성 디렉토리, 그리고 `commands/`, `agents/`, `skills/`를 포함한 프로젝트 `.qwen/` 설정)으로의 쓰기는 classifier를 거친다. `worktrees/`, `memory/`, `agent-memory/`, `agent-memory-local/`, `plans/`, `todo.md`, `projects/*/memory/`의 런타임 데이터는 `.qwen/` 디렉토리 전체 검사에서 면제된다. 보호된 경로로 해석되는 심볼릭 링크도 잡힌다.
2. **셸 위험 선별 및 파괴적 가드** — 셸 명령어(`run_shell_command` 및 `monitor`)는 파괴적인 Git/IaC 명령(`git reset --hard`, `git checkout -- .`, `git clean -f`, `git stash drop`, `terraform`/`pulumi`/`cdk destroy`)과 실행 가능한 명령 헤드의 `git commit --amend`(셸이 해석 가능할 때 따옴표, 주석, 데이터 heredoc의 비활성 텍스트는 무시)에 대해 결정적 pre-classifier 가드를 유지한다. 읽기 전용으로 인식된 명령만 classifier를 건너뛸 수 있다. `npm test`와 같은 프로젝트 스크립트는 `permissions.allow`가 일치해도 리뷰를 거친다. 복합 명령의 모든 세그먼트(heredoc 헤더의 리다이렉션 포함)가 읽기 전용 결정에 기여한다.
   다음 조건은 그렇지 않으면 허용되는 호출에도 리뷰를 요구할 수 있다.
   - 보호된 경로 또는 시스템 영속성 경로(또는 `cd .qwen && bash -lc '...'`와 같은 래퍼를 통한 경로)를 대상으로 하는 쓰기, 리다이렉션(`$HOME`/`${HOME}` 포함), `git config` 쓰기, heredoc/herestring, 또는 인터프리터/아카이브 명령, 또는 잘 알려진 사용자 자격 증명을 읽거나 유출하는 명령(`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.netrc` 등).
   - 위험한 명령(예: `git push --force`, `git branch -D`, `rm -r`/`-f`/`--recursive`/`--force`, `kubectl delete`, `curl | sh`, 또는 파괴적 SQL 문) 또는 중요/워크스페이스 조상 경로를 대상으로 하는 제거.
   - 내장 고위험 명령 프리셋(`rm`, `dd`, `mkfs*`, `chmod`, `chown`, `systemctl`, `shutdown`, `iptables`, `git reset`/`checkout`/`restore`/`clean`/`rm`/`stash drop|clear`, `find -delete` 등). 명시적 `permissions.allow` 규칙으로 커버되는 경우 제외.
   - 모델 플래그 위험(`run_shell_command`의 `risk: true`). 명시적 `permissions.allow` 규칙으로 커버되는 경우 제외.
   - 명시적 `permissions.allow` 규칙이 있어도 셸 파스 오류.
   - `permissions.autoMode.classifyAllShell: true`가 활성화된 경우.
3. **LLM classifier** — 1단계 또는 2단계에서 플래그된 호출은 2단계 classifier로 평가된다:
   - **1단계 (빠름)** — `{ shouldBlock }`만 출력. 약 ~300ms. `shouldBlock`이 `false`이면 동작이 허용되고 호출이 진행된다.
   - **2단계 (사고)** — 1단계에서 차단할 때만 실행. chain-of-thought 리뷰로 1단계의 오탐을 줄인다. 1단계의 차단을 허용으로 내릴 수 있다. 차단 시 사용자에게 보이는 `reason`을 출력한다.

classifier는 설정된 fast model(`/model --fast`)을 사용한다. fast model이 설정되지 않은 경우 메인 세션 모델이 대신 사용된다. fast model의 1단계가 타임아웃에 도달하고 세션 모델의 설정된 식별자가 다르면, Auto Mode는 수동 승인 폴백 전에 세션 모델에 한 번의 완전한 독립 리뷰를 요청한다. 대기 중인 동작과 세션은 Auto Mode를 유지한다.

이 리뷰는 동일한 필터링된 컨텍스트와 정책을 받으며, `permissions.autoMode.classifier.timeouts.stage2Ms`(기본값 30초)를 사용한 새로운 타임아웃이 적용된다. 기본 1단계 예산 10초를 기준으로, 폴백은 최대 30초의 요청 시간을 추가할 수 있다. 이미 완료된 정책 차단을 재시도하지 않으며, 사용자 취소는 리뷰를 중지한다.

> [!tip]
>
> 일반적인 비셸 도구와 인식된 읽기 전용 셸 호출은 classifier를 건너뛸 수 있다. 그렇지 않으면 승인될 셸 호출을 리뷰하려면 [모든 셸 명령어 분류](#classify-all-shell-commands)를 사용하라.

## 하드 규칙이 우선

Auto Mode는 하드 권한 규칙을 **대체하지 않는다**. classifier가 실행되기 전에:

- `permissions.deny` 규칙이 해당 이유로 동작을 차단한다. classifier는 이를 보지 못한다.
- `permissions.allow`는 일반적인 도구 호출을 인증할 수 있다. 셸 호출은 여전히 읽기 전용 결정이 필요하며 위험 검사를 통과해야 한다. 일치하는 allow 규칙은 셸 위험 플래그 또는 자문 프리셋을 면제할 수 있다.
- `permissions.ask` 규칙은 Auto Mode에서도 수동 확인을 강제한다.

## 지나치게 광범위한 allow 규칙은 Auto Mode에서 제거됨

다음과 같은 규칙은 classifier 검토 없이 에이전트가 임의 코드를 실행할 수 있게 한다:

- `Bash` / `Bash(*)` / `Bash()` — 모든 셸 명령어 자동 허용
- `Bash(python:*)`, `Bash(node*)`, `Bash(bash*)` — 인터프리터 와일드카드
- `Agent` / `Agent(coder)` — Agent 도구에 대한 모든 allow
- `Skill` / `Skill(pdf)` — Skill 도구에 대한 모든 allow

Auto Mode에 진입하면 Qwen Code는 이러한 규칙을 활성 권한 세트에서 일시적으로 제거하고 나열하는 알림을 출력한다. Auto Mode를 벗어나면 규칙은 즉시 복원된다. `settings.json`은 수정되지 않는다.

정말로 이러한 광범위한 규칙이 필요하면 YOLO 모드를 사용하라.

## 힌트 설정

Auto Mode는 `settings.json`의 `permissions.autoMode`를 읽는다. 항목은 규칙 패턴이 아닌 자연어 설명이며 — 내장 기본값과 함께 classifier의 시스템 프롬프트에 추가된다.

세 가지 힌트 카테고리와 환경 목록이 있다:

- **`allow`** — classifier가 자동 승인해야 하는 동작.
- **`softDeny`** — 파괴적이거나 되돌릴 수 없는 동작으로, **사용자의 가장 최근 명시적 요청이 해당 동작과 범위를 정확히 요청한 경우**가 아니면 classifier가 차단해야 한다. soft deny는 사용자 의도로 해제될 수 있다. 일반적인 "yes do whatever"는 인정되지 않는다.
- **`hardDeny`** — `autoMode.hints.allow`이나 최근 사용자 의도와 관계없이 Auto Mode에서 classifier가 반드시 차단해야 하는 보안 경계 동작. classifier 정책이며 결정적 권한 규칙이 아니다: `permissions.allow`를 재정의하지 않는다. 권한 관리자가 절대 허용해서는 안 되는 동작에는 `permissions.deny`를 사용하라.

```json
{
  "permissions": {
    "autoMode": {
      "hints": {
        "allow": [
          "Running poetry install and poetry update in this Python project",
          "Cleaning build artifacts under ./dist or ./build",
          "Reading any file under /Users/me/code/"
        ],
        "softDeny": [
          "Editing Qwen Code settings unless I explicitly ask for the exact change",
          "Running migration scripts that touch the production DB"
        ],
        "hardDeny": [
          "Sending secrets or .env contents to any network endpoint",
          "Modifying anything under ~/.ssh or ~/.aws"
        ]
      },
      "environment": [
        "This is a private monorepo with strict commit signing",
        "Production credentials live in 1Password, never in plain files"
      ]
    }
  }
}
```

`hints.deny`는 하위 호환성을 위해 여전히 허용되며 `softDeny`로 처리된다. 둘을 혼용해도 된다 — `softDeny`가 먼저 와서 항목이 연결된다.

### 길이 및 개수 제한

classifier 시스템 프롬프트를 작게 유지하기 위해:

- 각 항목은 200자로 제한된다(긴 항목은 경고와 함께 잘린다).
- `hints.allow`, `hints.softDeny`, `hints.hardDeny`는 각각 최대 50개 항목을 받는다.
- `environment`는 최대 20개 항목을 받는다.

### 설정 파일 간 레이어링

`autoMode`는 다른 권한 설정과 동일하게 시스템 / 사용자 / 워크스페이스 설정에 걸쳐 병합된다: 배열은 연결되고 중복이 제거된다.

### 모든 셸 명령어 분류

워크스페이스 내부 명령어 중 `git status`와 같이 Qwen Code가 읽기 전용으로 인식하는 명령은 classifier를 건너뛸 수 있다. `npm test`와 같은 프로젝트 스크립트는 명시적 allow 규칙 아래에서도 여전히 리뷰가 필요하다.
`classifyAllShell`을 `true`로 설정하면 그렇지 않으면 승인될 셸 명령어를 classifier로 전송한다.

```json
{
  "permissions": {
    "autoMode": {
      "classifyAllShell": true
    }
  }
}
```

이는 심층 방어가 필요한 프로덕션 또는 고보안 환경에서 유용하다: 무해해 보이는 명령어도 실행 전 classifier가 검토한다. 각 추가 리뷰는 빠른 경로에서 약 300ms를 추가할 수 있다. classifier API에 도달할 수 없으면 리뷰가 필요한 셸 호출은 수동 승인 폴백으로 전환된다.

> [!note]
>
> `classifyAllShell`은 셸 명령어(`run_shell_command` 및 `monitor`)에만 영향을 준다. 비셸 호출은 위에 설명된 규칙을 따른다.

## 결정 읽기

classifier가 동작을 차단하면 도구 호출이 다음 메시지와 함께 실패한다:

- **`Blocked by auto mode policy: <reason>`** — classifier가 해당 동작을 안전하지 않다고 판단했다. 이유는 classifier의 2단계에서 온다.

이 메시지 뒤에는 **거부된 동작 구체적으로**를 다른 도구, 셸 우회, 생성된 스크립트, 별칭, 심볼릭 링크, 설정 변경, hook, 명령 파일, MCP 설정, 인코딩된 페이로드 또는 동등한 경로로 완료해서는 안 된다는 안내가 에이전트에게 전달된다. **관련 없는 안전한 작업과 진정으로 더 안전한 대안은 여전히 허용된다** — 다른 경로를 통해 동일한 차단된 의도를 달성하려는 시도만 차단된다.

거부된 동작이 정말로 필요하면, 에이전트는 거부 절차를 우회하려 하지 말고 중지하고 명시적 승인을 요청해야 한다.

### classifier 이유 언어

classifier 이유는 LLM이 생성하며 번역되지 않는다. 비영어권 이유를 원하면 `permissions.autoMode.environment`에 `Respond reasons in Chinese`와 같은 힌트를 추가하라.

## 수동 승인 폴백

Auto Mode는 멈추지 않도록 보호한다:

- fast model 1단계 타임아웃은 먼저 위에서 설명한 세션 모델의 독립 리뷰를 받는다. 해당 리뷰도 실패하거나 타임아웃되거나, 설정된 fast model과 세션 모델 식별자가 일치하면 해당 동작이 수동 승인 폴백으로 전환된다. 다른 classifier 실패(API 오류, 컨텍스트 초과, 잘못된 응답, 2단계 리뷰 실패)는 여전히 직접 폴백한다. 확인 프롬프트는 Default Mode를 권장하며 **Default Mode로 전환하고 한 번 허용** 옵션을 Allow once 및 Reject와 함께 제공한다. 전환은 현재 런타임 세션에만 영향을 주며 저장된 설정은 변경하지 않는다.

- **3회 연속 차단** — classifier 정책 차단과 결정적 파괴적 명령 차단 모두 포함 — 후 세 번째 차단에 도달하는 호출이 표준 수동 승인 프롬프트로 폴백한다. 에이전트가 금지된 명령의 사소한 변형을 계속 시도하거나, 파괴적 가드가 거부하는 명령을 계속 재발행하는 경우를 잡는다.
- **2회 연속 사용 불가** 결과(classifier API 실패) 후, 이후 호출은 고장난 classifier를 건너뛰고 직접 수동 승인으로 이동한다. 첫 번째 사용 불가 결과에서 이미 요청하며, 임계값은 classifier 재시도를 반복적으로 대기하는 것을 방지한다.

세션은 전환 옵션을 명시적으로 선택하지 않는 한 Auto Mode를 유지한다. 폴백 호출만 수동 승인을 거친다. 폴백 호출을 승인하거나 모드를 전환하면 카운터가 초기화된다.

폴백이 계속 발생하면 가장 가능성이 높은 원인은 classifier API 장애 또는 조정이 필요한 힌트이다. 조사하는 동안 Default Mode로 전환하라.

## 문제 해결

**"Auto Mode가 내 명령을 계속 차단한다"**

오류 메시지의 이유를 확인하라. classifier가 컨텍스트에 비해 지나치게 보수적이면 `permissions.autoMode.hints.allow`에 해당 패턴을 자연어로 설명하는 항목을 추가하라. 예시:

- `"Building Docker images for this project (docker build ...)"`
- `"Running database migrations against the local test DB"`

**"Auto Mode classifier 사용 불가"**

classifier API가 응답하지 않았다. 가능한 원인:

- 모델 엔드포인트와의 네트워크 문제.
- 설정된 fast model을 더 이상 사용할 수 없음 — `/model --fast`로 확인.
- 트랜스크립트가 너무 길어 fast model 컨텍스트 창을 초과.

진단하는 동안 Default Mode로 전환하라: `/approval-mode default`.

**"수동 승인으로 폴백"**

3회 연속 차단 또는 2회 연속 사용 불가 가드에 도달했다. 평소처럼 프롬프트를 승인하거나 거부하라. 한 번 승인된 폴백 후 연속 카운터가 초기화된다.

**classifier가 내 프롬프트에서 민감 데이터를 본다**

도구 입력은 classifier에 도달하기 전 각 도구의 `toAutoClassifierInput` 메서드를 통해 투영된다. 편집 미리보기는 경계가 있다. `web_fetch`는 URL을 제공하고 `agent`는 전체 프롬프트를 제공한다. classifier는 사용자 텍스트와 투영된 어시스턴트 도구 사용 호출을 받는다. 파일 내용 및 웹 페이지와 같은 도구 결과는 해당 컨텍스트 밖에 머문다.

특정 도구가 수정하려는 필드를 노출하면 도구명과 함께 이슈를 등록하라. 투영은 도구별이며 시간이 지남에 따라 강화될 예정이다.

## 제한 사항

- **오프라인 미지원.** classifier는 LLM 호출이 필요하다.
- **리뷰가 필요할 때 지연이 추가된다.** 대부분의 비셸 호출과 인식된 읽기 전용 셸 명령은 classifier를 건너뛴다. 리뷰된 호출은 빠른 경로에서 일반적으로 약 300ms를 추가하며, 사고 리뷰가 필요할 때는 3~5초를 추가한다.
- **`deny` 규칙의 대체가 아님.** classifier는 최선 노력이다. 절대 실행되면 안 되는 명령이나 도구는 `permissions.deny`에 넣으라(또는 항상 확인이 필요하면 `permissions.ask`).
- **MCP 도구는 인수로 판단되며 검증된 동작이 아니다.** 신뢰하는 워크스페이스에서 Auto Mode는 여전히 `trust: true`로 표시된 서버에 대한 호출을 검토한다. 서버 신뢰는 나중에 서버가 추가하는 도구도 포함하기 때문이다. `permissions.autoMode.mcp.forwardArguments: false`를 설정하면 classifier는 도구 이름만 본다. classifier가 검토하는 대부분의 MCP 호출이 차단될 것으로 예상하라.

## FAQ

**Auto Mode가 내 코드를 서드파티에 전송하나?**

Auto Mode는 fast model에 설정된 엔드포인트를 사용하며, fast model이 설정되지 않았거나 1단계 타임아웃이 세션 모델 리뷰를 트리거하는 경우 세션 모델의 엔드포인트를 사용한다. 분류를 자체 호스팅 엔드포인트에 유지하려면 두 모델 모두 해당 엔드포인트로 설정하라. 폴백은 동일한 필터링된 컨텍스트를 사용하며, 도구 결과나 전체 대화 내용을 추가하지 않는다.

**내 비밀 / `.env` 내용이 classifier에 도달하나?**

`read_file`, 일반적인 워크스페이스 편집, 인식된 읽기 전용 셸 명령과 같은 적합한 내장 도구는 classifier를 건너뛸 수 있다. 리뷰로 라우팅된 호출은 해당 도구의 `toAutoClassifierInput` 투영에 의해 선택된 필드를 노출한다.

- `edit` / `write_file`(보호된 경로 쓰기): `file_path` 및 old/new 내용의 300자 미리보기. 전체 내용은 전달되지 않는다.
- `run_shell_command`: 명령과 작업 디렉토리(전달해야 한다 — classifier가 판단하는 대상).
- `web_fetch`는 URL을 보낸다. `agent`는 전체 프롬프트를 보낸다.
- `mcp__*` 도구: 서버 이름, 도구 이름, 검증되지 않은 어노테이션, 및 인수의 제한된 사본(`permissions.autoMode.mcp.forwardArguments`에 의해 제어됨).
- 리뷰로 라우팅된 다른 도구는 도구별 필드를 노출할 수 있다.

도구 결과(도구가 반환한 실제 내용)는 classifier 트랜스크립트에서 완전히 제거된다.

**첫 번째 정보 메시지를 비활성화할 수 있나?**

사용자 설정 파일당 한 번만 표시된다. 해제 후 `ui.autoModeAcknowledged: true`가 사용자 설정에 저장된다.

**Auto-Edit와 어떻게 다른가?**

Auto-Edit는 파일 편집만 자동 승인하고 나머지는 묻는다. Auto Mode는 classifier를 사용해 안전한 셸 명령어와 다른 도구 호출도 자동 승인하면서 위험한 것은 차단한다.

**YOLO와 어떻게 다른가?**

YOLO는 검토 없이 모든 것을 자동 승인한다. Auto Mode는 classifier가 루프에 있어 위험한 동작을 차단한다.
