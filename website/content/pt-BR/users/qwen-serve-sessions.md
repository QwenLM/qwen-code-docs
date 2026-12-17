# Sessões e workspaces


Como um [daemon](./qwen-serve.md) hospeda várias sessões e workspaces, como os clientes carregam e retomam sessões persistidas, o que sobrevive a uma falha ou reinicialização, e como fazer login em um provedor de modelo em um daemon remoto.

## Profundidade de sub-sessão

Por padrão, apenas uma sessão de nível superior pode chamar `create_sub_session`. Para permitir que uma sessão filha crie uma neta no mesmo workspace de projeto, defina `"serve": { "maxSubSessionDepth": 2 }` em `~/.qwen/settings.json` e reinicie o `qwen serve`. A raiz é o nível 0. Os valores devem ser inteiros de 1 a 100. Configurações de projeto não podem alterar esse limite. Se o daemon não conseguir verificar a cadeia de pais localmente, ele recusará delegações adicionais. Os limites de concorrência existentes continuam válidos. Conversas ao vivo e independentes permanecem limitadas a um nível.

## Implantação com múltiplas sessões e múltiplos workspaces

Passe `--workspace` mais de uma vez para registrar vários workspaces não sobrepostos em um único processo `qwen serve`. O primeiro caminho é o primário. Cada workspace registrado possui uma fronteira de runtime isolada, enquanto o listener do daemon, a política de autenticação e o limite total de sessões são compartilhados. A produção tenta pré-aquecer o filho ACP primário para compatibilidade e tenta novamente no primeiro uso após falha; secundários confiáveis iniciam seu próprio filho sob demanda, e secundários não confiáveis não iniciam ACP. Requisições podem selecionar um workspace registrado pelo `cwd` canônico; requisições que omitem `cwd` usam o workspace primário. Use um daemon por usuário ou principal de segurança; a confiança de workspace é um gate de execução, não um ACL.

Um workspace secundário não confiável aparece como `untrusted` e `read-only` no Web Shell. Pode ser expandido para inspecionar o catálogo de sessões persistidas, mas ainda não pode ser selecionado ou aberto no Web Shell, retomado, usado para criar sessões ou totalmente exportado. A API REST segue a política existente de leitura limitada do sistema de arquivos e também expõe seu catálogo de grupos de sessões persistidas e, quando `workspace_persisted_transcript` está anunciado, sua transcrição persistida ativa através do pager qualificado por workspace com limite. Leituras para frente e por cursor não iniciam um filho ACP; uma primeira página para trás para uma sessão ao vivo apenas drena o gravador já ao vivo para liberar a cauda persistida. A exportação completa qualificada por workspace requer um workspace confiável e a capability separada `workspace_session_export`. Confie no workspace e reinicie o daemon antes de usar recursos de execução, mutação ou exportação. Um primário não confiável permanece desabilitado no Web Shell.

Uma sessão pode transferir trabalho para outro workspace registrado. Passe o caminho absoluto ou o ID do workspace do destino para `create_sub_session`. Nomear o workspace atual do chamador segue o mesmo fluxo de permissão que omitir o seletor. Um workspace explicitamente nomeado permanece bloqueado no modo Plan. Para outro workspace, `default` e `auto-edit` requerem aprovação humana única; a confirmação mostra o caminho do workspace resolvido e o prompt completo. `auto` usa seu classificador mesmo quando uma regra de permissão legada corresponde, enquanto `yolo` aprova automaticamente a chamada sujeita às verificações de waiver existentes. Regras de solicitação explícita e hooks de permissão ainda podem exigir confirmação. A confirmação automática registra seu modo ao vivo. Uma decisão AUTO pode ser elevada para `yolo` durante o fluxo de aprovação e então é encaminhada com `requiresYolo`; caso contrário, a decisão AUTO registrada requer `auto`. O modo registrado ainda deve estar vigente no despacho. Perdê-lo, ou mudar para `default` ou `auto-edit`, requer uma nova decisão sob o novo modo. Se o runtime de destino mudar antes do início, solicite aprovação novamente. Concessões permanentes existentes se aplicam quando o workspace é omitido. Regras de negação se aplicam ao seletor fornecido, ao caminho registrado e ao ID do workspace. O filho usa o diretório, `QWEN.md`, skills e configurações do workspace de destino. Seu pai é a sessão chamadora. Com `completion: "first-turn"` o chamador aguarda o texto do primeiro turno. Com `completion: "sent"` a ferramenta reporta sucesso após o bridge despachar o prompt. Chamadas entre workspaces neste modo precisam de gravação de chat habilitada e retornam o resultado em uma notificação de tarefa, ou um cancelamento se o runtime de destino parar primeiro. Os links da sessão abrem o filho no workspace de destino.

