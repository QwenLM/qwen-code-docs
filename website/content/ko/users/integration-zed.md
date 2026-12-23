# Zed에서 Qwen Code 사용하기

Agent Client Protocol(ACP)을 통해 [Zed](https://zed.dev/)에서 Qwen Code를 외부 에이전트로 사용할 수 있습니다. Agent Panel에서 ` @`로 파일을 언급할 수 있고, Threads Sidebar에서 이전 대화로 돌아갈 수 있습니다.

![Zed Editor Overview](https://img.alicdn.com/imgextra/i1/O1CN01aAhU311GwEoNh27FP_!!6000000000686-2-tps-3024-1898.png)

## ACP Registry에서 설치 (권장)

Zed가 Qwen Code 패키지를 직접 관리하므로 글로벌 CLI 설치는 건너뛸 수 있습니다.

1. Zed의 명령어 팔레트를 열고 `zed: acp registry`를 실행합니다. **Agent Settings** → **External Agents** → **Add Agent** → **Install from Registry**로 이동할 수도 있습니다.
2. **Qwen Code**를 찾아 **Install**을 클릭합니다.

   ![ACP Registry](https://img.alicdn.com/imgextra/i4/O1CN0186ybL61EeG35fHFjy_!!6000000000376-2-tps-3056-1705.png)

3. Agent Panel에서 **Qwen Code**로 새 스레드를 시작합니다. 로그인을 요청받으면 로그인한 후, 메시지를 보내 응답이 오는지 확인합니다.

   ![Qwen Code ACP Installed](https://img.alicdn.com/imgextra/i1/O1CN01OXHhoR1J8irAvjs8F_!!6000000000984-2-tps-1247-703.png)

## 기존 Zed 확장 기능에서 마이그레이션

[Zed는 v1.5.0부터 에이전트 서버 확장 기능을 지원 중단](https://zed.dev/docs/extensions/agent-servers)했습니다. 기존 Qwen Code 확장 기능은 글로벌 CLI를 업데이트해도 CLI `0.10.0`을 실행합니다.

Extensions 패널에서 Qwen Code를 설치했다면, ACP Registry에 이미 설치된 상태로 표시되는지 확인합니다. 필요하면 위의 단계에 따라 설치합니다. Extensions 패널에서 이전 확장 기능을 제거하기 전에, 새 스레드에서 Registry 에이전트가 응답하는지 확인합니다.

## 로컬 CLI를 커스텀 에이전트로 사용

CLI 버전을 직접 관리하려면 이 옵션을 선택합니다. [Node.js 22 이상](https://nodejs.org/)을 설치하고 터미널에서 다음 명령어를 실행합니다.

```bash
npm install -g @qwen-code/qwen-code
qwen --version
```

Zed에서 **Agent Settings** → **External Agents** → **Add Agent** → **Add Custom Agent**를 엽니다. 설정에 다음 항목을 추가합니다. 이미 `agent_servers` 객체가 있다면 그 안에 `Qwen Code (local)` 항목만 추가합니다.

```json
{
  "agent_servers": {
    "Qwen Code (local)": {
      "type": "custom",
      "command": "qwen",
      "args": ["--acp"]
    }
  }
}
```

Agent Panel에서 **Qwen Code (local)**로 새 스레드를 시작합니다.

![Qwen Code Integration](https://img.alicdn.com/imgextra/i1/O1CN013s61L91dSE1J7MTgO_!!6000000003734-2-tps-2592-1234.png)

## 문제 해결

- Registry 에이전트가 표시되지 않으면 `zed: acp registry`를 실행하고 **Qwen Code**가 설치되어 있는지 확인합니다.
- Zed가 로컬 CLI를 찾지 못하면 `command`를 `qwen` 실행 파일의 전체 경로로 설정합니다.
- 에이전트가 응답하지 않으면 명령어 팔레트에서 `dev: open acp logs`를 실행합니다. [이슈를 보고](https://github.com/QwenLM/qwen-code/issues)할 때 Zed 버전, 설치 방법, 민감 정보를 제거한 관련 로그 메시지를 포함합니다.
