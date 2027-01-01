# Managed 세션 로컬 실행


Managed local은 기본적으로 영구적인 임베디드 H2 데이터베이스를 사용하며, 명시적으로 구성하면 기존 로컬 또는 원격 MySQL 8+ 데이터베이스에 연결할 수도 있습니다. 로컬에 Java 21이 설치되어 있으면,
첫 Managed 실행 시 일치하는 Java 서버 JAR이 자동으로 다운로드됩니다.
Qwen을 실행하는 Node 실행 파일,
Hosted Harness, 네이티브 worker 진입점 및 프로덕션 WebShell을 재사용합니다. 기본적으로 사용자는 MySQL, Docker, Maven 또는 systemd를 설치할 필요가 없습니다. 선택 사항인 사전 설치 번들 런타임은
Java를 포함하며, 기본 다운로드 및 경량 에디션은 로컬 Java 21이 필요합니다.

이 모드는 실험적입니다. 구현은 arm64 및 x64에서 네이티브 macOS와 Linux를 지원합니다. 플랫폼 승인 결과는 별도로 기록되며,
패키징 대상을 제공한다고 해서 해당 플랫폼이 E2E 검증을 통과한 것은 아닙니다.
Managed 런타임 아카이브는 아래 설명대로 명시적으로 빌드되며, 일반 CLI
패키지에는 Java 페이로드가 포함되어 있지 않습니다. 선택 사항인 완전한 Managed
독립 실행형 아카이브는 모든 구성 요소를 번들합니다.

## 시작 및 중지

Managed local 지원을 포함하는 Qwen 버전을 사용하십시오. 이전 릴리스는 CLI 업그레이드가 필요하며, 런타임만 설치해서는 런처를 추가할 수 없습니다. Java 21을 설치하고
`JAVA_HOME`을 해당 홈으로 설정하거나 실행 파일을 PATH에 추가한 후 실행하십시오:

```sh
qwen serve --managed --open
```

애플리케이션 데이터를 생성하거나 서비스를 시작하기 전에, Qwen은 Java 21을 확인하고
공식 Aliyun OSS 릴리스 미러에서 `qwen-managed-agent-server-<cli-version>.jar`와 체크섬을 다운로드합니다. GitHub Release가 폴백으로 사용됩니다.
체크섬을 검증하고 `<Qwen home>/managed-runtime/<cli-version>/<platform>-<arch>/` 아래에 완전한 런타임을 원자적으로 설치합니다. 이후 실행은
네트워킹 없이 해당 캐시를 재사용합니다. 일반 Qwen 명령은 이를 다운로드하지 않습니다.
서비스 JAR만 다운로드되며, Qwen은 Java를 설치하거나 Maven을 실행하지 않습니다.
일치하는 릴리스를 사용할 수 없거나 다운로드가 실패하면 애플리케이션 데이터나 서비스 자식이 생성되지 않습니다. 나중에 재시도하거나 일치하는 런타임을 사전 설치하십시오.

오프라인 사용 또는 번들 Java의 경우, 배포 빌더로부터 일치하는
`qwen-code-managed-runtime-<platform>-<arch>.tar.gz`와 해당 `.sha256` 파일을 얻으십시오. 시작 전에 검증하고 압축을 풀십시오:

```sh
shasum -a 256 -c qwen-code-managed-runtime-darwin-arm64.tar.gz.sha256
mkdir -p "${QWEN_HOME:-$HOME/.qwen}"
tar -xzf qwen-code-managed-runtime-darwin-arm64.tar.gz -C "${QWEN_HOME:-$HOME/.qwen}"
qwen serve --managed --open
```

아카이브는 `<Qwen home>/managed-runtime/<cli-version>/<platform>-<arch>/` 아래에 설치됩니다. Qwen은 정확한 버전과 플랫폼의 디렉토리를 자동으로 검색합니다. 런타임에는 다른 Node, CLI, Harness, worker 또는 WebShell 설치가 포함되어 있지 않습니다.

더 작은 오프라인 페이로드의 경우, `qwen-code-managed-runtime-lite-<platform>-<arch>.tar.gz`를 선택하고 같은 방식으로 검증/압축 해제하십시오. 여기에는 서버 JAR과 매니페스트만 포함되어 있습니다. 새로운 버전/대상 디렉토리에 하나의 에디션을 설치하십시오. 경량 아카이브와 번들 아카이브를 겹쳐서 설치하지 마십시오. 경량 런처는 JAVA_HOME이 비어 있지 않으면 `JAVA_HOME/bin/java`를 사용하고, 그렇지 않으면 PATH에서 첫 번째 실행 가능한
`java`를 사용합니다. Java 21이 특별히 필요하며 애플리케이션 상태를 생성하기 전에 실행 파일을 확인합니다. 잘못된 JAVA_HOME은 PATH에 다른 작동하는 Java가 있더라도 오류입니다. 예:

```sh
JAVA_HOME=/absolute/java-21-home qwen serve --managed --open
```

