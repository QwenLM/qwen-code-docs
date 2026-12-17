# 접근 및 보안


[데몬 모드](./qwen-serve.md)는 기본적으로 인증 없이 `127.0.0.1:4170`에서 수신합니다. 이 페이지는 데몬에 누가 접근할 수 있는지를 변경하는 모든 내용을 다룹니다: Web Shell에서 공유하기, 네트워크 인터페이스에 바인딩하기, 베어러 토큰, HTTPS, OAuth 로그인, 그리고 각 모드에서 데몬이 적용하는 규칙.

## Web Shell에서 원격 연결 허용

실행 중인 로컬 데몬에 다른 머신에서 연결하려면 해당 Web Shell을 열고
**설정 → 연결 → 원격 연결 허용**으로 이동합니다. 원격 접근은
기본적으로 꺼져 있습니다. 켜고, 요청 시 네트워크 인터페이스를 선택한 후,
표시된 주소와 베어러 토큰을 다른 Web Shell의 연결 폼에 복사합니다.
추가 터미널 명령이나 데몬 재시작은 필요 없습니다.

원격 리스너는 로컬 리스너와 동일한 워크스페이스와 세션을 제공합니다.
먼저 선택한 인터페이스에서 동일한 숫자 포트를 사용합니다. 해당 주소가
사용 중이면 고급 설정에서 다른 포트를 선택합니다. Qwen은 몰래 포트를
변경하거나 다른 서비스를 중단하지 않습니다. 모든 포트에서 `localhost`와
`127.0.0.1`의 HTTP 페이지는 허용됩니다. 고급 설정은 HTTPS 페이지를 포함한
추가 정확한 브라우저 오리진을 허용합니다.

접근을 끄거나 토큰을 재설정하면 기존 원격 연결이 해제됩니다. 로컬
클라이언트와 데몬 소유의 실행 중인 작업은 계속됩니다. 다시 활성화하면
새 토큰이 생성됩니다. 이 설정은 데몬 재시작 시 유지되지 않습니다.
토큰은 인증된 로컬 운영자만 사용할 수 있습니다. 명시적 시작/프록시
설정으로 이미 노출된 기본 리스너는 별도로 표시되며 이 스위치로
닫히지 않습니다.

주소는 네트워크와 방화벽을 통해 도달 가능해야 합니다. HTTP는 토큰을
암호화하지 않습니다. 신뢰할 수 있는 네트워크를 사용하거나 HTTPS를
구성하십시오. HTTPS 페이지는 원격 HTTP 엔드포인트에 연결할 수 없습니다.
UI는 인증, 정책 및 혼합 콘텐츠 오류를 구분합니다. 일반적인 브라우저
네트워크 오류로는 CORS, 인증서 및 연결 실패를 안정적으로 구분할 수
없습니다.

## 네트워크 인터페이스에 바인딩

```bash
qwen serve --hostname 0.0.0.0
```

`--token`이나 `QWEN_SERVER_TOKEN`이 제공되지 않으면, 비루프백 리스너는 128비트 임시 베어러(22자 URL-safe 문자)를 생성하고 시작 시 한 번 출력합니다. 명시적 플래그 값이 환경 변수보다 우선합니다. 비루프백 바인드에서 명시적 빈 값은 여전히 실패하며 부팅을 거부합니다. 루프백에서는 `QWEN_SERVER_TOKEN`을 덮어쓰고 `--require-auth` 아래 설명된 신뢰 토큰 없는 모드에서 바인드를 유지합니다. 기본 루프백 동작은 변경되지 않습니다.

