# 데몬 실행 및 관리


이 명령어들은 이 머신에서 실행 중인 [데몬](./qwen-serve.md) 프로세스를 찾고, 검사하고, 제어합니다. 서비스 매니저 감독 및 재부팅 후 시작에는 [로컬 런치 템플릿](./qwen-serve-deploy-local.md)을 사용하십시오.

## 로컬 데몬 검사 및 제어

`qwen serve`는 각 활성 리스너에 대한 로컬 검색 레코드를 게시하므로, 두 번째 터미널에서 stdout을 파싱하거나 `ps`를 검색할 필요가 없습니다:

```bash
qwen daemon start --port 4170      # 분리 모드; 검색 레코드가 나타날 때까지 대기
qwen daemon status                 # 포트, PID, 워크스페이스 및 헬스 상태
qwen daemon status --json          # 데몬당 하나의 JSON 객체
qwen daemon status --detail        # 버전, 업타임, 세션 및 문제
qwen daemon logs --port 4170 -f    # 기록된 로그 파일 팔로우
qwen daemon stop --port 4170       # 기록된 프로세스에 SIGTERM 전송
qwen daemon restart --port 4170    # 중지 후 기록된 설정으로 시작
qwen daemon cleanup --dry-run      # 백그라운드 정리가 회수할 내용 미리보기
qwen daemon cleanup                # 지금 정리 패스 한 번 실행
```

레코드는 런타임 디렉토리(`$QWEN_RUNTIME_DIR`, `$QWEN_HOME` 또는 `~/.qwen`)의 `daemon/daemon-<port>.json`에 저장됩니다. POSIX에서 `0600` 권한을 가지며 베어러 토큰을 포함하지 않습니다. 크래시된 데몬이 남긴 레코드는 `stale`로 보고되며, `status --prune` 또는 `stop`으로 제거됩니다. `stop`은 리스너가 `/health`에 응답하거나 PID가 여전히 활성 상태인 경우에만 `SIGTERM`을 전송하며, `--force`는 그레이스풀 타임아웃 후에 `SIGKILL`을 추가합니다. 둘 이상의 데몬이 등록되어 있으면 `--port`를 전달해야 합니다. `stop`은 `--all`도 지원합니다.

`qwen daemon cleanup`은 예약된 간격을 기다리지 않고 데몬의 백그라운드 디스크 회수(만료된 도구 결과 페이로드, 참조되지 않는 관리되는 npm 업데이트 버전, 만료된 임시 에이전트 worktree)를 한 번 실행합니다. `--dry-run`은 아무것도 삭제하지 않고 카운트와 회수 가능한 바이트를 보고하며, `--category tool-results,updates`는 패스를 제한하고, `--json`은 전체 보고서를 출력합니다. `status --detail`과 동일한 검색, 리스너 식별 검증 및 토큰 규칙을 사용하며, 보고서에 오류가 있거나 요청된 모든 카테고리가 건너뛰어졌을 때 `1`로 종료됩니다. 건너뛰어진 카테고리는 회수가 실행되지 않았음을 의미하므로 완료된 패스로 보고되지 않습니다. 예약된 주기 및 보존 기간은 [`serve.cleanup.*`](./configuration/settings.md)로 구성되며, 세션 범위 정리는 `general.cleanupPeriodDays`가 구동하는 하우스키핑 엔진에 속합니다.

`status --detail`은 데몬 자체의 상태(버전, 업타임, 활성 세션 및 문제 수)를 요청합니다. `QWEN_SERVER_TOKEN`은 레코드에서 데몬이 베어러를 사용하고 기록된 프로세스가 활성 상태이며 주소 지정 가능하고 레코드 시점에만 시작된 것으로 표시되는 경우에만 전송됩니다. 기록된 PID 네임스페이스가 이 프로세스에서 주소 지정할 수 없는 레코드에는 베어러가 전송되지 않습니다. 토큰 없이 베어러가 필요한 데몬은 인증이 필요하다고 보고합니다.

`status --detail --json`에서 각 데몬의 `detail`은 `/daemon/status`의 사용 가능한 `runtime.process`, `runtime.memory` 및 `limits.memory` 진단도 보존합니다. 값은 원래 단위와 null을 유지하며, 이전 데몬에서 사용할 수 없는 필드는 생략됩니다. `runtime.process`는 데몬 프로세스 자체를 설명하며 프로세스 트리가 아닙니다. 자식 RSS는 샘플링된 합계입니다. `children.sampled` 및 `oldestReadingAgeMs`를 확인하십시오. 샘플링에는 활성 SSE/WS 워처가 필요하며, 샘플이 0개라고 해서 자식 메모리 사용이 0이라는 의미는 아닙니다.

