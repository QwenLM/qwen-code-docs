# REST API 통합 가이드

자신의 제품에 HTTP를 통해 Qwen Code를 통합하는 팀을 위해: `qwen serve`를
백엔드로 실행하고 자체 프론트엔드에서 제어합니다.

이 페이지가 진입점입니다. 엄선된
[데몬 REST API 레퍼런스](./daemon-rest-api-reference.md)는 안정된 통합 표면과 OpenAPI 3.1 컨트랙트 링크를 다룹니다. 전체 프로토콜은
[`qwen-serve-protocol.md`](./qwen-serve-protocol.md)이고, 내부는
[데몬 심층 분석](./daemon/00-index.md)이며, 실행 가능한 TypeScript 워크스루는
[`examples/daemon-client-quickstart.md`](./examples/daemon-client-quickstart.md)입니다.

## 어떤 경로가 있는지

데몬 위에 구축하는 일곱 가지 방식은 하나의 질문으로 나뉩니다 — **프론트엔드를
얼마나 소유하는가?**

| 경로                                   | 소유 범위                            | 상태                                                                                                                                                                                                                             |
| -------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 데몬 + 번들 Web Shell                  | 없음 — 제공되는 대로 사용            | 현재 제공 중 ([사용자 가이드](../users/qwen-serve.md))                                                                                                                                                                           |
| 데몬 `--no-web` + 자체 UI              | 프론트엔드 전체                      | 현재 제공 중 — **이 페이지**                                                                                                                                                                                                     |
| 데몬 + 브랜딩된 Web Shell              | 브랜딩, 코드 제외                    | 미구현 ([#11357](https://github.com/QwenLM/qwen-code/issues/11357))                                                                                                                                                              |
| 데몬 + 자체 호스팅 Web Shell 빌드      | 프론트엔드 빌드                      | 미구현 ([#11358](https://github.com/QwenLM/qwen-code/issues/11358))                                                                                                                                                              |
| SDK `DaemonClient`를 통한 데몬         | 클라이언트 코드, 원시 HTTP 미사용    | 현재 제공 중 ([TS](./sdk-typescript.md), [Java](./sdk-java.md)) — [Python SDK](./sdk-python.md)는 프로세스 전송 전용이며 데몬 클라이언트가 없어서, Python 통합은 원시 HTTP를 통해 경로 2를 구동함                                |
| MCP 브리지를 통한 데몬                 | 없음 — 다른 에이전트가 구동          | ` @qwen-code/sdk`의 `qwen-serve-mcp`로 제공 — [브리지 README](../../packages/sdk-typescript/src/daemon-mcp/serve-bridge/README.md) 참조; `QWEN_BRIDGE_ALLOW_GLOBAL_SCOPE`는 글로벌 스코프 쓰기 변경을 선택적으로 허용함          |

헤드리스 `qwen -p`와 에디터용 stdio를 통한 ACP는 별도의 통합
경로입니다. 채널과 확장 기능도 데몬을 통해 실행될 수 있습니다;
[채널 가이드](../users/features/channels/overview.md) 및
[확장 기능 레퍼런스](./qwen-serve-protocol.md#extension-management-v2-wire-contract)를
참조하세요.

## 설계 전에 알아야 할 두 가지

**데몬은 추론을 프로세스 내에서 실행하지 않습니다.** `qwen --acp` 자식 프로세스를
생성하고 그들 사이에서 HTTP를 중개합니다. 동일한 Node 바이너리에서 CLI 진입 스크립트를
실행하며, `QWEN_CLI_ENTRY` 또는 `process.argv[1]`을 사용합니다. 임베딩 Node 백엔드는
`QWEN_CLI_ENTRY`를 설치된 Qwen CLI 진입 스크립트로 지정해야 합니다; `PATH`에서 `qwen`을
찾지 않습니다. 진입점이 없으면 `MissingCliEntryError`로 나타납니다.

안정 상태에서는 **활성 워크스페이스 런타임당 하나의 자식**이 있으며, 세션당 하나가
아닙니다. 워크스페이스의 모든 세션은 해당 자식에 멀티플렉싱되어 프로세스, OAuth 상태,
파일 캐시, 계층 메모리 파스를 공유합니다. 따라서 장애 도메인은 워크스페이스입니다:
자식이 종료되면 그에 멀티플렉싱된 모든 세션이 함께 종료됩니다. 컨테이너를 데몬과
등록된 워크스페이스당 하나의 자식에 맞게 sizing하고, 채널 교체 중 런타임당 추가 자식
하나에 대한 여유를 두세요. 세션이 독립적으로 장애를 가져야 할 때는 별도의 데몬을
실행하세요 — `--max-sessions`은 동시성을 제한하지 폭발 반경을 제한하지 않습니다.

**인증은 단일 운영자입니다.** 런타임 베어러 토큰은 베어러로 보호되는 API 전체에
권한을 부여하며, 신뢰된 루프백 호출자는 데몬 사용자로 코드 실행을 포함한 전체
권한을 가집니다. 사용자별 주체 모델은 없습니다. 이것을 다중 사용자 제품 뒤에
배치하는 경우, 백엔드가 사용자 ID를 소유하며 데몬 토큰을 브라우저에 전달해서는
안 됩니다. 컨테이너화 배포는 동일한 리스너, 토큰, 브라우저 origin 규칙을 적용해야 합니다. 다중 테넌트 배포는 독립적인 보안 주체를 위한 별도 데몬과 함께 외부 오케스트레이터도 필요하며 — 사용자 가이드의
[노출 전에](../users/qwen-serve.md#before-you-expose-it) 및
[다중 세션 및 다중 워크스페이스 배포](../users/qwen-serve-sessions.md#multi-session--multi-workspace-deployment)를 참조하세요.

설정된 채널 웹후크 인그레스(`POST /channels/:channelName/webhooks/:source`)는
베어러 인증 전에 자체 `x-qwen-webhook-secret` 인증을 사용합니다; 채널 웹후크
소스가 설정되기 전까지는 비활성 상태입니다.

## 데몬 시작

터미널 1에서 토큰을 한 번 생성하세요. 셸 빌트인이 출력하므로 다른 모든 터미널에서 아래 숨겨진 프롬프트에 같은 값을 붙여넣을 수 있습니다:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
printf 'Copy this token to the other terminals: %s\n' "$QWEN_SERVER_TOKEN"
export DAEMON_URL=http://127.0.0.1:4170
```

터미널 1 — 이 명령은 차단되므로 실행 상태로 두세요:

```bash
qwen serve --no-web --require-auth \
  --hostname 0.0.0.0 --port 4170 \
  --workspace /srv/project
```

다른 모든 터미널에서, `read`가 토큰을 프롬프트할 때 터미널 1이 출력한 토큰을 붙여넣으세요. 이렇게 하면 토큰이 셸 기록과 자식 프로세스 인수에서 제외됩니다:

```bash
read -rsp 'QWEN_SERVER_TOKEN: ' QWEN_SERVER_TOKEN; printf '\n'
export QWEN_SERVER_TOKEN
export DAEMON_URL=http://127.0.0.1:4170
```

`DAEMON_URL`은 아래 모든 클라이언트 명령이 사용하는 루프백 기본 URL입니다 — 각 명령을 실행하는 터미널에서 같은 값으로 내보내세요 — 그리고 [OpenAPI 아티팩트](./daemon-rest-api-reference.md)의 `servers[0].url`과 일치합니다. 데몬은 여전히 `0.0.0.0`에 바인딩하여 원격 호스트가 도달할 수 있지만, `DAEMON_URL`을 해당 호스트로 평문으로 지정하지 마세요: 셸을 구동할 수 있는 베어러 토큰은 경로의 누구나 읽을 수 있습니다. 비루프백 호스트는 TLS를 통해 도달하세요(아래 참조).

`--no-web`는 아래 나열된 라우트를 유지하지만, Web Shell 에셋과 종속 서피스를
비활성화합니다: macOS에서는 `/live/*` 라우트와 `/live/host` 소켓, 그리고 모든
플랫폼에서 `GET /mcp-app-sandbox`. 토큰은 `--token` 대신 환경 변수로 전달하세요.
`--token`은 `/proc/<pid>/cmdline`을 통해 모든 로컬 사용자에게 노출됩니다.

아래 Bash 예제는 셸의 `printf` 빌트인을 사용하여 파일 디스크립터를 통해 Authorization 헤더를 전달하므로, 토큰이 curl의 인수에 노출되지 않습니다. Bash, curl, jq가 필요합니다. 교차 장치 접근의 경우, [HTTPS / TLS for mobile and cross-device access](../users/qwen-serve-security.md#https--tls)에 설명된 대로 TLS를 종료하세요; 데몬은 같은 포트에서 `https://`를 제공하므로, 아래 명령을 실행하기 전에 `DAEMON_URL`을 `https://` 스킴으로 다시 내보내세요.

## 통합에서 실제로 사용하는 라우트

데몬이 등록하는 것의 대부분은 Web Shell을 구동하기 위한 것입니다 — git 작업,
확장 기능 설치, 워크스페이스 신뢰, 음성, 예약 작업 — 그리고 해당 UI와 함께
변경됩니다. 아래 하위 집합은 한 자릿수만큼 더 작습니다.

다음은 REST 통합에 필요한 것입니다. 나머지는 내부용으로 취급하세요.

### 검색

| 라우트                                                           | 목적                                                                         |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`GET /health`](./qwen-serve-protocol.md#get-health)             | 활성 probe                                                                   |
| [`GET /capabilities`](./qwen-serve-protocol.md#get-capabilities) | 사전 검사 — 다른 모든 작업 전에 `workspaceCwd`와 `policy.permission`을 읽음  |

### 세션 수명주기

| 라우트                                                                                                                               | 목적                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [`POST /session`](./qwen-serve-protocol.md#post-session)                                                                             | 생성. 독립적인 대화를 위해 `sessionScope: "thread"`를 전송            |
| [`DELETE /session/:id`](./qwen-serve-protocol.md#delete-sessionid)                                                                   | 종료. 저장된 세션은 유지되며 다시 로드할 수 있음                      |
| [`POST /session/:id/load`](./qwen-serve-protocol.md#post-sessionidload) · [`/resume`](./qwen-serve-protocol.md#post-sessionidresume) | 저장된 세션 복원                                                      |
| [`POST /session/:id/heartbeat`](./qwen-serve-protocol.md#post-sessionidheartbeat)                                                    | 유휴 리퍼 연기                                                          |
| [`PATCH /session/:id/metadata`](./qwen-serve-protocol.md#patch-sessionidmetadata)                                                    | 세션 메타데이터                                                       |
| [`POST /session/:id/model`](./qwen-serve-protocol.md#post-sessionidmodel)                                                            | 바운드 서비스 내에서 모델 전환                                        |
| `GET /session/:id/status`                                                                                                            | 런타임 상태 — _전용 레퍼런스 섹션 아직 없음_                          |

### 프롬프트 및 스트리밍

| 라우트                                                                          | 목적                                                 |
| ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| [`POST /session/:id/prompt`](./qwen-serve-protocol.md#post-sessionidprompt)     | 제출. 완료가 아닌 **수락** 시 `202` 반환           |
| [`POST /session/:id/cancel`](./qwen-serve-protocol.md#post-sessionidcancel)     | 활성 프롬프트만 취소                                 |
| [`GET /session/:id/events`](./qwen-serve-protocol.md#get-sessionidevents-sse)   | SSE 스트림. 프롬프트 **전에** 구독                  |
| [`GET /session/:id/transcript`](./qwen-serve-protocol.md#get-sessionidtranscript) | 대화 기록                                            |
| [`GET /session/:id/context`](./qwen-serve-protocol.md#get-sessionidcontext)     | 컨텍스트 창 사용량                                   |
| `GET /session/:id/export` · `GET /session/:id/pending-prompts`                  | _전용 레퍼런스 섹션 아직 없음_                       |

### 권한

| 라우트                                                                             | 목적                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /session/:id/permission/:requestId`                                          | `permission_request`에 응답. 세션을 소유한 런타임으로 라우팅되므로 모든 워크스페이스 상태에서 정확함 — _전용 섹션 아직 없음_                                                                                                                                                          |
| [`POST /permission/:requestId`](./qwen-serve-protocol.md#post-permissionrequestid) | 프로세스 글로벌 양식, **기본** 워크스페이스의 브리지에만 연결됨: 다른 등록된 런타임이 소유한 세션의 경우 `404`를 반환하며, 기본 `first-responder` 정책에서 잃어버린 투표와 동일한 본문을 가짐 — 따라서 여기에서의 `404`가 요청이 이미 응답되었음을 의미하지는 않음                  |

### 읽기 전용 워크스페이스 컨텍스트

| 라우트                                                                                                         | 목적                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`GET /file`](./qwen-serve-protocol.md#get-file) · [`/file/bytes`](./qwen-serve-protocol.md#get-filebytes)     | 파일 또는 바이트 범위 읽기                                                                                                                             |
| `GET /stat` · `GET /list` · `GET /glob`                                                                        | 경로 메타데이터, 디렉토리 목록, glob — _전용 섹션 아직 없음_                                                                                           |
| `GET /workspace/tools`                                                                                         | 활성 ACP 자식이 보고하는 도구; 자식이 없으면 응답은 `acpChannelLive: false`, `tools: []`, `not_started` 에러를 가짐 — _전용 섹션 아직 없음_            |

> **레퍼런스 커버리지.** 위 25개 라우트 중 17개에 전용 섹션이 있습니다.
> 그렇지 않은 8개 중 일부는 언급만 되고 세 개는 완전히 없습니다:
> `GET /session/:id/pending-prompts`,
> `POST /session/:id/permission/:requestId`, `GET /workspace/tools`.
> 해당 격차 해소가
> [#11359](https://github.com/QwenLM/qwen-code/issues/11359)에서 추적되고
> 있습니다.

## 최소 흐름

**1. 사전 검사.** `workspaceCwd`(생성 시 `cwd`를 생략할 수 있도록)와
`policy.permission`(누가 권한 요청에 응답할 수 있는지 확인)을 읽습니다.

```bash
curl -sH @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") "$DAEMON_URL/capabilities"
```

**2. 세션 생성.** 호출자가 하나의 대화를 공유하도록 의도되지 않았다면
`sessionScope: "thread"`를 사용하세요 — 기본값 `"single"`은 동일한
워크스페이스의 두 번째 생성이 기존 세션을 _재사용_하게 하여, 관련 없는
호출자를 하나의 큐로 직렬화합니다.

```bash
SESSION_JSON="$(curl -sX POST "$DAEMON_URL/session" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") -H 'Content-Type: application/json' \
  -d '{"sessionScope":"thread"}')" || echo "create failed (curl exit $?)" >&2
printf '%s\n' "$SESSION_JSON"
SID="$(printf '%s' "$SESSION_JSON" | jq -er '.sessionId // empty')"
export SID
: "${SID:?no sessionId in the create response}"
# → {"sessionId":"…","workspaceCwd":"/srv/project","attached":false}
```

**3. 프롬프트 전에 구독.** `Last-Event-ID: 0`은 가장 오래된 보존된 이벤트부터
리플레이하며, 이는 생성과 구독 사이에 발생한 이벤트를 잡는 방법입니다 — 특히
`model_switch_failed`. **어태치**에서(기본 `sessionScope: "single"`이 기존 세션을
재사용하는 경우) 해당 이벤트는 잘못된 `modelServiceId`가 거부되었음을 알리는
유일한 신호입니다. 실패가 의도적으로 HTTP 에러로 전파되지 않기 때문입니다.
`modelServiceId`를 포함하는 **신규 생성**에서 — 단계 2의 본문에는 포함되지 않음 —
`200` 본문은 `modelApplied`도 포함하며, 전환이 거부된 경우 `false`입니다. 이것이
바운드 링의 이벤트보다 deterministic하게 대응할 수 있는 것입니다.
`modelServiceId` 없는 생성에는 `modelApplied` 키 자체가 없습니다.

```bash
# 터미널 2 — 필요한 것을 다시 내보내기; 셸 변수는 터미널 간 전달되지 않음
# export QWEN_SERVER_TOKEN='<단계 1의 토큰>'
# export DAEMON_URL=http://127.0.0.1:4170
SID='<단계 2의 sessionId>'
curl -N "$DAEMON_URL/session/$SID/events" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") \
  -H 'Accept: text/event-stream' -H 'Last-Event-ID: 0'
```

각 `data:` 줄은 한 줄에 전체 엔벨로프이며, 엔벨로프의 `type`은 `event:` 줄과
일치합니다.

리플레이는 `--event-ring-size`와 구독당 고정 8 MiB 바이트 예산으로 제한됩니다.
스트림이 `reason: "replay_budget_exceeded"`와 함께 `state_resync_required`를
내보내면, 리플레이를 완료로 취급하지 말고 `POST /session/:id/load`를 통해
복구하세요.

**4. 프롬프트.** `202`는 수락을 의미하며 완료가 아닙니다. 스트림에서
`turn_complete` / `turn_error`를 `promptId`로 상관관계 짓습니다.
`turn_complete`에서 `stopReason`를 읽습니다; `turn_error`에서 `message`와
선택적 `code` / `errorKind`를 읽습니다 —
[`POST /session/:id/prompt`](./qwen-serve-protocol.md#post-sessionidprompt) 참조.

```bash
curl -sX POST "$DAEMON_URL/session/$SID/prompt" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") -H 'Content-Type: application/json' \
  -d '{"prompt":[{"type":"text","text":"What does src/main.ts do?"}]}'
# → 202 {"promptId":"…","lastEventId":42}
```

**5. 권한 요청에 응답.** 에이전트가 도구를 실행하려고 하고 **승인 모드가
확인을 요구하는** 경우, `permission_request`를 내보내고 턴은 누군가 응답하거나
취소할 때까지 차단됩니다 — **기본적으로 타임아웃은 없습니다**
(`--permission-response-timeout-ms`의 기본값은 `0` = 무기한 대기), 따라서
응답 없는 요청은 세션의 프롬프트 큐에서 슬롯을 계속 점유하며 취소하거나
세션을 종료할 때까지 유지됩니다. 흐름에 데드라인이 필요하면 직접 설정하세요.

모드는 자식의 자체 Qwen 설정 `tools.approvalMode`이며, 데몬 호스트와
`--workspace` 디렉토리의 설정에서 결정됩니다; 데몬은 spawn 시 아무것도
고정하지 않습니다. 기본값은 `auto`이며, 한 클래스의 도구 호출을 묻지 않고
승인합니다 — 이들은 `permission_request`를 전혀 내보내지 않습니다 — 그리고
나머지에 대해서는 여전히 묻습니다. 신뢰할 수 없는 워크스페이스 폴더는
`default`(ask)로 강제되며, 이것이 하나의 배포에서 이러한 이벤트를 보고 다른
배포에서는 아무것도 보지 않는 이유입니다. `GET /capabilities`는 승인 모드가
아닌 투표 중재 정책을 보고하므로, 사전 검사로는 어떤 상태에 있는지 알 수
없습니다. 통합이 승인 게이팅에 의존한다면, `tools.approvalMode`를 명시적으로
고정하고 사전에 어떻게 응답할지 결정하세요: 자동 승인이 아무도 선택하지
않았더라도 이미 적용 중일 수 있습니다.

세션 스코프 라우트에서 응답하세요: 세션을 소유한 런타임으로 라우팅되므로,
워크스페이스 구성에 관계없이 작동합니다.

```bash
export REQUEST_ID='<data.requestId>'
curl -sX POST "$DAEMON_URL/session/$SID/permission/$REQUEST_ID" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") -H 'Content-Type: application/json' \
  -d '{"outcome":{"outcome":"selected","optionId":"proceed_once"}}'
```

**6. 종료.** `DELETE /session/$SID` → `204`. 디스크의 세션은 유지됩니다.

## 운영

| 관심사           | 위치                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 동시성 상한      | `--max-sessions`, `--max-total-sessions`; 상한 초과 생성은 `Retry-After`와 함께 `503` 반환                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 속도 제한        | `--rate-limit` 및 클래스별 `--rate-limit-*` 플래그                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 유휴 정리        | `--session-idle-timeout-ms`; `POST /session/:id/heartbeat`로 활성 유지                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 메모리           | `--child-heap-mode`의 기본값은 `observe`이며, 옵트인인 `admit`과 `enforce`는 모델링된 개수 상한에서 새 ACP 자식을 HTTP 503과 `code: "acp_child_capacity_exhausted"`로 거부함. 거부 전에, 완전 관리 데몬은 데몬이 소유한 다른 신뢰된 활성 비내부 워크스페이스 런타임 중 라이브 세션이나 대기 작업이 없는 가장 최근에 사용된 빈 ACP 하나를 회수하고 한 번 admission을 재시도할 수 있음. 다른 워크스페이스가 조건을 만족하지 않으면(단일 워크스페이스 경우 포함), 거부는 변경되지 않음. 로드된 세션은 보호되며, 워크스페이스 등록과 저장된 히스토리는 회수 후에도 유지됨. `--memory-budget-mb`는 `POST /session/:id/load`의 적응형 라이브 저널 성장 풀을 제어하며 SSE 리플레이와는 무관; `--max-journal-bytes` 또는 `--max-journal-events` 중 하나를 고정하면 성장이 비활성화됨. 실험적 옵트인 `enforce`는 모델링된 예산에서 각 관리 자식의 고정 old-space 상한도 설정하며, 다른 모드는 레거시 호스트 파생 인수를 유지함. `limits.memory.enforced`는 이 배선을 보고하며 RSS 보장이 아님. 활성화 전에 워크로드를 보정하고, 롤백하려면 `admit`으로 재시작. 예산 계산은 [설정](./daemon/17-configuration.md) 참조. SSE 리플레이는 `--event-ring-size`와 구독당 고정 8 MiB 예산으로 별도로 제한되며, 누락된 테일은 `reason: "replay_budget_exceeded"`와 함께 `state_resync_required`를 발생시킴 |
| 프롬프트 데드라인 | `--prompt-deadline-ms`; 만료 시 `turn_error` 내보냄                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 에러             | [에러 분류](./daemon/18-error-taxonomy.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 관측성           | [관측성](./daemon/19-observability.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 전체 플래그 목록 | [설정](./daemon/17-configuration.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## ACP 용량이 소진된 경우 워크스페이스 선택

App의 첫 제출 세션 생성, 기존 세션 로드/재개(임베디드 페인 포함), 또는 명시적 Skills 런타임 준비가 `acp_child_capacity_exhausted`를 안전하게 반환할 때, 데몬이 `workspace_runtime_stop`를 광고하면 Web Shell은 워크스페이스 선택기를 제공합니다. 취소는 시작 드래프트와 기존 작업을 보존합니다. 워크스페이스를 선택하고 확인하면 등록, 파일, 저장된 히스토리는 유지되면서도 미리보기된 모든 세션과 해당 도구가 중단됩니다. 독립 서비스나 활성화된 예약 작업이 있는 워크스페이스는 이유와 함께 비활성화됩니다. 임베딩 호스트에 의한 새 세션 생성은 여전히 호스트의 책임이며, 빈 ChatPane은 sendPrompt를 통해 세션을 지연 생성하지 않습니다. 추가 환경 변수는 필요하지 않으며, 자동 회수는 여전히 빈 런타임만 선택합니다.

API 클라이언트는 `GET /workspaces/runtime-stop-options`를 읽고 사용자 확인을 받은 후 정확한 채널/에포크/토큰/세션 세트를 `POST /workspaces/:workspace/runtime/stop`에 제출할 수 있습니다. 알려지지 않은 결과나 부분적인 결과는 그대로 처리합니다: 선택한 영수증을 새로고침하고, 응답이 유실되었다고 아무것도 중지되지 않았다고 가정하지 않으며, 원본 프롬프트를 무작정 재시도하지 않습니다. `stopped`와 `released`가 모두 true이고 해당 데몬, 워크스페이스, 드래프트가 현재 상태인 경우에만 원래 작업을 한 번 계속합니다. 세션 종료 진행 중에 예산이 만료된 stop는 실패한 영수증을 반환하지만 정리는 계속됩니다; 확인되지 않은 해제는 워크스페이스를 격리 상태로 유지하고 용량을 계속 계산하므로, 다른 stop POST 없이 이후 정리를 관찰하려면 해당 영수증을 새로고침합니다. `stopped`/`released`를 보고하는 새로고침된 영수증에도 이전 해제 경고가 `error`에 남아 있을 수 있습니다 — `released: true`를 해제 신호로 취급합니다. 세션 종료 사이에 예산이 소진된 stop는 정리가 이미 종료된 409 `workspace_runtime_stop_incomplete`를 반환합니다 — 워크스페이스는 더 이상 격리되지 않으며 해당 영수증은 변경되지 않고, 남은 세션을 중지하려면 새 미리보기와 확인이 필요합니다. 요청 필드, 에러 코드, 영수증 의미는 [runtime-stop 프로토콜](./qwen-serve-protocol.md)을 참조하세요.