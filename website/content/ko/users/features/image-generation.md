# 이미지 생성

Qwen Code에는 텍스트 프롬프트를 구성된 이미지 모델을 사용해 PNG 이미지로 변환하는 내장 `image_gen` 도구가 포함되어 있습니다. 대화에서 이미지를 요청하면 — "출시 파티 포스터를 그려줘" — 에이전트가 도구를 호출하고, 결과를 워크스페이스에 저장한 후 보여줍니다. Web Shell에서는 생성된 이미지가 Artifacts 패널에 아티팩트로 표시됩니다.

이 도구에는 선택된 이미지 모델이 필요합니다. 또한 `--bare` 또는 `--safe-mode` 세션과 `tools.executionSandbox`가 구성된 경우에는 사용할 수 없습니다.

## 설정

### 1. 이미지 생성 지원 라우트 구성

이미지 생성은 `supportsImageGeneration: true`(또는 레거시 `imageOnly: true`)로 표시된 [`modelProviders`](../configuration/model-providers.md) 라우트를 사용합니다. 라우트는 자격 증명, 쿼리, 프래그먼트가 없는 명시적 HTTPS `baseUrl`과 비어 있지 않은 `envKey`를 선언해야 하며, API 키는 해당 환경 변수에서 읽습니다. DashScope 호환 이미지 엔드포인트와 MiniMax(`api.minimax.io` / `api.minimaxi.com`)가 지원됩니다.

도구 자체에서 생성 경로가 추가되므로 API 루트를 `baseUrl`로 입력하세요. DashScope의 경우 `https://dashscope.aliyuncs.com/api/v1`을 사용합니다. `compatible-mode/v1` 채팅 엔드포인트는 이미지 base URL이 **아니며** HTTP 404 오류가 발생합니다. MiniMax의 경우 `https://api.minimax.io/v1`(또는 `https://api.minimaxi.com/v1`)을 사용합니다.

Web Shell에서 가장 쉬운 방법은 **Settings → Models → + Add Model → Custom Provider**에서 **Model purpose**를 **Image generation**으로 설정하는 것입니다. 엔드포인트와 API 키를 입력한 다음 모델 ID를 입력하세요. Model purpose 필드는 Custom Provider 프리셋에만 존재합니다. Alibaba/DashScope 프리셋에는 이 필드가 없으며, MiniMax 프리셋은 이미지 라우트를 직접 제공합니다. 이미지 모델을 추가해도 현재 대화 모델은 유지됩니다.

### 2. 이미지 모델 선택

다음 방법 중 하나로 [`imageModel`](../configuration/settings.md#imagemodel)을 설정할 수 있습니다.

- Settings의 **Image Model** 행에서 이미지 생성 지원 라우트 선택기(**Disabled** 옵션 포함)를 엽니다.
- 터미널에서 `/model --image <model-id>`를 실행합니다.
- `settings.json`에서 `imageModel`을 설정합니다.

Web Shell 컴포저는 `/model --image`를 지원하지 않습니다. 대신 Settings 선택기를 사용하세요.

라우트는 두 가지 역할을 모두 수행할 수 있습니다. `supportsImageGeneration: true`로 설정하고 `imageOnly`를 설정하지 않으면 대화 모델과 이미지 모델 모두로 선택할 수 있습니다. `imageOnly: true`로 설정하면 라우트가 이미지 생성 전용으로 사용되며 일반 모델 선택기에서 숨겨집니다. 전체 구성 형태는 [Image generation routes](../configuration/model-providers.md#image-generation-routes)를 참조하세요.

## 이미지 생성

자연어로 요청하면 에이전트가 프롬프트를 작성하고 `image_gen`을 호출합니다. 이 도구는 다른 실행 도구와 마찬가지로 기본적으로 권한을 요청합니다.

특정 종횡비를 요청할 수 있습니다. 도구는 `width*height` 형식으로 선택적 크기를 허용합니다(예: `1536*864`). 총 픽셀 수는 `512*512`에서 `2048*2048` 사이여야 합니다.

생성된 각 이미지는:

- 워크스페이스 내 `.qwen/generated-images/<session>/<uuid>.png`에 저장됩니다.
- 워크스페이스 아티팩트("Generated image")로 등록되어 Web Shell의 Artifacts 패널에서 볼 수 있습니다.
- 해당 모델이 이미지 입력을 지원하는 경우 대화 모델에 다시 전달되어 에이전트가 자체 출력을 검토하고 요청을 반복할 수 있습니다.

## 문제 해결

- **`image_gen`이 제공되지 않음 / 에이전트가 이미지를 생성할 수 없음** — `imageModel`은 비어 있지 않은 `envKey`와 일반 HTTPS `baseUrl`(자격 증명, 쿼리, 프래그먼트 없음)을 가진 정확히 하나의 이미지 생성 지원 라우트(`fastOnly` 또는 `voiceOnly` 라우트는 해당되지 않음)로 확인되어야 합니다. 선택자가 비어 있거나 구문 분석이 불가능하거나, 일치하는 라우트가 없거나 여러 개이거나, 필드가 누락되었거나 유효하지 않으면 오류 메시지 없이 도구가 등록되지 않은 상태로 남습니다. 전체 도구 거부 규칙(`tools.disabled` 포함)도 등록 전에 도구를 제거합니다. 세션 시작 시 모델이 유효했고 이후에 유효하지 않게 된 경우, 도구 호출은 대신 "Image generation is not configured with a valid endpoint" 오류와 함께 실패합니다.
- **"Image generation requires the … environment variable"** — 라우트의 `envKey`가 데몬의 환경(또는 `settings.json`의 `env` 블록)에 설정되어 있지 않습니다.
- **"Image generation failed with HTTP 404"** — 라우트의 `baseUrl`이 도구가 기대하는 API 루트가 아닙니다. DashScope의 경우 `compatible-mode/v1` 채팅 엔드포인트가 아닌 `https://dashscope.aliyuncs.com/api/v1`을 사용하세요.
- **"Image generation returned an image URL that is not a safe public HTTPS URL"** — 생성 요청은 성공했지만 엔드포인트가 반환한 다운로드 URL이 거부되었습니다. URL은 HTTPS여야 하며, 자격 증명을 포함하지 않고, 공개 주소로 확인되어야 합니다(localhost 및 사설 네트워크 호스트는 거부됨). 이 검사는 무조건 적용됩니다. 자체 호스팅 또는 VPC 내부 게이트웨이는 공개 HTTPS 이미지 URL을 반환해야 합니다.
- **선택기에 모델이 표시되지 않음** — 라우트에 `supportsImageGeneration: true`(또는 `imageOnly: true`)가 필요합니다. 이미지 입력 지원(`capabilities.vision`)만으로는 라우트가 해당되지 않습니다. 선택기는 auth-type/id/base-URL 조합이 고유한 쓰기 가능한 설정 범위(사용자, 또는 신뢰되는 경우 워크스페이스)의 라우트만 나열하므로, System 범위의 라우트나 중복된 라우트는 이미지 생성 지원이 되더라도 표시되지 않습니다. 터미널에서 `/model --image <model-id>`는 레지스트리(System 범위 포함)에서 고유한 라우트를 확인합니다. 중복된 ID는 여기에서도 거부됩니다. 인수 없이 `/model --image`를 실행하고 정확한 엔드포인트를 선택하세요.

## 관련 항목

- [Model Providers — Image generation routes](../configuration/model-providers.md#image-generation-routes)
- [Settings reference — imageModel](../configuration/settings.md#imagemodel)
- [Commands — /model](./commands.md)