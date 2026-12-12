# Generic Webhook 전송

작업 결과와 명시적 알림을 사용자가 제어하는 수신기로 전송합니다. 각
이름 지정된 `generic-webhook` Channel은 하나의 URL로 고정된 JSON 메시지를 전송합니다.
수신 서비스가 수신 계약을 구현할 수 있을 때 사용하며, DingTalk, Feishu 또는 WeCom
그룹 웹훅의 경우 플랫폼 어댑터를 사용하십시오.

## Channel 구성

워크스페이스의 `settings.json`에 이름 지정된 인스턴스를 추가합니다:

```json
{
  "channels": {
    "build-reports": {
      "type": "generic-webhook",
      "webhookUrl": "$REPORT_WEBHOOK_URL",
      "bearerToken": "$REPORT_WEBHOOK_TOKEN"
    }
  }
}
```

Qwen Code를 시작하는 환경에서 다음 환경 변수를 설정합니다.
`bearerToken`은 선택 사항입니다: 수신기가 Bearer 인증을 요구하지 않으면 생략합니다.
두 필드 모두 비밀값이며, 구성 읽기에서 값이 숨겨집니다.
자격 증명을 작업 프롬프트와 전송 대상에서 제외하십시오.

워크스페이스에서 데몬을 시작합니다:

```bash
qwen serve --channel build-reports
```

시작하면 Channel이 로컬에서 준비 상태가 됩니다. 수신기에 연결하거나
자격 증명을 확인하지는 않습니다. 중지하면 진행 중인 요청이 취소됩니다.
구성 변경을 적용하려면 Channel을 재시작하거나 리로드하십시오.

## Web Shell 사용

Channels에서 의도한 워크스페이스를 선택하고 **Generic Webhook**을 선택합니다.
인스턴스에 이름을 지정하고, 웹훅 URL을 입력한 다음, 선택적으로 Bearer 토큰을
입력합니다. 의도적인 로컬 또는 비공개 수신기의 경우 **Advanced settings**를
확장하고 **Allow local and private endpoints**를 활성화합니다. Channel을 저장하고
시작합니다.

URL과 토큰은 환경 변수 참조 및 선택적 토큰의 명시적 교체 또는 삭제를 포함한
기존 비밀값 제어를 사용합니다. 수신, 페어링 및 에이전트 세션 설정은 이 통합에는
적용되지 않습니다.

예약 작업을 생성할 때 지속적 작업 세션을 사용하고 이름 지정된 Channel을
전송 대상으로 선택합니다. Web Shell은 구성된 엔드포인트를 자동으로 채웁니다;
관찰된 연락처나 수동으로 입력한 채팅 ID는 필요하지 않습니다. 기존 수동 트리거
및 실행별 세션 제한이 계속 적용됩니다. 작업 카드는 Channel 이름과 대상 ID를
표시하며, 편집기는 Generic 대상을 엔드포인트로 설명하고 플랫폼 어댑터에 대해
IM 그룹 문구를 유지합니다.

이 제어는 호스트가 Channels 및 Scheduled Tasks를 활성화하고 데몬 워크스페이스를
제공할 때 `WebShellWithProviders`를 사용하는 호스트와 공유됩니다. 백엔드 지원만
포함된 빌드는 Channels에 Generic Webhook을 표시하지 않습니다; 업그레이드할 때까지
위의 `settings.json` 및 `qwen serve --channel` 단계를 사용하십시오.

## 수신 계약

Qwen Code는 `Content-Type: application/json`으로 하나의 HTTP `POST`를 전송합니다:

```json
{
  "version": 1,
  "text": "# Build report\n\nAll checks passed."
}
```

구성된 경우 요청에는 `Authorization: Bearer <token>`도 포함됩니다.
어댑터는 Markdown을 포함한 수신한 텍스트를 그대로 유지합니다. 수신기는 렌더링,
저장 또는 전달 방식을 선택합니다. 버전 1 수신기는 `version: 1`을 요구하고,
문자열 `text`를 허용하며, 향후 호환 추가를 위해 알 수 없는 필드를 허용해야 합니다.

수락을 확인하려면 빈 `204`를 포함한 **임의의 2xx 상태**를 반환합니다.
응답 본문은 무시됩니다. 수락은 다운스트림 알림이 읽혔거나 전달되었음을
의미하지 않습니다. 리다이렉트는 따라가지 않습니다.

사용자 정의 페이로드 템플릿, 임의 헤더, 첨부 파일, 이벤트 메타데이터,
HMAC 서명 또는 자동 재시도는 없습니다. 반복적인 수동 제출은 중복 메시지를
발생시킬 수 있으며; 정확히 한 번 또는 멱등성 보장은 제공되지 않습니다.

## 대상 및 작업 전송

다음 본문으로 기존 워크스페이스 Notify API를 사용합니다:

```json
{
  "text": "# Build report\n\nAll checks passed.",
  "delivery": {
    "kind": "channel",
    "target": {
      "channelName": "build-reports",
      "type": "chat",
      "id": "default"
    }
  }
}
```

`chat/default`은 구성된 엔드포인트의 논리적 대상이며, IM 플랫폼의 채팅이
아닙니다. 다른 ID, 사용자 대상 및 스레드는 거부됩니다. 하나의 Channel 인스턴스는
하나의 엔드포인트를 나타냅니다; 다른 수신기에 대해 다른 인스턴스를 생성하십시오.

지속적 예약 작업은 동일한 대상을 저장할 수 있습니다. 전송은 기존
최선 노력 성공적 최종 결과 동작을 사용합니다. 기존 실행별 세션 및
수동 트리거 제한이 계속 적용됩니다. 이 통합은 인바운드 웹훅 작업,
실패/취소 이벤트 또는 에이전트 대화를 추가하지 않습니다.

## 네트워크 접근

기본적으로 URL은 **HTTPS**를 사용해야 하며 공개 주소로만 해석되어야 합니다.
URL 사용자 정보, 프래그먼트 및 리다이렉트의 자격 증명은 지원되지 않습니다.

URL은 표준 URL 파싱을 사용하며, 호스트명 대소문자, 기본 포트 및
국제화 도메인 정규화가 포함됩니다. 유효성 검사와 전송은 동일한 파서를
사용합니다; 해석된 호스트명은 연결 전에 확인되고 검사됩니다.

자체 로컬 또는 사설 네트워크 수신기에 접근하려면 채널별
`allowPrivateNetwork` 옵션을 명시적으로 설정합니다:

```json
{
  "channels": {
    "local-reports": {
      "type": "generic-webhook",
      "webhookUrl": "http://127.0.0.1:8787/reports",
      "allowPrivateNetwork": true
    }
  }
}
```

이것은 HTTP 또는 HTTPS를 통한 루프백, RFC 1918 IPv4 및 IPv6 고유 로컬 대상을
허용합니다. 공개 HTTP는 계속 거부됩니다. 링크 로컬, 멀티캐스트, 예약 및
알려진 클라우드 메타데이터 주소는 계속 차단됩니다. 호스트명은 보낼 때마다
검사되며; 반환된 모든 주소는 정책을 충족해야 합니다. 확인된 주소는 프록시 사용 시를
포함하여 연결에 고정되며, HTTPS는 인증서 검증을 위해 원래 호스트명을 유지합니다.

전송은 해석된 워크스페이스 프록시와 기존 `NO_PROXY` 동작을 준수합니다.
원격 프록시 네트워크 내부에서만 해석되는 엔드포인트는 지원되지 않습니다:
Qwen Code는 로컬에서 해석하고 유효성을 검사할 수 있어야 합니다.

## 제한 및 실패

각 시도마다 DNS 조회를 포함하여 15초 기한으로 최대 하나의 요청을 수행합니다.
어댑터는 직렬화된 JSON 본문을 **640 KiB**로 제한합니다. 공유 전송 레이어의
**100,000 UTF-16 단위** 텍스트 제한이 먼저 적용되며, 어댑터에 도달하기 전에
더 긴 입력을 단축할 수 있습니다. 어댑터는 바이트 제한을 초과하는 본문을 거부하며
텍스트를 추가로 자르거나 분할하지 않습니다.

HTTP 408, 425, 429 및 5xx 응답은 일시적 전송 실패로 보고됩니다;
다른 비-2xx 응답은 영구 실패입니다. 두 분류 모두 자동 재시도를 추가하지 않습니다.
타임아웃과 취소는 원격 수락을 알 수 없는 상태로 남길 수 있습니다.
진단에서는 수신기 URL, 토큰, 본문 및 원시 응답 텍스트가 생략됩니다.

## 최소 로컬 수신기

이것을 `receiver.mjs`로 저장하고 `node receiver.mjs`를 실행합니다. 루프백에서만
수신하며 위의 인증되지 않은 로컬 계약을 시연합니다:

```js
import { createServer } from 'node:http';

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/reports') {
    response.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 640 * 1024) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (message.version !== 1 || typeof message.text !== 'string') {
      response.writeHead(400).end();
      return;
    }
    console.log(message.text);
    response.writeHead(204).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(8787, '127.0.0.1');
```

이 IPv4 전용 예제의 경우 웹훅 URL에 `127.0.0.1`을 유지합니다: `localhost`는
IPv6 `::1`로 먼저 해석될 수 있으며, 이 수신기는 이를 수신하지 않습니다.

호스팅 수신기의 경우 HTTPS를 사용하고 본문을 처리하기 전에 선택적 Bearer 토큰을
검증합니다. 애플리케이션이 메시지를 수락한 후에만 2xx를 반환합니다.