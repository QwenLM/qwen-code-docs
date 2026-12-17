# 세션 및 워크스페이스


[데몬](./qwen-serve.md)이 여러 세션과 워크스페이스를 호스팅하는 방식, 클라이언트가 영구 세션을 로드하고 재개하는 방법, 크래시나 재시작 시 무엇이 유지되는지, 그리고 원격 데몬에서 모델 제공자에 로그인하는 방법을 설명한다.

## 서브세션 깊이

기본적으로 최상위 세션만 `create_sub_session`을 호출할 수 있다. 자식이 동일한 프로젝트 워크스페이스에서 손자 세션을 생성할 수 있게 하려면 `~/.qwen/settings.json`에 `"serve": { "maxSubSessionDepth": 2 }`를 설정하고 `qwen serve`를 재시작한다. 루트는 레벨 0이다. 값은 1에서 100 사이의 정수여야 한다. 프로젝트 설정은 이 제한을 변경할 수 없다. 데몬이 로컬에서 부모 체인을 검증할 수 없으면 추가 위임을 거부한다. 기존 동시성 제한이 여전히 적용된다. 라이브 및 독립 실행형 대화는 한 레벨로 제한된다.

## 다중 세션 및 다중 워크스페이스 배포

하나의 `qwen serve` 프로세스에서 여러 개의 겹치지 않는 워크스페이스를 등록하려면 `--workspace`를 여러 번 전달한다. 첫 번째 경로가 기본이다. 각 등록된 워크스페이스는 격리된 런타임 경계를 가지며, 데몬 전체 리스너, 인증 정책 및 총 세션 제한은 공유된다. 프로덕션은 호환성을 위해 기본 ACP 자식을 예열하고 실패 시 첫 사용 시 재시도한다. 신뢰하는 보조 워크스페이스는 필요에 따라 자체 자식을 시작하고, 신뢰하지 않는 보조 워크스페이스는 ACP를 시작하지 않는다. 요청은 정규화된 `cwd`로 등록된 워크스페이스를 선택할 수 있으며, `cwd`를 생략한 요청은 기본 워크스페이스를 사용한다. 사용자 또는 보안 주체당 하나의 데몬을 사용한다. 워크스페이스 신뢰는 ACL이 아닌 실행 게이트이다.

신뢰하지 않는 보조 워크스페이스는 Web Shell에서 `untrusted` 및 `read-only`로 표시된다. 영구 세션 카탈로그를 검사하기 위해 확장할 수 있지만, Web Shell에서 선택하거나 열기, 재개, 세션 생성, 전체 내보내기는 아직 불가능하다. REST API는 기존 제한된 파일시스템 읽기 정책을 따르며, 영구 세션 그룹 카탈로그와 `workspace_persisted_transcript`가 광고될 때 활성 영구 트랜스크립트를 워크스페이스 한정 페이저를 통해 노출한다. 포워드 및 커서 읽기는 ACP 자식을 시작하지 않으며, 라이브 세션의 역방향 첫 페이지는 이미 라이브인 레코더를 배출하여 영구 테일을 플러시할 뿐이다. 전체 워크스페이스 한정 내보내기는 신뢰하는 워크스페이스와 별도의 `workspace_session_export` 기능이 필요하다. 실행, 변경 또는 내보내기 기능을 사용하기 전에 워크스페이스를 신뢰하고 데몬을 재시작해야 한다. 신뢰하지 않는 기본 워크스페이스는 Web Shell에서 계속 비활성화된다.

