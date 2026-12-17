# 데몬 아래 채널


[데몬 모드](./qwen-serve.md)는 설정된 메시징 채널을 데몬이 관리하는 워커 프로세스로 실행할 수 있으므로, 채널의 수명 주기가 데몬을 따르고 재시작 없이 선택을 변경할 수 있습니다. 채널 설정 자체에 대해서는 [Channels](./features/channels/overview.md)를 참조하세요.

## 채널 시작 및 제어

```bash
# Start one configured channel under qwen serve
qwen serve --channel telegram

# Start several configured channels under daemon-owned workspace workers
qwen serve --channel telegram --channel feishu

# Start all configured channels
qwen serve --channel all

# Or start a token-protected daemon with no channel worker
QWEN_SERVER_TOKEN=secret qwen serve

# Enable or replace its runtime selection later
qwen channel set telegram --token secret
qwen channel set telegram feishu --token secret
qwen channel set all --token secret

# Inspect or stop daemon-managed channels
qwen channel status --daemon-url http://127.0.0.1:4170 --token secret
qwen channel stop --daemon-url http://127.0.0.1:4170 --token secret
```

이 모드는 실험적이며 데몬이 관리합니다. 독립 실행형 `qwen channel start` 명령어를 대체하지 않습니다. `--daemon-url` 없이 기존 `qwen channel start`, `stop`, `status` 동작은 독립 실행형으로 유지됩니다. `qwen serve --channel`를 사용하면 명시적 선택이 우선하며, 데몬은 수신 전에 채널 서비스 리스를 확보하고, 초기 워커가 준비되지 않으면 시작이 실패합니다. 플래그 없이 부팅하면 데몬은 신뢰하는 모든 등록된 워크스페이스에서 `serve.channels`를 복원하므로, 비 기본 워크스페이스가 시작하도록 설정된 채널은 런타임 API 호출 없이 데몬과 함께 복원됩니다. 어떤 소스에서도 채널을 선택하지 않으면, 무거운 채널 런타임은 로드되지 않은 상태로 유지되며 첫 런타임 PUT 또는 자체 `serve.channels`를 설정한 워크스페이스가 등록될 때까지 채널 서비스 리스가 확보되지 않습니다. 데몬 시작 후에 등록된 신뢰하는 워크스페이스도 자체 `serve.channels`를 복원하며, 이는 데몬 실행당 한 번만 수행됩니다. 나중에 다시 등록하더라도(제거 후 또는 신뢰가 재설정된 후) 복원이 반복되지 않으므로, 그 사이에 중지한 채널은 중지된 상태로 유지됩니다. 명시적 `--channel`로 데몬을 시작하면 이 과정이 완전히 건너뛰어지며, `qwen channel stop`(`DELETE /workspace/channel`)으로 채널을 중지하는 경우도 `qwen channel set`으로 다시 활성화할 때까지 동일합니다. 워크스페이스 등록은 호스팅을 다시 켜라는 요청이 아닙니다. 다른 인스턴스가 채널 서비스 리스를 보유하고 있어 설정 복원이 거부된 부팅은 전체 실행 동안 자동 지연 복원을 건너뛰며, 보유자의 레코드가 사라진 후에도 마찬가지입니다. 성공적인 `qwen channel set` 커밋은 후속 등록 시 자동 복원을 다시 활성화하고, 재시작은 리스를 재평가합니다. 단일 채널을 독립적으로 시작하면(`POST /workspace/channels/<name>/start`) 리스를 확보하고 해당 워커를 실행하지만 자동 복원은 다시 활성화되지 않습니다. 일시적인 "already starting" 시작 경쟁은 이 방식으로 래치되지 않으며, 런타임 리스 재확인이 이를 처리합니다. 건너뛴 각 복원은 등록한 워크스페이스에 대해 기록되며, 부팅 거부 이유가 다시 표시됩니다. 호스팅할 수 없는 이름은 건너뛰고 나머지를 유지하는 부팅 복원과 달리, 해당 이름이 목록에 포함된 지연 등록 워크스페이스는 채널을 하나도 복원하지 못하며 데몬 로그에 이유가 기록됩니다. 워크스페이스 등록은 채널이 시작될 때까지 대기하지 않습니다. 호스팅할 수 없는 워크스페이스가 나열한 채널 이름은 로그와 함께 건너뛰어지며, 다른 워크스페이스의 채널은 계속 실행됩니다. `all`은 여전히 기본 워크스페이스에만 적용됩니다. 준비된 워커가 나중에 충돌하면 데몬은 계속 실행되고 제한된 재시작 정책으로 워커를 다시 시작하며, `GET /daemon/status`에서 상태(`channel_worker_exited` 경고 포함)를 보고합니다.

