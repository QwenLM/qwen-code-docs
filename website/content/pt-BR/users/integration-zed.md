# Qwen Code no Zed

Use o Qwen Code como um agente externo no [Zed](https://zed.dev/) através do Agent Client Protocol (ACP). Você pode mencionar arquivos com ` @` no Agent Panel e retornar a conversas anteriores na Threads Sidebar.

![Visão geral do Zed Editor](https://img.alicdn.com/imgextra/i1/O1CN01aAhU311GwEoNh27FP_!!6000000000686-2-tps-3024-1898.png)

## Instalar pelo ACP Registry (recomendado)

O Zed gerencia o pacote do Qwen Code para você. Você pode pular a instalação global da CLI.

1. Abra a paleta de comandos do Zed e execute `zed: acp registry`. Você também pode abrir **Agent Settings** → **External Agents** → **Add Agent** → **Install from Registry**.
2. Encontre o **Qwen Code** e clique em **Install**.

   ![ACP Registry](https://img.alicdn.com/imgextra/i4/O1CN0186ybL61EeG35fHFjy_!!6000000000376-2-tps-3056-1705.png)

3. No Agent Panel, inicie uma nova thread com o **Qwen Code**. Faça login se solicitado e envie uma mensagem para confirmar que você recebe uma resposta.

   ![Qwen Code ACP instalado](https://img.alicdn.com/imgextra/i1/O1CN01OXHhoR1J8irAvjs8F_!!6000000000984-2-tps-1247-703.png)

## Migrar da extensão legada do Zed

[O Zed descontinuou extensões de agent server](https://zed.dev/docs/extensions/agent-servers) na v1.5.0. A extensão antiga do Qwen Code executa a CLI `0.10.0` mesmo que você atualize sua CLI global.

Se você instalou o Qwen Code pelo painel de Extensions, verifique se ele já aparece como instalado no ACP Registry. Se necessário, instale-o usando os passos acima. Confirme que o agente do registry responde em uma nova thread antes de remover a extensão antiga do painel de Extensions.

## Usar uma CLI local como agente personalizado

Escolha esta opção se você quiser gerenciar a versão da CLI por conta própria. Instale o [Node.js 22 ou posterior](https://nodejs.org/) e execute os seguintes comandos em um terminal.

```bash
npm install -g @qwen-code/qwen-code
qwen --version
```

No Zed, abra **Agent Settings** → **External Agents** → **Add Agent** → **Add Custom Agent**. Adicione a seguinte entrada às suas configurações. Se você já tiver um objeto `agent_servers`, adicione apenas a entrada `Qwen Code (local)` dentro dele.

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

Inicie uma nova thread com o **Qwen Code (local)** no Agent Panel.

![Integração do Qwen Code](https://img.alicdn.com/imgextra/i1/O1CN013s61L91dSE1J7MTgO_!!6000000003734-2-tps-2592-1234.png)

## Solução de problemas

- Se o agente do registry estiver faltando, execute `zed: acp registry` e verifique se o **Qwen Code** está instalado.
- Se o Zed não encontrar sua CLI local, defina `command` como o caminho completo para o executável `qwen`.
- Se o agente não responder, execute `dev: open acp logs` na paleta de comandos. Ao [reportar um problema](https://github.com/QwenLM/qwen-code/issues), inclua a versão do Zed, o método de instalação e as mensagens de log relevantes com secrets removidos.