세션은 다른 등록된 워크스페이스에 작업을 전달할 수 있다. `create_sub_session`에 대상의 절대 경로 또는 워크스페이스 ID를 전달한다. 호출자의 현재 워크스페이스를 지정하는 것은 선택기를 생략하는 것과 동일한 권한 흐름을 따른다. 명시적으로 이름이 지정된 워크스페이스는 계획 모드에서 차단된다. 다른 워크스페이스의 경우 `default` 및 `auto-edit`는 일회성 사용자 승인이 필요하며, 확인 대화상자에는 확인된 워크스페이스 경로와 전체 프롬프트가 표시된다. `auto`는 레거시 허용 규칙이 일치해도 분류기를 사용하며, `yolo`는 기존 면제 검사를 조건으로 호출을 자동 승인한다. 명시적 요청 규칙과 권한 hook은 여전히 확인을 요구할 수 있다. 자동 확인은 라이브 모드를 기록한다. AUTO 결정은 승인 흐름 중에 `yolo`로 업그레이드될 수 있으며 이 경우 `requiresYolo`와 함께 전달된다. 그렇지 않으면 기록된 AUTO 결정은 `auto`를 요구한다. 기록된 모드는 디스패치 시점에도 여전히 유효해야 한다. 이를 잃거나 `default` 또는 `auto-edit`로 전환하면 새 모드에서 새로운 결정이 필요하다. 시작 전에 대상 런타임이 변경되면 다시 승인을 요청한다. 워크스페이스가 생략될 때 기존 영구 부여가 적용된다. 거부 규칙은 제공된 선택기, 등록된 경로 및 워크스페이스 ID에 적용된다. 자식은 대상 워크스페이스의 디렉토리, `QWEN.md`, skill 및 설정을 사용한다. 부모는 호출 세션이다. `completion: "first-turn"`이면 호출자가 첫 번째 턴의 텍스트를 기다린다. `completion: "sent"`이면 브리지가 프롬프트를 디스패치한 후 도구 성공을 보고한다. 이 모드의 크로스 워크스페이스 호출은 채팅 기록이 활성화되어야 하며 작업 알림으로 결과를 반환하거나, 대상 런타임이 먼저 중지되면 취소된다. 세션 링크는 대상 워크스페이스에서 자식을 연다.

두 워크스페이스 모두 신뢰해야 한다. 알 수 없거나 신뢰하지 않는 선택자는 이름 지정 가능한 워크스페이스 목록을 반환한다. 데몬은 두 라이브 세션에서 승인 모드를 읽고 자식에 호환되는 모드를 적용한다. `auto`로 시작하는 대상은 `auto` 또는 `yolo`의 호출자를 받아들인다. `auto` 호출자는 `default` 또는 `yolo`로 시작하는 대상에 위임할 수 있다. `auto-edit` 대상은 해당 조합을 거부한다. 시작 중에 어느 세션의 모드가 변경되면 호출자가 새 모드에서 재시도할 수 있다. 크로스 워크스페이스 및 연결된 데몬 위임과 도구 후속 작업은 최상위 호출자로 제한된다. 시작은 대상 워크스페이스의 `serve.maxConcurrentSubSessionsPerCaller` 및 `serve.maxConcurrentSubSessionsTotal`에 포함된다. 대상은 턴이 완료되면 실행 슬롯을 해제한다. 호출자의 워크스페이스는 자체 `serve.maxConcurrentSubSessionsTotal`을 사용하여 미결 원격 `sent` 완료를 제한한다.

새 세션을 시작하는 대신 기존 세션에 프롬프트를 보내려면 해당 ID를 `sessionId`로, 다른 워크스페이스에 있는 경우 `workspace`와 함께 전달한다. 동일한 데몬에서는 호출 세션을 제외한 모든 활성 세션을 이름 지정할 수 있으며, 사이드 작업, 예약 작업 실행 및 다른 곳에서 시작된 세션이 포함된다. 자체 부모와 소스를 유지한다. 데몬이 이미 닫은 세션인 경우 복원되며, 이전 컨텍스트와 이름을 유지하고 실행 중인 턴 이후에 프롬프트를 받는다. 워크스페이스를 이름 지정하는 후속 작업은 그곳에서의 새 시작과 동일한 승인 및 모드 검사가 필요하다. 호출자 자체 워크스페이스에서는 대상의 현재 모드가 이미 호환되어야 하며 계속 유효하다. `consensus`를 사용하는 워크스페이스는 도구 후속 작업을 거부한다. `completion: "sent"`로 전송된 모든 후속 작업은 프롬프트가 큐에 들어가면 반환되고, 완료 시 보고하며(턴 순서가 왔을 때 검사가 거부하면 실패), 호출자에서 채팅 기록이 필요하다. `model`과 `name`은 `sessionId`와 함께 사용할 수 없다.

연결된 데몬의 경우 `create_sub_session`에 동일한 `daemon` 링크 이름과 원격 `workspace`를 원래 시작의 전체 `sessionId`와 함께 전달한다. 대상은 링크 부여와 자식의 저장된 부모에 대한 호출자 세션 ID를 확인한다. 부여를 인증하고 호출자를 식별하기 위해 전송 데몬에 의존한다. 각 후속 작업에는 자체 작업 ID가 있다. 두 데몬 모두 후속 작업을 지원해야 한다. 오래된 대상도 새 세션을 시작할 수 있지만 거부된 후속 작업은 대체 세션을 시작하지 않는다. 연결이 끊긴 경우 다시 보내기 전에 원격 세션을 확인한다.