macOS에서 JAVA_HOME은 일반적으로 `Contents/Home`로 끝납니다. 누락되거나 호환되지 않는
Java는 JAR 다운로드 전에 설치/구성 오류를 발생시키며, Qwen은 Java를 다운로드하지 않습니다.
번들 에디션은 항상 자체 Java를 사용하며 페이로드가 손상된 경우 머신의 Java로 폴백하지 않습니다.

선택 사항인 완전한 `qwen-code-managed-local-<platform>-<arch>.tar.gz`도
작동합니다. 압축을 풀고 `./qwen-code/bin/qwen serve --managed --open`을 실행하십시오.

프론트도어 데몬은 기본적으로 `127.0.0.1:4170`에 바인딩됩니다. 사용 가능한 포트를 사용하려면 `--port 0`을 사용하거나 고정 포트를 선택하십시오. 터미널을 열어 두십시오. Ctrl+C는 일반 데몬, Java 서비스 및 Harness를 종료합니다. systemd는 운영자가 관리하는 배포에 대해 선택 사항이며 이 명령에서 사용되지 않습니다.
점유된 공개 포트는 일반 데몬의 유계된 근접 포트 재시도를 따릅니다. 런처가 출력한 브라우저 주소를 사용하십시오.

### 프론트도어 데몬 옵션(원격 바인딩, HTTPS, 인증, 워크스페이스, 튜닝)

기존 `qwen serve` 프론트도어 호출은 외부 역방향 프록시 없이 `--managed`를 직접 추가할 수 있습니다. 예:

```sh
QWEN_SERVER_TOKEN=your-frontdoor-token \
qwen serve --managed \
  --hostname 0.0.0.0 \
  --port 4170 \
  --tls-cert /path/to/cert.pem \
  --tls-key /path/to/key.pem \
  --allow-origin https://app.example \
  --workspace /path/to/primary-repo \
  --workspace /path/to/secondary-repo \
  --max-sessions 64 \
  --memory-budget-mb 8192 \
  --managed-approval-mode auto-edit
```

- **네트워크 및 TLS**: `--hostname`(루프백이 아닌 `0.0.0.0`, LAN IP 또는 `::` 포함), `--tls-cert`, `--tls-key` 및 `--allow-origin`은 융합된 프론트도어 리스너에만 적용됩니다. Java 제어 플레인, Hosted Harness 및 임베디드 Runtime Broker는 항상 `127.0.0.1` 루프백에 고정됩니다.
- **인증**: 프론트도어 베어러 토큰 우선순위는 `--token` > 비어 있지 않은 `QWEN_SERVER_TOKEN` > `state.json`의 지속된 `publicToken`입니다. 프론트도어 토큰을 재정의해도 `state.json`이 수정되지 않습니다. 루프백이나 원격 인터페이스에 바인딩되든, 융합된 프론트도어는 항상 `requireAuth: true`를 적용합니다(`--no-require-auth`는 거부됨). Java 서명 키와 내부 자격 증명은 프론트도어를 떠나지 않습니다.
- **다중 워크스페이스**: `--workspace`(반복 가능; 첫 번째가 기본, 기본값 `process.cwd()`)는 로컬 데몬 워크스페이스만 등록합니다. Managed 워크스페이스는 `--workspace`를 자동으로 가져오지 않습니다. UI에서 기존 디렉토리를 Managed에 명시적으로 추가하십시오.
- **프론트도어 튜닝**: 일반적인 데몬 옵션인 `--event-ring-size`, `--event-ring-max-bytes`, `--compacted-replay-max-bytes`, `--max-journal-events`, `--max-journal-bytes`, `--max-sessions`, `--max-total-sessions`, `--max-sessions-per-child`, `--max-pending-prompts-per-session`, `--max-connections`, `--max-sse-connections`, `--load-admission` / `--no-load-admission`, `--memory-budget-mb`, `--memory-pressure-mode`, `--child-heap-mode`, `--initialize-timeout-ms`, `--session-restore-timeout-ms`, `--session-reap-interval-ms`, `--session-idle-timeout-ms`, `--session-prompt-settled-close-grace-ms`, `--writer-idle-timeout-ms`, `--channel-idle-timeout-ms`, `--prompt-deadline-ms`, `--permission-response-timeout-ms`, `--openai-logging-dir`, `--conversations-dir`, `--mcp-client-budget`, `--mcp-budget-mode`, `--rate-limit*` 및 `--token-qr` / `--no-token-qr`는 프론트도어 데몬으로 전달됩니다. 튜닝 경계, 호스트 이름 구문 및 TLS 인증서/키 읽기 가능성은 상태 디렉토리가 잠기거나 비공개 서비스가 생성되기 전에 검증됩니다.
- **승인 모드**: `--managed-approval-mode`는 Managed Hosted 세션의 배포 기본값을 구성합니다(`default` 또는 `auto-edit`, 기본값 `default`). Managed 로컬은 Hosted 워크스페이스 shell을 활성화하므로 `yolo`는 배포 기본값으로 거부됩니다. 필요한 경우 WebShell에서 세션별로 전체 접근(`yolo`)을 선택하십시오.
- **충돌 모드 거부**: `--profile`, `--no-web`, `--no-require-auth`, `--no-http-bridge`, `--managed-web-config`, `--oauth-config`, `--experimental-paired-engines`, `--managed-runtime-broker-*`, `--local-control`, `--join`, `--agent-host-*`, `--channel` 및 `--enable-session-shell`은 `--managed`와 함께 사용할 수 없습니다.