Ambos os workspaces devem ser confiáveis. Um seletor desconhecido ou não confiável retorna a lista de workspaces que podem ser nomeados. O daemon lê os modos de aprovação de ambas as sessões ativas e aplica um modo compatível ao filho. Um destino que inicia em `auto` aceita chamadores em `auto` ou `yolo`. Um chamador `auto` pode delegar para um destino que inicia em `default` ou `yolo`. Um destino `auto-edit` recusa essa combinação. Se o modo de qualquer sessão mudar durante a inicialização, o chamador pode tentar novamente sob o novo modo. Delegação entre workspaces e entre daemons vinculados e follow-ups de ferramenta são limitados a chamadores de nível superior. Lançamentos contam contra o `serve.maxConcurrentSubSessionsPerCaller` e `serve.maxConcurrentSubSessionsTotal` do workspace de destino. O destino libera o slot de execução quando o turno termina. O workspace do chamador usa seu próprio `serve.maxConcurrentSubSessionsTotal` para limitar conclusões `sent` remotas pendentes.

Para enviar um prompt para uma sessão existente em vez de iniciar uma nova, passe seu ID como `sessionId`, com `workspace` quando ela estiver em outro workspace. No mesmo daemon, qualquer sessão ativa que não seja a sessão chamadora pode ser nomeada, incluindo tarefas secundárias, execuções de tarefas agendadas e sessões iniciadas em outro lugar. Ela mantém seu próprio pai e origem. A sessão é restaurada se o daemon já a tiver fechado, mantém seu contexto anterior e seu nome, e recebe o prompt após qualquer turno em execução. Um follow-up que nomeia um workspace precisa das mesmas verificações de aprovação e modo que um novo lançamento lá. No próprio workspace do chamador, o modo atual do destino já deve ser compatível e permanece vigente. Workspaces usando `consensus` recusam follow-ups de ferramenta. Cada follow-up enviado com `completion: "sent"` retorna assim que o prompt é enfileirado, reporta quando termina (ou falha se as verificações o recusarem quando seu turno chegar), e precisa de gravação de chat no chamador. `model` e `name` não podem ser combinados com `sessionId`.

Para um daemon vinculado, dê ao `create_sub_session` o mesmo nome de link `daemon` e `workspace` remoto junto com o `sessionId` completo do lançamento original. O destino verifica a concessão do link e o ID da sessão chamadora contra o pai salvo do filho. Ele autentica a concessão e confia no daemon remetente para identificar o chamador. Cada follow-up tem seu próprio ID de tarefa. Ambos os daemons devem suportar follow-ups. Um destino mais antigo ainda pode iniciar novas sessões, mas um follow-up recusado nunca inicia um substituto. Se o contato for perdido, verifique a sessão remota antes de enviar novamente.

Abra uma sessão worktree fechada e aguarde seu diretório de trabalho ser restaurado antes de fazer follow-up. Se o worktree mudar enquanto um follow-up está na fila, o follow-up pode falhar e pode ser tentado novamente. Se um follow-up `first-turn` expirar, seu prompt ainda pode estar na fila ou em execução. O resultado do timeout inclui qualquer saída parcial.

No Web Shell, um lançamento `first-turn` aparece no chip acima do composer do chamador. O chip pode permanecer após a ferramenta parar de esperar. Ele desaparece quando o turno termina ou o limite de observação de 30 minutos expira, e o destino pode continuar executando após esse limite. O relógio de observação pausa enquanto o destino aguarda entrada. Clique no chip para abrir o destino no painel lateral. Aprove ou responda lá apenas se a política de permissão do workspace de destino permitir que aquele cliente vote. Com `designated`, uma requisição vinculada ao cliente que originou o prompt só pode ser respondida ou aprovada por aquele cliente. Com `local-only`, requisições de aprovação e resposta devem chegar ao daemon por uma conexão loopback. Sob `consensus`, um cliente de painel que entra após uma requisição ter sido emitida não pode aprová-la ou responder à pergunta.