닫힌 worktree 세션을 열고 후속 작업을 보내기 전에 작업 디렉토리가 복원될 때까지 기다린다. 후속 작업이 큐에 있는 동안 worktree가 변경되면 후속 작업이 실패할 수 있으며 재시도할 수 있다. `first-turn` 후속 작업이 타임아웃되면 프롬프트가 아직 큐에 있거나 실행 중일 수 있다. 타임아웃 결과에는 부분 출력이 포함된다.

Web Shell에서 `first-turn` 시작은 호출자 컴포저 위의 칩에 표시된다. 칩은 도구가 기다리는 것을 멈춘 후에도 남아 있을 수 있다. 턴이 완료되거나 30분 관찰 제한이 만료되면 사라지며, 대상은 해당 제한 이후에도 계속 실행될 수 있다. 대상이 입력을 기다리는 동안 관찰 시계가 일시 정지된다. 칩을 클릭하면 사이드 패널에서 대상이 열린다. 대상 워크스페이스의 권한 정책이 해당 클라이언트에 투표 권한을 허용하는 경우에만 거기에서 승인하거나 답변한다. `designated`에서는 프롬프트를 시작한 클라이언트에 연결된 요청은 해당 클라이언트만 답변하거나 승인할 수 있다. `local-only`에서는 승인 및 답변 요청이 루프백 연결을 통해 데몬에 도달해야 한다. `consensus`에서 요청이 발행된 후에 합류한 패널 클라이언트는 이를 승인하거나 질문에 답변할 수 없다.

Web Shell에서 `/send [--workspace <name>] [--session-id <id>] <message>`를 사용하여 이 데몬의 다른 세션에 메시지를 보낸다. `--workspace` 없이는 현재 워크스페이스로 전송된다. `--session-id` 없으면 새 세션이 시작된다. 컴포저는 신뢰하는 워크스페이스와 해당 세션을 제안한다. 워크스페이스를 선택하면 로컬 전송이 승인되고, 대상은 자체 승인 모드를 유지하며, 서브세션 페이지에서도 전송할 수 있다. 컴포저 위의 칩은 사이드 패널에서 로컬 세션을 열고 세션이 답변이나 승인을 필요로 할 때 표시한다.

연결된 데몬으로 보내려면 링크와 해당 데몬의 워크스페이스 경로 또는 ID를 이름 지정한다. 대화를 계속하려면 연결된 데몬이 반환한 전체 세션 ID를 사용한다.

```text
/send --daemon devbox --workspace "/work/my project" Summarize the failing tests
/send --daemon devbox --workspace "/work/my project" --session-id <id> Explain the first failure
```

원격 데몬은 연결된 도구 호출과 동일한 권한을 적용한다. 동일한 부여와 호출자 세션 아래에서 생성된 자식만 후속 작업을 받을 수 있다. 작업은 원격 데몬에 대한 기존 연결을 통해 열린다. 컴포저는 원격 대상에 대해 로컬 워크스페이스나 세션을 제안하지 않는다. `--daemon`을 사용하기 전에 Web Shell과 전송 데몬을 업그레이드한다. 오래된 Web Shell은 해당 옵션을 메시지 텍스트로 처리하여 로컬로 전송할 수 있다.

두 종류의 전송 모두 열린 세션에 채팅 기록이 활성화되어야 한다. 발신 메시지가 표시되고 대상이 완료되면 응답을 보고한다.

읽기 전용 패널은 저장된 MCP 카드 출력 또는 요약을 표시한다. 대상 워크스페이스가 `consensus` 권한 정책을 사용하는 경우 대상 세션을 열고 거기에서 메시지를 보낸다.

Agent Collaboration이 활성화되면 동일한 칩이 관리되는 호스트에서 큐에 있거나 활성인 실행도 계산한다. 실행을 선택하면 현재 대화에서 해당 카드에 포커스가 맞춰진다. 카드에 진행 상황이 표시되고 보류 중인 승인에 답변할 수 있다. 실행이 완료되면 칩에서 사라진다.

더 작은 장애 또는 보안 경계, 독립적인 bearer 토큰, 할당량, 감사 경계, 운영 체제 격리 또는 독립적인 리소스 감독이 필요한 경우 별도의 데몬 프로세스를 사용한다. 다중 워크스페이스 모드는 여러 저장소를 호스팅하는 단일 운영자를 위한 것이며 다중 테넌트 격리 경계가 아니다. 단일 데몬 토큰은 데몬이 노출하는 모든 bearer 제한 API 경로를 인증하며, 여기에는 모든 등록된 워크스페이스에 대한 허용된 읽기 전용 카탈로그가 포함된다.