### 순수 Managed 로컬 모드(`--managed-only`)

Managed Local이 레거시 Node Daemon을 대체하고 두 트랙을 나란히 실행하지 않으려면, `--managed`와 함께 `--managed-only`를 전달하십시오:

```sh
qwen serve --managed --managed-only --open
```

- **사용 시기**: 레거시 `WorkspaceRegistry`가 없고, 레거시 ACP 브리지가 없으며, `~/.qwen/projects` JSONL 스캐닝이 없는, 더 낮은 메모리 사용량의 단일 트랙 Managed 전용 WebShell을 원할 때 권장됩니다.
- **이중 트랙 `--managed`와의 차이점**:
  - 전체 Node 로컬 데몬 대신 경량 순수 Managed 로컬 게이트웨이를 시작합니다(`Mode: managed-only (no legacy local daemon)`).
  - WebShell은 Managed 전용 탐색 표면을 렌더링하고 사이드바에 컴팩트한 **Local service status** 아이콘 버튼이 포함되어 Java 준비 상태, Hosted Harness 상태, H2/MySQL 스토리지, 내구성 worker, 리스 인계 및 편집된 테일 로그를 검사할 수 있습니다(외부 `--managed-web-config` 게이트웨이는 로컬 진단을 노출하지 않음).
  - `qwen daemon` 검색 및 상태 프로브 호환성을 유지합니다(검색 레코드의 `/health`, `/daemon/status` 및 `managedLocal.managedOnly: true`).
- **지원되는 플래그**: `--managed`, `--managed-only`, `--managed-data-dir`,
  `--managed-approval-mode`, `--managed-db-url`, `--managed-db-username`,
  `--managed-db-password`, `--managed-db-password-file`, `--port`,
  `--hostname`, `--tls-cert`, `--tls-key`,
  `--allow-origin`, `--token`, `--require-auth`, `--web`, `--open`,
  `--no-open`, `--open-with-auth`, `--no-open-with-auth`, `--token-qr`, 및
  `--no-token-qr`. `--managed` 없이 `--managed-only`를 전달하면 즉시 실패하며, 레거시 로컬 데몬 플래그(`--workspace`,
  `--conversations-dir`, `--openai-logging-dir`, `--max-sessions`,
  `--event-ring-*`, `--memory-budget-mb`, `--rate-limit*` 등)는 레거시 로컬 데몬이 시작되지 않으므로 실패 시 닫힙니다.

이 하나의 명령으로 일반 데몬과 Managed Agent가 모두 시작됩니다. 동일한
WebShell은 일반 및 Managed 워크스페이스와 세션을 Workspaces 아래에 함께 나열하며, Managed 워크스페이스에는 Managed 라벨이 표시되고 실행 모드 탭은 없습니다. 새 세션은 선택한 워크스페이스나 대화를 따릅니다. 로컬 세션은 구성된 `--workspace` 디렉토리를 사용하며(생략 시 실행 디렉토리 사용), Managed 세션은 애플리케이션이 생성한 Workspaces 또는 명시적으로 가져온 로컬 프로젝트를 사용합니다. 둘 다 동일한 인증된 브라우저 origin을 사용하므로
두 번째 데몬 명령이나 브라우저 페이지가 필요하지 않습니다.

**Add workspace**에서 제출하기 전에 **Local (daemon)** 또는 **Managed (Managed Agent)**를
선택하십시오. 선택은 기본적으로 현재 대화의 서비스로 설정됩니다.
워크스페이스 행과 **New session**은 해당 서비스를 표시하며, 새 세션은 선택한 워크스페이스를 상속합니다. 데몬의 기존 SSH 워크스페이스 지원은 계속 사용 가능하며, Managed SSH 등록은 이 공유 대화 상자에 통합되지 않습니다.

터미널은 토큰 프래그먼트가 포함된 브라우저 URL을 출력합니다. 이를 프론트도어 비밀번호로 취급하십시오. 브라우저는 토큰을 사용하여 모든 API 요청을 인증하며, Java 서명 키와 내부 자격 증명은 브라우저에 전달되지 않습니다. 원격 바인딩(`--hostname 0.0.0.0`)의 경우 `--tls-cert` 및 `--tls-key`와 함께 사용하여 HTTPS / WSS를 구성하면 전송 중 자격 증명이 암호화되고 브라우저 보안 컨텍스트 API가 작동합니다. 헤드리스 머신의 경우 `--open`을 생략하고 출력된 URL을 수동으로 여십시오(또는 `--open-with-auth`를 전달하여 프래그먼트 URL을 출력).

전체 shell의 Mobile access / Local Control 페어링 리스너(`--local-control`)는 Managed 부팅과 통합되지 않으며 `--managed`와 함께 사용하면 거부됩니다. 다른 장치에서 통합 페이지에 접근하려면 `--hostname` 및 `--tls-cert`/`--tls-key`로 기본 프론트도어를 직접 바인딩하십시오. 일반 데몬은 기존 Local Control 동작을 유지합니다.

