# Envio de Webhook Genérico

Envie resultados de tarefas e notificações explícitas para um receptor que você controla. Cada
instância nomeada do Channel `generic-webhook` envia uma mensagem JSON fixa para uma URL. Use isso
quando seu serviço puder implementar o contrato de recebimento; use os adaptadores de plataforma
para webhooks de grupo do DingTalk, Feishu ou WeCom.

## Configurar um Channel

Adicione uma instância nomeada ao `settings.json` do seu workspace:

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

Defina essas variáveis de ambiente no ambiente que inicia o Qwen Code.
`bearerToken` é opcional: omita-o quando o receptor não exigir autenticação Bearer.
Ambos os campos são secrets; as leituras de configuração ocultam seus valores.
Mantenha as credenciais fora dos prompts de tarefa e dos destinos de entrega.

Inicie o daemon no workspace:

```bash
qwen serve --channel build-reports
```

Iniciar torna o Channel localmente pronto. Isso não contata o receptor nem
verifica credenciais. Parar cancela requisições em andamento. Reinicie ou recarregue
o Channel para aplicar alterações de configuração.

## Usar o Web Shell

Em Channels, selecione o workspace desejado e escolha **Generic Webhook**. Dê
um nome à instância, insira a URL do webhook e, opcionalmente, insira um token Bearer.
Para um receptor local ou privado intencional, expanda **Advanced settings** e
ative **Allow local and private endpoints**. Salve e inicie o Channel.

A URL e o token usam os controles de secret existentes, incluindo referências de ambiente
e substituição ou limpeza explícita do token opcional. Configurações de recebimento,
pairing e sessão de agente não se aplicam a esta integração.

Ao criar uma tarefa agendada, use uma sessão de tarefa persistente e selecione o
Channel nomeado como seu destino de entrega. O Web Shell preenche o endpoint
configurado automaticamente; nenhum contato observado ou chat ID inserido manualmente é
necessário. Restrições existentes de trigger manual e por sessão de execução ainda se aplicam.
Cards de tarefa exibem o nome do Channel e o ID de destino; o editor descreve
alvos Genéricos como endpoints e mantém a terminologia de grupo de IM para adaptadores de plataforma.

Esses controles são compartilhados com hosts que usam `WebShellWithProviders` quando o host
ativa Channels e Tarefas Agendadas e fornece um workspace de daemon. Builds
contendo apenas o backend não exibem Generic Webhook em Channels;
use as etapas `settings.json` e `qwen serve --channel` acima até atualizar.

## Contrato de recebimento

O Qwen Code envia um HTTP `POST` com `Content-Type: application/json`:

```json
{
  "version": 1,
  "text": "# Build report\n\nAll checks passed."
}
```

Se configurado, a requisição também inclui `Authorization: Bearer <token>`.
O adaptador preserva o texto que recebe, incluindo Markdown. Seu receptor escolhe como renderizar,
armazenar ou encaminhar. Receptores da versão 1 devem exigir `version: 1`, aceitar um
`text` string e tolerar campos desconhecidos para adições futuras compatíveis.

Retorne **qualquer status 2xx**, incluindo um `204` vazio, para confirmar o aceite.
O corpo da resposta é ignorado. O aceite não significa que uma notificação downstream
foi lida ou entregue. Redirecionamentos não são seguidos.

Não há templates de payload personalizados, headers arbitrários, anexos, metadados
de eventos, assinaturas HMAC ou retentativas automáticas. Envios manuais repetidos podem
produzir mensagens duplicadas; nenhuma garantia de exactly-once ou idempotência é feita.

## Destino e entrega de tarefas

Use a API Notify do workspace existente com este corpo:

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

`chat/default` é o destino lógico do endpoint configurado, não um chat em
uma plataforma de IM. Outros IDs, alvos de usuário e threads são rejeitados. Uma instância
de Channel representa um endpoint; crie outra instância para outro receptor.

Tarefas agendadas persistentes podem armazenar o mesmo alvo. A entrega usa o comportamento
existente de melhor esforço para resultado final bem-sucedido. Restrições existentes por sessão de execução e
trigger manual ainda se aplicam. Esta integração não adiciona tarefas de webhook
de entrada, eventos de falha/cancelamento ou conversas de agente.

## Acesso à rede

Por padrão, a URL deve usar **HTTPS** e resolver apenas para endereços públicos.
Credenciais em user-info de URL, fragmentos e redirecionamentos não são suportadas.

URLs usam parsing padrão de URL, incluindo caso do hostname, porta padrão e
normalização de domínio internacionalizado. Validação e entrega usam o mesmo
parser; o hostname analisado é resolvido e verificado antes de conectar.

Para alcançar seu próprio receptor local ou de rede privada, defina explicitamente a
opção `allowPrivateNetwork` por Channel:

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

Isso permite loopback, IPv4 RFC 1918 e destinos IPv6 unique-local via
HTTP ou HTTPS. HTTP público continua rejeitado. Link-local, multicast, reservados
e endereços conhecidos de cloud-metadata continuam bloqueados. Hostnames são verificados a
cada envio; todos os endereços retornados devem satisfazer a política. O endereço verificado
é fixado na conexão, incluindo ao usar um proxy, enquanto o HTTPS mantém
o hostname original para verificação de certificado.

O transporte honra o proxy de workspace resolvido e o comportamento existente de `NO_PROXY`.
Um endpoint que resolve apenas dentro da rede de um proxy remoto não é suportado:
o Qwen Code deve ser capaz de resolvê-lo e validá-lo localmente.

## Limites e falhas

Cada tentativa faz no máximo uma requisição com prazo de 15 segundos, incluindo
resolução DNS. O adaptador limita o corpo JSON serializado a **640 KiB**. O
limite de texto de **100.000 unidades UTF-16** da camada de entrega compartilhada se aplica primeiro e pode
encurtar entradas mais longas antes de chegar ao adaptador. O adaptador rejeita corpos
acima de seu limite de bytes e não trunca nem divide texto adicionalmente.

Respostas HTTP 408, 425, 429 e 5xx são reportadas como falhas transitórias de entrega;
outras respostas não-2xx são falhas permanentes. Nenhuma classificação adiciona
retentativas automáticas. Timeouts e cancelamento podem deixar o aceite remoto
desconhecido. Diagnósticos omitem a URL do receptor, token, corpo e texto bruto da resposta.

## Receptor local mínimo

Salve isso como `receiver.mjs` e execute `node receiver.mjs`. Ele escuta apenas em
loopback e demonstra o contrato local não autenticado acima:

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

Para este exemplo apenas IPv4, mantenha `127.0.0.1` na URL do webhook: `localhost`
pode resolver primeiro para IPv6 `::1`, no qual este receptor não escuta.

Para um receptor hospedado, use HTTPS e valide o token Bearer opcional antes de
processar o corpo. Retorne 2xx apenas após sua aplicação ter aceitado a
mensagem.