> **`modelServiceId`를 attach 전에 구독하라.** 클라이언트가 `modelServiceId`와 함께 `POST /session`을 호출하고 워크스페이스에 이미 다른 모델을 실행 중인 세션이 있는 경우, 데몬은 내부 `setSessionModel` 호출을 발행한다. 실패는 HTTP 오류로 전파되지 않으며(세션은 현재 모델에서 계속 작동한다). 눈에 보이는 실패 신호는 세션의 SSE 스트림에서 `model_switch_failed` 이벤트이다. `POST /session`을 호출한 후 `GET /session/:id/events`를 열면 실패 이벤트를 놓치고 조용히 잘못된 모델과 계속 대화하게 된다. SSE 스트림을 먼저 열거나 구독 시 `Last-Event-ID: 0`을 전달하여 링에서 사용 가능한 가장 오래된 이벤트를 리플레이한다.

여러 **사용자 또는 보안 주체**(각각 독립적인 토큰, 할당량, 감사 로그, 샌드박스 또는 프로세스 장애 경계를 가짐)를 처리하거나 하나의 프로세스 범위를 초과하여 확장하려면(콜드 스타트 예산, FD 수, RSS), 외부 오케스트레이터 뒤에 주체당 하나의 데몬을 생성한다. 각 데몬은 해당 주체에 대해 여러 워크스페이스를 호스팅할 수 있다. 오케스트레이터(다중 테넌시 / OIDC / 할당량 / 감사 / k8s)는 qwen-code 프로젝트의 **범위 밖**이다. 디자인 포인터는 이슈 [#3803](https://github.com/QwenLM/qwen-code/issues/3803) "External Reference Architecture"를 참조한다.

## 영구 세션 로드 및 재개

데몬은 ACP의 `session/load` 및 재개 흐름을 HTTP로 노출하며, 별도의 읽기 전용 트랜스크립트 페이저도 제공한다.

| 경로                                                    | 사용 시점                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /session/:id/load`                                | 클라이언트에 유용한 로컬 히스토리 렌더링이 없는 경우(콜드 재연결, 선택기에서 열기). 라이브 세션의 경우 데몬이 현재 제한된 리플레이 스냅샷 윈도우를 반환하고 주입한다. 더 오래된 리플레이가 삭제된 경우 스냅샷은 `history_truncated`로 시작한다. 기능 태그: `session_load`.                                                                                                                              |
| `POST /session/:id/resume`                              | 클라이언트에 이미 턴이 화면에 표시되어 있고 데몬 측 핸들만 다시 필요한 경우. 모델 컨텍스트가 UI 리플레이 없이 에이전트 측에서 복원된다. SSE 스트림은 깨끗하게 유지된다. 기능 태그: `session_resume`(`unstable_session_resume`는 이전 클라이언트를 위한 지원 중단된 별칭으로 유지됨).                                                                                                                       |
| `GET /session/:id/transcript`                           | 클라이언트에 전체 활성 영구 트랜스크립트가 필요한 경우. 커서 페이지에서 ID 없는 리플레이 프레임을 반환하며, `/load`를 호출하거나, 클라이언트를 attach하거나, 라이브 EventBus를 시딩하거나, 라이브 세션을 생성하거나, 라이브 리플레이 윈도우를 변경하지 않는다. 기능 태그: `session_transcript`.                                                                                                          |
| `GET /workspaces/:workspace/session/:id/transcript`     | 클라이언트에 선택한 워크스페이스의 활성 영구 트랜스크립트가 필요한 경우. 리더는 데몬 로컬로 유지되며, 라이브 세션의 역방향 첫 페이지는 ACP를 시작하거나 워크스페이스 설정을 로드하지 않고 이미 라이브인 레코더를 통해 영구 테일을 플러시한다. 등록된 신뢰하지 않는 보조 워크스페이스도 이 읽기 전용 경로를 사용할 수 있다. 기능 태그: `workspace_persisted_transcript`.                                     |
| `GET /workspaces/:workspace/session/:id/export`         | 클라이언트에 선택한 신뢰하는 워크스페이스에서 전체 `html`, `md`, `json` 또는 `jsonl` 첨부 파일이 필요한 경우. ACP를 시작하거나 기본으로 폴백하지 않고 활성 영구 스토리지를 읽는다. 기능 태그: `workspace_session_export`.                                                                                                                                                                                |
| `GET /workspaces/:workspace/session/:id/archive/export` | 클라이언트에 선택한 신뢰하는 워크스페이스의 아카이브된 영구 스토리지에서 동일한 첨부 형식이 필요한 경우. 아카이브 해제, ACP 시작 또는 활성 또는 기본 세션으로 폴백하지 않는다. 기능 태그: `workspace_archived_session_export`.                                                                                                                                                                         |

로드 및 재개를 위해 TypeScript SDK는
`DaemonSessionClient`에 정적 팩토리를 노출한다.

```ts
import { DaemonClient, DaemonSessionClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl: 'http://127.0.0.1:4170' });