자동 복원은 워커 시작 전 잘못된 시작 필드 또는 검증 또는 리스 오류를 건너뛰고, `serve.channels` 소스를 기록하며, 관련 없는 설정은 계속 적용합니다. 워커 시작 실패 후 데몬은 정리가 성공해야 계속 실행됩니다. 설정 기반 복원은 백그라운드에서 실행됩니다. 데몬은 어댑터 연결을 기다리지 않고 준비 상태가 되며, `GET /daemon/status`는 채널 워커가 `starting`에서 `running`으로 진행 중인 것을 보여주고, 전역 런타임 시작 타임아웃은 더 이상 적용되지 않습니다. 각 워커는 자체 시작 타임아웃을 유지합니다. 확인되지 않은 워커 중지는 일반적인 시작 실패 동작을 유지하며, 워커 종료가 확인되지 않는 동안 서비스 리스가 계속 유지됩니다. 명시적 `--channel` 선택은 여전히 동기적으로 시작되며 전역 런타임 시작 타임아웃의 적용을 받습니다. 건너뛰었거나 실패한 복원에 대해서는 데몬 로그를 확인하세요.

저장된 시작 이름은 비어 있으면 안 되며, 앞뒤 공백이 없어야 하고, 안전하지 않은 제어 문자나 보이지 않는 문자를 포함하면 안 됩니다. 잘못된 항목은 개별적으로 건너뛰어지며 배열 인덱스로 기록됩니다. 시작 시 이들을 트리밍하여 다른 인스턴스 이름으로 만들거나 설정을 다시 작성하지 않습니다. 채널 시작 토글은 영구 설정을 반영하며, 런타임 상태는 채널이 실행 중인지 보고합니다.

런타임 제어는 `GET`, `PUT`, `DELETE /workspace/channel`로 노출되며, SDK 헬퍼는 `getChannelWorkerControl()`, `setChannelWorkerSelection()`, `stopChannelWorker()`입니다. PUT/DELETE/reload는 엄격한 변경 게이트를 사용합니다. 신뢰된 루프백 기본 호출자는 토큰 없이 사용할 수 있지만, 다른 배포에서는 운영자 자격 증명이 필요합니다. 런타임 선택은 의도적으로 일시적입니다. PUT은 설정이나 부팅 옵션을 수정하지 않으며, 재시작 시 명시적 `qwen serve --channel` 선택으로, 그렇지 않으면 신뢰된 기본 워크스페이스의 `serve.channels`로, 둘 다 없으면 비활성화 상태로 돌아갑니다. 명시적 CLI 및 런타임 이름 선택은 트리밍되고 첫 등장 순서로 중복이 제거됩니다. 첫 번째 채널이 공유 모델 선택에 영향을 줄 수 있으므로 순서가 유지됩니다.

데몬 지원 `qwen channel set` 및 `qwen channel reload`, 그리고 `--daemon-url`와 함께 사용하는 `status` 및 `stop`은 `--open-with-auth`로 생성된 토큰을 검색할 수 없습니다. `QWEN_SERVER_TOKEN`을 사용하고 해당 클라이언트에 `--token`으로 동일한 값을 전달하거나, 인증된 열기 모드를 생략하세요.