Harness는 일반 Qwen 모델 구성 및 제공자 자격 증명을 사용합니다.
첫 프롬프트를 보내기 전에 일반 Qwen CLI 설정을 사용하여 모델을 구성하십시오. Files와 Shell은 기본적으로 `default` 승인 모드를 사용하며(`--managed-approval-mode auto-edit`를 통해 `auto-edit`로 구성 가능), Managed UI는 승인이 필요한 작업 전에 승인을 요청합니다.

shell 기능을 갖춘 Managed 세션은 **Terminal**도 제공합니다. 브라우저는 일회성 티켓을 얻고 동일한 인증된 로컬 정문을 통해 연결됩니다. 이것은 모델 도구가 아닌 인간용 shell입니다: 승인된 운영자는 서버 OS 계정으로 명령별 모델 승인 없이 임의 명령을 실행할 수 있습니다. 로컬 worker에는 컨테이너 격리가 없으므로, 런처는 해당 계정을 신뢰할 수 있는 운영자만 사용해야 합니다. 이 로컬 런처는 항상 Terminal을 활성화하며 옵트아웃을 제공하지 않습니다. 나머지 로컬 제어는 Terminal 활성화 여부가 아니라 출력된 페이지와 해당 베어러 토큰에 도달할 수 있는 주체에 달려 있습니다. 모델 작업에 대한 shell 승인은 터미널 권한 부여가 아닙니다.

재시작 후 기존 세션을 계속하려면 이전 SQL writer 리스가 만료될 때까지 기다려야 할 수 있습니다(기본값 60초). 원래 데이터 디렉토리를 유지하고 해당 간격 후에 재시도하십시오. 프로세스를 재시작해도 소유권이 지워지지 않습니다.

### `qwen daemon`을 사용한 백그라운드 수명 주기

포그라운드 터미널을 열어 두는 대신, `qwen daemon`으로 로컬 Managed Agent 인스턴스를 백그라운드에서 실행하고 관리할 수 있습니다:

```sh
# 백그라운드에서 시작하고 준비될 때까지 대기(루프백은 기본적으로 state.json 토큰 사용)
qwen daemon start --managed --wait

# 선택 사항: 사용자 지정 데이터 디렉토리, 승인 모드 및 외부 MySQL 구성
qwen daemon start --managed \
  --managed-data-dir /absolute/private/data \
  --managed-approval-mode auto-edit \
  --managed-db-url 'jdbc:mysql://127.0.0.1:3306/qwen_managed_agent?useSSL=false&allowPublicKeyRetrieval=true' \
  --managed-db-username qwen_managed \
  --managed-db-password-file /absolute/path/mysql.pw \
  --port 4170 \
  --wait

# 실행 중인 데몬 검사([managed-local] 또는 [managed-local:only], --detail은 db=h2|mysql(...) 표시, --json에 전체 메타데이터)
qwen daemon status
qwen daemon status --detail
qwen daemon status --json

# 프론트도어, Java 서버 또는 Hosted Harness 로그 추적 또는 팔로우
qwen daemon logs --port 4170 --source daemon --follow
qwen daemon logs --port 4170 --source server --lines 100
qwen daemon logs --port 4170 --source harness --follow

# 정상 종료(프론트도어 + 순차적 Harness 및 Java 종료를 포함하는 75초 정상 종료 창)
qwen daemon stop --port 4170

# 기록된 포트, 호스트 이름, 데이터 디렉토리, 승인 모드 및 워크스페이스를 재생하면서 제자리에서 재시작
# (MySQL 인스턴스는 바인딩 대상과 일치하는 --managed-db-* 플래그, QWEN_MANAGED_LOCAL_DB_* 또는 managed.database 설정이 필요함)
qwen daemon restart --port 4170
```

- **인증**: 루프백(`127.0.0.1`, `::1`, `localhost`)에서 `qwen daemon start --managed`
  및 `qwen daemon restart`는 `--token` / `QWEN_SERVER_TOKEN` 생략을 허용하고
  `state.json`의 지속된 `publicToken`을 재사용합니다. 비루프백 바인딩
  (`--hostname 0.0.0.0` 등)에서는 명시적 `--token` 또는 `QWEN_SERVER_TOKEN`이
  여전히 필요합니다. `--save-token` 전달은 항상 명시적 토큰이 필요합니다.
- **데이터베이스 구성 및 위생**: `qwen daemon start --managed`
  와 `qwen daemon restart` 모두 `--managed-db-url`, `--managed-db-username`,
  `--managed-db-password` 및 `--managed-db-password-file`을 허용합니다(상대적 비밀번호
  파일 경로는 호출자의 작업 디렉토리를 기준으로 해석되며, CLI
  `--managed-db-password`는 프로세스 목록 경고를 내보내면서 자식 `argv` 대신
  `QWEN_MANAGED_LOCAL_DB_PASSWORD`를 통해 분리된 자식에게 전달됩니다). 설정의 상대적 `managed.database.passwordFile`은
  분리된 인스턴스의 작업 디렉토리(이중 트랙의 경우 기본
  `--workspace`, `--managed-only`의 경우 호출자 디렉토리)를 기준으로 해석되므로
  절대 경로를 권장합니다. 호스트 `QWEN_MANAGED_LOCAL_DB_*` 변수는
  분리된 Managed 프로세스로 보존되는 반면, 부모 세션 및 비공개
  속성 마커는 제거됩니다.
