# Goals

Um Goal mantém o Qwen Code trabalhando entre turnos até que uma condição declarada seja atendida. Defina um com `/goal <objetivo>`, e a sessão continua por conta própria. Quando o modelo propõe que o objetivo está completo ou bloqueado, um verificador independente julga essa proposta a partir da parte mais recente da transcrição do Goal. A sessão para quando o verificador aceita, ou quando o Goal é pausado, removido ou interrompido por um limite.

## Comandos

| Comando                  | Comportamento                                                 |
| ------------------------ | ------------------------------------------------------------- |
| `/goal`                  | Mostrar o Goal atual e seu status.                            |
| `/goal <objetivo>`       | Criar um Goal ou substituir o ativo.                          |
| `/goal set <objetivo>`   | Mesmo que o acima, forma explícita.                           |
| `/goal edit <objetivo>`  | Revisar a redação do Goal ativo sem recomeçar.                |
| `/goal pause` / `resume` | Parar ou continuar o loop sem perder o Goal.                  |
| `/goal clear`            | Remover o Goal.                                               |
| `/goal-draft <intent>`   | Fazer o objetivo ser escrito para você antes de defini-lo (abaixo). |

Criar, editar ou retomar um Goal requer um workspace confiável (`/trust`). Uma sessão gravada antes de o estado do Goal ser registrado em diário (versões do Qwen Code anteriores a 29-07-2026) é retomada sem nenhum Goal: os cartões `/goal` em seu histórico são exibidos como histórico, `/goal` informa que nenhum Goal está definido, e `/goal set` o inicia novamente. No Web Shell e em outros clientes daemon, um cartão final após o histórico reproduzido informa que o Goal antigo não está sendo acionado. O uso headless é abordado em [Modo Headless](./headless.md#run-a-persistent-goal).

Assim que um Goal fatura um turno, a pill do rodapé e cada cartão de status mostram o que ele gastou em relação à janela permitida, como `1.2k/30.0m`. O número conta as chamadas de modelo nos próprios turnos do Goal, seus subagentes diretos em primeiro plano e suas verificações do verificador. Subagentes aninhados e em segundo plano, consultas paralelas não relacionadas, turnos de cron e turnos de notificação são excluídos. Uma verificação falha que não retorna resultado utilizável não pode ser contada. Restaurar uso já registrado não o conta novamente. A janela é definida por [`model.goalTokenBudget`](../configuration/settings.md); retomar um Goal que gastou sua janela concede outra por cima do que já foi gasto, então o número lê `30.0m/60.0m` em vez de recomeçar. Um Goal sem orçamento mostra apenas o que gastou. Um Goal que ainda não faturou um turno não mostra nenhum número.

Quando limites de turno ou tempo ativo são configurados, os cartões de status também mostram o uso correspondente contra seu limite, por exemplo `3/20 turnos` e `12m 3s/30m`. O texto headless escreve isso como `3 de 20 turnos` e `12m 3s de 30m ativo`. Uso zero permanece oculto, e Goals pausados ou interrompidos mantêm esses números.

Mais duas janelas estão disponíveis e desativadas por padrão: [`model.goalMaxTurns`](../configuration/settings.md) limita quantos turnos um Goal pode finalizar, incluindo turnos de Goal dirigidos pelo usuário, e [`model.goalMaxActiveMinutes`](../configuration/settings.md) limita o tempo de parede enquanto permanece ativo em um processo em execução, incluindo esperas e tempo ocioso entre turnos. O tempo em que o Goal está pausado, bloqueado ou interrompido não conta contra a segunda, nem o tempo de inatividade entre reinícios; um processo meramente suspenso ainda é cobrado. Qualquer que seja a janela que esgote primeiro, o Goal recebe o mesmo turno único de encerramento para entregar e então para até você retomá-lo, e retomar autoriza outra janela por cima do que já foi usado. Apenas a janela que esgotou se move; as outras permanecem onde estavam, e a opção de desativação `-1` também apenas remove um teto de um Goal que já o gastou. A janela de tempo é lida entre turnos em vez de ser aplicada por um temporizador, então um Goal pode executar bem além dela antes de parar: um turno já em execução nunca é interrompido, e uma janela que esgota enquanto nenhum turno está em execução não é percebida até o próximo turno terminar. O tempo ativo é contado entre transições registradas, então o tempo em um turno que um reinício interrompeu não é cobrado. Mudanças em qualquer configuração entram em vigor após reinício. Ambas as janelas só se armam em um Goal criado após a mudança, então delimitar um Goal já registrado significa substituí-lo com `/goal set` — um novo Goal na revisão 1, com seus contadores de turno, token e tempo ativo reiniciados e sua janela de evidência começando na substituição, então a evidência que o Goal antigo registrou não pode mais ser citada — ou removê-lo e recomeçar. Uma retomada ou uma edição nunca adiciona um teto que não foi armado na criação.

Cada turno que a sessão executa por conta própria reporta o que o Goal gastou até agora, quantos turnos estão atrás dele e — a menos que o Goal execute sem limites — a janela que lhe é permitida. Cada turno desses, exceto a passagem final de encerramento, também carrega instruções permanentes para re-verificar o workspace em vez de confiar nos relatórios de turnos anteriores, para trabalhar em direção ao estado final que o objetivo pede, para fazer algo diferente quando o turno anterior não mudou nada (a partir do segundo turno, uma vez que haja um turno anterior para julgar), e para provar cada requisito com um resultado de ferramenta recente antes de propor que o Goal está concluído.

Goals não comprimem mais evidência registrada em afirmações de checkpoint entre turnos: o verificador lê a transcrição diretamente, então não há nada para um checkpoint alimentar, e a verificação com modelo lateral que costumava ser executada no final de turnos longos, junto com seu limite de estagnação, não é executada. A configuração `model.goalCheckpointTimeoutSeconds` está obsoleta: a chave ainda é aceita para que arquivos de configuração existentes carreguem, e seu valor é ignorado. A pill do rodapé, os cartões de status, a saída headless de `/goal`, a faixa de status e o diálogo de Goals do Web Shell, e `get_goal` não mostram mais uma linha de checkpoint ou contagem de estagnação, inclusive para uma sessão gravada por uma versão que ainda executava checkpoints; o motivo de parada desse Goal ainda diz por que parou.

## Interrompendo um Goal

Cancelar um turno do Goal pausa o Goal. Pressione Esc enquanto o modelo está respondendo ou enquanto suas ferramentas ainda estão executando, e o turno para, o Goal vai para `paused`, e o cartão e `/goal` dizem por que parou. Nada continua até que você execute `/goal resume`.

Digitar uma mensagem enquanto um Goal está ativo não o pausa. Sua mensagem executa como o próximo turno do Goal, então use-a para direcionar o trabalho; use `/goal pause` ou `/goal clear` para pará-lo.

Cada pausa declara seu motivo: que você o interrompeu, que você executou `/goal pause`, que o limite de tokens da sessão bloqueou a próxima requisição ao modelo, que o turno falhou, que o verificador não conseguiu julgar uma proposta (esgotou o tempo, sua chamada de modelo falhou, ou o objetivo não deixou espaço para evidência), ou que três turnos consecutivos não registraram nada que o verificador pudesse julgar e nenhuma proposta — leituras de contabilidade do Goal (`get_goal`, `update_goal`) não contam como progresso. Um Goal interrompido por um limite mantém o motivo desse limite em vez dele.

## Como um Goal é julgado

O verificador nunca executa comandos. Ele só vê o que já está na transcrição: os registros deste Goal, lidos do mais recente para trás até que a requisição esteja completa (256.000 bytes, com qualquer registro único cortado no meio após 8.000). Um turno de encerramento curto deixa espaço para os turnos anteriores; um longo preenche a requisição sozinho, e o verificador é informado de quantos registros mais antigos foram deixados de fora e rejeita uma proposta cuja prova possa estar entre eles:

- Saídas visíveis do assistente, resultados de ferramentas e suas próprias mensagens contam como evidência. O texto do objetivo e o raciocínio oculto do modelo não contam. Uma verificação executada muito antes da conclusão ser proposta pode ter saído da vista e precisa ser executada novamente.
- Texto impresso prova apenas que texto foi impresso. Uma afirmação de que testes passaram, que um arquivo foi alterado ou que um remote foi atualizado precisa do resultado de ferramenta correspondente na transcrição.
- Uma afirmação de que você confirmou, escolheu ou aprovou algo precisa de uma mensagem real sua; o verificador rejeita propostas que assumem isso.
- Quando a evidência está faltando, o veredito é "ainda não", não "concluído". Uma condição que ninguém pode evidenciar mantém o loop em execução até que um limite o pare.

Portanto, o objetivo tem que fazer o agente produzir evidência quando propõe conclusão: executar a verificação nomeada e mostrar a saída decisiva.

## Escrevendo um bom objetivo

Inclua estes itens no objetivo, nesta ordem:

| Parte        | O que escrever                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `Outcome:`   | Uma frase: o que é verdadeiro quando isso estiver concluído.                                                                            |
| `Done when:` | Verificações binárias numeradas. Pelo menos uma nomeia um comando e seu código de saída ou linha de saída esperada, e pede que essa linha seja colada. |
| `Must not:`  | Arquivos a não tocar, testes ou limites a não enfraquecer, ações irreversíveis (push, delete, publish) a não realizar.                  |
| `Budget:`    | Instrução orientativa ao modelo para quando desistir, como "parar como bloqueado após 20 turnos". Para impor um limite, defina `model.goalMaxTurns` ou `model.goalMaxActiveMinutes` nas configurações, não aqui. |
| `On block:`  | O que reportar quando travado e qual decisão um humano deve tomar.                                                                      |
| `Context:`   | Apenas fatos que o agente não pode encontrar no workspace: branch, ambiente, decisões anteriores.                                       |

Mantenha apenas um objetivo. `/goal set` e `/goal edit` aceitam qualquer tamanho, mas fique aproximadamente abaixo de 1.200 caracteres: o objetivo é reenviado a cada turno do Goal. Um objetivo que o modelo propõe via `propose_goal` tem limite de 1.500 caracteres. Ambos os comandos colapsam quebras de linha em espaços, então numere os itens em vez de depender de quebras de linha.

`Budget` é uma instrução ao modelo sobre quando parar e reportar um bloqueador; o modelo pode ou não honrá-la. Para fazer o próprio runtime parar em uma contagem de turnos ou duração, defina [`model.goalMaxTurns`](../configuration/settings.md) ou [`model.goalMaxActiveMinutes`](../configuration/settings.md). Escrever qualquer um deles no objetivo não os configura e não altera o orçamento de tokens do Goal.

| Fraco                      | Por que falha                                               | Mais forte                                                                                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tornar o checkout mais rápido | Sem limite, sem verificação.                              | `Outcome: checkout p95 is below 250 ms. Done when: 1) npm run bench:checkout exits 0 and prints p95 < 250 (paste the line); 2) npm test exits 0. Must not: change the benchmark or skip tests. Budget: stop as blocked after 20 turns.` |
| limpar o módulo de auth    | "Limpar" não tem evidência.                                 | Pergunte o que seria observável: zero avisos de lint em `src/auth`, um limite de cobertura, uma contagem de arquivos.                                                                                                                   |
| publicar o release         | Irreversível e precisa de uma decisão humana.               | Restrinja a um estado pré-release verificável (tag existe, `npm run release:dry-run` sai com 0) e coloque "não publicar" em `Must not`.                                                                                                  |
| depois que eu confirmar o design | O verificador não pode ver uma confirmação que nunca aconteceu. | Mova para `On block:` como a decisão que um humano deve tomar.                                                                                                                                                                          |

## Deixe o `/goal-draft` escrevê-lo

`/goal-draft <o que você quer feito>` é uma skill integrada que faz o acima para você. Ela lê apenas o suficiente do workspace para estabelecer o escopo e os comandos reais de verificação, sem executar testes, compilar, instalar dependências ou iniciar serviços. Faz no máximo uma rodada de perguntas quando escolhas essenciais não estão claras, então escreve um objetivo compacto, geralmente com 3–5 verificações de conclusão (menos quando suficiente). Requisitos explícitos são preservados; não adiciona verificações apenas para atingir uma contagem.

Para uma auditoria, conclusão significa cobrir os cenários acordados e reportar evidências, incluindo passos de reprodução para defeitos confirmados. Não encontrar defeitos é um resultado válido. O rascunho não deve inventar um número mínimo de cenários, arquivos de evidência, rodadas de exploração ou defeitos.

Se um critério de sucesso, comando, caminho de entrada ou decisão essencial não puder ser estabelecido, a skill retorna um rascunho marcado como "Needs clarification" com itens `<TODO: …>`. Ela não oferece esse rascunho para aprovação nem imprime um comando executável `/goal set` ou `/goal edit`. Padrões não essenciais são marcados com `[ASSUMPTION]`; eles não substituem critérios de sucesso ausentes.

Assim que o objetivo estiver pronto, uma sessão de terminal interativa ou Web Shell pode mostrar o diálogo de aprovação `propose_goal` descrito abaixo. Clientes sem suporte para proposta de Goal, execuções headless, sessões com a ferramenta desativada e sessões com um Goal ativo recebem um comando para executar manualmente. A passagem diz que o rascunho não foi aplicado. A skill nunca inicia o trabalho em si, e nada é definido sem a sua aprovação.

Passe um objetivo existente para refiná-lo: `/goal-draft all tests pass and the lint is clean`. Para um Goal ativo, uma solicitação explícita para refiná-lo produz `/goal edit`; uma substituição usa `/goal set`. Se a operação pretendida não estiver clara, a skill inclui essa escolha em sua única rodada de perguntas.

### Aprovar um Goal proposto pelo modelo

Em uma sessão de terminal interativa, o modelo tem a ferramenta `propose_goal`. Quando o `/goal-draft` termina, ou quando você solicita um resultado que abrange vários turnos, ele pode propor o objetivo em vez de imprimir uma linha `/goal set …` para você copiar. A proposta aparece como um diálogo de aprovação mostrando o objetivo completo. Aprová-la define o Goal exatamente como o `/goal set` faria, no momento em que o turno atual termina (o modelo reconhece e para; o primeiro turno do Goal então começa por conta própria), e recusá-la não define nada — o modelo vê apenas que a chamada de ferramenta não foi permitida, e suas instruções dizem para não perguntar o porquê e não propor o mesmo objetivo novamente. A aprovação está vinculada ao turno que a solicitou: se esse turno for cancelado ou de alguma forma não chegar ao seu fim, a aprovação é descartada em vez de aplicada sob uma mensagem posterior ou um turno automatizado. Nenhuma regra de permissão ou modo de aprovação (incluindo YOLO) pula este diálogo, e a ferramenta recusa enquanto outro Goal estiver ativo, em modo de plano e em pastas não confiáveis; subagentes nunca a recebem. O Web Shell usa seu painel de permissão Allow/Reject existente. Um Goal interrompido só pode ser substituído se ainda corresponder à versão exibida para aprovação; alterá-lo invalida a proposta. Execuções headless, entregas de canal do Web Shell e turnos automáticos, e clientes ACP sem o suporte necessário de aprovação e ciclo de vida de turno mantêm a passagem impressa do `/goal set`.

Desative com `goals.modelProposed: "disabled"` nas suas configurações de usuário. Como a configuração decide se o modelo pode pedir para iniciar um loop autônomo, ela é respeitada apenas nos escopos de usuário e sistema; um valor em `.qwen/settings.json` do workspace é ignorado com um aviso.

A skill é instruída a ser somente leitura, e apenas suas ferramentas não mutáveis são aprovadas automaticamente (`get_goal`, `read_file`, `glob`, `grep_search`). `ask_user_question` deliberadamente não é aprovado automaticamente, então seu diálogo de pergunta é exibido antes que a skill redija a partir das suas respostas. Como outras skills integradas, uma skill de projeto ou pessoal chamada `goal-draft` a sobrescreve, e `skills.disabled` pode desativá-la. Consulte [Skills](./skills.md) para saber como as skills integradas são descobertas.

## Telemetria

As transições de Goal são reportadas por duas configurações independentes: a [telemetria](../../developers/development/telemetry.md) habilita eventos e métricas OpenTelemetry, enquanto `privacy.usageStatisticsEnabled` controla as estatísticas de uso, que ficam ativadas por padrão. O evento OpenTelemetry se chama `qwen-code.goal_state`; as estatísticas de uso reportam os mesmos dados de transição sem o id do Goal.

As transições reportadas são set, replace, edit, pause, resume, clear, rejeição pelo verificador, conclusão, bloqueio e limites de uso. Os eventos carregam a contagem de turnos, os tokens gastos, o tempo ativo e os orçamentos configurados. Um evento `clear` identifica apenas o Goal removido e sua revisão, sem números de uso. Um evento `replace` descreve o novo Goal, não o gasto final do Goal removido. Pausas do usuário e pausas automáticas por falta de progresso compartilham a mesma causa `pause`; os eventos incluem a sequência bruta de falta de progresso quando disponível. Apenas conclusão, bloqueio e limites de uso contribuem para os histogramas de resultado. Uma sessão retomada não reporta novamente a transição da qual seu Goal foi recuperado. Uma nova parada efetivada durante a recuperação é reportada normalmente.

O evento Goal em si não contém texto de objetivo nem motivos de parada, apenas o comprimento do objetivo em pontos de código. Outras telemetrias podem conter esse texto: a telemetria de chamadas de ferramenta registra os argumentos de `propose_goal` e `update_goal`, incluindo o objetivo ou o motivo redigido pelo modelo, mesmo quando `telemetry.logPrompts` está desativado.
