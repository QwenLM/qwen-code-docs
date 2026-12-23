# 집에서 떨어진 곳에서 휴대폰으로 Qwen Code 사용하기


[Wi-Fi 페어링 링크](./qwen-serve-mobile.md)는 휴대폰이 셀룰러 데이터로 집에 연결하는 경로를 제공하지 않습니다. 두 장치를 서로 연결할 수 있는 **프라이빗 VPN**에 연결하세요. VPN 내부에서 HTTPS를 사용하세요. 휴대폰 한 대라면 직접 연결하세요. 이미 프라이빗 리버스 프록시를 운영하고 있다면 도메인 이름을 사용하고 OAuth로 대신 로그인하세요.

> 인증된 브라우저는 컴퓨터에서 명령을 실행할 수 있습니다. 라우터 포트를 포워딩하거나, 공개 터널을 활성화하거나, `0.0.0.0`에 바인딩하지 마세요. 도메인 이름과 HTTPS만으로는 접근을 제한할 수 없습니다.

## VPN을 통한 직접 연결

1. VPN 클라이언트에서 컴퓨터의 VPN 주소를 확인하세요. 아래의 `10.8.0.12`를 교체하세요. VPN 정책과 호스트 방화벽에서 TCP 포트 `4170`을 휴대폰으로만 제한하세요. 컴퓨터를 절전 모드로 전환되지 않게 유지하세요.
2. 휴대폰이 신뢰하는 **해당 VPN 주소**에 대한 인증서를 받으세요. Wi-Fi IP 대신 VPN IP를 사용하여 [HTTPS 설정](./qwen-serve-mobile.md#set-up-https)을 따를 수 있습니다. 개인 키를 컴퓨터에 보관하세요. 로컬 컨트롤 재시작 단계 전에 중단하세요.
3. 활성 작업이 완료된 후 `Ctrl+C`로 이전 포그라운드 데몬을 중지하세요. 프로젝트 디렉토리에서 다음을 실행하세요:

   ```sh
   qwen serve --hostname 10.8.0.12 --port 4170 --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem" --allow-origin https://10.8.0.12:4170
   ```

4. 휴대폰에서 `https://10.8.0.12:4170/`을 여세요. 데몬 토큰을 입력하기 전에 주소와 인증서를 확인하세요. `--token` 또는 `QWEN_SERVER_TOKEN` 없으면 이 리스너는 시작 시 새 토큰을 출력합니다. 토큰과 QR 코드를 비공개로 유지하세요. 모델 API 키나 이전 로컬 컨트롤 토큰을 사용하지 마세요.

휴대폰에서 Wi-Fi를 끄고 VPN 연결을 유지한 채 **OK라고 답하세요. 도구를 사용하지 마세요.** 답을 확인하세요. 이제 [이 주소를 홈 화면에 추가](./qwen-serve-mobile.md#add-qwen-code-to-your-home-screen)할 수 있습니다.

## 대안: 프라이빗 도메인, 리버스 프록시 및 OAuth

`qwen.example.com`과 같은 전용 이름을 사용하세요. 전체 문서에서 교체하세요. 프라이빗 DNS를 컴퓨터의 VPN 주소로 향하게 하세요. 해당 컴퓨터에서 VPN 인터페이스에서만 HTTPS를 수락하도록 프록시를 구성하고 해당 이름에 대한 신뢰할 수 있는 인증서를 사용하세요. 포트 `443`을 휴대폰으로만 제한하세요. 데몬을 루프백에 유지하세요.

- `/`와 모든 경로를 `http://127.0.0.1:4170`으로 프록시하세요. 업스트림 `Host`를 `127.0.0.1:4170`으로 설정하세요. 브라우저의 `Origin`, 쿠키, 쿼리 문자열을 유지하세요. 쿠키나 OAuth 콜백 파라미터를 로깅하지 마세요.
- WebSocket 업그레이드를 포워딩하고 Server-Sent Events(SSE)에 대한 응답 버퍼링을 비활성화하세요. 응답을 캐시하지 마세요. `--allow-origin`에 정확히 브라우저 origin을 사용하세요. 경로이나 슬래시는 포함하지 마세요.

GitHub OAuth 앱을 콜백 `https://qwen.example.com/auth/oauth/callback/github`로 등록하세요. 다음을 프로젝트 외부의 `$HOME/qwen-oauth.json`으로 저장하세요. 클라이언트 ID와 **사용자의 숫자 GitHub 사용자 ID**를 교체하세요. OIDC나 DingTalk은 [내장 OAuth](./qwen-serve-security.md#built-in-third-party-oauth-login-github--oidc--dingtalk)를 참조하세요.

```json
{
  "enabled": true,
  "publicOrigin": "https://qwen.example.com",
  "allowBearer": false,
  "persistSessions": false,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "clientId": "YOUR_CLIENT_ID",
      "clientSecretEnv": "QWEN_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["YOUR_NUMERIC_USER_ID"]
    }
  ]
}
```

비밀 관리자를 통해 `QWEN_GITHUB_CLIENT_SECRET`을 제공하세요. `QWEN_SERVER_TOKEN`은 bearer 로그인이 활성화된 상태(`allowBearer: true`)일 때만 필요합니다. `allowBearer: false`이면 브라우저는 OAuth를 통해서만 로그인합니다. `--allow-origin`에 이를 반복하지 않더라도, 데몬은 OAuth HTTP 요청과 WebSocket 업그레이드의 브라우저 origin으로 `publicOrigin`을 신뢰합니다. `--allow-origin`에 정확한 브라우저 origin을 명시하면 구성된 브라우저 접근 범위가 명확해집니다. 호스트가 HTTP 프록시를 통해 GitHub이나 OIDC 제공자에 연결하는 경우, 데몬 환경에 `HTTPS_PROXY` 또는 `HTTP_PROXY`(제외 사항은 `NO_PROXY`)를 설정하세요. OAuth 검색, 토큰, JWKS, userinfo 요청이 이를 따릅니다. 이 데몬을 시작하기 전에 직접 데몬을 중지하세요:

```sh
qwen serve --hostname 127.0.0.1 --port 4170 --require-auth --allow-origin https://qwen.example.com --oauth-config "$HOME/qwen-oauth.json"
```

시작 시 `allowBearer=false`를 보고한 후에만 프록시 경로를 활성화하세요. 데몬을 중지하기 전에 경로를 비활성화하세요. 그렇지 않으면 프록시가 같은 포트의 나중에 인증되지 않은 서비스를 노출할 수 있습니다.

휴대폰에서 `https://qwen.example.com/`을 열고 페어링 QR 코드가 아닌 GitHub로 로그인하세요. 위의 셀룰러 테스트를 반복하세요.

## 접근 권한 철회

휴대폰을 분실했다면 VPN에서 장치를 철회하고 데몬을 중지하세요. 재시작하면 생성된 토큰이 순환됩니다. 구성된 토큰은 직접 교체하세요. 위의 `persistSessions: false` 설정으로 재시작하면 이 데몬 실행에서 발급된 모든 OAuth 세션이 종료됩니다. 다시 접근을 허용하기 전에 ID 제공자 계정을 보호하세요. 홈 화면 아이콘을 제거하거나 로컬 컨트롤 연결을 해제해도 기본 리스너는 닫히지 않습니다.

## 문제 해결

- **타임아웃:** 양쪽 VPN 연결, 컴퓨터의 현재 주소, 프라이빗 DNS, 선택한 포트의 방화벽 규칙을 확인하세요.
- **인증서 경고:** 중지하세요. 휴대폰 신뢰 여부와 인증서가 열은 정확한 IP 또는 이름을 포함하는지 확인하세요.
- **403 또는 로그인 실패:** `Invalid Host header`의 경우 업스트림 `Host`와 포트를 확인하세요. origin 오류의 경우 브라우저 origin을 `--allow-origin` 및 `publicOrigin`과 비교하세요. GitHub가 리디렉션하지만 접근이 실패하면 콜백과 계정 ID를 확인하세요.
- **채팅 업데이트가 함께 도착하거나 음성이 실패하는 경우:** SSE 버퍼링, WebSocket 업그레이드, 허용된 origin, 마이크 권한을 확인하세요.