- **안전 가드**: 검색 레코드는 비밀이 아닌 데이터베이스 메타데이터
  (`databaseEngine`, 삭제된 `databaseTarget` 및 비밀번호 설정 여부)만 저장하며
  토큰, 서명 키 또는 데이터베이스 자격 증명은 절대 저장하지 않습니다.
  `daemon start --managed`는 생성 전에 MySQL 구성을 검증하고
  이미 활성 상태인 `dataDirectory`에 대해 두 번째 인스턴스 생성을 거부합니다.
  `daemon restart`는 라이브 데몬을 중지하기 전에 MySQL 구성, 대상 호환성, 비밀번호
  보호 및 읽기 전용 스토리지 메타데이터/디렉토리 호환성을 검증합니다
  (따라서 대체 자격 증명이 없거나, 다른 카탈로그를 가리키거나, 빈 비밀번호가
  비밀번호로 보호된 인스턴스를 대체하거나, 업그레이드 전 레코드의 MySQL
  바인딩이 디스크에만 있고 명시적 빈 비밀번호 소스 없이 생략된 비밀번호로 재시작하거나, 기록된 데이터 디렉토리가 심볼릭 링크 또는
  비디렉토리이거나, 해석된 비밀번호에 NUL 바이트가 포함되거나, 기록된
  스토리지 메타데이터가 손상되었거나 H2에 속하는 경우 MySQL 데몬이 중지되지 않음), HTTPS 인스턴스를 거부하며,
  해당 데몬이 호스팅하는 shell 내부에서 호출된 자체 종료 재시작을 거부합니다. `daemon logs --source server|harness`는 심볼릭 링크된 디렉토리
  또는 로그 파일을 거부합니다.

## 워크스페이스 및 영구 데이터

기본 개인 데이터 디렉토리는 `<Qwen home>/managed-local`이며, 일반적으로
`~/.qwen/managed-local`입니다. 다음으로 재정의할 수 있습니다:

```sh
qwen serve --managed --managed-data-dir /absolute/private/data --open
```

디렉토리는 모든 프로젝트 Git worktree 외부에 있어야 하며(`~/` 경로는 홈 디렉토리를 기준으로 확장됨), 홈 디렉토리나 Qwen 홈 디렉토리 자체가 될 수 없고, `.git` 메타데이터 디렉토리 내부에 있을 수 없으며, 플랫폼 경로 목록 구분자(POSIX에서는 `:`, Windows에서는 `;`)를 포함해서는 안 됩니다. 홈 디렉토리 자체(`~/.git`)나 심볼릭 링크가 아닌 `~/.qwen`(`~/.qwen/.git`)에 Git 메타데이터(예: dotfiles 저장소)가 포함되어 있는 경우, 그 아래 추적되지 않는 데이터 디렉토리는 허용되며 비공개 `.gitignore`(`*`) 및 `GIT_CEILING_DIRECTORIES`로 자동 격리됩니다. 인덱스에서 추적되는 데이터, `HEAD`, 모든 브랜치, 태그, 원격 ref, 도달 가능한 기록 또는 의사 ref(예: `git reset --hard`가 복원할 수 있는 경로) 및 프로젝트 저장소는 계속 거부됩니다. 현재 추적을 제거해도 도달 가능한 기록이 지워지지 않으므로, 해당 경로가 커밋된 적이 있다면 해당 기록을 다시 작성하거나 다른 데이터 디렉토리를 선택하십시오. 한 번에 하나의 런처만 사용할 수 있으며, Java도 배타적인 데이터베이스 파일 잠금을 유지합니다. 개인 서비스 포트와 자격 증명은 재시작 시에도 안정적으로 유지됩니다. 다른 애플리케이션이 점유한 개인 포트는 시작 실패를 유발합니다. 지속된 사실을 편집하기보다는 다른 새로운 데이터 디렉토리를 선택하거나 충돌하는 서비스를 중지하십시오.

시작 시 기존 멱등 Workspace API를 통해 애플리케이션 소유의 기본 워크스페이스와 OWNER 권한이 생성됩니다. 기존 로컬 프로젝트를 사용하려면
**Workspace → Choose existing directory**를 열고 절대 경로를 탐색하거나 입력한 후 폴더를 추가하십시오. 서비스가 OWNER 접근 권한을 부여하고 기존 파일을 그대로 유지합니다. 새 작업은 선택한 프로젝트에서 시작됩니다. 새 가져오기는 공유되는 외부 디렉토리입니다: 독립적인 로컬 설치는 부모를 전송하거나 기존 전역 스토리지 마커를 교체하지 않고도 동일한 프로젝트를 가져올 수 있습니다. 부모는 각 설치 내에서 공유 탐색 및 worktree 레이아웃 경계로 남습니다. 빈 워크스페이스를 생성할 수도 있습니다.