`qwen daemon start`는 `qwen serve`를 분리 모드로 생성하고, 검색 레코드가 나타날 때까지 대기한 후, 바인딩된 URL, PID, 로그 경로 및 중지 명령을 출력합니다. 실행 세션의 식별자와 비공개 기능 바인딩을 제거하여 자식이 새로운 데몬이 되도록 하고, 운영자의 모델/인증 환경을 유지하며, 시작 로그에 토큰이 포함되지 않도록 `--no-token-qr`을 전달합니다. 워크스페이스는 정규화되고, 상대적 런타임 디렉토리는 생성 전에 실행 디렉토리에 고정되며, Windows 드라이브 상대 루트는 실행 드라이브에 대해 해석됩니다. 비루프백 바인딩에는 `QWEN_SERVER_TOKEN`이 필요합니다. 임시 토큰을 사용하려면 `qwen serve`를 직접 사용하십시오. 시작 로그는 `0600`이며 성공적인 시작 후에 삭제됩니다. `--wait` 없이는 게시된 레코드가 짧은 유예 창 동안 재탐색됩니다. 데몬이 종료되거나 런타임 시작 오류를 보고하면 명령은 시작 로그의 끝을 출력하고 0이 아닌 값으로 종료됩니다. 창이 닫힐 때 런타임이 아직 부팅 중이면 시작된 것으로 보고됩니다. `--wait`는 런타임이 서비스 중일 때까지 대기합니다(`daemon_runtime_starting` 이슈가 없고 `error`가 아닌 상태). 타임아웃 시 시작 로그를 유지하고 0이 아닌 값으로 종료됩니다.

