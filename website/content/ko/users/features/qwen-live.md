# Qwen Live (실시간 음성)

Qwen Live는 Web Shell에서 제공하는 실험적 실시간 음성 대화 기능입니다. 사용자가 말하면 `qwen3.5-omni-plus-realtime`과 같은 Realtime(음성 대 음성) 모델이 소리 내어 응답합니다. 푸시 투 토크나 타이핑이 필요 없습니다. 요청에 도구나 더 복잡한 작업이 필요하면 Realtime 모델이 작업을 Qwen Code 에이전트에 전달하고, 에이전트의 진행 상황이 계속 활성화된 통화로 스트리밍됩니다. 말하는 동안에도 작업을 유도하거나 중단할 수 있습니다.

Qwen Live는 받아쓰기가 아닙니다. Realtime 모델이 대화를 관리하며 백엔드 실행이 유용할지 판단합니다. 음성-텍스트 프롬프트 입력은 [Voice Input](./voice-input.md)을 참조하세요.

## 요구 사항

- Web Shell이 활성화된(`--no-web` 없이 `qwen serve`) 데몬과 ACP HTTP 인터페이스가 활성화되어 있어야 합니다(기본적으로 활성화되어 있으며, `QWEN_SERVE_ACP_HTTP=0` 또는 `hosted-harness` 프로필로 비활성화할 수 있습니다).
- Web Shell을 `https` 또는 `localhost`로 열어 주세요. 브라우저 탭이 마이크와 스피커 역할을 하며, 브라우저는 [보안 컨텍스트](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)에서만 마이크 접근을 허용합니다. LAN 또는 원격 접근의 경우 [TLS](../qwen-serve-security.md#https--tls)를 구성하세요.
- DashScope Realtime API 키 또는 `envKey`가 키를 제공하는 [`realtimeOnly` 모델 라우트](../configuration/model-providers.md#live-voice-routes)가 구성되어 있어야 합니다.
- 신뢰하는 기본 워크스페이스.

브라우저 엔드포인트는 모든 플랫폼에서 작동합니다. 네이티브 macOS [Qwen Live Host](#native-macos-host-optional) 앱은 선택 사항입니다.

## 설정

Web Shell 사이드바에서 **Live** 섹션을 엽니다. 설정 페이지에 **Qwen Live** 카드(실험 기능 표시)가 표시됩니다.

1. **Enable Qwen Live**을 켭니다.
2. **Realtime endpoint** — 키의 리전 또는 전용 도메인에 해당하는 OpenAI 호환 기본 URL입니다. 예: `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. 비워 두면 Live는 베이징(`https://dashscope.aliyuncs.com/compatible-mode/v1`)을 사용하며, 다른 리전의 키는 `401`로 거부됩니다. `realtimeOnly` 라우트가 Realtime 모델로 선택되면 이 필드는 라우트의 `baseUrl`을 따릅니다.
3. **DashScope Realtime API key** — 키를 붙여넣거나, 4단계에서 구성된 `realtimeOnly` 라우트를 **Realtime model**로 선택하여 이 필드를 건너뜁니다. 그러면 라우트가 엔드포인트(`baseUrl`에서 파생)와 키(`envKey`에서 읽음)를 모두 제공하며, 이 행에 키가 선택한 모델에서 온 것으로 표시됩니다. 여기에 붙여넣은 키는 사용자 설정 파일에 평문으로 저장됩니다. 설정에 키를 남기지 않으려면 데몬 환경에 변수를 export하고 `envKey`가 해당 변수를 가리키는 `realtimeOnly` 라우트를 Realtime 모델로 선택하세요. 라우트는 데몬 환경을 먼저 읽고, 그다음 `settings.json`의 평문 `env` 블록을 폴백으로 사용하므로 해당 블록에 남은 키는 여전히 설정에 저장됩니다.
4. **Realtime model** — 구성된 `realtimeOnly` 라우트 중 하나를 선택하거나, **Other model id…**를 선택하여 Realtime 모델 ID를 입력합니다. 기본값은 `qwen3.5-omni-plus-realtime`입니다.
5. **Voice** — 선택한 모델의 출력 음성 이름입니다(기본값 `Tina`). Live가 켜져 있는 동안 제공자와 함께 확인됩니다.
6. **Save**. 모델 및 음성 변경은 다음 통화부터 적용됩니다.

라우트 기반 구성은 사용자 또는 시스템 수준 설정에서만 선언됩니다. 프로젝트의 `.qwen/settings.json`에서는 Live 라우트를 추가하거나 리디렉션할 수 없습니다. `modelProviders` 구조와 `experimental.liveVoice.*` 키에 대한 자세한 내용은 [Live Voice routes](../configuration/model-providers.md#live-voice-routes)를 참조하세요.

## 통화 시작

컴포저 툴바에서 Live 버튼을 클릭하고 **Talk in this browser**를 선택한 다음 마이크 접근을 허용합니다. 통화 패널에 다음이 표시됩니다.

- 연결 상태 — _Listening_, _Thinking_, _Speaking_
- 마이크 레벨 미터 및 마이크와 스피커의 음소거 제어
- 대화 텍스트를 위한 **Captions** 토글

헤드폰을 사용하면 최상의 결과를 얻을 수 있습니다. 응답 소리가 마이크에 입력되지 않습니다.

### 화면 공유

통화 패널에서 **Share screen**을 사용하여 화면이나 창을 모델에 스트리밍한 후 표시되는 내용에 대해 질문할 수 있습니다. Qwen이 통화 중에 화면을 보고 요청할 수도 있습니다("Qwen asked to see your screen"). 화면을 공유하여 Qwen이 확인할 수 있게 하세요. 화면 공유가 활성화된 동안에는 페이지와 통화를 열어 둡니다.

### 작업 전달

독립적인 질문은 Realtime 모델이 직접 답변합니다. 실행이 필요한 작업(파일 읽기, 명령 실행, 코드 편집 등)을 요청하면 Live가 해당 작업을 일반 턴으로 영속적인 Live 세션에서 에이전트에 전달하며, 일반적인 도구 인터페이스와 권한 프롬프트가 사용됩니다. Web Shell에서 평소와 같이 권한 요청에 응답하세요. 에이전트가 작업하는 동안 음성 대화는 활성화 상태로 유지되며, 새로운 음성으로 같은 턴을 유도하거나 중단할 수 있습니다.

### 마이크는 한 번에 하나만

Live 통화는 한 엔드포인트에서만 유지됩니다. 다른 Web Shell 탭이 이미 연결되어 있으면 패널에서 **Take over in this tab**을 제공합니다. 네이티브 Host는 항상 브라우저 탭보다 우선하며, 브라우저 탭은 네이티브 Host를 대체할 수 없습니다.

## 네이티브 macOS Host(선택 사항)

기본적으로 Live는 브라우저에서 완전히 실행됩니다. macOS에서는 네이티브 **Qwen Live Host** 앱을 옵트인할 수 있으며, 시스템 전역 단축키(기본값 `Command+E`)와 Appshot 화면 캡처를 제공합니다.

1. 데몬을 `QWEN_SERVE_LIVE_NATIVE_HOST=1`로 시작합니다.
2. Live 섹션에서 Qwen Live를 활성화합니다. 카드에서 서명된 Host 앱을 다운로드, 검증 및 설치합니다.
3. 요청하는 macOS 권한을 부여합니다: 마이크, 손쉬운 사용, 화면 기록. 모든 권한이 준비될 때까지 Live를 사용할 수 없습니다.

환경 변수 없이는 이미 설치된 Host 앱도 연결할 수 없습니다. 배포 세부 정보는 데몬 가이드의 [Qwen Live (experimental)](../qwen-serve.md#qwen-live-experimental)를 참조하세요.

## 문제 해결

- **시작 시 `401`** — API 키가 엔드포인트와 다른 리전에 속합니다. 엔드포인트를 키의 리전 또는 전용 도메인으로 설정하세요.
- **"Live Voice is turned off, or this workspace is not trusted"** — Live 섹션에서 Qwen Live를 활성화하고 신뢰하는 기본 워크스페이스를 사용하세요.
- **마이크를 열 수 없음** — 사이트 권한과 브라우저의 OS 마이크 권한을 확인하세요. `https` 또는 `localhost`를 사용하세요.
- **Live 버튼 없음** — 데몬이 Web Shell을 제공해야 하며(`--no-web` 없음), ACP HTTP 인터페이스가 활성화되어 있어야 합니다(`QWEN_SERVE_ACP_HTTP=0` 및 `hosted-harness` 프로필은 비활성화함). 또한 Live 지원을 광고해야 합니다. 이전 데몬에는 브라우저 엔드포인트가 없을 수 있습니다.

## 관련 항목

- [Voice Input](./voice-input.md) — 음성-텍스트 받아쓰기.
- [Model Providers — Live Voice routes](../configuration/model-providers.md#live-voice-routes)
- [Daemon mode — Qwen Live](../qwen-serve.md#qwen-live-experimental)