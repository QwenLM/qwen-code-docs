# Callback de Aplicativo Autoconstruído do WeCom

Use `wecom-callback` para conversar com o Qwen Code por meio de um aplicativo autoconstruído do WeCom
(企业微信自建应用). Ele recebe callbacks HTTP criptografados e envia respostas de texto
por meio da API do aplicativo. Para robôs inteligentes com Bot ID e Secret,
use o [canal WeCom WebSocket](./wecom) separado.

## Pré-requisitos

- Um administrador do WeCom e um aplicativo autoconstruído com permissão para receber
  mensagens e enviar mensagens de aplicativo.
- O Corp ID da empresa, o Agent ID e o Secret do aplicativo, e o Token e o EncodingAESKey
  do callback configurados nas configurações de recebimento de mensagens do aplicativo.
- Uma URL pública de callback HTTPS encaminhada para o listener local. Configure os IPs
  de saída confiáveis do aplicativo e o intervalo de membros visíveis conforme exigido
  pelo seu tenant. Mantenha o relógio do host do Qwen sincronizado.

Consulte a documentação oficial de [criptografia de callback](https://developer.work.weixin.qq.com/document/path/90968)
e [API de mensagens de aplicativo](https://developer.work.weixin.qq.com/document/path/90236)
para os requisitos da plataforma.

## Configuração

Adicione um canal nomeado ao `~/.qwen/settings.json`:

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

Defina as cinco variáveis de ambiente no processo que inicia o Qwen Code. O Agent ID
é uma **string** de inteiro positivo, como `"1000002"`. O EncodingAESKey é a chave de
43 caracteres do console do WeCom. O Token do callback é distinto do Secret do aplicativo
e do token de acesso à API; o Qwen obtém tokens de acesso à API automaticamente. Os três
campos secretos são mascarados no gerenciamento de canais.

O listener usa por padrão `127.0.0.1:8645`, com o caminho fixo `/wecom/callback`.
Encaminhe sua URL pública para esse caminho, preservando sua query string e body. Para
implantações em contêiner, faça o bind explicitamente em uma interface acessível. Use
nomes e portas de canal separados para múltiplos aplicativos.

## Execução e verificação da plataforma

1. Execute `qwen channel start my-wecom-app`.
2. Nas configurações de recebimento de mensagens do aplicativo autoconstruído, insira a URL
   HTTPS pública que termina em `/wecom/callback`, o Token e o EncodingAESKey. Salve as
   configurações; o Qwen descriptografa e retorna o desafio de verificação.
3. Adicione um membro de teste ao intervalo visível do aplicativo e coloque o User ID do
   WeCom dele em `allowedUsers`. Envie uma mensagem de texto para o aplicativo. Espere uma
   resposta de texto desse aplicativo.
4. Envie de um membro visível fora de `allowedUsers`. Não espere nenhuma tarefa ou resposta
   do agente. O Qwen ainda confirma o callback para evitar retentativas da plataforma.
5. Solicite uma resposta longa contendo texto em chinês e emoji. Espere mensagens de texto
   ordenadas, cada uma dentro do limite de 2048 bytes da plataforma.
6. Pare o canal e confirme que o listener local fecha.

Se a verificação de URL falhar, verifique o proxy reverso, o caminho do callback, o relógio,
o Corp ID, o Token e o EncodingAESKey. Se os callbacks chegarem mas as respostas falharem,
verifique o Agent ID, o Secret do aplicativo, a visibilidade do aplicativo e os IPs de saída
confiáveis. Secrets de aplicativo e chaves de callback nunca devem ser publicados em logs ou issues.

## Comportamento suportado e limites

- Mensagens privadas de texto e respostas de texto. Políticas de acesso compartilhado,
  pareamento, comandos, permissões e sessões se aplicam. Use User IDs de membros para
  regras de acesso.
- Mensagens proativas podem ter como destino usuários individuais. Grupos, threads, mídia,
  eventos de aplicativo e respostas em streaming não são suportados.
- Os callbacks são autenticados, descriptografados e confirmados antes da execução do agente
  terminar. As respostas usam a API de mensagens do aplicativo, em vez da resposta síncrona
  do callback. IDs de mensagem admitidos são suprimidos na memória por pelo menos cinco
  minutos e até que a janela de timestamp assinada expire; requisições fora da janela de
  timestamp de assinatura de cinco minutos falham. Remetentes rejeitados não consomem
  capacidade do cache de retentativas.
- Trabalhos em andamento não são enfileirados de forma durável. Reiniciar o processo após
  uma confirmação pode perder essa tarefa, e reiniciar limpa o cache de retentativas.

## Testes sem um tenant empresarial

A partir de `packages/channels/wecom`, execute:

```bash
npx vitest run src/wecom-callback-crypto.test.ts src/wecom-callback-adapter.test.ts src/callback-plugin.test.ts src/WeComAdapter.test.ts
```

Os testes usam um fixture de criptografia independente do SDK publicado, requisições HTTP
reais de loopback, as verificações de acesso de entrada compartilhadas e respostas simuladas
da API do aplicativo. Eles cobrem verificação de handshake, falhas de autenticação,
retentativas, isolamento de destinatário, divisão de Unicode e desligamento. Eles não
precisam de credenciais reais nem enviam mensagens para o WeCom. As etapas de verificação
de plataforma acima ainda são necessárias para validar a URL pública, permissões e
configuração de rede de um tenant real.