와일드카드 바인드에서 시작 시 실제 인터페이스의 토큰 없는 로컬/네트워크 URL과 — 생성된 토큰 또는 대화형 터미널에서의 자체 토큰에 대해 — 레이블이 지정된 사설 LAN 주소 하나의 **비밀 포함 QR 코드**를 출력합니다. 와일드카드 열거는 Local Control이 자동으로 광고하는 것과 동일한 사설/링크로컬 LAN 모음만 나열합니다(RFC 1918 / RFC 3927 IPv4, 듀얼스택 바인드에서 fc00::/7 ULA IPv6 포함). `--local-control-address`는 Local Control을 해당 집합 외부의 주소로 옵트인시킬 수 있으며, 이 열거는 절대 출력하지 않습니다. VPN 어댑터와 컨테이너 브리지를 차단하는 소프트웨어 인터페이스 필터는 **이름 휴리스틱**([#9158](https://github.com/QwenLM/qwen-code/issues/9158))이며 보장이 아니므로 k8s 오버레이 이름(`cbr0`, `cali*`, `vxlan.*`)이 통과할 수 있습니다. 명시적 비루프백 바인드는 대신 선택한 주소 — 도달 가능한 주소 포함 — 를 정확히 출력하고 QR로 표시합니다. 컨테이너 내부에서 열거된 주소는 컨테이너 자체의 인터페이스이므로 게시된 포트에 도달하려면 호스트 주소로 대체해야 합니다. pty가 할당된 컨테이너는 대화형 터미널로 간주되므로 로그는 비밀 포함 상태를 유지합니다. QR을 스캔하여 URL 프래그먼트에 베어러가 포함된 내장 Web Shell을 엽니다. 브라우저는 URL에서 자격 증명을 제거하고 탭별 `sessionStorage`에 보관합니다. 또는 출력된 URL을 열고 토큰을 입력합니다. 누락되거나 만료된 자격 증명은 재시도 폼을 표시합니다. 생성된 토큰은 재시작 시 순환합니다. `--no-web`은 QR을 생략하며, 파이핑/리디렉션된 stdout은 QR 안에 안정적인 운영자 토큰을 다시 게시하지 않습니다 — 해당 경우는 `--token-qr`을 지정하는 억제 힌트와 주소 전용 QR(Web Shell은 도착 시 토큰을 요청)을 출력합니다. 사용자, 시스템 또는 시스템 기본 설정에서 `--token-qr`을 전달하거나 `serve.tokenQr`을 설정하면 전체 토큰 포함 QR를 anyway 출력합니다. `--no-token-qr`은 대화형 터미널과 생성된 토큰(여전히 자체 평문 라인으로 출력됨)을 포함한 모든 퀵스타트 경로에서 해당 실행에 대한 시작 퀵스타트 토큰 QR를 억제합니다. 이것은 `--local-control`이 설계상 출력하는 Local Control 페어링 QR을 제어하지 않습니다. QR을 출력할 수 없는 곳에서 요청하면(`--no-web`, 미해결 Web Shell 자산 또는 루프백 바인드) 아무것도 하지 않고 조용히 넘어가는 대신 stderr에 그렇게 알립니다. 주소는 방화벽이나 NAT 도달 가능성을 의미하지 않으며, 공용 IP는 자동으로 발견되지 않습니다.

내장 Web Shell의 동일 오리진 **HTTP** 요청은 `--allow-origin` 없이 작동합니다. 다른 브라우저 오리진도 여전히 해당 허용 목록이 필요하며, `Origin: null`은 계속 거부됩니다. WebSocket 지원 기능(터미널, 음성) 및 TLS 종료 리버스 프록시를 통해 데몬에 도달하는 브라우저는 여전히 명시적 `--allow-origin <origin>` 항목이 필요합니다 — 전달된 헤더는 동일 오리진을 설정하는 데 절대 신뢰되지 않습니다. `Host` 헤더를 재작성하는 일반 HTTP 중개자도 마찬가지입니다: nginx의 기본 `proxy_set_header Host $proxy_host`와 k8s Ingress는 모두 데몬이 브라우저의 `Origin`과 더 이상 일치하지 않는 `Host`를 보게 만듭니다. 브라우저가 실제로 보는 오리진에 대해 `--allow-origin <origin>`을 전달하거나, 프록시가 `Host`를 그대로 전달하도록 구성하십시오. **비루프백** 바인드에서 포트 변환만(`docker -p 8080:4170`)으로는 아무것도 필요하지 않습니다 — 동일 오리진 검사는 전달된 `Host`에 대해 `Origin`을 비교하며 수신 포트를 참조하지 않습니다. 기본 **루프백** 바인드에서는 그렇지 않습니다: DNS 리바인딩 Host 허용 목록은 데몬 자체 포트만 허용하므로, 포트 변환 터널(`ssh -L 8080:localhost:4170`)은 shell 문서를 포함한 모든 요청에 대해 `403 Invalid Host header`로 거부되며 `--allow-origin`으로 재정의할 수 없습니다 — 동일한 포트를 전달하거나(`ssh -L 4170:localhost:4170`) 비루프백으로 바인딩하십시오. **모바일 접근** 페어링 QR은 이를 요청하는 요청의 스키마와 `Host`에서 구축됩니다 — 전달된 헤더에서가 아닙니다 — 따라서 TLS 종료 프록시 뒤에서 데몬 자체의 `http` 스키마를 유지하며, 교환은 초대장이 발급된 오리진에 바인딩되어 있으므로 휴대전화의 `https` 페이지를 거부합니다. 데몬의 직접 주소를 탐색하면서 페어링하거나, 대신 휴대전화에서 토큰을 입력하십시오. OAuth가 활성화되고 `allowBearer: false`인 경우, 모바일 접근 페어링 QR은 의도적으로 사용할 수 없습니다 — 휴대전화 브라우저에서 데몬의 `publicOrigin`을 열고 OAuth로 로그인하십시오. 베어러는 코드 실행을 포함한 전체 데몬 API 권한을 부여합니다. 터미널 토큰과 QR 캡처를 비밀로 취급하십시오. HTTP는 암호화되지 않습니다. 기존 `--tls-cert`와 `--tls-key` 옵션은 자체 인증서를 사용한 HTTPS를 제공합니다.

## Web Shell에서 원격 데몬에 연결

자신의 머신에서 Web Shell의 원격 데몬을 사용하려면 연결 화면 또는 **데몬 상태**에 원격 데몬의 오리진(예: `https://dev-box.example:4170`)과 베어러 토큰을 입력합니다. 원격 데몬은 로컬 페이지의 오리진을 허용해야 합니다. 고정 포트의 브라우저 탭은 해당 오리진을 나열할 수 있습니다. 예: `qwen serve --hostname 0.0.0.0 --allow-origin http://localhost:4170`. 터미널의 WebSocket도 해당 항목이 필요합니다. **데스크톱 클라이언트**는 다릅니다: `http://127.0.0.1:<OS 할당 포트>`에서 자체 shell을 로드하므로 페이지 오리진이 매 시작 시 변경되며 고정 항목이 일치할 수 없습니다. `--allow-origin http://127.0.0.1:*`로 해당 오리진 클래스를 명시적으로 옵트인하십시오. 이는 REST API와 터미널/음성 WebSocket 모두에 대해 해당 루프백 호스트의 모든 포트를 허용합니다. `*`보다 선호합니다: `*`는 모든 브라우저 오리진을 허용하며 REST만 커버하고 WebSocket 게이트는 커버하지 않습니다. 토큰은 탭별, 데몬 오리진별로 보관되며 다른 데몬에 대해 재사용되지 않습니다. 사이드바는 한 번에 선택한 데몬 하나의 워크스페이스를 나열합니다. 데몬을 전환하면 페이지가 새로고침되며 로컬 및 원격 프로젝트 목록이 결합되지 않습니다. 기존 **워크스페이스 추가** 폼을 사용하여 선택한 데몬의 절대 경로를 등록합니다. `?daemon=`이 이 브라우저에서 이전에 연결한 적 없는 오리진을 지정하는 링크는 연결 화면에서 확인할 때까지 연결되지 않습니다. 크로스 오리진 연결은 독립 실행형 또는 임베딩 Web Shell 모두에서 브라우저 로컬 파일 브리지를 제공하지 않습니다. HTTPS 페이지는 HTTP 데몬에 연결할 수 없으므로 신뢰 네트워크 외부에서는 둘 다 HTTPS로 제공하십시오.

## 인증

루프백 외의 모든 것에 대해, 모든 API 요청은 베어러 토큰이 필요합니다. 재사용 가능한 클라이언트에 안정적인 토큰을 제공하거나, 토큰 없이 시작한 후 데몬이 생성하고 출력하는 임시 토큰을 사용하십시오:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --hostname 0.0.0.0 --port 4170
# → QWEN_SERVER_TOKEN을 사용; 토큰 소스가 없으면 임시 토큰을 생성
```

클라이언트는 일반 API 요청에서 `Authorization: Bearer <token>`을 전송합니다 — 내보낸 `$QWEN_SERVER_TOKEN` 또는 시작 시 출력된 베어러(해당 경로는 환경 변수를 설정하지 않으므로 시작 출력에서 값을 복사)입니다. `/health`는 **일반 루프백 바인드에서만** 면제되므로 파드 내부의 k8s/Compose 활성 probes는 자격 증명이 필요하지 않습니다. 비루프백 바인드(`--hostname 0.0.0.0` 등)에서 `/health`는 다른 일반 API 경로와 함께 토큰이 필요합니다 — 그렇지 않으면 공격자가 임의 주소를 probe하여 데몬의 존재를 확인할 수 있습니다. 채널 webhook 수신은 모든 모드에서 독립적이며 데몬 베어러 대신 구성된 `x-qwen-webhook-secret`을 사용합니다. `/capabilities`를 사용하여 구성된 토큰이 엔드투엔드로 올바른지 확인하십시오:

> **강화된 루프백(`--require-auth`).** 기본 루프백 토큰 없는 동작은 단일 사용자 노트북에서는 괜찮지만, 로컬 사용자가 `curl 127.0.0.1:4170`을 실행할 수 있는 공유 개발 호스트, CI 러너 또는 다중 테넌트 워크스테이션에서는 안전하지 않습니다. `--require-auth`를 전달하여 `127.0.0.1`에 바인딩된 경우에도 `/health`와 `/capabilities`를 포함한 모든 일반 API 경로에서 베어러 토큰을 필수로 만듭니다. 채널 webhook 수신은 `x-qwen-webhook-secret`으로 독립적으로 인증됩니다. Web Shell 문서 및 자산 경로는 pre-auth 상태를 유지합니다. `--no-web`으로 제거하십시오. 토큰 소스가 없는 경우 부팅이 실패하며, 루프백에서는 `--token`, `QWEN_SERVER_TOKEN` 또는 `--open-with-auth`가 필요합니다 — 마지막은 부팅 전에 자체 생성 토큰을 설치하므로 `--require-auth --open-with-auth`로 시작합니다. `--hostname` 지정에 따른 생성 키: 루프백 지정(`127.0.0.0/8`, `localhost`, `::1`, `[::1]`)은 절대 생성하지 않으며, 다른 모든 지정 — 루프백으로 해석되는 DNS 이름 포함 — 은 `--require-auth`를 충족하는 임시 베어러를 생성하여 시작 시 출력하며(소켓이 루프백에 바인딩된 경우 토큰만), 매 재시작마다 순환하므로 재사용 가능한 클라이언트에는 `--token`이나 `QWEN_SERVER_TOKEN`을 고정하십시오. 플래그가 켜지면 **인증되지 않은** 클라이언트는 `/capabilities`를 읽어 인증이 필요함을 발견할 수 없습니다. 발견 표면은 401 응답 본문 자체입니다. 인증 후 `caps.features.require_auth` 태그는 배포가 강화되었음을 사후 인증 확인합니다(감사/규정 준수 UI에 유용):
>
> ```bash
> qwen serve --require-auth --token "$(openssl rand -hex 32)"
> # → /health, /capabilities, /session, … 모두 Authorization: Bearer … 필요
> curl http://127.0.0.1:4170/health
> # → 401
> curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4170/capabilities | jq '.features | index("require_auth")'
> # → 13   (또는 다른 인덱스 — 인증 후 null이 아니면 태그가 존재함)
> ```

```bash
# 데몬이 시작 시 출력한 베어러 또는 자체 QWEN_SERVER_TOKEN을 붙여넣습니다.
TOKEN='<printed bearer>'
curl -H "Authorization: Bearer $TOKEN" http://your-host:4170/capabilities
# → {"v":1,"mode":"http-bridge","features":[...],"modelServices":[],"workspaceCwd":"/path/to/your-project"}
# 잘못된 토큰 → 401
```

토큰 비교는 일정 시간 비교입니다(SHA-256 + `crypto.timingSafeEqual`). 401 응답은 "누락된 헤더", "잘못된 스킴" 및 "잘못된 토큰"에 대해 동일하므로 사이드 채널이 구분할 수 없습니다.

### 인증된 Web Shell 시작

토큰을 수동으로 생성하지 않고 인증된 단일 사용자 시작을 하려면 명시적으로 옵트인하십시오:

```bash
qwen serve --open-with-auth
```

이 루프백 전용 모드는 `--token`이나 `QWEN_SERVER_TOKEN`이 토큰을 제공하지 않을 때 256비트 베어러 토큰을 생성한 다음, 열린 Web Shell에 `#token=` URL 프래그먼트로 전달합니다. Shell은 프래그먼트를 제거하고 해당 탭의 `sessionStorage`에 자격 증명을 보관합니다. 새로고침은 작동하지만 탭을 닫거나 데몬을 재시작하면 자격 증명이 손실됩니다. CI, SSH 또는 자동 열기를 사용할 수 없는 다른 환경에서는 데몬이 시작되고 수동 열기를 위한 프래그먼트 URL을 출력합니다. 출력된 URL은 비밀 포함입니다.

이 플래그는 기본적으로 꺼져 있으며, 브라우저 열기 동작을 포함하고 Web Shell, 빌드된 Web Shell 자산 및 루프백 바인드가 필요합니다. 단순 `qwen serve --open`은 루프백에서 토큰 없이 유지됩니다. 인증된 열기 모드에서 일반 API 경로는 베어러 없는 다른 로컬 클라이언트를 거부합니다. 정적 Web Shell 자산과 루프백 `/health`는 `--require-auth`도 설정되지 않은 한 기존 pre-authentication 동작을 유지합니다. 여러 클라이언트나 다시 열 수 있는 Web Shell에는 안정적인 공유 토큰을 대신 사용하십시오:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --open
```

`--open-with-auth`는 CLI 소유의 편의 기능이며 다른 데몬 토큰 소스가 아닙니다: 해당 옵션이 정의되면(비어 있더라도) `--token`을 선택하고, 그렇지 않으면 `QWEN_SERVER_TOKEN`을 선택한 다음 선택된 값을 트리밍하고 결과가 비어 있는 경우에만 생성합니다. 데몬은 생성된 값을 유지하거나 `QWEN_SERVER_TOKEN`으로 내보내지 않으며, 기존 내부 인증된 자식 핸드오프는 변경되지 않습니다. Web Shell은 브라우저 복사본을 수신 탭의 `sessionStorage`에만 저장합니다. 이 모드는 크로스 탭 또는 외부 클라이언트 자격 증명 발견 메커니즘을 추가하지 않습니다. 토큰은 독립적으로 취소할 수 없으며 클라이언트 아이덴티티에 연결되지 않습니다. 소유는 다른 베어러 토큰과 동일한 데몬 권한을 부여합니다. [인증된 Web Shell 시작 설계](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-08-22-serve-open-with-auth.md) 및 [#4514](https://github.com/QwenLM/qwen-code/issues/4514)의 관련 향후 작업을 참조하십시오.

## HTTPS / TLS

기본적으로 데몬은 일반 HTTP를 제공합니다. `localhost`에서는 괜찮지만, LAN IP(`https://192.168.x.x:4170`)를 hit하는 휴대전화나 태블릿은 `http://`에서 [보안 컨텍스트](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)가 **아닙니다** — 따라서 브라우저는 `getUserMedia`(음성 입력), WebRTC 및 기타 보안 컨텍스트 전용 API를 차단합니다. `--tls-cert` + `--tls-key`를 전달하여 Web Shell을 HTTPS로 제공하고 이들을 활성화하십시오:

```bash
# 1. 로컬 CA를 설치하고 신뢰합니다(일회성). 모바일 장치도
#    이 CA를 신뢰해야 합니다 — mkcert는 루트 인증서의 위치를 출력합니다.
mkcert -install

# 2. 머신의 LAN IP에 대한 인증서를 생성합니다. localhost / 127.0.0.1도
#    SAN에 추가합니다: `--open`으로 데몬이 브라우저 URL을 127.0.0.1로
#    재작성하므로 LAN IP만으로 범위가 지정된 인증서는
#    ERR_CERT_COMMON_NAME_INVALID로 거부됩니다. (mkcert는 모든 호스트에 따라
#    출력 이름을 지정합니다.)
mkcert 192.168.1.100 localhost 127.0.0.1

# 3. HTTPS로 데몬을 시작합니다. 비루프백 바인드는 여전히 토큰이 필요하며,
#    브라우저 Origin은 CORS를 통해 허용되어야 합니다.
qwen serve \
  --hostname 0.0.0.0 \
  --token "$(openssl rand -hex 32)" \
  --tls-cert "./192.168.1.100+2.pem" \
  --tls-key "./192.168.1.100+2-key.pem" \
  --allow-origin "https://192.168.1.100:4170"
# → qwen serve listening on https://0.0.0.0:4170
```

참고:

- **두 플래그 모두 또는 모두 없음** — 하나만 제공되면 부팅이 실패합니다(키 없는 인증서는 HTTPS 리스너를 시작할 수 없습니다).
- **TLS는 인증과 직교합니다** — HTTPS는 전송을 암호화합니다. 베어러 토큰이 구성되면 일반 루프백 바인드에서 `/health`를 제외한 일반 API 경로를 게이트합니다. 루프백 `/health`도 게이트하려면 `--require-auth`를 전달하십시오. 채널 webhook 수신은 항상 자체 공유 비밀을 사용합니다. 비루프백 바인드는 TLS 유무와 관계없이 항상 토큰을 지닙니다 — 전달한 토큰 또는 데몬이 생성하여 시작 시 출력하는 임시 토큰.
- **범위는 TLS 종료만** — 자동 생성 없음, ACME / Let's Encrypt 없음. 이것은 LAN / 개발 편의 기능입니다. 인터넷 노출 배포의 경우 리버스 프록시에서 TLS를 종료하십시오(아래 [위협 모델](#default-deployment-threat-model) 참조).
- **채널 워커는 `https://`로 데몬에 다시 연결합니다** — 따라서 제공 인증서도 신뢰해야 합니다. 자체 서명 인증서(또는 자체 루트를 carry하는 전체 체인)는 아무것도 필요하지 않습니다: 데몬이 각 워커의 `NODE_EXTRA_CA_CERTS`에 주입합니다. 위의 mkcert 흐름은 **CA 발급**이므로 리프만으로는 체인을 앵커할 수 없습니다 — 데몬의 시작 환경에서 `NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem"`을 내보낸 후 `--channel`로 시작하십시오. 운영자가 설정한 값은 데몬 인증서와 _병합_되며 대체되지 않습니다. 없으면 데몬은 정상적으로 부팅되지만 모든 채널 워커가 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`로 재시작 루프에 빠집니다. 데몬 로그가 부팅 시 격차를 이름으로 알립니다.
- **IPv6 와일드카드 바인드는 이 호스트가 실제로 할당한 루프백으로 다시 연결됩니다** — `--hostname ::`(또는 `[::]`)는 IPv6 소켓에 바인딩합니다. (빈 `--hostname`은 리스너에 도달하지 않습니다: 부팅이 바인딩 전에 운영자 오류로 거부하므로 `HOSTNAME`이 설정되지 않은 compose 파일은 조용히 와일드카드하는 대신 크게 실패합니다.) 해당 소켓은 듀얼스택입니다(Node가 `IPV6_V6ONLY=0`을 고정하므로 `net.ipv6.bindv6only` sysctl은 이를 변경하지 않습니다), 두 루프백 모두 일반적으로 도달할 수 있습니다 — 하지만 IPv4가 전혀 없는 호스트는 `::1`만 가지고, `::`를 바인딩하지만 루프백에 `::1`이 없는 호스트(예: `net.ipv6.conf.lo.disable_ipv6=1`)는 `127.0.0.1`만 가집니다. 워커는 이 호스트가 할당할 때 `[::1]`로, 그렇지 않으면 `127.0.0.1`로 전송됩니다. IPv6 와일드카드 바인드의 제공 인증서는 SAN에 두 루프백을 모두 carry해야 합니다(`mkcert localhost 127.0.0.1 ::1`로 커버). 부팅 신뢰 진단은 워커가 연결할 정확한 URL을 검사하고 격차를 이름으로 알립니다. `--hostname 0.0.0.0`은 변경되지 않으며 여전히 `127.0.0.1`이 필요합니다.
- **`--tls-cert`를 제자리에서 순환하려면 데몬 재시작이 필요합니다** — 데몬은 부팅 시 읽은 바이트를 제공하므로, 재시작할 때까지 재생성된 워커는 데몬이 제시하는 것보다 최신 내용을 로드할 수 있으며 핸드셰이크가 실패합니다.

## 내장 서드파티 OAuth 로그인 (GitHub / OIDC)

원격 브라우저에서 장수명 정적 베어러 토큰을 단명하고 취소 가능한 `HttpOnly` 세션 쿠키(`HTTPS 위의 `__Host-qwen_session`)로 대체하려면, Authorization Code + PKCE와 비대칭 JWKS ID 토큰을 지원하는 **GitHub** 및/또는 모든 표준 **OpenID Connect (OIDC)** ID 제공자에 대한 내장 OAuth를 구성하십시오.

운영자 소유 설정(`~/.qwen/settings.json`, `serve.oauth` 아래 — 보안상 워크스페이스 설정은 무시됨) 또는 `--oauth-config <path>`(또는 `QWEN_SERVE_OAUTH_CONFIG`)에 전달된 독립 실행형 JSON 파일로 구성합니다:

```json
{
  "enabled": true,
  "publicOrigin": "https://daemon.example.com",
  "allowBearer": true,
  "sessionTtlSeconds": 86400,
  "sessionIdleTtlSeconds": 28800,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "label": "GitHub",
      "clientId": "Ov23li...",
      "clientSecretEnv": "QWEN_SERVE_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["123456"]
    },
    {
      "id": "corp",
      "type": "oidc",
      "label": "Company SSO",
      "issuer": "https://idp.example.com",
      "clientId": "qwen-daemon",
      "clientSecretEnv": "QWEN_SERVE_OIDC_CLIENT_SECRET",
      "allowedSubjects": ["user-sub-1"],
      "allowedEmails": ["alice @example.com"]
    }
  ]
}
```

제공자 콜백 URL을 `<publicOrigin>/auth/oauth/callback/<provider-id>`(예: `https://daemon.example.com/auth/oauth/callback/github`)로 등록하고, 비밀 환경 변수를 내보낸 후 시작합니다:

```bash
export QWEN_SERVE_GITHUB_CLIENT_SECRET="..."
qwen serve --hostname 0.0.0.0 --oauth-config /etc/qwen/oauth.json
```

보안 자세 및 옵션:

- **실패 폐쇄 인증화 허용 목록** — OAuth 인증은 아이덴티티를 증명하지만 호스트 권한을 증명하지는 않습니다. 모든 제공자는 `allowedSubjects`(선호: 변경 불가능한 GitHub 숫자 사용자 ID 또는 OIDC `sub`), `allowedLogins`(GitHub) 또는 `allowedEmails`(OIDC, 엄격하게 `email_verified: true` 필요) 중 하나 이상을 나열해야 합니다. 허용 목록이 비어 있으면 부팅이 실패합니다.
- **원격 오리진에 HTTPS 필요** — 비루프백 `publicOrigin`과 OIDC `issuer` 값은 `https://`를 사용해야 합니다. 리디렉션 URI는 항상 `publicOrigin`에서 구축되며 전달된 요청 헤더에서는 절대 구축되지 않습니다.
- **동일 오리진 `HttpOnly` 세션 + CSRF/CSWSH 보호** — 브라우저 세션은 `HttpOnly; SameSite=Lax` 쿠키를 사용합니다(HTTPS 위에서 `Secure`). 쿠키 인증된 변경은 정확한 동일 오리진 `Origin` / `Sec-Fetch-Site: same-origin`이 필요하며, 쿠키 인증된 WebSocket 업그레이드는 확인된 동일 오리진 `Origin`이 필요합니다. SHA-256 세션 해시만 `$RUNTIME_DIR/daemon/oauth-sessions.json` 아래에(`0600`으로) 유지됩니다. 유지된 세션은 `publicOrigin`이나 제공자 허용 목록/클라이언트 구성이 변경되면 무시됩니다.
- **베어러 토큰과의 공존** — `allowBearer`는 기본적으로 `true`이므로 CLI, SDK 및 채널 워커는 브라우저가 OAuth로 로그인하는 동안에도 `QWEN_SERVER_TOKEN`을 계속 사용합니다(로그인 화면에서 접을 수 있는 베어러 폴백 포함). `allowBearer: false`로 설정하여 기본 리스너에서 베어러 인증을 비활성화합니다. Web Shell 페어링 QR/초대 및 교환 엔드포인트는 해당 모드에서 의도적으로 사용할 수 없으므로 **모바일 접근** 페어링이 디바이스 토큰을 발행할 수 없습니다 — 대신 휴대전화에서 OAuth로 로그인하십시오.
- **세션 관리** — Web Shell에서 **데몬 상태**를 열어 활성 브라우저 세션을 보고, 손실된 디바이스를 취소하거나, 로그아웃하십시오.

## 기본 배포 위협 모델

- **루프백만** — `127.0.0.0/8`, `localhost` 또는 `::1`. 인증 불필요.
- **`localhost`는 한 번 해석되고 고정된 후 수신 후 검증됩니다** — 실제 리스너 주소가 `127.0.0.0/8`이나 `::1` 밖에 있으면 토큰 없는 시작이 리스너를 닫고 실패합니다.
- **`--hostname 0.0.0.0`은 토큰이 필요합니다** — 토큰 소스가 없으면 생성됩니다. 명시적으로 빈 소스는 여전히 실패 폐쇄됩니다.
- **`LOOPBACK_BINDS`는 IPv6를 포함** — `::1`과 `[::1]`은 토큰 없는 규칙에 대해 루프백으로 간주됩니다.
- **Host 헤더 허용 목록** — **루프백** 바인드에서 데몬은 DNS 리바인딩으로부터 방어하기 위해 `Host:`가 `localhost:port` / `127.0.0.1:port` / `[::1]:port` / `host.docker.internal:port` 또는 정확히 바인딩된 루프백 주소와 포트와 일치하는지 확인합니다(RFC 7230 §5.4에 따라 대소문자 무시). 포트 80 또는 443에서 수신할 때 해당 포트 없는 형태도 허용됩니다. 브라우저가 스킴 기본 포트를 생략하기 때문입니다. 이것은 전체 IPv4 루프백 범위(`127.0.0.0/8`)를 지원하면서 관련 없는 Host를 허용하지 않습니다. **비루프백 바인드(`--hostname 0.0.0.0`)는 의도적으로 Host 허용 목록을 우회합니다** — 운영자가 노출 영역을 선택했으므로 베어러 토큰 게이트가 일반 API 경로의 유일한 인증 계층입니다. 리버스 프록시 / SNI / 클라이언트 인증서 고정은 데몬이 아닌 운영자의 책임입니다. 비루프백 바인드에서 Host 기반 격리가 필요하면 프론트 프록시에서 TLS를 종료하고 Host를 확인하십시오.
- **CORS는 기본적으로 모든 브라우저 오리진을 거부** — `403` JSON을 반환합니다. **`--allow-origin <pattern>`**(반복 가능)을 전달하여 특정 브라우저 오리진을 옵트인합니다. 각 값은 리터럴 `*`(모든 오리진 — **루프백** 바인드에서 베어러 토큰이 구성되지 않으면 부팅이 거부되고, 비루프백 바인드는 토큰 생성이 하나를 제공하므로 부팅됩니다. 루프백에서 `--require-auth`는 `/health`가 기본적으로 루프백에서 pre-auth 상태이므로 완전한 강화를 위해 권장됩니다 — Web Shell 정적 자산(`/', `/assets/*`, `/manifest.webmanifest`, `/sw.js`, `/session/:id`, `/plugins`, `/channels`, `/channel-events`, `/live`, `/scheduled-tasks`, `/pr-watches`, `/goals`, `/artifacts` 및 `/settings` 문서 탐색)은 모든 모드에서 베어러 이전에 마운트되며 `--require-auth` 아래에서도 pre-auth 상태를 유지하므로 잔여 브라우저 표면이 중요할 때 `--no-web`을 사용하십시오) 또는 표준 URL 오리진(`<scheme>://<host>[:<port>]`, 후행 슬래시 / 경로 / userinfo 없음). 루프백 호스트는 포트 와일드카드(`<scheme>://<loopback-host>:*`)를 대신 사용할 수 있습니다. 구성된 베어러 토큰이 필요하며(없으면 부팅이 거부), 스킴과 호스트를 정확히 일치시키고(`127.0.0.1`, `localhost` 및 `[::1]`은 별개 항목), REST 전용 `*`를 제외한 유일한 와일드카드 형태입니다. 토큰 없는 **루프백** 바인드에서 HTTP(S) 항목은 루프백 호스트를 사용해야 합니다. 비루프백 바인드는 항상 토큰을 지닙니다 — 제공되거나 생성된 — 원격 호스팅 브라우저 오리진이 데몬 사용자로 운영자 API를 통해 코드를 실행할 수 있기 때문입니다. 명시적 브라우저 확장 오리진은 토큰 없는 로컬 자동화 경로를 유지합니다. 일치하는 오리진은 적절한 CORS 응답 헤더(`Access-Control-Allow-Origin: <echoed>`, `Vary: Origin` plus 표준 메서드 / 헤더 / max-age 및 노출된 `Retry-After`)를 받습니다. 일치하지 않는 오리진도 기본 벽과 동일한 인벬로프의 403을 받습니다. `caps.features.allow_origin`은 SDK / webui 클라이언트가 데몬이 크로스 오리진 hit을 존중하는지 사전에 확인하도록 조건부로 광고됩니다. 예: `qwen serve --allow-origin http://localhost:3000 --allow-origin http://localhost:5173`. 루프백 자체 오리진 hit(예: Web Shell UI)은 영향을 받지 않습니다 — 별도의 Origin 제거 shim이 `--allow-origin`과 관계없이 처리합니다. 내장 원격 Web Shell의 동일 오리진 **HTTP** 요청도 `--allow-origin` 없이 작동합니다: 비루프백 기본 리스너에서 직접 소켓 스킴과 정규화된 `Host` authority와 동일한 `Origin`은 베어러 인증된 후 CORS 벽 앞에서 제거되며, 기존 공개 정적 경로는 인증되지 않은 상태로 유지됩니다. 두 가지 배제는 여전히 `--allow-origin`이 필요합니다 — 전달된 헤더는 동일 오리진 신뢰를 설정하지 않으므로 TLS 종료 리버스 프록시의 `https` 브라우저 오리진은 동일 오리진이 아니며(`Host` 헤더를 재작성하는 일반 HTTP 중개자도 마찬가지입니다. nginx의 기본 `proxy_set_header Host $proxy_host` 또는 k8s Ingress. 해결책은 브라우저가 보는 오리진에 대한 `--allow-origin <origin>` 또는 `Host`를 그대로 전달하는 프록시입니다 — 포트 변환만으로는 아무것도 필요하지 않습니다. 전달된 `Host`만 비교되고 스킴 기본 `:80`/`:443`만 제거되기 때문입니다), WebSocket 업그레이드 경로(터미널, 음성)는 동일 포트 루프백 오리진, 명시적으로 허용 목록에 있는 오리진(루프백 포트 와일드카드 포함) 및 Local Control 리스너 자체의 오리진만 허용하는 별도의 CSWSH 게이트를 유지합니다. `*` 리터럴은 여기에 적용되지 않습니다.
- **Chrome 확장 브라우저 자동화는 프레이밍과 분리됩니다.** `qwen serve --allow-origin chrome-extension://<id>`는 확장이 Web Shell을 프레이밍하고 데몬에 연결할 수 있게 합니다. 콘솔/네트워크/스크린샷/클릭 도구는 외부 CDP MCP 어댑터 명령이 필요합니다: `QWEN_CDP_MCP_COMMAND=/path/to/cdp-mcp-adapter qwen serve --allow-origin chrome-extension://<id>`. 기본 CLI 패키지는 브라우저 자동화 어댑터를 번들하지 않습니다. 클라이언트는 해당 도구를 사용 가능으로 표시하기 전에 `caps.features.includes('browser_automation_mcp')`를 확인할 수 있습니다.
- **생성된 `qwen --acp` 자식은 소유 런타임의 유효 환경을 수신합니다.** 데몬은 프로세스 환경 기반을 고정하고, 해당 워크스페이스의 설정/환경 파일 오버레이를 런타임 로컬 스냅샷에 적용하며, 오버레이를 `process.env`에 다시 쓰지 않습니다. 다른 런타임의 동일한 이름 키는 교차하지 않습니다. `QWEN_SERVER_TOKEN`은 에이전트가 데몬 베어러를 필요로 하지 않으므로 생성 전에 스크러빙됩니다. 로더에 영향을 주는 변수(`NODE_OPTIONS`, `npm_config_node_options` 및 npm의 구성 파일 리디렉션, `NODE_PATH`, `OPENSSL_CONF`, `NODE_REPL_EXTERNAL_MODULE`, `npm_config_node_gyp`, `npm_config_init_module`, `LD_PRELOAD`, `LD_AUDIT`, `DYLD_INSERT_LIBRARIES`, `BASH_ENV`, `ZDOTDIR`, 내보낸 bash 함수 정의 `BASH_FUNC_*`)도 세션 서브프로세스에 전달되지 않습니다 — 데몬은 자체 `process.env`와 세션 호스팅 자식이 생성하는 고정 기반 환경에서 이들을 스크러빙합니다(기반 환경은 `.ts` 항목이 여전히 tsx 로더가 필요한 `DEV=true` 하스에서 유지), `.env` / `settings.json` `env` 소스는 이들을 거부합니다([설정](./configuration/settings.md) 참조). 이것은 데몬이 호스팅하는 모든 세션에 적용됩니다. `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `QWEN_*` 및 `DASHSCOPE_API_KEY`와 같은 기본 자격 증명은 런타임 오버레이가 변경하지 않는 한 통과합니다. **이것은 의도적이며 샌드박스가 아닙니다.** 에이전트는 동일한 UID로 실행되며 shell 도구 접근이 있으므로 `~/.bashrc`, `~/.aws/credentials` 또는 `~/.npmrc`의 모든 것은 프롬프트 인젝션으로 도달 가능합니다. 런타임 간 환경 격리는 운영 체제 보안 경계가 아닙니다. 에이전트에게 신뢰하지 않을 자격 증명을 가진 아이덴티티로 `qwen serve`를 실행하지 마십시오.
- **에이전트 텍스트 읽기는 자식 로컬이며 일반 CLI 권한 규칙을 따르고, 워크스페이스 파일시스템 경계를 따르지 않습니다.** 직접 `read_file`는 등록된 모든 워크스페이스 밖의 호스트 텍스트 경로에 도달할 수 있습니다: 외부 경로는 기본적으로 확인이 필요하며, 허용 규칙이나 승인 모드가 자동으로 승인할 수 있습니다. 승인된 읽기는 워크스페이스 파일시스템의 반환 출력, 전체 스냅샷 및 대형 텍스트 스캔 캡 대신 구성 가능한 CLI 출력 제한을 사용합니다. 이것은 모든 공유 텍스트 읽기 소비자에 적용되므로 쓰기, 편집, 노트북, sed 및 아티팩트 작업이 수행하는 사전 읽기는 워크스페이스 파일시스템의 읽기 감사, 심볼릭 링크 거부 및 읽기 측 TOCTOU 보호와 함께 해당 캡을 잃습니다 — 정확한 목록은 [읽기 설계](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-local-text-reads.md)를 참조하십시오. 확인 페이로드는 파일을 읽어 구축되므로 워크스페이스 외부 diff는 누구나 승인하기 전에 연결된 **모든** SSE 구독자에게 전달됩니다 — 대화형 CLI에서 해당 콘텐츠는 터미널에 있는 사람만 볼 수 있습니다. 인증된 데몬 클라이언트를 동일한 보안 주체로 취급하십시오. HTTP 파일시스템 경로는 워크스페이스 범위이며 에이전트 발견 도구 동작은 변경되지 않습니다.
- **내장 텍스트 도구의 승인된 최종 쓰기는 좁은 동일 호스트 경로를 가집니다.** `write_file`, `edit`, `notebook_edit` 및 shell 도구의 시뮬레이션된 sed 편집기는 기존 권한 정책이 실행을 허용한 후에만 내부 출처를 첨부합니다. 따라서 최종 ACP 텍스트 쓰기는 두 번째 확인 없이 소유 워크스페이스 밖의 절대 경로를 대상으로 할 수 있습니다. 허용 규칙, AUTO/AUTO_EDIT 및 YOLO는 CLI와 동일하게 동작하며, 거부, 계획, Hook/Guard 거부 및 실행 전 취소는 최종 쓰기를 보내지 않습니다. 도구가 이미 취소 불가능한 파일시스템 작업에 들어간 후의 취소는 해당 도구의 기존 동작을 유지합니다. 워크스페이스 대상은 여전히 WFS를 사용합니다. 외부 대상은 동일한 신뢰 스냅샷, 5MiB 인코딩 제한, 리프 심볼릭 링크 거부, 표준 경로 잠금, 원자적 이름 변경, 모드 보존, 기본적으로 `0600` 새 파일 모드(구성 가능 — [에이전트 텍스트 쓰기의 새 파일 모드](./qwen-serve-config.md#new-file-mode-for-agent-text-writes) 참조), 생성 가드 및 파일시스템 감사와 함께 데몬 호스트 작성기를 사용합니다. HTTP 쓰기, 일반 또는 표시되지 않은 ACP 쓰기, 주입된 브리지/워크스페이스 레지스트리/팩토리 통합 및 임의의 shell 리디렉션은 이 예외를 받지 않습니다. [외부 쓰기 설계](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-external-tool-text-writes.md)를 참조하십시오.
- **구독자별 경계 SSE 큐** — 큐를 오버플로하는 느린 클라이언트는 `client_evicted` 터미널 프레임을 받고 닫힙니다. 하나의 정체된 소비자가 데몬을 고정할 수 없습니다.
- **세션별 프롬프트 수용 캡** — 세션당 5개의 수용되었지만 미해결 프롬프트가 기본값입니다. 버그가 있는 클라이언트는 하나의 세션에 무제한 프롬프트 promise나 임시 SSE 대기를 큐에 넣을 수 없습니다.
- **우아한 종료** — SIGINT/SIGTERM은 리스너를 닫기 전에 에이전트 자식을 배수합니다(자식당 10초 마감).

> ⚠️ **권한 투표는 세션 범위입니다 — 그리고 지속적인 공유 베어러 주의사항.** `POST /session/:id/permission/:requestId`를 선호합니다: 명명된 라이브 세션을 소유한 런타임으로 라우팅되며 기본 브리지로 폴백하지 않습니다 — 새로운 다중 워크스페이스 통합은 항상 이 경로를 사용해야 합니다(사전 확인 `caps.features.session_permission_vote`). 레거시 프로세스 전역 `POST /permission/:requestId`는 오래된 단일 워크스페이스 클라이언트를 위해 유지됩니다: 기본 바인딩이며 다른 등록된 런타임이 소유한 세션에 대해 `404`를 반환합니다 — 기본 `first-responder` 정책에서 손실된 투표와 동일한 본문 — 따라서 해당 `404`가 요청이 이미 응답되었음을 의미하지는 않습니다. 경로 테이블: [데몬 REST API 레퍼런스](../developers/daemon-rest-api-reference.md#permissions). 지속적인 주의사항: 베어러 토큰을 가진 모든 클라이언트는 동일한 보안 주체입니다 — 신뢰할 수 없는 당사자와 공유되는 베어러 뒤에서 `qwen serve`를 실행하지 마십시오.
>
> ⚠️ **알려진 제한 — `POST /session/:id/prompt` 본문이 10MB로 제한됩니다.** 이미지 / PDF / 오디오를 포함하는 10MB를 초과하는 멀티모달 프롬프트는 경로 로직이 실행되기 전에 본문 파싱 시점에 실패합니다(스트리밍 없음, 중간 업로드 중단 없음). 해결 방법: 클라이언트 측에서 콘텐츠를 축소하거나, 경로 참조를 전달하고 에이전트가 `readTextFile`을 통해 파일을 읽게 하십시오.
>
> **NAT 뒤의 유령 SSE 연결 — 기본적으로 경계가 지정됩니다.** TCP RST 없이 사라지는 클라이언트(예: 유휴 흐름을 조용히 드롭하는 NAT 박스) 또는 단순히 읽기를 중단하면 커널 수준에서 소켓이 "alive" 상태로 유지됩니다. 세 가지 기본 활성화 계층이 피해를 경계합니다:
>
> 1. **쓰기 정체 리퍼** — REST 세션 이벤트 스트림(`GET /session/:id/events`)에서 15초 하트비트가 계속 쓰기를 시도합니다. 커널 전송 버퍼가 차면 쓰기가 `drain`에서 정체되고, 예산보다 오래 정체된 스트림(기본 60초, [`--writer-idle-timeout-ms <n>`](./qwen-serve-config.md#deadlines-and-writer-idle-timeout)으로 재정의)은 `reason: 'writer_idle_timeout'`와 함께 터미널 `client_evicted` 프레임을 받고 강제 종료됩니다(RST이므로 제로 윈도우 피어에 대해서도 리스너 슬롯이 해제됩니다). 하트비트가 계속 플러시되는 정상적인 유휴 스트림은 어떤 예산에서도 절대 축출되지 않습니다.
> 2. **TCP keepalive** — 기본, local-control 및 원격 접근 리스너의 모든 수용된 소켓은 30초 유휴 지연으로 keepalive를 활성화하여, 소켓이 유휴 상태인 동안 피어가 사라진 반열림 연결을 커널이 회수할 수 있게 합니다.
> 3. **SSE 수용 캡** — `--max-sse-connections`(기본 리스너 캡의 80%)는 오버플로 스트림이 모든 `server.maxConnections` 슬롯을 점유하기 전에 `503` + `Retry-After`로 거부하므로 `/health`와 Web Shell은 포화 상태에서도 도달 가능한 상태로 유지됩니다. 캡은 모든 장수 스트림 표면을 커버합니다: REST 세션 이벤트 스트림, 에이전트 세션 이벤트, 세션/워크스페이스 생성, 아티팩트 라이브러리 및 사이드 질문 스트림, 호스팅 하네스 이벤트 핸들러 및 ACP SSE/WebSocket 전송. 각 페어링 리스너(local-control / 원격 접근)는 추가로 자체 64-소켓 예산의 80%(51개 스트림)로 고정되므로 LAN 플릿도 페어링 표면을 다운시킬 수 없습니다.
>
> 범위: 쓰기 정체 리퍼(계층 1)는 REST 세션 이벤트 스트림만 커버합니다. 다른 표면은 자체 수명 주기로 종료되며(생성자가 완료, ACP 유휴 TTL 회수, 하트비트가 계속 플러시) 그 동안 공유 캡으로 경계됩니다. 읽기를 중단하는 피어는 해당 표면에서 쓰기를 정체시키지만 슬롯을 회수하는 리퍼는 없습니다: 스트림은 수명 주기가 종료되거나 종료 시 강제 종료될 때까지 캡의 점유를 유지하므로 정체된 비 REST 플릿은 리퍼가 REST에서 회수할 헤드룸을 소비할 수 있습니다. 공유 캡은 그러한 슬롯이 한 번에 몇 개 존재할 수 있는지를 경계합니다. 점유는 두 번 보고됩니다: `restSseActive`는 REST 이벤트 표면만 유지하며, `runtime.transport.streamOccupancy`(합계, 표면별, 리스너별) 및 딥 헬스 `connectedClients`는 모든 표면을 동일한 캡(`limits.maxSseConnections`, `limits.maxSseConnectionsPerListener`, `connectedClientsMax`)에 대해 커버합니다. 세션별 EventBus 구독자 캡(64) 및 마운트별 ACP 연결 캡은 추가 프로토콜 수준 경계로 유지됩니다.
>
> RST를 삼키는 네트워크의 운영자는 리퍼 예산을tighten할 수 있습니다(예: `30000`). 기능 태그 `writer_idle_timeout`은 명시적 플래그 값이 설정될 때 광고됩니다.