재사용 가능한 로컬 자격 증명을 가진 인증된 백그라운드 데몬의 경우, 환경을 통해 안정적 토큰을 제공하고 토큰 사이드카를 옵트인하십시오:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen daemon start --require-auth --save-token --wait
qwen daemon token --port 4170          # 저장된 베어러 출력; 출력을 비밀로 취급
qwen daemon token --port 4170 --remove # 로컬 사이드카만 삭제
```

셸 프로세스 목록에 표시되는 `--token`보다 `QWEN_SERVER_TOKEN`을 선호하십시오. `--save-token`은 명시적으로 제공된 토큰이 필요하며 토큰 없이는 생성을 거부합니다. 사이드카는 검색 레코드와 동일한 런타임 디렉토리의 `daemon/daemon-<port>-<pid>.token`이며, POSIX에서 `0600`이고 검색 레코드나 데몬 로그에 절대 포함되지 않습니다. `qwen daemon stop`은 이를 제거하고, `qwen daemon restart`는 교체 인스턴스로 전달합니다. `qwen daemon token --remove`는 로컬 사본을 삭제하지만 실행 중인 데몬의 자격 증명을 변경하거나 철회하지는 않습니다. 자격 증명을 순환하려면 데몬을 중지하고 새 토큰으로 시작하십시오. `--open-with-auth`를 포함한 일반 `qwen serve`는 이 사이드카를 작성하지 않습니다.

`qwen daemon restart`는 등록된 데몬 하나를 `daemon stop`으로 중지하고, 기록된 포트와 호스트네임에서 `daemon start --wait`으로 다시 시작합니다. 기록된 시작 워크스페이스, Conversations 작업 디렉토리 루트, Web Shell 모드 및 `--require-auth` 설정이 사용됩니다. `--web`/`--no-web` 및 `--require-auth`/`--no-require-auth`는 레코드를 재정의합니다. 지속된 워크스페이스 등록은 새 데몬 자체가 복원하며 `--workspace`로 재생되지 않습니다. 다른 모든 `qwen serve` 옵션(예: `--profile`, `--channel`, `--allow-origin` 또는 속도 제한)은 기본값으로 재설정되므로, 이러한 옵션으로 구성된 데몬은 `qwen serve`를 통해 다시 시작하십시오. 중지 전에 restart는 HTTPS 데몬, 더 이상 존재하지 않는 시작 워크스페이스, 데몬이 호스팅하는 셸 내부(예: Web Shell 터미널)에서의 실행, 그리고 `--token` 또는 `QWEN_SERVER_TOKEN` 없는 베어러 데몬을 거부합니다. 실행 중인 베어러 데몬은 토큰을 수락해야 하므로 restart는 자격 증명을 순환하지 않습니다. 워크스페이스 `.env`나 설정 파일에만 보관된 토큰은 `qwen daemon`이 읽지 않습니다. `--force`는 전달한 경우에만 `daemon stop`으로 전달됩니다. 기록된 포트가 사용 중이면 데몬은 다음 사용 가능한 포트에서 시작되고 restart는 0이 아닌 값으로 종료됩니다.

현재 데몬이 기록한 Conversations 루트는 `daemon restart`에 의해 보존되며, 재시작하는 셸의 `QWEN_CONVERSATIONS_DIR`이 변경된 경우에도 유지됩니다. 이 필드가 없는 이전 검색 레코드는 실행 환경 또는 기본값을 다시 사용하며 이전 선택을 보장할 수 없습니다. 다른 루트를 선택하려면 데몬을 중지하고 새 값으로 시작하십시오. 지속 및 복구 요구사항은 [Conversations 작업 디렉토리](./qwen-serve-config.md#conversations-working-directory)를 참조하십시오.

## 데몬 로그 파일

`qwen serve`는 안정적인 활성 경로에서 일반 재시작에 걸쳐 진단 레코드를 추가합니다:

```
${QWEN_RUNTIME_DIR or ~/.qwen}/debug/daemon/daemon.log
```

모든 파일 레코드에는 시작별 임의 `runId`와 데몬 PID가 포함되며, 리스너가 올라온 후에는 실제 `port=`도 포함됩니다. 각 stderr 레코드의 헤더는 `pid=`로 시작하며, 리스닝 후에는 `port=`도 포함됩니다(오류의 스택 프레임은 해당 헤더 아래에 들여쓰기 된 연속 줄로 follows). 따라서 하나의 로그 싱크를 공유하는 데몬도 PID로 필터링하면 레코드별로 추적할 수 있습니다. 성공적인 안정 소유자는 또한 심볼릭 링크를 지원하는 플랫폼에서 `debug/daemon/latest`을 `daemon.log`로 업데이트합니다. macOS/Linux에서 로테이션을 팔로우하려면:

```bash
tail -F ~/.qwen/debug/daemon/daemon.log
```

다른 플랫폼에서는 교체 후 경로명을 다시 열도록 뷰어를 구성하십시오. 이전 파일 핸들만 유지하는 뷰어는 로테이션 후에도 아카이브에 머무릅니다.

로그는 수명 주기 메시지, 라우트 오류(`route=` 및 `sessionId=` 컨텍스트 포함), ACP 자식 stderr를 캡처하며, `QWEN_SERVE_DEBUG=1`이 설정되면 추가 브리지 브레드크럼도 캡처합니다. `info` / `warn` / `error`를 통해 기록된 수명 주기 메시지, 경고 및 오류는 여전히 stderr로 전송되며, 파일 로그는 이들에 대해 **추가적**인 것이지 대체가 아닙니다. 부트 레코드는 파일 전용입니다. ACP 자식 stderr는 그렇지 않습니다. 브리지는 도착하는 대로 각 자식 라인을 stderr에 작성하며, 자식의 pid와 워크스페이스가 접두사로 붙고, 파일에도 기록합니다. 따라서 대화량이 많은 자식은 여전히 외부 캡처를 증가시키며, 이 변경은 그에 대해 아무것도 하지 않습니다.

예외는 루틴 요청별 액세스 레코드(`INFO ... request completed`)와 아래 설명된 집계 `access polls aggregated` 요약이며, 둘 다 동일한 옵트인을 가집니다. 안정 파일 로그가 정상인 동안 해당 레코드는 파일에만 기록되므로, 정상 상태 UI 폴링은 자체 로테이션이 없는 외부 캡처(`launchd`, `systemd` 또는 셸 리디렉션)를 증가시키지 않습니다. 이 레코드는 `tail -F ~/.qwen/debug/daemon/daemon.log`로 읽으십시오. 상태 400 이상의 액세스 레코드는 WARN이며 여전히 stderr에 도달합니다. 파일 로그가 저하되었을 때, 이 데몬이 폴백 패밀리에 기록할 때, 또는 `QWEN_DAEMON_LOG_FILE=0`으로 파일 로깅이 비활성화되었을 때도 모든 액세스 레코드가 stderr에 도달합니다. 데몬 실행 중 파일 사본이 거부되거나 손실된 레코드(큐 압박, 쓰기 실패, 로테이션 실패)도 stderr에 도달합니다. 프로세스 종료 시 여전히 큐에 있는 레코드는 버퍼링된 파일 쓰기와 마찬가지로 손실될 수 있으므로, kill 직전의 마지막 요청은 두 대상 모두에서 누락될 수 있습니다. stderr 쓰기가 실패하는 경우(예: 캡처의 볼륨이 가득 찬 경우)에도 마찬가지입니다. 로그 문제가 한 번이라도 보고되면, 이 데몬은 나머지 실행 동안 stderr로 액세스 레코드를 다시 미러링합니다.

정상 상태 `304 Not Modified` 폴링은 요청별로 기록되지 않고 집계됩니다. 각 재검증은 라우트별로 카운트되며, 약 1분마다 추적된 라우트당 하나의 `INFO ... access polls aggregated` 라인이 기록됩니다. 이 라인은 해당 창에서 카운트된 첫 번째 `304`부터 측정된 `polls=` 및 `windowMs=`를 포함합니다. 창당 최대 32개의 고유 라우트가 추적되며, 이를 초과하면 가장 적게 폴링된 라우트의 카운트가 단일 `route=(other routes)` 라인으로 접혀 개별적으로 표시되지 않습니다. `304` 재검증만 집계되며, 액세스 로그가 기록하는 다른 모든 상태는 여전히 요청별로 기록됩니다. 단, `GET /health`, `POST */heartbeat` 및 성공적인 `GET */events` 제외와, 초과 라인을 `access logs suppressed` 경고로 병합하는 액세스 로그의 60레코드 / 초당 2회 제한은 적용됩니다. 대기 창은 그레이스풀 종료 시에도 기록됩니다.

실패한 독립 세션 생성은 검증된 대상 `sessionId`, 실패한 `phase`, 안전한 `reason`, `dispatchState` 및 `cleanupOutcome`과 함께 `Standalone session creation failed.`를 추가합니다. 자식 생성은 자식 ID를 유지하고 검증된 부모를 `relatedSessionId`로 별도로 기록합니다. 비공개 소스 승인 또는 전송 세부 사항에 대해 세션 ID로 `source_persistence_failed` 라인을 상관관계 파악하십시오. `write_not_confirmed`은 파일시스템 원인을 식별하지 않습니다. 완료된 격리는 롤백과 구별되며, `unknown`은 정리 성공을 입증하지 않습니다. 공개 오류 코드와 재시도 동작은 변경되지 않습니다. 이 진단에는 원시 원인, 프롬프트 및 소스 페이로드가 생략됩니다.

활성 파일은 10 MiB를 초과하기 전에 로테이션됩니다. 각 패밀리는 `archive/` 아래에 4개의 아카이브를 유지하며, 각 파일 레코드는 256 KiB로 제한됩니다. 인메모리 큐는 최대 4 MiB의 미결제 파일 페이로드를 허용합니다. 따라서 큐 압박, 로테이션 실패 또는 파일시스템 실패로 파일 사본이 손실될 수 있습니다. `GET /daemon/status?detail=full`은 로거 헬스, 문제 및 삭제된 레코드/바이트 카운터를 노출합니다.

하나의 로그 네임스페이스에서는 하나의 데몬만 안정 패밀리를 소유할 수 있습니다. 동시 데몬은 `debug/daemon/runs/run-<runId>/daemon.log`에 기록하며, 시작 배너와 전체 상태에 권한 있는 경로가 포함됩니다. `runs/recent-fallback`은 최근 폴백 패밀리의 최선 노력 위치 지정자이며 아직 활성인 패밀리를 가리킬 수 있습니다. 건강한 네임스페이스는 약 100 MiB로 수렴합니다. 안정 패밀리 약 50 MiB와 비활성 폴백 패밀리 하나입니다. 활성 또는 아직 만료되지 않은 폴백 패밀리는 유지되므로, 동시 데몬이나 크래시/재시작 폭풍은 일시적으로 더 많이 사용할 수 있습니다.

하나의 런타임 디렉토리는 하나의 소유권 및 보존 네임스페이스입니다. 데몬이 독립적인 히스토리를 필요로 할 때 서로 다른 `QWEN_RUNTIME_DIR` 값을 사용하십시오. 새 데몬 로그 디렉토리는 사용자에게 비공개(`0700`)이며 새 파일은 POSIX에서 `0600`을 사용합니다. 기간 기반 만료는 없습니다.

### 비활성화

`QWEN_DAEMON_LOG_FILE=0`(또는 `false`/`off`/`no`)으로 설정하면 파일 로깅을 완전히 건너뜁니다. 이전에 stderr에 도달했던 모든 레코드는 여전히 stderr에 도달하며, 루틴 액세스 레코드도 stderr로 돌아갑니다. 이 설정은 외부 캡처의 증가를 줄이지 않고 증가시킵니다.

### 세션 디버그 로그와의 관계

세션 범위 디버그 로그(`~/.qwen/debug/<sessionId>.txt` 및 `~/.qwen/debug/latest` 심볼릭 링크)는 독립적입니다. 데몬 로그는 형제 `daemon/` 하위 디렉토리에 존재하며, 이 기능으로 인해 세션별 디버그 의미는 변경되지 않습니다.

### 외부 로테이션

활성 `daemon.log`에 외부 logrotate 규칙을 지정하지 마십시오. 데몬은 유일하게 지원되는 작성자이자 로테이터이며, 외부 이름 변경, 삭제 또는 자르기는 크기 모델을 무효화합니다. 패밀리를 변경하지 않고 레코드를 복사하거나 전송하는 것은 안전합니다. 이전 `serve-<pid>.log` 및 `serve-<pid>-<workspaceHash>.log` 파일은 변경되지 않은 상태로 유지되며 새 보존 정책에 의해 카운트되지 않습니다.