시작 디렉토리(또는 명령줄에서 전달된 `--workspace` 디렉토리)는 로컬 세션에서만 사용 가능하며 자동으로 Managed 스토리지에 가져오지지 않습니다. Managed용 로컬 프로젝트는 UI에서 명시적으로 선택하십시오. 새 가져오기 메타데이터는 `runtime/imported-projects/<storage ID>/.qwen-managed-storage.json` 아래에서 설치에 비공개이며, 완전한 Managed 데이터 디렉토리와 함께 보존하십시오. 기존 가져오기 및 애플리케이션 소유 스토리지는 이전 마커 계약을 유지합니다. 해당 마커를 편집, 삭제, 스태시 또는 커밋하지 마십시오. 가져온 프로젝트 파일은 개인 Managed 데이터 디렉토리 외부에 유지되며 자체 백업이 필요합니다.

공유 프로젝트는 독립 터미널과 동일한 편집 충돌을 허용합니다. 편집을 격리하려면 독립 worktree를 사용하십시오. 전체 스토리지 마이그레이션, 물리적 복구 및 배타적 파일 기록 되감기는 새로운 공유 가져오기에 사용할 수 없습니다. 이 설치의 자체 런타임 프로세스 복구는 계속 사용할 수 있습니다. 이전 가져오기는 자동으로 변환되지 않습니다. [공유 프로젝트 디자인](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-28-managed-local-shared-projects.md)을 참조하십시오.

로컬 세션 기록은 계속 일반 Qwen 스토리지를 사용합니다. Managed 데이터 디렉토리와 분리되어 있으며 Managed 전용 백업에 포함되지 않습니다.

`state.json`, `database/`, `runtime/`, `worker-home/` 및 `workspaces/`를 포함하여 완전한 데이터 디렉토리를 함께 보존하십시오. 파일시스템 백업을 만들기 전에 활성 작업을 완료 또는 취소하고, 세션을 닫은 후 애플리케이션을 중지하십시오. 내구성 있는 원래 worker는 제어 플랜 종료 후에도 생존할 수 있습니다. 모든 워크스페이스 writer가 중지되었는지 확인하십시오. 알 수 없는 실행은 오프라인 백업 전에 기존 원래 소유자 복구 절차가 필요합니다. 자격 증명, 데이터베이스, worker 기록 및 워크스페이스 ID는 동일한 설치에 속합니다. 하위 집합만 복원하면 복구가 제한될 수 있습니다. 시작 시 누락된 마커가 재생성되거나 손상된 자격 증명이 교체되지 않습니다. 서비스 진단은 `logs/`에 있습니다.

macOS는 네이티브 worker와 동일 부트 내구성 인수를 지원합니다. 신뢰할 수 있는 전체 호스트 재부팅 복구는 로컬 런처에서 비활성화되어 있습니다. 알 수 없는 도구 결과는 기존 원래 소유자 복구 규칙을 유지하며 무작위로 리플레이되지 않습니다. 이 모드는 자동 로그인 시간 시작을 추가하거나 노트북 절전을 방지하지 않습니다.

## 외부 또는 로컬 MySQL 데이터베이스 사용(선택 사항)

기본적으로 `qwen serve --managed`는 `<dataDir>/database/managed.mv.db` 아래에 있는 임베디드 H2
파일 데이터베이스에 제어 플레인 상태를 저장합니다. 기존 로컬,
Docker, LAN 또는 클라우드 MySQL 8+ 인스턴스를 사용하려면 먼저 전용 빈
애플리케이션 데이터베이스와 사용자를 준비하십시오:

```sql
CREATE DATABASE qwen_managed_agent
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'qwen_managed' @'%' IDENTIFIED BY 'replace-with-strong-password';
GRANT ALL PRIVILEGES ON qwen_managed_agent.* TO 'qwen_managed' @'%';
GRANT SELECT ON performance_schema.user_variables_by_thread TO 'qwen_managed' @'%';
FLUSH PRIVILEGES;
```

그런 다음 **전용 `--managed-data-dir`**와 함께 `qwen serve --managed`를 시작하십시오(H2 또는 다른 MySQL
카탈로그용으로 이전에 초기화된 데이터 디렉토리를 재사용하지 마십시오). 루프백 및 원격 `jdbc:mysql://` / `jdbc:mysql+srv://` URL이
모두 지원되며, Java 제어 플레인은 서명된 인증 및 로컬 프로세스 worker와 함께 여전히 `127.0.0.1`에만 바인딩되고,
`STRICT_TRANS_TABLES`, `READ COMMITTED`, 유계 타임아웃 및 Connector/J
문 캐시를 자동으로 구성합니다.

### 구성 소스 및 우선순위

우선순위는 **CLI 플래그 > 전용 환경 변수 > `~/.qwen/settings.json`(`managed.database`) > 임베디드 H2**입니다.
호스트의 주변 `SPRING_DATASOURCE_*` 환경 변수는 계속 삭제되므로 관련 없는 Spring 프로젝트가 Managed 로컬 스토리지를 리디렉션하지 않습니다.