// 콜드 재연결 — 데몬이 SSE를 통해 제한된 스냅샷 윈도우를 리플레이한다.
const session = await DaemonSessionClient.load(client, 'persisted-id');

// 또는 UI에 이미 히스토리가 있으면 리플레이를 건너뛴다:
// const session = await DaemonSessionClient.resume(client, 'persisted-id');

for await (const event of session.events()) {
  // 먼저 리플레이된 `session_update` 프레임(load만 해당),
  // 그 다음 라이브 이벤트.
}
```

해당 경로를 호출하기 전에 `caps.features.session_load`, `caps.features.session_resume` 또는 `caps.features.session_transcript`를 프리플라이트한다. 이전 데몬은 `404`를 반환한다. `unstable_session_resume`는 여전히 지원 중단된 호환성 별칭으로 광고된다. 동일한 ID에 대한 동시 동일 작업 요청은 합쳐진다. 크로스 작업 경합(`load`와 `resume`의 경합) 및 호출자 제공 ID 생성과 복원의 경합은 `Retry-After: 5`와 함께 `409 restore_in_progress`를 받는다. `limits.sessionRestoreTimeoutMs`를 초과하는 복원은 예산에서 파생된 `Retry-After`(5~120초로 고정)와 함께 재시도 가능한 `504 session_restore_timeout`를 받는다. 여전히 실행 중인 자식 요청은 정리가 완료될 때까지 펜싱되며, 해당 윈도우 동안의 동일 ID 재시도는 고정 5초 지연 대신 5~120초로 고정된 예산 파생 `Retry-After`와 함께 `reason: awaiting_abandoned_cleanup`의 `409 restore_in_progress`를 받는다. 정리가 불확실하거나 포기된 복원이 마감일 이후에도 전체 복원 예산을 여전히 정산하지 못한 경우, 새 세션 작업은 일시적으로 `reason: restore_cleanup_failed` 또는 `restore_settlement_overdue`와 함께 `503 acp_channel_unavailable`를 받는다. 타임아웃되었지만 신속하게 정산되지 않는 세션 초기화는 늦은 정리가 불확실한 경우 `reason: new_session_cleanup_failed`를, 자식 요청이 또 다른 초기화 예산 동안 미결 상태로 남아 있는 경우 `new_session_settlement_overdue`를 반환할 수 있다. 이미 라이브 세션은 네 가지 이유 모두에서 사용 가능하다. 전체 오류 인벨롭은 [프로토콜 레퍼런스](../developers/qwen-serve-protocol.md)를 참조한다.

전체 영구 리플레이의 경우 `DaemonClient.getSessionTranscriptPage(sessionId, { cursor, limit })` 또는 원시 REST 경로로 페이지닝한다.

```bash
curl "http://127.0.0.1:4170/session/$SESSION_ID/transcript?limit=100"
```

등록된 워크스페이스의 경우 `client.workspaceById(workspaceId).getSessionTranscriptPage(sessionId, { cursor, limit })` 또는 `/workspaces/:workspace/session/:id/transcript`를 사용한다. 워크스페이스 한정 메서드는 SDK 클라이언트에 교체 가능한 ACP 전송이 있는 경우에도 항상 네이티브 REST를 사용한다. 커서는 데몬 수명 전용이며 데몬 재시작 후 1페이지부터 다시 시작해야 한다. 라이브 세션의 역방향 첫 페이지는 읽기 전에 이미 라이브인 자식의 레코더를 통해 영구 테일을 플러시한다(자식 시작이나 설정 로드 없음).

신뢰하는 등록된 워크스페이스에서 전체 첨부 파일의 경우 `workspace_session_export`를 프리플라이트하고 `client.workspaceById(workspaceId).exportSession(sessionId, { format: 'html' })` 또는 원시 `/workspaces/:workspace/session/:id/export` 경로를 호출한다. `session_export` 또는 `workspace_qualified_rest_core`에서 지원을 추론하지 않는다. 이전 데몬은 둘 다 광고하면서 기본 전용 내보내기를 유지할 수 있다. 현재 Web Shell 내보내기 작업은 기본 전용이다. 다른 워크스페이스의 경우 SDK 또는 REST 경로를 사용한다.

아카이브된 첨부 파일의 경우 `workspace_archived_session_export`를 프리플라이트하고 `client.workspaceById(workspaceId).exportArchivedSession(sessionId, { format: 'html' })` 또는 `/workspaces/:workspace/session/:id/archive/export`를 호출한다. 이 경로는 아카이브된 스토리지를 제자리에서 읽으며 활성 전용 ID에 대해 `409 session_not_archived`를 반환한다. 세션을 아카이브 해제하지 않는다. Web Shell은 기능이 존재할 때 신뢰하는 기본 및 보조 워크스페이스의 아카이브된 행에 대해 동일한 내보내기를 노출한다.

`limit`은 대상 활성 채팅 레코드 수이며 발행된 리플레이 프레임 수가 아니다. 하나의 레코드에서 여러 `session_update` 이벤트가 생성될 수 있다. 역방향 페이지는 턴 및 도구 호출/결과 경계를 보존하기 위해 최대 `3 * limit`개의 레코드로 확장될 수 있다. 첫 번째 응답은 JSONL 스냅샷 크기를 고정하고 `hasMore`가 true인 동안 `nextCursor`를 반환한다. 이후 페이지는 1페이지 이후의 추가를 무시하지만, 파일이 삭제, 잘림, 교체, 아카이브되었거나 고정된 커서와 충돌하는 경우 `409`를 반환한다. 매우 큰 스냅샷은 인덱싱 전에 `413 transcript_too_large`를 반환하여 데몬이 요청 경로에서 무제한 트랜스크립트 파일을 스캔하지 않도록 한다.

단일 경로(`GET /session/:id/transcript`)와 그 형제 `GET /session/:id/turn-index`는 이제 데몬 로컬을 읽으며, 워크스페이스 한정 경로와 데몬의 인프로세스 트랜스크립트 인덱스 캐시를 공유한다. 캐시는 ACP 자식 종료(세션 전환, 유휴 TTL, 자식 재시작)에서도 생존하므로 반복 페이지닝이 더 이상 자식을 재시작하거나 페이지마다 인덱스를 재구축하지 않으며, `--channel-idle-timeout-ms`도 트랜스크립트 페이지닝 비용에 영향을 주지 않는다. 캐시는 인메모리 Map이므로 데몬 재시작 시 한 번 재구축된다. 라이브 세션의 역방향 첫 페이지만 라이브 플러시 배리어를 통과하며, 이미 라이브인 레코더를 자식 시작 없이 배출한다. 데몬 로컬 리플레이는 전체 `Config`를 전달하지 않으므로 리플레이된 도구 호출은 `kind: "other"` 및 빈 `locations`와 함께 영구 도구 이름으로 폴백한다(확인된 도구 아이콘 및 파일 링크는 이 경로에서 사용할 수 없음).

참고: 라이브 세션 히스토리 리플레이는 두 번 제한된다. `Last-Event-ID` 재연결의 SSE 링 카운트 및 바이트 제한과 `POST /session/:id/load`가 반환하는 스냅샷의 `--compacted-replay-max-bytes`이다. 자세한 턴이 있는 긴 히스토리는 어느 쪽 경계를 초과할 수 있다. 데몬은 `history_truncated`로 스냅샷 잘림을 표시한다. 전체 활성 영구 히스토리가 필요하면 `/transcript`를 사용한다.

## 내구성 모델

**라이브 세션은 데몬 재시작 시 중단되지만, 영구 세션은 디스크에 남아 있고 다시 로드할 수 있다.**

- 자식 프로세스 크래시는 `session_died`를 발행하고 라이브 세션을 데몬의 맵에서 제거한다. 디스크의 영구 세션은 새 에이전트 자식을 생성할 수 있는 경우 `POST /session/:id/load`를 통해 다시 로드**할 수 있다**.
- 데몬 재시작은 모든 전송 중 라이브 세션을 잃는다. 영구 세션은 디스크에 남아 있고 동일한 워크스페이스 바인딩 규칙을 따르며 새 데몬 프로세스에 대해 로드할 수 있다.
- 긴 클라이언트 연결 끊김(자세한 턴에서 5분 초과)은 SSE 리플레이 링(기본 8000 프레임)을 초과할 수 있다. `Last-Event-ID` 재연결은 `state_resync_required`를 트리거한다. 모바일/불안정한 네트워크 클라이언트의 경우 긴 끊김 시 SSE를 다시 열거나 `POST /session/:id/load`를 호출하여 현재 제한된 리플레이 스냅샷을 복구한다. 해당 경로가 전체 트랜스크립트를 반환한다고 가정하지 않는다.
- 파일 작업(`writeTextFile`)은 크래시에 대해 원자적이다(write-then-rename). 데몬 재시작에서의 리플레이 의미에서는 원자적이지 않다. 파일 쓰기가 적용되었거나 적용되지 않았거나이다.

통합에 `session/load`가 커버하는 것 이상의 서버 측 크로스 재시작 내구성(예: 서버 관리 재시도 큐)이 필요한 경우 여전히 애플리케이션 레벨 상태 복구가 필요하다. 데몬의 세션 내부에 장시간 실행되는 재시작 민감 상태를 보관하지 않는다.

## 알려진 제한

### 하나의 워크스페이스에 있는 세션은 하나의 `qwen --acp` 자식을 공유

동일한 신뢰하는 워크스페이스의 여러 세션은 에이전트의 네이티브 다중 세션 지원을 통해 **해당 런타임의 `qwen --acp` 자식 프로세스를 공유**한다. 브리지는 각 세션에 대해 `connection.newSession({cwd, mcpServers})`를 호출한다. 에이전트는 이를 세션 맵에 저장하고 호출별 sessionId로 디멀티플렉싱한다. 프로덕션은 최대 하나의 기본 자식(기본적으로 예열 시도)과 신뢰하는 보조당 하나의 온디맨드 자식을 소유할 수 있다. 신뢰하지 않는 보조는 자식이 없다.

동일한 워크스페이스에서 N=5 세션일 때의 구체적 비용:

| 리소스                               | 세션당                                                | N=5일 때                                                         |
| ------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------------- |
| 데몬 Node 프로세스                   | 1개                                                   | **30–50 MB**(데몬 1개)                                           |
| `qwen --acp` 자식                   | 공유                                                  | **60–100 MB**(자식 1개)                                          |
| MCP 서버 자식                        | 광고 시 워크스페이스 풀, 그렇지 않으면 세션당         | 일치하는 풀 항목으로 공유, 또는 레거시 폴백에서 최대 3×N         |
| `FileReadCache`(자식 내 힙)         | 공유                                                  | 한 번 파싱                                                       |
| `CLAUDE.md` / 계층 메모리 파싱      | 공유                                                  | 한 번 파싱                                                       |
| OAuth 갱신 토큰 상태                | 공유                                                  | **하나의 갱신 경로**                                             |
| 자동 메모리 학습된 사실              | 공유                                                  | 자식당 하나의 지식 베이스                                        |
| 콜드 스타트                          | 첫 번째만                                             | 첫 세션 후 <200ms                                                |

각 활성 워크스페이스 런타임은 **하나의 브리지 경계**를 유지한다. 프로덕션은 기본 채널을 예열하려고 하고 실패 시 첫 사용 시 재시도한다. 신뢰하는 보조는 온디맨드로 채널과 자식을 열고, 신뢰하지 않는 보조는 절대 열지 않는다. 채널은 최소 하나의 세션이 라이브인 동안 유지된다. 마지막 `killSession` 이후 런타임은 기본적으로 자식을 즉시 종료하거나 설정된 채널 유휴 유예 기간 이후에 종료한다. 채널 레벨 크래시도 다른 런타임을 선택하지 않고 해체한다.

**MCP 서버 자식**은 `mcp_workspace_pool`이 광고될 때 워크스페이스 범위 전송 풀을 사용한다. 일치하는 `(workspace runtime, server name, config fingerprint)` 항목이 세션 간에 refcount된다. 기능이 없으면 레거시 세션별 관리자가 독립적으로 생성한다.

### 프롬프트 본문은 10 MB로 제한됨

제한 및 해결 방법은 [접근 및 보안](./qwen-serve-security.md#default-deployment-threat-model)을 참조한다.

## 원격 데몬 로그인

데몬이 원격 파드에서 실행될 때(사용자와 공유 디스플레이가 없음), 클라이언트는 HTTP를 통해 OAuth 디바이스 흐름을 트리거할 수 있다. 데몬 자체가 IdP를 폴링한다. 사용자의 역할은 브라우저가 있는 디바이스에서 URL을 여는 것뿐이다.

새 설정의 경우 Plus 또는 Pro 구독이 있는 [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli)을 사용한다. 구독과 브라우저 인증에 동일한 Qwen 계정을 사용한다.

1. `POST /auth/subscription/flows?paywallScene=cli`로 로그인을 시작한다. 응답에서 `id`를 보관한다.
2. `GET /auth/subscription/flows/:id`를 폴링한다. `authorizationUrl`이 나타나면 열고 브라우저에서 로그인을 완료한다.
3. 흐름이 `ready`에 도달하면 구독을 사용할 워크스페이스에 대해 `POST /workspaces/:workspace/auth/subscription`을 호출한다.

> [!note]
>
> Qwen OAuth 무료 티어는 2026-04-15에 지원 중단되었다. 아래의 `qwen-oauth` 예제는 레거시 디바이스 흐름 프로토콜에 대한 레퍼런스이다.

```bash
# 1. 흐름을 시작한다. 데몬이 IdP에 접속하여 코드 + URL을 반환한다.
curl -X POST http://127.0.0.1:4170/workspace/auth/device-flow \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"providerId":"qwen-oauth"}'
# → 201 {
#     "deviceFlowId": "fa07c61b-…",
#     "userCode": "USER-1",
#     "verificationUri": "https://chat.qwen.ai/api/v1/oauth2/device?entry=qwen_code&paywallScene=cli",
#     "verificationUriComplete": "https://chat.qwen.ai/...?user_code=USER-1&entry=qwen_code&paywallScene=cli",
#     "expiresAt": 1700000600000,
#     "intervalMs": 5000,
#     "attached": false
#   }