No Web Shell, use `/send [--workspace <nome>] [--session-id <id>] <mensagem>` para enviar uma mensagem para outra sessão neste daemon. Sem `--workspace` vai para o workspace atual. Sem `--session-id` inicia uma nova sessão. O composer sugere workspaces confiáveis e suas sessões. Selecionar um workspace aprova um envio local, o destino mantém seu próprio modo de aprovação, e você pode enviar da página de uma sub-sessão também. O chip acima do composer abre a sessão local no painel lateral e mostra quando a sessão precisa de uma resposta ou aprovação.

Para enviar para um daemon vinculado, nomeie o link e um caminho ou ID de workspace naquele daemon. Para continuar a conversa, use o ID de sessão completo retornado pelo daemon vinculado.

```text
/send --daemon devbox --workspace "/work/my project" Summarize the failing tests
/send --daemon devbox --workspace "/work/my project" --session-id <id> Explain the first failure
```

O daemon remoto aplica as mesmas permissões que uma chamada de ferramenta vinculada. Apenas filhos criados sob a mesma concessão e sessão chamadora podem receber follow-ups. A tarefa abre através de uma conexão existente com o daemon remoto. O composer não sugere workspaces ou sessões locais para um destino remoto. Atualize o Web Shell e o daemon remetente antes de usar `--daemon`. Um Web Shell mais antigo pode tratar essa opção como texto de mensagem e enviá-la localmente.

Para ambos os tipos de envio, a sessão aberta precisa ter a gravação de chat habilitada. Ela mostra a mensagem de saída e reporta a resposta quando o destino termina.

O painel somente leitura mostra a saída salva do cartão MCP ou um resumo. Se o workspace de destino usa a política de permissão `consensus`, abra a sessão de destino e envie a mensagem lá.

Com o Agent Collaboration habilitado, o mesmo chip também conta execuções na fila e ativas em um Host gerenciado. Selecione uma execução para focar seu cartão na conversa atual. O cartão mostra o progresso e permite responder à aprovação pendente. A execução sai do chip quando termina.

Use processos daemon separados quando precisar de uma fronteira menor de falha ou segurança, bearer tokens independentes, quotas, fronteiras de auditoria, isolamento do sistema operacional ou supervisão independente de recursos. O modo multi-workspace é destinado a um operador hospedando vários repositórios; não é uma fronteira de isolamento multi-tenant. Um único token de daemon autoriza todas as rotas de API com gate por bearer que o daemon expõe, incluindo o catálogo somente leitura permitido para todos os workspaces registrados.

> **Inscreva-se ANTES de postar `modelServiceId` no attach.** Quando um cliente faz `POST /session` com um `modelServiceId` e o workspace já tem uma sessão executando um modelo diferente, o daemon emite uma chamada interna `setSessionModel` — falhas NÃO são propagadas como erro HTTP (a sessão permanece operacional em seu modelo atual). O sinal de falha visível é um evento `model_switch_failed` no stream SSE da sessão. Se você chamar `POST /session` e somente DEPOIS abrir `GET /session/:id/events`, perderá o evento de falha e continuará silenciosamente falando com o modelo errado. Abra o stream SSE primeiro, ou passe `Last-Event-ID: 0` na inscrição para fazer replay do evento mais antigo disponível no ring.

