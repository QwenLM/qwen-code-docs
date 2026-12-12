# 음성 입력

Qwen Code는 음성을 프롬프트 텍스트로 변환할 수 있습니다. Web Shell에서는
composer의 마이크 버튼이 음성을 녹음하고 ASR 모델로 변환한 후, 전송 전
확인할 수 있도록 트랜스크립트를 composer에 삽입합니다. 인터랙티브 터미널에서도
`Space` 키를 사용한 받아쓰기를 제공합니다([키보드 단축키](../reference/keyboard-shortcuts.md) 참조). 단,
터미널 탭 모드는 녹음이 중지되면 프롬프트를 자동으로 전송합니다([프롬프트 받아쓰기](#dictate-a-prompt) 참조).

음성 입력은 대화 기능이 아닌 받아쓰기입니다. 즉, 현재 프롬프트용 텍스트를 생성합니다.
에이전트와 실시간 음성 대화를 원하시면
[Qwen Live](./qwen-live.md)를 참조하세요.

## 요구 사항

- Web Shell이 활성화된 데몬(`--no-web` 없이 `qwen serve`).
- [`voiceModel`](../configuration/settings.md#voicemodel)에서 선택된 변환 모델.
  전송 방식별 지원 ASR 모델 ID:
  - `qwen3-asr-flash`(선택적 날짜 스냅샷 포함) — DashScope와 같은
    OpenAI 호환 Chat Completions 엔드포인트를 통한 배치 변환.
  - `qwen3-asr-flash-realtime`, `fun-asr-*realtime` 패밀리,
    `paraformer-realtime-*` 패밀리(예: `fun-asr-realtime`,
    `paraformer-realtime-v2`) — 라우트의 `baseUrl`에서 파생된 DashScope 스타일
    WebSocket을 통한 스트리밍 변환(`/api-ws/v1/realtime` 또는
    `/api-ws/v1/inference`). 엔드포인트가 해당 WebSocket 경로를 제공해야 하며,
    범용 OpenAI 호환 HTTP 게이트웨이로는 제공할 수 없습니다. 오디오는
    16 kHz로 캡처되므로 8 kHz 전용 모델(예: `fun-asr-flash-8k-realtime`)은
    캡처 속도와 일치하지 않습니다.
- `general.voice.enabled: true`로 음성 받아쓰기 활성화.
- [보안 컨텍스트](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts):
  Web Shell은 `localhost` / `127.0.0.1` 또는 HTTPS를 통해 열어야 합니다.
  브라우저는 LAN IP에서의 일반 HTTP 마이크 접근을 차단합니다 —
  [HTTPS / TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access) 참조.
- 브라우저에서 해당 사이트에 대한 마이크 권한(및 운영체제 개인 정보 설정에서
  브라우저에 대한 권한).

위의 데몬, 보안 컨텍스트, 브라우저 권한 요구 사항은 Web Shell에 적용됩니다.
인터랙티브 터미널은 데몬 없이 로컬에서 받아쓰기를 실행하지만, 여전히 선택된
음성 모델과 `general.voice.enabled`가 필요합니다.

## 설정

### 1. 음성 모델 추가 및 선택

아직 음성 지원 라우트가 없다면, **Settings → Models
→ + Add Model → Custom Provider**를 통해 추가합니다. **Model purpose**를 **Voice
transcription**으로 설정합니다(Model purpose 필드는 Custom Provider 프리셋에만 존재합니다).
제공자의 OpenAI 호환 base URL과 API 키를 입력한 다음
ASR 모델 ID를 입력합니다. 이렇게 하면 음성 전용 라우트가 등록되며 현재 대화 모델은
그대로 유지됩니다. 아직 변환 모델이 선택되는 것은 **아닙니다**. 여기에 입력한
API 키는 settings `env` 블록에 평문으로 저장됩니다.

그런 다음 다음 방법 중 하나로 변환 모델을 선택합니다.

- composer에서 `/model --voice`를 입력하여 음성 모델 선택기를 열거나,
  `/model --voice <model-id>`로 직접 설정합니다.
- Settings의 **Voice Model** 행에서 동일한 선택기를 엽니다.
- `settings.json`에서 `voiceModel`을 설정합니다(
  [설정 레퍼런스](../configuration/settings.md#voicemodel) 참조).

DashScope의 경우 음성 라우트의 `baseUrl`은 OpenAI 호환 루트인
`https://dashscope.aliyuncs.com/compatible-mode/v1`입니다. 배치 모델은 여기서
Chat Completions를 호출하고, 스트리밍 모델은 동일한 호스트에서 WebSocket을
파생합니다. 이미지 생성 API 루트(`.../api/v1`,
[이미지 생성](./image-generation.md) 가이드에 설명됨)는 음성 base URL이
**아니며** 두 전송 방식 모두에서 오류가 발생합니다.

라우트의 `baseUrl`은 HTTPS여야 합니다. 루프백 엔드포인트(`http://localhost`,
`http://127.0.0.1`, `http://[::1]`)는 허용되며, 신뢰할 수 있는 관리형 HTTP 또는
사설 네트워크 엔드포인트는 `security.allowedInsecureVoiceBaseUrls`에 정확한
전체 URL을 나열하여 면제할 수 있습니다(user, system 또는 system-defaults
범위에서만 적용됨;
[설정 레퍼런스](../configuration/settings.md) 참조). 메타데이터, 링크로컬
및 전환 범위 주소, 루프백으로 해석되는 호스트명은 나열하더라도 계속 차단됩니다.

### 2. 받아쓰기 활성화

사용자 또는 워크스페이스 `settings.json`에서 `general.voice.enabled`를
`true`로 설정합니다.

```json
{
  "general": {
    "voice": {
      "enabled": true,
      "mode": "hold"
    }
  }
}
```

터미널의 [`/voice`](./commands.md) 명령어도 동일한 설정을 관리합니다
(`/voice hold`, `/voice tap`, `/voice off`, `/voice status`).

활성화되면 마이크 버튼이 composer 툴바에 나타납니다. 다중 워크스페이스 데몬에서
각 신뢰된 워크스페이스는 자체 음성 모델과 설정을 해석합니다. 신뢰되지 않는 보조
워크스페이스는 음성 입력을 제공하지 않습니다.

## 프롬프트 받아쓰기 [#dictate-a-prompt]

- **홀드 모드**(기본값): 마이크 버튼을 누르고 있는 동안 말한 후 놓아서 중지합니다.
- **탭 모드**(`general.voice.mode: "tap"`): 한 번 클릭하여 녹음을 시작하고,
  다시 클릭하여 중지합니다.

녹음 중에는 버튼에 실시간 파형과 경과 시간이 표시됩니다. 스트리밍 ASR 모델을
사용하면 중간 트랜스크립트 텍스트도 옆에 표시됩니다. 중지하면 최종 트랜스크립트가
composer에 삽입됩니다. 필요시 수정한 후 평소처럼 전송하세요. 인식된 내용이 없으면
"No speech detected" 알림이 표시되며 재시도할 수 있습니다. 전송 및 권한 오류는
재시도 작업과 함께 인라인으로 표시됩니다.

인터랙티브 터미널에서도 홀드 모드는 트랜스크립트를 전송 없이 삽입합니다.
탭 모드는 다르게 동작합니다. 녹음을 중지하고 프롬프트를 **전송**합니다.
두 번째 `Space` 키를 누르거나, 오디오 백엔드가 무음 감지를 지원하는 경우
지속적인 무음 후에 자동으로 전송됩니다(네이티브 레코더와 SoX는 지원하지만
`arecord` 폴백은 지원하지 않으므로, 이 경우 탭 모드는 `Space`를 다시 누를 때까지
녹음됩니다). 따라서 도구 실행 및 권한 프롬프트가 즉시 시작될 수 있습니다.

## 변환 튜닝

모든 설정은 `general.voice` 아래에 있습니다(기본값은
[설정 레퍼런스](../configuration/settings.md) 참조):

| 설정                          | 효과                                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `general.voice.mode`             | `"hold"`(누르고 말하기) 또는 `"tap"`(탭하여 시작, 다시 탭하여 중지).                                                                                                         |
| `general.voice.language`         | 선호하는 음성 언어, 예: `"english"` 또는 `"chinese"`. 비워두면 자동 감지.                                                                                               |
| `general.voice.keytermsFile`     | 전문 용어를 인식 편향 목록에 추가하는 keyterms 파일 경로(한 줄에 하나의 용어, `#` 주석). User/system 범위만 해당. 내용은 ASR 제공자로 전송됩니다. |
| `general.voice.refineTranscript` | 삽입 전 fast 모델로 트랜스크립트를 정리합니다(기본값: 켜짐). 인터랙티브 터미널만 해당. Web Shell은 ASR 트랜스크립트를 변경 없이 삽입합니다.                  |

모든 `qwen3-asr-*` 받아쓰기 시, 내장 개발자 어휘(`Qwen`, `MCP`, `grep`,
`TypeScript` 등의 용어)가 인식 편향을 위해 ASR 제공자로 전송됩니다. keyterms
파일에 추가 용어를 더할 수 있습니다. 파일은 존재할 경우 기본값으로
`.qwen/voice-keyterms.txt`를 사용하며, 신뢰된 워크스페이스에서만 읽히고
Qwen ASR 모델에만 적용됩니다. `keytermsFile` 설정은 user/system 설정에서만
인정되며(워크스페이스 값은 무시됨), 파일의 내용은 내장 목록과 함께
제공자로 전송됩니다.

인터랙티브 터미널에서 트랜스크립트 정제는 필러 단어를 제거하고 의미를 보존하면서
인식 오류를 수정합니다. 실패 시 원시 트랜스크립트로 폴백하며, fast 모델이
설정되지 않은 경우 건너뜁니다. Web Shell은 트랜스크립트를 정제하지 않습니다.

## 문제 해결

- **마이크 버튼이 없음** — `general.voice.enabled`가 꺼져 있거나 데몬이
  음성 기능을 광고하지 않습니다(예: ACP HTTP surface가
  `QWEN_SERVE_ACP_HTTP=0`으로 비활성화된 경우).
- **"Microphone needs a secure context"** — Web Shell을
  `localhost`/`127.0.0.1`로 열거나 [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access)를 구성하세요.
- **"Microphone blocked"** — 해당 사이트에 대한 마이크(주소 표시줄의
  카메라/자물쇠 아이콘) 및 OS 개인 정보 설정에서 브라우저에 대한
  마이크를 허용하세요.
- **"No voice model is configured for this workspace"** — `/model --voice`나
  Settings 선택기로 모델을 선택하세요.
- **"must use an https baseUrl" / "must not use a private-network baseUrl"** —
  음성 라우트의 엔드포인트가 평문 HTTP이거나 사설 네트워크에 있습니다.
  HTTPS나 루프백 주소를 사용하거나, 엔드포인트의 정확한 전체 URL을
  `security.allowedInsecureVoiceBaseUrls`에 추가하세요(user, system 또는
  system-defaults 범위만). 메타데이터, 링크로컬 및 전환 범위 주소,
  루프백으로 해석되는 호스트명은 나열하더라도 계속 차단됩니다.
- **"Streaming voice transcription requires native audio capture"
  (터미널)** — 스트리밍 ASR 모델은 네이티브 레코더가 필요합니다.
  `@qwen-code/audio-capture`를 설치/재빌드하거나, `voiceModel`을
  `qwen3-asr-flash`로 변경하여 배치 변환을 사용하세요.
- **원격 배포** — 음성 WebSocket은 일부 프록시 설정에서 명시적인
  `--allow-origin` 항목이 필요합니다.
  [데몬 모드](../qwen-serve.md) 참조.

## 관련 문서

- [Qwen Live](./qwen-live.md) — 실시간 음성 대화.
- [Model Providers](../configuration/model-providers.md) — 제공자 라우트 및
  자격 증명.
- [설정 레퍼런스](../configuration/settings.md) — `voiceModel` 및
  `general.voice.*`.