# 2. 휴대폰/노트북에서 URL을 방문하고 사용자 코드를 입력한다.
# 3. 완료를 폴링한다(또는 SSE에서 auth_device_flow_authorized 이벤트를 구독한다):
curl http://127.0.0.1:4170/workspace/auth/device-flow/fa07c61b-… \
  -H "Authorization: Bearer $TOKEN"
# → 상태 전환: pending → authorized
```

TypeScript SDK는 두 단계를 하나의 헬퍼로 래핑한다.

```ts
import { DaemonClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl, token });
const flow = await client.auth.start({ providerId: 'qwen-oauth' });
console.log(`Open ${flow.verificationUri}\nCode: ${flow.userCode}`);
const result = await flow.awaitCompletion({ signal: abortCtrl.signal });
// result.status === 'authorized'
```

**데몬은 사용자를 대신하여 브라우저를 절대 열지 않는다.** 로컬에서 실행되는 경우에도 데몬은 수동적으로 동작한다. URL을 반환하고 SDK/사용자가 어디서 열지 선택하게 한다. 이것은 의도적이다. `xdg-open`를 호출하는 헤드리스 파드의 데몬은 실제 인증 표면을 마스킹하면서 조용히 실패한다. 클라이언트에서 `gh auth login`의 "Press Enter to open browser" UX를 반영한다.

**`--require-auth` 및 개발 편의.** 디바이스 흐름 경로는 엄격한 변경 게이트를 사용한다. 토큰 없는 신뢰 루프백 기본값은 흐름을 직접 시작하고 관리할 수 있다. 자격 증명 없는 신뢰하지 않는 임베드는 `401 token_required`를 반환한다. 공유 호스트, CI 러너, 원격 개발 머신 또는 로컬 프로세스가 상호 신뢰되지 않는 곳에서는 관리되는 `QWEN_SERVER_TOKEN`을 설정하고 `--require-auth`를 전달한다.

**크로스 데몬 제한.** `oauth_creds.json`은 데몬 간 공유된다(`~/.qwen/oauth_creds.json`). 데몬 A에서의 성공적인 로그인은 데몬 B의 다음 토큰 갱신에서 자동으로 가져와진다. 하지만 데몬 B의 SDK 클라이언트는 `auth_device_flow_authorized` 이벤트를 받지 못한다(이벤트는 데몬별이다).

**크로스 클라이언트 인계.** 동일한 데몬의 두 SDK 클라이언트가 동일한 제공자에 대해 `POST /workspace/auth/device-flow`를 호출하면 제공자별 싱글턴을 받는다. 첫 번째 호출은 새 IdP 요청을 시작하고 `attached: false`를 반환한다. 두 번째 호출은 `attached: true`와 함께 기존 전송 중 항목을 반환한다. 인계는 감사 추적에 기록되지만(두 번째 클라이언트의 `X-Qwen-Client-Id` 아래) 별도의 이벤트를 발행하지는 않는다. 두 클라이언트는 사용자가 IdP 페이지를 완료하면 결국 동일한 `auth_device_flow_authorized`를 관찰한다. UI가 "내가 시작한 것"과 "다른 사람의 흐름에 합류한 것"을 구분하려면 `start()`가 반환하는 `attached` 필드로 분기한다.