데몬은 각 채널의 워커가 시작될 때 채널 설정(토큰, `proxy`, 채널별 `model`)을 읽습니다. 커밋된 선택을 변경하지 않고 설정을 다시 읽으려면 `POST /workspace/channel/reload`(SDK `client.reloadChannelWorker()` 또는 `qwen channel reload`)를 호출하세요. Reload은 워크스페이스 소유권을 다시 해결하고 동일한 롤백 안전 조정 경로를 통해 선택된 워커를 다시 시작합니다. `channel_control` 기능은 런타임 제어가 연결되어 있을 때 항상 존재하며, `channel_reload`는 관리자가 활성화된 동안에만 존재합니다. 저장된 스레드는 디스크에서 복원됩니다.

각 선택된 채널의 `cwd`는 등록된 워크스페이스로 해석되어야 하며, 채널은 해당 소유 워크스페이스별로 그룹화됩니다. 단일 워크스페이스 데몬은 하나의 워커를 실행하며(이전과 동일), 다중 워크스페이스 데몬(`--workspace` 반복)은 선택된 채널을 소유한 워크스페이스당 하나의 워커를 실행하며, 각 워커는 해당 워크스페이스의 cwd, `QWEN_DAEMON_WORKSPACE`, 환경 오버레이에 바인딩됩니다. 비 기본 워크스페이스에서 채널을 호스팅하려면 해당 워크스페이스의 `.qwen/settings.json`에 정의하거나(`cwd` 불필요), 워크스페이스 경로와 동일한 명시적 `cwd`를 설정하세요. 사용자/시스템 범위에서만 정의되고 `cwd`가 없는 채널은 여러 워크스페이스에서 모호합니다. 명시적 `--channel` 선택은 시작에 실패하고, 자동 복원은 소유권 오류를 기록한 후 워커 시작 전에 해당 선택을 건너뜁니다. `--channel all`은 기본 워크스페이스 전용으로 유지되며(기본 워크스페이스의 채널을 호스팅) 이름 지정 채널과 결합할 수 없습니다.

선택을 교체하면 아무것도 중지하기 전에 구성, 소유권 및 신뢰를 사전 확인합니다. 순서화된 선택이 변경되지 않은 워크스페이스 워커는 유지됩니다. 변경된 워커가 시작되지 않으면 데몬은 새 워커를 중지하고 이전 선택을 복원합니다. SIGKILL 이후에도 이전 자식이 종료된 것을 확인할 수 없으면 데몬은 PID 리스를 유지하고 중복 워커 생성을 거부합니다. 요청된 어댑터 중 하나라도 연결되면 워커는 여전히 준비된 것으로 간주됩니다. 이때 PUT은 `partial: true`를 반환하고, `/daemon/status`는 누락된 어댑터에 대해 `channel_worker_partial_connect`를 보고합니다. 데몬이 시작할 수 없었던 `serve.channels` 이름(워커 시작에 실패한 설정된 선택, 부팅이 속성을 할당할 수 없었던 이름, 또는 지연 등록의 복원이 중지된 상태로 둔 이름)은 `/daemon/status`에서 `channel_restore_failed`로 보고되며, 해당 워크스페이스의 자체 설정에 정의된 경우 해당 워크스페이스의 채널 목록에 `error`로 `lastError`와 함께 표시됩니다. 이름이 호스팅되지 않은 상태로 남는 다른 방법은 데몬 로그에만 기록됩니다.

어댑터가 `connect()`를 거부하면, 현재 워커 스냅샷에 채널, `phase: "connect"`, 선택적 어댑터 코드 및 자격 증명이 제거된 메시지가 포함된 `startupFailures` 항목이 포함될 수 있습니다. `qwen channel set`, `qwen channel reload` 및 원격 `qwen channel status --daemon-url …`는 이러한 이유를 출력합니다. 동적 set 또는 reload 중에 모든 어댑터가 실패하면 명령은 `502 channel_worker_start_failed`를 받습니다. 응답 이유는 해당 시도와 롤백 후 결과를 `state`로 설명합니다. 실패한 시도는 이후 상태 요청에 유지되지 않습니다. 워커 시작당 최대 64개의 이유가 유지되며, 어댑터 코드는 안정적인 범주가 아닌 진단용으로 취급해야 합니다. 초기 `qwen serve --channel …` 시작은 어댑터가 연결되지 않으면 여전히 종료됩니다.