Para lidar com múltiplos **usuários ou principais de segurança** (cada um com token independente, quota, log de auditoria, sandbox ou fronteira de falha de processo) ou para escalar além do alcance de um processo (orçamento de cold start, contagem de FD, RSS), inicie um daemon por principal atrás de um orquestrador externo. Cada daemon desse ainda pode hospedar vários workspaces para aquele principal. O orquestrador (multi-tenancy / OIDC / Quota / Audit / k8s) está **fora do escopo** do projeto qwen-code — veja a issue [#3803](https://github.com/QwenLM/qwen-code/issues/3803) "External Reference Architecture" para os ponteiros de design.

## Carregando e retomando uma sessão persistida

O daemon expõe o fluxo `session/load` e de resumo do ACP via HTTP, além de um pager separado de transcrição somente leitura:

| Rota                                                    | Quando usar                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /session/:id/load`                                | O cliente **não** tem histórico local útil renderizado (reconexão a frio, seletor-então-abrir). Para uma sessão ao vivo, o daemon retorna e injeta a janela de snapshot de replay limitada atual; se replay mais antigo foi descartado, o snapshot começa com `history_truncated`. Tag de capability: `session_load`.                                                                                   |
| `POST /session/:id/resume`                              | O cliente já tem os turnos na tela e só precisa do handle do lado do daemon de volta. O contexto do modelo é restaurado no lado do agente sem replay de UI — o stream SSE permanece limpo. Tag de capability: `session_resume` (`unstable_session_resume` permanece como um alias depreciado para clientes mais antigos).                                                                                                                                        |
| `GET /session/:id/transcript`                           | O cliente precisa da transcrição persistida ativa completa. Retorna frames de replay sem ID em páginas por cursor e não chama `/load`, anexa um cliente, semeia o EventBus ao vivo, cria uma sessão ao vivo ou altera a janela de replay ao vivo. Tag de capability: `session_transcript`.                                                                                                                                                                     |
| `GET /workspaces/:workspace/session/:id/transcript`     | O cliente precisa de uma transcrição persistida ativa de um workspace selecionado. O leitor permanece local ao daemon; uma primeira página para trás para uma sessão ao vivo libera a cauda persistida através do gravador já ao vivo, sem iniciar ACP ou carregar configurações do workspace. Workspaces secundários não confiáveis registrados podem usar este caminho somente leitura. Tag de capability: `workspace_persisted_transcript`.                    |
| `GET /workspaces/:workspace/session/:id/export`         | O cliente precisa de um anexo completo `html`, `md`, `json` ou `jsonl` de um workspace confiável selecionado. Lê o armazenamento persistido ativo sem iniciar ACP ou fazer fallback para o primário. Tag de capability: `workspace_session_export`.                                                                                                                                                                                                            |
| `GET /workspaces/:workspace/session/:id/archive/export` | O cliente precisa dos mesmos formatos de anexo do armazenamento persistido arquivado em um workspace confiável selecionado. Não desarquiva, inicia ACP ou faz fallback para uma sessão ativa ou primária. Tag de capability: `workspace_archived_session_export`.                                                                                                                                                                                                |

Para load e resume, o SDK TypeScript expõe fábricas estáticas em
`DaemonSessionClient`:

```ts
import { DaemonClient, DaemonSessionClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl: 'http://127.0.0.1:4170' });

// Reconexão a frio — o daemon fará replay da janela de snapshot limitada via SSE.
const session = await DaemonSessionClient.load(client, 'persisted-id');

// Ou, se sua UI já tem o histórico, pule o replay:
// const session = await DaemonSessionClient.resume(client, 'persisted-id');

