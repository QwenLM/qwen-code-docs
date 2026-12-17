# WeCom 자체 구축 애플리케이션 콜백

`wecom-callback`을 사용하여 WeCom 자체 구축 애플리케이션을 통해 Qwen Code와 대화할 수 있습니다. 암호화된 HTTP 콜백을 수신하고 애플리케이션 API를 통해 텍스트 응답을 전송합니다. Bot ID와 Secret을 사용하는 지능형 로봇의 경우 별도의 [WeCom WebSocket 채널](./wecom)을 사용하세요.

## 사전 요구 사항

- 메시지를 수신하고 애플리케이션 메시지를 전송할 권한이 있는 자체 구축 애플리케이션을 보유한 WeCom 관리자.
- 기업 Corp ID, 애플리케이션 Agent ID 및 Secret, 그리고 애플리케이션의 메시지 수신 설정에서 구성된 콜백 Token 및 EncodingAESKey.
- 로컬 리스너로 전달되는 공개 HTTPS 콜백 URL. 테넌트 요구 사항에 따라 애플리케이션의 신뢰할 수 있는 아웃바운드 IP와 가시적 멤버 범위를 구성하세요. Qwen 호스트의 클록을 동기화된 상태로 유지하세요.

플랫폼 요구 사항에 대해서는 공식 [콜백 암호화](https://developer.work.weixin.qq.com/document/path/90968) 및 [애플리케이션 메시지 API](https://developer.work.weixin.qq.com/document/path/90236) 문서를 참조하세요.

## 설정

`~/.qwen/settings.json`에 이름이 지정된 채널을 추가하세요:

```json
{
  "channels": {
    "my-wecom-app": {
      "type": "wecom-callback",
      "corpId": "$WECOM_CORP_ID",
      "agentId": "$WECOM_AGENT_ID",
      "corpSecret": "$WECOM_APP_SECRET",
      "token": "$WECOM_CALLBACK_TOKEN",
      "encodingAESKey": "$WECOM_ENCODING_AES_KEY",
      "webhookHost": "127.0.0.1",
      "webhookPort": 8645,
      "privatePolicy": "allowlist",
      "allowedUsers": ["zhangsan"],
      "sessionScope": "user",
      "groupPolicy": "disabled",
      "cwd": "/path/to/your/project"
    }
  }
}
```

Qwen Code를 시작하는 프로세스에서 다섯 개의 환경 변수를 설정하세요. Agent ID는 양의 정수 **문자열**이어야 합니다(예: `"1000002"`). EncodingAESKey는 WeCom 콘솔의 43자 키입니다. 콜백 Token은 애플리케이션 Secret 및 API 액세스 토큰과 구별됩니다. Qwen은 API 액세스 토큰을 자동으로 가져옵니다. 세 개의 비밀 필드는 채널 관리에서 마스킹됩니다.

리스너는 기본값으로 `127.0.0.1:8645`를 사용하며, 고정 경로 `/wecom/callback`를 가집니다. 공개 URL을 해당 경로로 전달하되 쿼리 문자열과 본문을 유지하세요. 컨테이너 배포의 경우 도달 가능한 인터페이스에 명시적으로 바인딩하세요. 여러 애플리케이션에는 별도의 채널 이름과 포트를 사용하세요.

## 실행 및 플랫폼 검증

1. `qwen channel start my-wecom-app`을 실행합니다.
2. 자체 구축 애플리케이션의 메시지 수신 설정에서 `/wecom/callback`으로 끝나는 공개 HTTPS URL, Token, EncodingAESKey를 입력합니다. 설정을 저장하면 Qwen이 검증 챌린지를 복호화하여 반환합니다.
3. 테스트 멤버를 애플리케이션의 가시 범위에 추가하고 해당 WeCom User ID를 `allowedUsers`에 넣습니다. 애플리케이션에 텍스트 메시지를 보내면 해당 애플리케이션으로부터 텍스트 응답이 돌아와야 합니다.
4. `allowedUsers` 외부의 가시 멤버로부터 메시지를 보내면 에이전트 작업이나 응답이 없어야 합니다. Qwen은 플랫폼 재시도를 방지하기 위해 콜백을 여전히 승인합니다.
5. 중국어 텍스트와 이모지가 포함된 긴 응답을 요청하면 플랫폼의 2048바이트 제한 내에 있는 정렬된 텍스트 메시지들이 반환되어야 합니다.
6. 채널을 중지하고 로컬 리스너가 닫히는지 확인합니다.

URL 검증에 실패하면 리버스 프록시, 콜백 경로, 클록, Corp ID, Token, EncodingAESKey를 확인하세요. 콜백은 도착하지만 응답이 실패하면 Agent ID, 애플리케이션 Secret, 애플리케이션 가시성 및 신뢰할 수 있는 아웃바운드 IP를 확인하세요. 애플리케이션 비밀과 콜백 키는 로그나 이슈에 게시되면 안 됩니다.

## 지원 동작 및 제한 사항

- 텍스트 개인 메시지와 텍스트 응답. 공유 액세스 정책, 페어링, 명령, 권한 및 세션이 적용됩니다. 액세스 규칙에 멤버 User ID를 사용하세요.
- 능동적 메시지는 개별 사용자를 대상으로 할 수 있습니다. 그룹, 스레드, 미디어, 애플리케이션 이벤트 및 스트리밍 응답은 지원되지 않습니다.
- 콜백은 에이전트 실행이 완료되기 전에 인증, 복호화 및 승인됩니다. 응답은 콜백의 동기 응답이 아닌 애플리케이션 메시지 API를 사용합니다. 허용된 메시지 ID는 인메모리에서 최소 5분 동안, 그리고 서명된 타임스탬프 창이 만료될 때까지 억제됩니다. 5분 서명 타임스탬프 창을 벗어난 요청은 실패합니다. 거부된 발신자는 재시도 캐시 용량을 소모하지 않습니다.
- 진행 중인 작업은 내구성 있게 큐에 저장되지 않습니다. 승인 후 프로세스를 재시작하면 해당 작업이 손실될 수 있으며, 재시작하면 재시도 캐시가 지워집니다.

## 기업 테넌트 없이 테스트하기

`packages/channels/wecom`에서 다음을 실행하세요:

```bash
npx vitest run src/wecom-callback-crypto.test.ts src/wecom-callback-adapter.test.ts src/callback-plugin.test.ts src/WeComAdapter.test.ts
```

이 테스트는 독립적인 게시된 SDK 암호화 픽스처, 실제 루프백 HTTP 요청, 공유 인바운드 액세스 검사 및 모의 애플리케이션 API 응답을 사용합니다. 핸드셰이크 검증, 인증 실패, 재시도, 수신자 격리, 유니코드 분할 및 종료를 커버합니다. 실제 자격 증명이 필요하거나 WeCom으로 메시지를 보내지 않습니다. 실제 테넌트의 공개 URL, 권한 및 네트워크 구성을 검증하려면 위의 플랫폼 검증 단계가 여전히 필요합니다.