1. **CLI 플래그 + 환경 변수(일회성 또는 스크립트 실행에 권장)**:

   ```sh
   QWEN_MANAGED_LOCAL_DB_PASSWORD='replace-with-strong-password' \
   qwen serve --managed \
     --managed-data-dir ~/.qwen/managed-local-mysql \
     --managed-db-url 'jdbc:mysql://127.0.0.1:3306/qwen_managed_agent?useSSL=false&allowPublicKeyRetrieval=true' \
     --managed-db-username qwen_managed \
     --open
   ```

   또는 소유자 전용(`chmod 600`) 파일에서 `--managed-db-password-file /path/to/mysql.pw`(또는
   `QWEN_MANAGED_LOCAL_DB_PASSWORD_FILE`)로 비밀번호를 로드하십시오. `--managed-db-password`도
   지원되지만, CLI 인수가 프로세스 목록에서 보이므로 stderr 경고를 내보냅니다.

2. **전용 환경 변수**:
   - `QWEN_MANAGED_LOCAL_DB_URL`
   - `QWEN_MANAGED_LOCAL_DB_USERNAME`
   - `QWEN_MANAGED_LOCAL_DB_PASSWORD`(`*_FILE`과 상호 배타적)
   - `QWEN_MANAGED_LOCAL_DB_PASSWORD_FILE`

3. **운영자 설정(`~/.qwen/settings.json`)**:

   ```json
   {
     "managed": {
       "database": {
         "url": "jdbc:mysql://127.0.0.1:3306/qwen_managed_agent",
         "username": "qwen_managed",
         "passwordEnv": "MY_MYSQL_PASSWORD"
       }
     }
   }
   ```

   `managed.database`는 `url`, `username` 및 상호 배타적인 비밀번호 소스 하나(`passwordEnv`, `passwordFile` 또는 `password`)를 지원합니다.
   `managed.javaHome`과 마찬가지로, `managed.database`는 User/System 범위로 제한되며 저장소의 `.qwen/settings.json`에 설정되면 무시됩니다.

### MySQL 모드의 가드레일 및 백업

- **자격 증명은 JDBC URL에 임베드하면 안 됩니다**: `userinfo @host` 및
  `user=`/`password=` 쿼리 매개변수는 거부됩니다. 대신 전용 사용자 이름/비밀번호 옵션을 통해 자격 증명을 전달하십시오.
- **하나의 데이터 디렉토리에서 H2/MySQL 혼합 불가**: `storage-meta.json`은
  바인딩된 데이터베이스 엔진과 삭제된 대상(`mysql://host:port/database`)을 기록합니다.
  H2 디렉토리를 MySQL 모드로 다시 열거나, MySQL 디렉토리를 H2 모드로 다시 열거나, 같은 `--managed-data-dir`에서 MySQL 카탈로그를 전환하려고 하면
  워크스페이스, `state.json` 및 내구성 worker가 일관되게 유지되도록 실패 시 닫힙니다.
- **백업 및 스키마 업그레이드**: Flyway는 빈 카탈로그를 자동으로 초기화하고 시작 시 증분 스키마 업그레이드를 적용합니다(다운그레이드는 지원되지 않음). MySQL 모드에서는 자동 H2 파일 스냅샷이 건너뛰어지므로 Managed 데이터 디렉토리와 함께 `mysqldump`로 MySQL 카탈로그를 백업하십시오.
- **자동 H2 → MySQL 마이그레이션 없음**: 기존 H2 데이터는 자체 데이터 디렉토리에서 변경되지 않은 상태로 유지되며, MySQL은 자체 카탈로그와 데이터 디렉토리에 대해 시작됩니다.

## 배포 빌드

이 명령은 최종 사용자가 아닌 릴리스 빌더를 위한 것입니다. Node 22+, Java 21 및 Maven 3.8.9+를 사용하여 동일한 체크아웃에서 CLI와 Java 서버를 빌드하십시오:

```sh
corepack pnpm install --frozen-lockfile
npm run build
npm run typecheck
npm run bundle
npm run prepare:package
mvn -f packages/sdk-java/qwencode/pom.xml -DskipTests -Dgpg.skip=true install
mvn -f packages/managed-agent-server/pom.xml verify
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --jre-home /verified/java-21-home \
  --out-dir /output/managed-runtime
```

런타임 빌더는 이 체크아웃의 일치하는 서버 JAR, Java 런타임 및 CLI 버전만 필요로 합니다. 빌드된 CLI 자산이나 Node 아카이브가 필요하지 않습니다. 기본적으로 CLI의 `dist/` 자산 외부인 `packages/managed-agent-server/server/target/managed-runtime`에 씁니다. 런타임 아카이브와 아카이브별 `.sha256` 파일을 생성합니다. 일반 CLI는 별도로 빌드/릴리스됩니다.

경량 런타임은 `--jre-home` 대신 `--without-jre`를 사용하여 동일한 서버 JAR로 빌드하십시오:

```sh
npm run package:managed-runtime -- \
  --target darwin-arm64 \
  --server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --without-jre \
  --out-dir /output/managed-runtime
```

이것은 `qwen-code-managed-runtime-lite-darwin-arm64.tar.gz`와 체크섬을 생성합니다. 경량 빌더는 Java 입력이 필요하지 않습니다. 선택 사항인 완전한 배포의 경우:

```sh
npm run package:standalone -- \
  --target darwin-arm64 \
  --node-archive /verified/node-v22-darwin-arm64.tar.gz \
  --managed-server-jar packages/managed-agent-server/server/target/qwen-managed-agent-server-0.1.0-alpha-exec.jar \
  --managed-jre-home /verified/java-21-home \
  --out-dir /output/managed-local
```

`bin/java`, `lib/modules`, `release` 및 `legal/`을 포함하는 완전한 추출된 런타임 홈을 사용하십시오. macOS JRE는 이를 `Contents/Home` 아래에 배치할 수 있습니다. 빌더는 Java 메이저 버전, OS 및 아키텍처를 확인하고 라이선스를 포함하며 서버 SHA-256과 일치하는 CLI 버전을 페이로드 매니페스트에 기록합니다. 완전한 독립 실행형은 `lib/managed-runtime/`을 사용하고 `SHA256SUMS`를 생성합니다. 빌드 전에 런타임 입력의 게시자 체크섬을 검증하십시오. Windows 및 Bun managed 실행은 거부되며, 런처는 Node 22+가 필요합니다.

명시적 런타임 위치의 경우,
`QWEN_MANAGED_LOCAL_RUNTIME_DIR=/absolute/managed-runtime`는 로컬 CLI가 `manifest.json`과 `server.jar`(번들 에디션의 경우 `jre/` 포함)를 포함하는 디렉토리를 직접 가리키도록 합니다.
이는 동일한 위치의 페이로드와 버전이 지정된 Qwen-home 설치보다 우선합니다. 기존 동일한 위치의 페이로드는 Qwen-home 설치보다 우선합니다. 선택한 유효하지 않거나 불완전한 페이로드는 다른 것으로 교체되지 않습니다. 누락된 명시적으로 선택된 페이로드, 잘못된 CLI 버전, 대상, Java 메이저 버전 또는 서버 체크섬은 자식이 시작되기 전에 실패합니다. 누락된 기본 캐시만 JAR 설치를 트리거하며, 기존 손상된 페이로드는 교체되지 않습니다. Maven은 애플리케이션 시작 시 실행되지 않습니다.

## 첫 사용 JAR 게시

`Release Managed server runtime` 워크플로는 이미 게시된 CLI 릴리스 태그에서 빌드되며, 해당 소스 수정의 SDK와 서버를 사용합니다. 수동 실행은 `main`에서 디스패치되어야 하며 기본값은 모의 실행입니다. CLI와 Java 모듈을 검증하고, `central-release` 프로필을 빌드하며, JAR과 체크섬을 워크플로 아티팩트로 유지하면서 공개 저장소를 변경하지 않습니다. 워크플로는 `-exec.jar` 빌드 출력이 존재하면 선택하고, 이전 태그의 경우 메인 JAR로 폴백합니다. 공개 버전 JAR 이름은 변경되지 않습니다.

모의 실행을 검증한 후, 릴리스 운영자는 보호된 `production-release` 환경을 통해 `dry_run=false`로 동일한 태그를 실행할 수 있습니다. 워크플로는 서버 아티팩트 버전을 CLI 버전으로 설정하고, 검증된 실행 가능한 JAR과 `.sha256`을 해당 GitHub Release 및 기존 버전 OSS 미러를 통해 게시하며, 스테이징된 바이트에 대해 두 공개 다운로드 채널을 모두 확인합니다. 기존 자산은 바이트 단위로 비교되며 다른 내용으로 교체되지 않습니다. 게시된 CLI 릴리스 이벤트도 이 워크플로를 자동으로 실행합니다.

런타임 배포는 기존 OSS 업로드 자격 증명과 GitHub 릴리스 접근이 필요합니다. Central 게시 자격 증명이나 GPG 개인 키가 필요하지 않으며, Central에서 서버 좌표를 확인, 게시 또는 대기하지 않습니다. Maven은 SDK와 서버를 완전히 빌드하고 검증하며, 일반 종속성 해결을 포함합니다. 기존 `central-release` 프로필은 필요 시 서명된 Maven 게시에 별도로 사용될 수 있으며, 해당 작업은 런타임 전달을 게이트하지 않습니다.

CLI는 Maven Central이 아닌 OSS/GitHub에서 다운로드합니다. SDK를 별도의 사용자 종속성으로 해결하지 않습니다. 실행 가능한 서버 JAR에 Java 종속성이 포함되어 있습니다. 런타임 자산은 첫 사용 다운로드가 성공하기 전에 정확한 CLI 릴리스에 대해 존재해야 합니다. 이 PR의 로컬 검증은 해당 자산을 게시하거나 프로덕션 릴리스 환경을 우회하지 않습니다.

소유권 경계 및 검증 기준에 대한 이중 언어 [디자인](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-20-managed-local-serve.md), [순수 Managed 로컬 모드 디자인](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-12-18-managed-local-managed-only.md) 및 운영자 지향 MySQL 배포에 대한 [Java 서버 참조](https://github.com/QwenLM/qwen-code/blob/main/packages/managed-agent-server/README.md)를 참조하십시오.