for await (const event of session.events()) {
  // Primeiro os frames `session_update` com replay (somente load),
  // depois eventos ao vivo.
}
```

Faça pre-flight de `caps.features.session_load`, `caps.features.session_resume` ou `caps.features.session_transcript` antes de chamar a rota correspondente — daemons mais antigos retornam `404`. `unstable_session_resume` ainda é anunciado como um alias de compatibilidade depreciado. Requisições concorrentes da mesma ação para o mesmo id são coalescidas; corridas entre ações (um `load` competindo com um `resume`) e spawns com id fornecido pelo chamador competindo com uma restauração recebem `409 restore_in_progress` com `Retry-After: 5`. Uma restauração que excede `limits.sessionRestoreTimeoutMs` recebe `504 session_restore_timeout` retentável com um `Retry-After` derivado do orçamento (limitado a 5-120s); a requisição filha ainda em execução permanece protegida até a limpeza ser resolvida, e retentativas com o mesmo id durante essa janela recebem `409 restore_in_progress` com `reason: awaiting_abandoned_cleanup` e um `Retry-After` derivado do orçamento limitado a 5-120 segundos em vez de um atraso fixo de 5 segundos. Se a limpeza for incerta, ou a restauração abandonada ainda não tiver resolvido um orçamento completo de restauração após seu prazo, trabalho novo de sessão temporariamente recebe `503 acp_channel_unavailable` com `reason: restore_cleanup_failed` ou `restore_settlement_overdue`. Uma inicialização de sessão que expira mas não resolve prontamente pode semelhantemente retornar `reason: new_session_cleanup_failed` quando a limpeza tardia é inconclusiva ou `new_session_settlement_overdue` quando a requisição filha permanece pendente por outro orçamento de inicialização. Sessões já ao vivo permanecem utilizáveis por todos os quatro motivos. Veja a [referência do protocolo](../developers/qwen-serve-protocol.md) para o envelope de erro completo.

Para replay persistido completo, pagine com `DaemonClient.getSessionTranscriptPage(sessionId, { cursor, limit })` ou a rota REST bruta:

```bash
curl "http://127.0.0.1:4170/session/$SESSION_ID/transcript?limit=100"
```

Para um workspace registrado, use `client.workspaceById(workspaceId).getSessionTranscriptPage(sessionId, { cursor, limit })` ou `/workspaces/:workspace/session/:id/transcript`. O método qualificado por workspace sempre usa REST nativo mesmo quando o cliente SDK tem um transporte ACP substituível. Seus cursores são apenas para a vida do daemon e devem ser reiniciados da página um após uma reinicialização do daemon. Uma primeira página para trás para uma sessão ao vivo libera a cauda persistida através do gravador do filho já ao vivo antes de lê-la (sem início de filho ou carga de configurações).

Para um anexo completo de um workspace confiável registrado, faça pre-flight de `workspace_session_export` e chame `client.workspaceById(workspaceId).exportSession(sessionId, { format: 'html' })` ou a rota bruta `/workspaces/:workspace/session/:id/export`. Não inferir suporte de `session_export` ou `workspace_qualified_rest_core`: daemons mais antigos podem anunciar ambos enquanto mantêm exportação apenas do primário. A ação de exportação atual do Web Shell permanece apenas do primário; use o SDK ou a rota REST para outro workspace.

Para um anexo arquivado, faça pre-flight de `workspace_archived_session_export` e chame `client.workspaceById(workspaceId).exportArchivedSession(sessionId, { format: 'html' })` ou `/workspaces/:workspace/session/:id/archive/export`. Este caminho lê o armazenamento arquivado no lugar e retorna `409 session_not_archived` para um id apenas ativo; não desarquiva a sessão. O Web Shell expõe a mesma exportação para linhas arquivadas em workspaces primários e secundários confiáveis quando a capability está presente.

`limit` é o número alvo de registros de chat ativos, não frames de replay emitidos; um registro pode produzir vários eventos `session_update`. Uma página para trás pode expandir para no máximo `3 * limit` registros para preservar limites de turno e chamada de ferramenta/resultado. A primeira resposta congela o tamanho do snapshot JSONL e retorna `nextCursor` enquanto `hasMore` é verdadeiro. Páginas posteriores ignoram adições após a página 1, mas retornam `409` se o arquivo for deletado, truncado, substituído, arquivado, ou de outra forma conflitar com o cursor congelado. Snapshots muito grandes retornam `413 transcript_too_large` antes da indexação para que o daemon não escaneie arquivos de transcrição ilimitados no caminho da requisição.

A rota singular (`GET /session/:id/transcript`) e sua irmã `GET /session/:id/turn-index` agora leem localmente no daemon, compartilhando o cache de índice de transcrição em processo do daemon com a rota qualificada por workspace. O cache sobrevive à saída do filho ACP (troca de sessão, TTL ocioso, respawn do filho), então paginação repetida não mais faz respawn de um filho ou reconstrói o índice por página, e `--channel-idle-timeout-ms` não afeta mais o custo de paginação de transcrição. O cache é um Map em memória, então uma reinicialização do daemon o reconstrói uma vez. Apenas uma primeira página para trás para uma sessão ao vivo cruza a barreira de liberação ao vivo, que drena um gravador já ao vivo sem iniciar um filho. Como o replay local ao daemon não passa um `Config` completo, chamadas de ferramenta com replay fazem fallback para o nome de ferramenta persistido com `kind: "other"` e `locations` vazio (ícones de ferramentas resolvidos e links de arquivo não estão disponíveis neste caminho).

Nota: o replay de histórico de sessão ao vivo é limitado duas vezes: pelos limites de contagem e bytes do ring SSE para reconexões com `Last-Event-ID` e por `--compacted-replay-max-bytes` para o snapshot retornado por `POST /session/:id/load`. Históricos longos com turnos verbosos podem exceder qualquer um dos limites. O daemon apresenta truncamento de snapshot com `history_truncated`; use `/transcript` quando precisar do histórico persistido ativo completo.

## Modelo de durabilidade

**Sessões ao vivo são interrompidas por reinicializações do daemon, mas sessões persistidas permanecem no disco e podem ser recarregadas:**

- Uma falha de processo filho publica `session_died` e remove a sessão ao vivo dos mapas do daemon. A sessão persistida em disco **pode** ser recarregada via `POST /session/:id/load` se um filho de agente fresco pode ser iniciado.
- Uma reinicialização do daemon perde todas as sessões ao vivo em andamento. As sessões persistidas permanecem no disco e podem ser carregadas contra um novo processo de daemon, sujeitas às mesmas regras de vinculação de workspace.
- Desconexões longas do cliente (>5 min em um turno verboso) podem ultrapassar o ring de replay SSE (padrão 8000 frames) — reconexão com `Last-Event-ID` dispara `state_resync_required`. Para clientes móveis / rede instável, planeje reabrir o SSE em quedas longas ou chamar `POST /session/:id/load` para recuperar o snapshot de replay limitado atual; não assuma que essa rota retorna a transcrição completa.
- Operações de arquivo (`writeTextFile`) são atômicas entre falhas (write-then-rename); não são atômicas entre reinicializações do daemon no sentido de replay — a escrita do arquivo aconteceu ou não.

Se sua integração precisa de durabilidade do lado do servidor entre reinicializações além do que `session/load` cobre (ex: filas de retentativa gerenciadas pelo servidor), você ainda precisa de recuperação de estado no nível da aplicação. Não mantenha estado de longa duração sensível a reinicializações dentro da sessão do daemon.

## Limites conhecidos

### Sessões em um workspace compartilham um filho `qwen --acp`

Múltiplas sessões no mesmo workspace confiável **compartilham o processo filho `qwen --acp` daquele runtime** via suporte nativo a multi-sessão do agente. O bridge chama `connection.newSession({cwd, mcpServers})` para cada sessão — o agente as armazena em seu mapa de sessões e faz demultiplexação por sessionId por chamada. A produção pode ter até um filho primário (pré-aquecimento tentado por padrão) mais um filho sob demanda por secundário confiável; secundários não confiáveis não têm nenhum.

Custo concreto com N=5 sessões no mesmo workspace:

| Recurso                              | Por sessão                                          | Com N=5                                                            |
| ------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------ |
| Processo Node do daemon              | um                                                  | **30–50 MB** (um daemon)                                           |
| Filho `qwen --acp`                   | compartilhado                                       | **60–100 MB** (um filho)                                           |
| Filhos de servidor MCP               | pool do workspace quando anunciado; caso contrário por sessão | compartilhado por entradas de pool correspondentes, ou até 3×N no fallback legado |
| `FileReadCache` (heap no filho)      | compartilhado                                       | analisado uma vez                                                  |
| Análise de memória `CLAUDE.md` / hierarquia | compartilhado                                | analisado uma vez                                                  |
| Estado de refresh token OAuth        | compartilhado                                       | **um caminho de refresh**                                          |
| Fatos aprendidos de auto-memory      | compartilhado                                       | uma base de conhecimento por filho                                 |
| Cold start                           | apenas o primeiro                                   | <200 ms após a primeira sessão                                     |

Cada runtime de workspace ativo mantém **uma fronteira de bridge**. A produção tenta pré-aquecer o canal primário e tenta novamente no primeiro uso após falha; um secundário confiável abre seu canal e filho sob demanda, enquanto um secundário não confiável nunca o faz. Um canal permanece vivo enquanto pelo menos uma sessão está ao vivo. Após o último `killSession`, o runtime encerra seu filho imediatamente por padrão ou após a graça de ociosidade do canal configurada; uma falha no nível do canal também o derruba sem selecionar outro runtime.

**Filhos de servidor MCP** usam o pool de transporte no escopo do workspace quando `mcp_workspace_pool` está anunciado: entradas `(runtime do workspace, nome do servidor, fingerprint de configuração)` correspondentes são contadas por referência entre sessões. Se a capability está ausente, o gerenciador legado por sessão os inicia independentemente.

### Corpos de prompt são limitados a 10 MB

Veja [Acesso e segurança](./qwen-serve-security.md#default-deployment-threat-model) para o limite e sua solução alternativa.

## Fazendo login em um daemon remoto

Quando o daemon é executado em um pod remoto (sem display compartilhado com você), um cliente pode
disparar um fluxo de dispositivo OAuth via HTTP. O daemon faz polling do IdP; seu trabalho
é apenas abrir uma URL em qualquer dispositivo que tenha um navegador.

Para novas configurações, use [**Conta Qwen com Assinatura**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) com uma assinatura Plus ou Pro. Use a mesma conta Qwen para a assinatura e autorização no navegador.

1. Inicie o login com `POST /auth/subscription/flows?paywallScene=cli`. Mantenha o `id` da resposta.
2. Faça poll de `GET /auth/subscription/flows/:id`. Abra `authorizationUrl` quando aparecer e complete o login no navegador.
3. Quando o fluxo chegar a `ready`, chame `POST /workspaces/:workspace/auth/subscription` para o workspace que usará a assinatura.

> [!note]
>
> O tier gratuito do Qwen OAuth foi descontinuado em 2026-04-15. Os exemplos `qwen-oauth` abaixo são uma referência para o protocolo legado de fluxo de dispositivo.

```bash
# 1. Inicie um fluxo. O daemon contata o IdP, retorna um código + URL.
curl -X POST http://127.0.0.1:4170/workspace/auth/device-flow \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"providerId":"qwen-oauth"}'
# → 201 {
#     "deviceFlowId": "fa07c61b-…",
#     "userCode": "USER-1",
#     "verificationUri": "https://chat.qwen.ai/api/v1/oauth2/device?entry=qwen_code&paywallScene=cli",
#     "verificationUriComplete": "https://chat.qwen.ai/...?user_code=USER-1&entry=qwen_code&paywallScene=cli",
#     "expiresAt": 1700000600000,
#     "intervalMs": 5000,
#     "attached": false
#   }

# 2. Visite a URL no seu celular / laptop, insira o código de usuário.
# 3. Faça poll para conclusão (ou inscreva-se no SSE para o evento auth_device_flow_authorized):
curl http://127.0.0.1:4170/workspace/auth/device-flow/fa07c61b-… \
  -H "Authorization: Bearer $TOKEN"
# → transições de status: pending → authorized
```

O SDK TypeScript envolve ambos os passos em um único helper:

```ts
import { DaemonClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl, token });
const flow = await client.auth.start({ providerId: 'qwen-oauth' });
console.log(`Abra ${flow.verificationUri}\nCódigo: ${flow.userCode}`);
const result = await flow.awaitCompletion({ signal: abortCtrl.signal });
// result.status === 'authorized'
```

**O daemon nunca abre um navegador em seu nome.** Mesmo executando localmente, o daemon permanece passivo — retorna a URL e deixa o SDK / usuário escolher onde abri-la. Isso é intencional: um daemon em um pod headless que chamasse `xdg-open` falharia silenciosamente, mascarando a superfície de autenticação real. Espelhe a UX de "Pressione Enter para abrir o navegador" do `gh auth login` no seu cliente.

**`--require-auth` e conveniência de desenvolvimento.** Rotas de fluxo de dispositivo usam o gate rigoroso de mutação. O padrão loopback confiável sem token pode iniciar e gerenciar um fluxo diretamente; um embed não confiável sem credenciais retorna `401 token_required`. Defina um `QWEN_SERVER_TOKEN` gerenciado e passe `--require-auth` em hosts compartilhados, runners de CI, máquinas de desenvolvimento remoto ou qualquer lugar onde processos locais não são mutuamente confiáveis.

**Limitação entre daemons.** `oauth_creds.json` é compartilhado pelo daemon (`~/.qwen/oauth_creds.json`), então um login bem-sucedido no daemon A é automaticamente capturado pelo próximo refresh de token do daemon B — mas os clientes SDK do daemon B não receberão o evento `auth_device_flow_authorized` (eventos são por daemon).

**Tomada por outro cliente.** Dois clientes SDK no mesmo daemon que ambos fazem `POST /workspace/auth/device-flow` para o mesmo provedor recebem o singleton por provedor: a primeira chamada inicia uma requisição fresca ao IdP e retorna `attached: false`; a segunda chamada retorna a entrada existente em andamento com `attached: true`. A tomada é registrada no rastro de auditoria (sob o `X-Qwen-Client-Id` do segundo cliente) mas NÃO emite um evento separado — ambos os clientes eventualmente observam o MESMO `auth_device_flow_authorized` quando o usuário termina a página do IdP. Se sua UI distingue "eu iniciei isso" de "fluxo de outro usuário que entrei", ramifique no campo `attached` retornado por `start()`.