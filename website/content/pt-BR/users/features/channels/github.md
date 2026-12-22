# GitHub

Este guia cobre a configuração de um canal do Qwen Code que monitora notificações do GitHub e responde a menções, solicitações de review, atribuições e atividade de threads seguidas.

## Pré-requisitos

- Uma conta do GitHub autenticada com as permissões necessárias para ler notificações e publicar comentários
- O [GitHub CLI](https://cli.github.com/) instalado no host que executa o Qwen Code ao usar autenticação local do `gh`

Use uma conta de bot dedicada quando a conta autenticada também precisar operar o canal. O GitHub não gera uma notificação utilizável para a atividade da própria conta, e as lanes de notificação ignoram os próprios comentários da conta para evitar loops de resposta. O [watch de comentários de PR](#pr-bound-session-delivery) opcional é o que entrega comentários da mesma conta para sessões vinculadas a PRs.

## Autenticação

Para reutilizar o login do GitHub CLI no host do Qwen Code, autentique o `gh` e defina explicitamente `useLocalGh: true` na configuração do canal:

```bash
gh auth login
```

A autenticação local do `gh` é global para a conta e pode expor notificações de todos os repositórios visíveis para aquela conta do GitHub. Habilite-a apenas quando o operador do workspace for confiável para usar aquela conta. Caso contrário, configure um PAT dedicado.

Para o GitHub Enterprise Server, autentique o mesmo host usado por `baseUrl`:

```bash
gh auth login --hostname github.example.com
```

Você também pode configurar um classic personal access token (PAT). Um `token` explícito sobrescreve a autenticação local do `gh`. O PAT precisa destes escopos:

- **notifications** — ler threads de notificação
- **public_repo** (ou **repo** para repos privados) — publicar comentários

## Configuração

Adicione o canal em `~/.qwen/settings.json`:

```json
{
  "channels": {
    "my-github": {
      "type": "github",
      "useLocalGh": true,
      "pollInterval": 60000,
      "reasonFilter": ["mention", "review_requested", "assign"],
      "operators": ["operator-github-username"],
      "sessionScope": "chat_thread",
      "cwd": "/path/to/your/project",
      "groupPolicy": "open",
      "groups": {
        "*": {
          "requireMention": true,
          "senders": "allowlist",
          "allowedUsers": ["operator-github-username"]
        }
      }
    }
  }
}
```

Para sobrescrever a autenticação local do `gh` com um PAT, adicione `"token": "$GITHUB_TOKEN"` ao canal e defina a variável de ambiente antes de iniciar o Qwen Code:

```bash
export GITHUB_TOKEN="ghp_your_token_here"
```

A conta autenticada não pode acionar seu próprio canal. Se essa conta precisar operar o canal, autentique uma conta de bot separada e coloque os usernames dela nas listas `allowedUsers` do grupo e `operators` explícitos. A inicialização avisa quando uma allowlist de grupo contém a conta autenticada, que não pode acionar tarefas; use uma conta diferente na allowlist do grupo.

### GitHub Enterprise

Para o GitHub Enterprise Server, defina `baseUrl`:

```json
{
  "baseUrl": "https://github.example.com/api/v3"
}
```

A autenticação local do `gh` requer um `baseUrl` HTTPS para que a credencial do host do daemon não seja enviada por HTTP em texto plano.

## Opções de Configuração

| Opção | Padrão | Descrição |
| --- | --- | --- |
| `token` | não definido | PAT clássico opcional com escopo `notifications`; sobrescreve a autenticação local do `gh` |
| `useLocalGh` | `false` | Reutilizar explicitamente a autenticação do GitHub CLI em toda a conta do host do daemon |
| `pollInterval` | `60000` | Intervalo de poll em ms. Um poll em estado estável é elevado ao `X-Poll-Interval` do endpoint de notificações quando este é maior, o que também desacelera o watch de PR (ambos compartilham um intervalo); no padrão, o header também é 60s, então nada muda. Um poll que termina em erro faz retry com o backoff base (2s dobrando até 30s), então o piso não dita o ritmo de um episódio de erro |
| `baseUrl` | `https://api.github.com` | URL base da API (para GHE) |
| `groupPolicy` | `"disabled"` | Deve ser `"open"`, `"allowlist"` com o repo (`owner/repo`) listado em `groups`, ou `"pairing"` com o repo aprovado para que as notificações fluam |
| `groups.*.requireMention` | `true` | Exigir @menções para comentários comuns; motivos de notificação direcionados ainda executam |
| `reasonFilter` | não definido | Allowlist opcional de motivos de notificação do GitHub a processar |
| `repoFilterMode` | `"off"` | Filtro de eventos de repositório: `"allowlist"` processa apenas os repositórios listados em `repoFilter`, `"blocklist"` processa todos exceto eles, `"off"` processa tudo. Aplica-se apenas à entrada de notificações |
| `repoFilter` | não definido | Nomes de repositório `owner/repo` usados por `repoFilterMode`; obrigatório enquanto o modo for `"allowlist"` ou `"blocklist"` |
| `deliverToBoundSessions` | `false` | Entregar eventos de PRs vinculados a uma sessão ativa nessa sessão como um prompt em vez de uma sessão do canal (apenas canais gerenciados pelo daemon) |
| `requireBoundWatch` | `false` | Entregar apenas eventos vinculados a sessões `review`/`verify` enquanto a mesma sessão mantiver um watch ativo naquele PR (um watch `/autofix-pr` ou `/verify-pr <n> --watch`). Sessões one-shot de `/review` e `/verify-pr` permanecem vinculadas mas não recebem nada; eventos sem sessão elegível são aposentados privadamente, nunca como resposta pública. Vínculos `fix` e sem tipo não são afetados, e um estado de watch desconhecido (falha de detecção) continua entregando. Requer `deliverToBoundSessions` |
| `prCommentWatch` | `true` | Faz poll de conversas da mesma conta e comentários de review inline em PRs vinculados e entrega cada novo a todas as sessões vinculadas que não o publicaram (comentários publicados sob a conta do GitHub do canal por outra sessão/agente). Comentários de outras contas permanecem nas lanes de notificação. Defina `false` para desativar. Requer `deliverToBoundSessions` |
| `prWatchEvents` | não definido | **Obsoleto.** O daemon agora detecta transições de estado de PR; configure `serve.sessionPrWatch` nas configurações do daemon (veja a [referência de configurações](../../configuration/settings.md)). Este canal não observa mais PRs vinculados para isso. Por uma release menor, a chave é aceita e lida como um alias por host quando aquela configuração e seu override de ambiente não estão definidos, para PRs no host web deste canal, e apenas enquanto `deliverToBoundSessions` estiver ativo |
| `prWatchLimit` | não definido | **Obsoleto e ignorado.** O limite por sweep do watch de estado antigo. O canal não detecta mais estado de PR, então isso não tem efeito; o passo usa seu orçamento embutido. Aceito com um aviso por uma release menor, depois será rejeitado em `connect()` |
| `prWatchBudgetReserve` | não definido | **Obsoleto e ignorado.** O gate de reserva de orçamento REST do watch de estado antigo. Sem efeito pelo mesmo motivo; aceito com um aviso por uma release menor, depois será rejeitado em `connect()` |
| `boundSessionActions` | não definido | Modelos opcionais de instrução do operador para entrega em sessões vinculadas, chaveados por classe de evento com prefixos de papel opcionais (`review:`, `verify:`, `fix:`). Permite fan-out consciente do papel. As chaves `watch:*` estão obsoletas: configure `serve.sessionPrWatch.actions` para transições de estado. Requer `deliverToBoundSessions` |

Use `reasonFilter` para descartar classes de notificação ruidosas como `ci_activity` ou `state_change`. Não use `reasonFilter: ["mention"]` como substituto para `groups.*.requireMention`: o motivo `mention` do GitHub é persistente no nível da thread, então novas @menções reais podem chegar depois sob `comment`, `subscribed`, `author` ou outros motivos e seriam ignoradas.

Valores válidos de `reasonFilter` são `mention`, `review_requested`, `assign`, `author`, `comment`, `ci_activity`, `manual`, `state_change`, `subscribed`, `team_mention`, `security_alert`, `approval_requested`, `invitation`, `member_feature_requested` e `security_advisory_credit`.

Notificações filtradas são marcadas como lidas apenas após todo o trabalho aceito na janela de poll ser concluído. Remover o filtro posteriormente não irá reprocessar notificações que o canal já ignorou.

### Filtro de eventos de repositório

Use `repoFilterMode` junto com `repoFilter` para filtrar notificações recebidas por repositório:

```json
{
  "repoFilterMode": "blocklist",
  "repoFilter": ["octo/noisy-repo", "octo/archive"]
}
```

- `"allowlist"` processa apenas os repositórios listados; `"blocklist"` processa todos os repositórios exceto os listados; `"off"` (o padrão) processa tudo.
- Nomes de repositório são comparados sem distinção entre maiúsculas e minúsculas e devem ser escritos como `owner/repo`. Um modo ativo com uma lista vazia ou malformada é rejeitado no momento de salvar e na inicialização do canal.
- Enquanto o modo estiver `"off"`, uma lista armazenada é ignorada, então você pode manter uma lista sem que ela afete o canal.
- O filtro se compõe com `groupPolicy`: quando ambos restringem repositórios, apenas a interseção é processada. Aplica-se a todas as notificações recebidas, incluindo notificações sobre PRs vinculados a uma sessão ativa (`deliverToBoundSessions`). O watch de estado de PR do daemon não é um consumidor de notificações: ele lê os PRs vinculados a uma sessão diretamente e é independente deste filtro.
- Notificações filtradas são registradas como skips `repo_filter` na timeline de eventos do Channel e não seguram o cursor de poll. Assim como os skips de `reasonFilter`, elas são marcadas como lidas com a janela e não são reprocessadas quando o filtro muda.

No editor Web Shell, **Repository Filter** oferece Off / Allowlist / Blocklist, e a lista **Filtered Repositories** aparece enquanto um modo está ativo. Você pode colar URLs de repositório ou PR ali; elas são encurtadas para `owner/repo` ao salvar. Apenas URLs no próprio host GitHub do canal são encurtadas — `github.com`, ou o host do GitHub Enterprise derivado da URL base da API; URLs em qualquer outro host são rejeitadas. Nesse host, URLs sob áreas conhecidas do GitHub que não são repositórios (`orgs/`, `apps/`, `settings/`, `trending/` e similares) também são rejeitadas em vez de encurtadas. Essa lista de áreas é best-effort: uma URL de uma área do GitHub não listada ainda pode ser encurtada, então verifique as entradas `owner/repo` salvas após colar.

### Editando a partir do Web Shell

Settings → Channels → GitHub expõe o intervalo de poll em **Connection**, em milissegundos. É mantido entre 1 e 86400000 (um dia): um valor maior é limitado ao teto e um valor positivo menor é elevado para 1, porque o Node arredonda um timeout sub-milissegundo para cerca de 1 ms e limita um acima de seu range de 32 bits para 1 ms também — qualquer um deles transformaria o loop de poll em um hot loop. Deixe vazio para o padrão de 60000 ms. Um poll em estado estável também é elevado ao `X-Poll-Interval` do endpoint de notificações quando este é maior, o que também dita o ritmo do watch de PR, então um valor abaixo de 60000 não tornará a detecção mais rápida; no padrão, o header também é 60s e nada muda. Quando `groupPolicy` é `"allowlist"`, a seção **Access control** também mostra uma linha por repositório na allowlist, cada uma com um controle de require-mention e um controle de speaker.

Um repositório sem configuração armazenada começa em **Inherit**, e o label da opção nomeia o valor que ele herda — por exemplo `Inherit (require a mention)`. Um repositório que já armazena um valor abre nesse valor, então um `requireMention: false` armazenado mostra _Answer without a mention_. Uma linha deixada em Inherit não escreve nenhuma chave, então o repositório continua seguindo `groups["*"]` e qualquer alteração posterior em `"*"` ainda o alcança.

Escolher um valor explícito escreve a entrada `groups` daquele repositório. Escolher Inherit novamente remove a chave **policy**, e o que acontece com uma lista de speakers que você digitou depende da policy que a linha então herda:

- Herda uma allowlist de `groups["*"]`: os nomes permanecem em vigor, e a caixa de speakers permanece visível para que você possa continuar editando-os.
- Herda **Anyone**: os nomes permanecem no arquivo mas não são aplicados, porque uma policy aberta admite todo membro do grupo. Eles se aplicam novamente se a policy do canal se tornar uma allowlist depois. A caixa de speakers não é mostrada neste caso, então não há nada para limpar.

A caixa de speakers aparece sempre que a policy efetiva da linha é uma allowlist, independentemente de a linha ter definido ou herdado isso. O que uma caixa **vazia** fará depende da policy da própria linha, e a dica sob a caixa diz em qual caso você está:

- A linha está definida como **Allowlist only**: salvar uma caixa vazia escreve `allowedUsers: []`, que significa _ninguém_. O repositório não admite ninguém e não faz fallback para a lista do canal.
- A linha herda sua policy: salvar uma caixa vazia remove a lista por repositório, então o `groups["*"].allowedUsers` do canal se aplica. Isso também é o que acontece quando você limpa uma caixa que mostrava nomes armazenados — o repositório volta para a lista do canal em vez de travar.
- Um `"senders": "allowlist"` armazenado sem `allowedUsers` ao lado herda seus membros, então sua caixa vazia lê como _inherit_; um `allowedUsers: []` armazenado sem policy admite _ninguém_. A dica distingue os dois.

Mudar a group policy para longe de `"allowlist"` esconde as linhas mas não exclui essas entradas. Sob `"open"` e `"pairing"` o runtime continua aplicando elas, porque senders por repositório e `requireMention` são resolvidos sem consultar `groupPolicy`; sob `"disabled"` o gate de grupo derruba toda notificação primeiro, então as entradas são mantidas mas nada é processado. O editor nomeia os repositórios cujas configurações este save mantém **e que ainda podem ter efeito**, diz qual desses dois casos se aplica, e pede para voltar para Allowlist para editá-los. Um repositório que você digitou durante esta visita também é nomeado, mesmo que ainda não esteja no arquivo armazenado. Uma entrada só é anunciada quando ainda pode mudar algo: seu próprio `senders` é `"allowlist"`, ou seu `requireMention` difere do valor que herda. Uma lista `allowedUsers` ao lado de uma policy `"open"` herdada não restringe ninguém — todo membro do grupo é admitido independentemente — então ela é mantida no arquivo mas não anunciada como uma configuração que ainda se aplica. Edições de linha que você fez antes de mudar ainda são escritas — incluindo em um canal que já era `"open"`, e incluindo um repositório que você adicionou enquanto a policy era `"allowlist"` — então o save não pode reportar sucesso enquanto restaura o valor antigo. A única exceção é um repositório armazenado sob duas grafias que discordam, como `Acme/Widgets` e `acme/widgets`: o editor não consegue dizer para qual grafia uma edição foi feita, então um save intocado deixa ambas as entradas exatamente como armazenadas — incluindo uma vazia, que é o que faz a grafia exata herdar `groups["*"]` em vez de cair na outra. Se você editar essa linha e depois mudar a policy para longe de `"allowlist"`, o save é recusado com uma mensagem sob **Group policy** pedindo para remover uma das duas entradas de `settings.json`, então o estreitamento que você acabou de digitar nunca é descartado silenciosamente. Voltar para `"allowlist"` reporta o mesmo conflito.

Configurações por repositório que o editor não modela, como `dispatchMode` e `groupHistoryLimit`, são preservadas quando você salva. Uma entrada que já está vazia também é preservada quando o canal nunca usou uma allowlist, então uma edição não relacionada não reescreve o arquivo.

Se `settings.json` contém uma entrada de grupo cujo valor não é um objeto, o editor recusa o save e nomeia a entrada: o daemon rejeita tal entrada em todo save, e nenhuma linha no formulário pode representá-la. Corrija ou remova-a em `settings.json` e recarregue o canal. O editor não a exclui para você — remover a chave exata entregaria aquele repositório a uma entrada com grafia diferente através do fallback case-insensitive do runtime.

## ⚠️ Segurança

Em um **repositório público**, definir `groups: { "*": { "senders": "open" } }` permite que **qualquer usuário do GitHub** que acionar um motivo de notificação suportado envie prompts que controlam o agente no seu `cwd`. Isso inclui ler código, gastar tokens, publicar comentários e (sujeito à política de permissões) executar ferramentas.

Sempre use `groups["*"].senders: "allowlist"` com `allowedUsers` explícito do grupo em repos públicos.

Todo tráfego do GitHub é tráfego de grupo. Membros do grupo usam `open` como padrão; defina `groups["*"].senders` como `allowlist` e popule seu `allowedUsers` para restringir autores. Policy privada e pairing de usuário nunca restringem membros do repositório. Defina `operators` explicitamente para gerenciamento de sessão compartilhada.

Allowlists de membros de grupo e listas de operadores seguem o **username**, não o ID imutável da conta. Se um usuário listado renomear sua conta do GitHub, remova a entrada obsoleta — o GitHub libera o username antigo para qualquer outra pessoa reivindicar, e o novo detentor herdaria essa autorização.

Note que sob `groupPolicy: "pairing"`, o acesso é concedido por repositório: uma vez que um repositório é aprovado, **qualquer usuário do GitHub** pode por padrão controlar o bot através das issues e pull requests daquele repositório. Todo tráfego do GitHub é tráfego de grupo, então `privatePolicy` e o `allowedUsers` do nível superior não controlam membros de um repositório aprovado; defina `senders: "allowlist"` com `allowedUsers` na entrada `groups` daquele repositório para restringir. As aprovações são chaveadas pelo nome completo do repositório (`owner/repo`), que muda em caso de renomeação ou transferência — revogue aprovações de grupo obsoletas após qualquer renomeação, transferência ou exclusão de repositório.

## Detecção de Menções

O adapter detecta menções escaneando o texto de comentários e os bodies de issues ou PRs de primeiro contato por `@bot-username` usando uma regex case-insensitive. Ele não confia apenas em `reason: "mention"` porque esse valor é persistente no nível da thread. Outros motivos selecionam prompts de review, triagem, thread seguida ou fallback.

Editar um comentário mais antigo para adicionar a menção não alcança o bot. O GitHub notifica o bot sobre a nova menção, mas o adapter lê apenas comentários criados após seu cursor de poll, exceto aqueles do próprio segundo do cursor que a janela que terminou ali não leu (veja [Como Funciona](#how-it-works)). A página de eventos do Channel registra tal comentário, quando menciona o bot e foi editado após o cursor, como ignorado com o motivo `edited_comment`. Um comentário que o canal já tomou (respondeu, ou leu em um lote de comentários de thread seguida) não ganha linha, mas esse registro é limitado, então a linha também pode nomear um comentário mais antigo que o bot respondeu antes. Uma menção adicionada depois ao body de uma issue ou pull request é respondida apenas enquanto o bot ainda não leu a thread, já que o body é lido apenas no primeiro contato; depois disso não é respondida e não deixa linha. Para perguntar ao bot, publique um novo comentário.

## Como Funciona

O adapter usa a Notifications API do GitHub como sinal de ativação:

1. **Poll** `GET /notifications` para threads não lidas
2. **Enumera** comentários via `listComments` dentro de uma janela de tempo baseada em cursor
3. **Persiste o trabalho aceito** antes do dispatch, incluindo o envelope de origem e chaves de deduplicação
4. **Dispatch** por motivo de notificação: correspondência estrita de menção, review de pull request, triagem de issue, agregação de comentários de thread seguida, ou fallback por comentário
5. **Confirma a janela de poll** apenas após o trabalho aceito ser concluído: marca notificações como lidas e avança o cursor
6. **Fallback de primeiro contato**: um body de issue/PR não lido e novo pode ser processado quando nenhum comentário foi despachado; notificações de menção ainda requerem uma menção real no body

Um comentário escrito por uma conta de máquina (`user.type` `Bot`, ou um login terminado em `[bot]`) que não nomeia o bot não é despachado; a timeline de eventos do Channel o registra como `skipped` com motivo `machine_author`. A janela de comentários é `(previousCursor, currentMaxUpdatedAt]`, mais os comentários criados no próprio segundo do `previousCursor` que a janela que terminou ali não leu. O GitHub carimba comentários e notificações com precisão de segundo, então uma notificação que chega após sua janela ser marcada como lida pode nomear um comentário do próprio segundo do cursor. O arquivo de cursor lista os comentários daquele segundo que a janela leu e as threads cuja notificação daquele segundo ela listou e não filtrou (até 500 cada), e a próxima janela deixa de fora apenas esses comentários. Sem essa lista (a primeira janela após atualizar de uma versão sem ela, ou mais de 500 comentários daquele segundo lidos pela janela), a janela começa após o segundo do cursor, e tal comentário não é respondido. O cursor de notificação e as tarefas aceitas, em execução e com falha são armazenados em `~/.qwen/channels/<workspace-scope>/` com permissões de arquivo privadas, então dois workspaces executando um canal com o mesmo nome mantêm cursores separados. Na reinicialização, o canal recupera essas tarefas antes de fazer poll do GitHub novamente. Tarefas com falha são tentadas até três vezes, depois se tornam terminais; tarefas canceladas são terminais e não são reexecutadas. Uma tarefa respondida no caminho público do canal é executada novamente em um poll posterior após uma tentativa com falha, e o comentário de erro público (`⚠️ Failed to process this request. Please re-mention the bot to retry.`) é publicado quando sua última tentativa falha, mas apenas para um comentário que nomeia o bot. Um comentário que o canal apenas ouviu (uma observação ambiente, um resumo agregado sem menção) não deixa recibo: suas tentativas com falha permanecem na linha de tarefa e na timeline de eventos. Se essa publicação também falhar, não é tentada novamente além de seus próprios retries. Nenhum comentário de erro é publicado antes da última tentativa, e a timeline de eventos do Channel registra cada tentativa com falha como uma linha de tarefa `failed`. Uma tarefa que termina de outra forma após uma tentativa com falha não recebe comentário de erro: por exemplo, é cancelada, entregue a uma sessão vinculada ou enviada para dead-letter, ou sua resposta é publicada ou enfileirada para retry. Uma tarefa cuja resposta final já foi publicada, suprimida ou enfileirada para retry definitivo de não-escrita não é reexecutada.

O cursor de notificação não avança enquanto houver tarefas recuperáveis, ou quando o estado de tarefas recebidas não pode ser lido ou escrito. Ele também permanece parado quando o GitHub falha enquanto uma notificação está sendo lida e pode responder de forma diferente depois. Marcar como lido aceita um único timestamp, então toda notificação listada permanece não lida e o próximo poll lê a janela inteira novamente; comentários já tratados não são respondidos duas vezes. Um rate limit ou uma falha de credencial interrompe a leitura do restante daquele poll e segura a janela até o GitHub responder novamente. Um 5xx, ou uma falha de rede antes do GitHub responder (o Octokit reporta como 500), segura a janela por no máximo 30 polls: no 30º poll que vê um, as threads que ainda falham são ignoradas e a janela pode ser marcada como lida. No intervalo padrão, isso são cerca de 30 minutos, mais os retries em chamada de cada leitura com falha (três tentativas com pausas de 1s e 2s). A contagem é mantida em memória, então uma reinicialização a recomeça. Uma notificação listada novamente antes do cursor, porque seu mark-as-read não se aplicou, pertence a uma janela que já foi confirmada: um 5xx lendo-a não segura a janela nem gasta o orçamento (um rate limit ainda a segura, pois as threads depois dela não foram lidas). Uma carimbada com o próprio segundo do cursor é tratada da mesma forma quando a última janela também a listou, ou quando o cursor não tem lista para aquele segundo. Caso contrário, pode ser uma notificação atrasada para um comentário que a última janela não leu: um 5xx lendo-a segura uma janela mais nova esperando ser marcada como lida como qualquer outra até que a janela tenha lido a thread uma vez, e enquanto nenhuma janela mais nova espera, um 5xx antes da janela ter lido a thread não gasta nada e é reportado como `failed`, pois nada é marcado como lido e a thread é lida novamente. Uma resposta permanente como 404, ou um erro local, ignora a thread imediatamente, com duas exceções que já seguram a janela, então a thread é lida novamente: um erro de um store de tarefas com falha, que segura a janela inteira por si só, e um erro enquanto uma das tarefas da própria thread não se resolveu (um erro dentro de sua execução a deixa em execução), que segura a janela até que essa tarefa se resolva. Na timeline de eventos do Channel, essas falhas carregam o motivo `github_api_error`: uma linha `failed` significa que a janela está segura e a thread será lida novamente, e uma linha `skipped` significa que o canal parou de segurar a janela para ela, então um comentário da thread naquela janela é perdido se a thread ainda falhar quando a janela for marcada como lida. Uma notificação listada novamente antes do cursor normalmente não tem tal comentário, pois sua atividade foi lida antes de uma janela anterior ser marcada como lida. Enquanto uma janela está segura, a timeline de eventos do Channel registra uma thread com falha em seu primeiro poll com falha naquela janela e a cada dez, um rate limit ou falha de credencial em seu primeiro poll e a cada dez, e uma thread ou comentário ignorado uma vez. As linhas escritas uma vez por janela são rastreadas sob até 8.192 chaves; uma linha cuja chave não cabe mais é escrita em todo poll. Isso evita que um crash, uma falha de agente ou uma instabilidade do GitHub perca um comentário e preserva as chaves de deduplicação necessárias para evitar um segundo dispatch a partir do feed de notificações. Há duas exceções deliberadas. **Backpressure de sessão vinculada** (veja abaixo): uma entrega vinculada adiada tem seu próprio retry durável e um horizonte de adiamento limitado, então não segura o cursor compartilhado — sua notificação é marcada como lida enquanto o evento permanece recuperável no store de tarefas. **Tarefas de watch enquanto a reconciliação de eventos pendentes está bloqueada** (por exemplo, um arquivo de estado de watch ilegível): elas não podem progredir até que uma reconciliação seja bem-sucedida, e eventos de watch são detectados a partir do estado do PR em vez de notificações, então também deixam o cursor livre — comentários não relacionados continuam fluindo, e os eventos de watch entregam exatamente uma vez após o arquivo de estado se recuperar.

Atividade que não é comentário (push, alterações de label) atualiza o `updated_at` da notificação, mas produz zero novos comentários na janela, então threads rebuscadas são ignoradas sem acionar o agente.

## Feedback de Resposta

Para um comentário de issue ou pull request aceito, o canal adiciona a reação `👀` do GitHub enquanto o agente está trabalhando, depois a remove quando a execução é concluída, falha ou é cancelada. Ambas as operações são best-effort: uma falha de API de reação ou permissão é registrada e nunca impede a resposta final.

### Output apenas final

O canal do GitHub publica apenas respostas completas. Chunks intermediários do modelo nunca são publicados como comentários separados.

Se o GitHub retornar uma falha de entrega definitiva de não-escrita, como uma resposta de rate-limit, o canal armazena a resposta final em `~/.qwen/channels/<workspace-scope>/<channel>-<name-hash>-github-pending-deliveries.json` com permissões de arquivo privadas e a reprocessa na próxima inicialização do canal. A tarefa recebida correspondente permanece no estado `reply_pending` até que essa entrega seja bem-sucedida ou atinja uma falha terminal definitiva. Falhas de entrega ambíguas não são reprocessadas automaticamente porque o GitHub pode ter criado o comentário.

## Entrega em Sessões Vinculadas a PR

Por padrão, todo evento é tratado por uma sessão do canal. Com
`deliverToBoundSessions: true`, eventos de um PR vinculado a uma sessão ativa
(os vínculos de PR mostrados na barra lateral do Web Shell, registrados quando uma sessão
cria ou revisa um PR) são entregues nessa sessão como um prompt em vez disso,
para que a sessão que acompanha o PR trate o evento com seu contexto existente.
Com `requireBoundWatch: true` essa entrega é ainda mais restrita: sessões `review` e
`verify` recebem eventos apenas enquanto mantêm um watch ativo no
PR (veja abaixo).

Respostas do caminho público (eventos sem sessão vinculada, incluindo o fallback
quando uma sessão vinculada desapareceu e não existe substituta) executam em um
executor de tarefas em background: o loop de poll reclama o evento de forma durável e segue em frente, então um
turno de agente longo em um PR nunca bloqueia a detecção de watch, a entrega vinculada ou a
entrada de novas notificações. Tarefas públicas executam uma de cada vez na ordem de reclamação —
o que também as serializa umas contra as outras em uma sessão de canal compartilhada —
e um turno interrompido por uma reinicialização é recuperado do store de tarefas durável.
Enquanto o turno público de uma thread executa, o canal para de buscar novamente os
comentários daquela thread em cada poll da janela de notificação congelada; a
thread é relida quando o turno se resolve.

- O prompt injetado marca todo conteúdo do GitHub como dados de evento não confiáveis. A
  resposta da sessão permanece na sessão; **não** é publicada no GitHub
  automaticamente, e a sessão pode agir no GitHub através de suas próprias ferramentas.
- O texto de produto do prompt injetado (o envelope, o
  guia de papel embutido, a proveniência de entrega e os resumos de watch)
  segue o locale do prompt resolvido a partir de `general.language`, que não é o
  idioma da UI efetivamente renderizado: a lane pública do GitHub permanece em inglês, e
  `auto` resolve para inglês aqui mesmo quando a UI detecta outro idioma.
  É chinês quando a forma aparada e em minúsculas de `general.language` com `_`
  lido como `-` é `zh`, começa com `zh-`, ou é `chinese` ou `中文`, e mantém a
  redação anterior em inglês para qualquer outro valor. As strings zh são chinês
  simplificado, então uma configuração `zh-TW` renderiza simplificado também. Marcadores estruturais (as
  linhas de dados `Type:`/`Title:`/`URL:`/`Trigger:`/`Event:`/`Author:`/`Role:`, os
  rótulos `File:` e `Comment:` usados pelo watch de comentários, o rótulo de bloco confiável
  `[Operator instruction — trusted]` e `Source:`) e valores derivados da plataforma
  (títulos de PR, corpos de comentários, nomes de checks) nunca são traduzidos, e
  modelos do operador renderizam literalmente no idioma em que foram escritos.
  O canal lê o idioma na inicialização para os prompts que compõe
  sozinho. Resumos de watch de estado de PR são compostos pelo watch de estado de PR do daemon,
  que lê o idioma uma vez na inicialização do daemon; um resumo já
  detectado mantém o idioma com o qual foi renderizado até ser entregue.
- Gates de remetente de comentário, repositório e pairing ainda se aplicam antes da entrega.
  Quando várias sessões estão vinculadas ao mesmo PR, a sessão não arquivada
  atualizada mais recentemente vence; sessões do canal nunca são candidatas. Com
  `boundSessionActions` configurado, o roteamento torna-se consciente do papel: um
  vencedor por papel, fan-out entre papéis (veja abaixo).
- **Gate de watch ativo (`requireBoundWatch`).** Vínculos são cunhados automaticamente
  para qualquer sessão que executou `/review <n>` ou `/verify-pr <n>` — comandos one-shot
  cujas sessões não estão observando o PR depois. Com
  `requireBoundWatch: true`, um vínculo `review` ou `verify` recebe eventos apenas
  enquanto a MESMA sessão mantém um watch ativo no MESMO PR: um watch `/autofix-pr`
  ou um gatilho permanente `/verify-pr <n> --watch` instalou-se.
  Sessões sem watch permanecem vinculadas (o badge e o vínculo permanecem) mas
  não são alvos de entrega; um evento cujo PR tem seguidores mas nenhuma sessão
  elegível é aposentado privadamente — nunca uma resposta pública. As lanes de skip
  pré-reclamação (dispatch, watch de comentários, lane de menção) registram em diário `bound_watch_required`;
  aposentadorias no momento da entrega e de fallback de desaparecimento mantêm suas próprias razões
  (`bound_no_candidate`, `watch_no_candidate`, `watch_no_target`,
  `siblings_still_follow`). Vínculos `fix` e sem tipo não são afetados. O estado
  de watch é derivado no momento do scan a partir dos artefatos que os fluxos de watch já
  escrevem; quando a detecção não consegue determiná-lo (um scan com falha, um daemon mais antigo,
  um gate não analisável), a entrega continua como se o gate estivesse desligado
  (fail-open). No watch de comentários e nas drenagens de watch de PR, um watch instalado
  logo após um snapshot ser buscado ganha um ciclo de graça
  para o primeiro evento com gate, então o evento que ele foi instalado para capturar é entregue na próxima passagem
  em vez de ser pulado; eventos de notificação e lane de menção não são
  segurados.
- Um comentário de conversa simples em um PR vinculado alcança a sessão sem uma
  menção quando a policy de remetente do grupo do repositório é uma allowlist que lista
  o remetente: o requisito de menção (`groups.*.requireMention`) mantém conversa
  ambiente fora de respostas públicas, e um evento vinculado permanece privado. Contas em
  `operators` mantêm o requisito de menção: uma sessão vinculada geralmente age no
  GitHub como conta de um operador, então liste essa conta em `operators` (o que
  também permite que ela gerencie sessões compartilhadas), ou seus próprios comentários voltam para ela como
  novos turnos. Repositórios que admitem qualquer remetente (onde todo comentário de passagem ou de bot
  caso contrário se tornaria um turno de sessão), a própria descrição do PR e
  threads não vinculadas ainda precisam de uma menção, e remetentes não listados não são entregues
  überhaupt. Notificações que o GitHub dá com motivo `author` ou `comment` são a
  exceção, como antes: todo comentário lá que passa pelo gate de remetente é
  encaminhado, incluindo o de um operador. O GitHub mantém o motivo `mention` de uma thread
  uma vez que o bot é mencionado nela, então essas regras se aplicam em vez. Com
  `messageRoutes` e sem `defaultMessageRoute`, um comentário simples também precisa de um
  prefixo de rota. Em threads que o GitHub lista como menção, atribuição ou solicitação de review,
  tal comentário é entregue como um evento `comment`, então com
  `boundSessionActions` alcança os papéis cujos modelos cobrem `comment` ou
  `default`, nunca através de um modelo chaveado pelo motivo da thread (`mention`,
  `review_requested`); e nunca é respondido em público: se nenhuma sessão vinculada
  restar, é descartado. O canal só vê comentários dos quais sua conta é
  notificada e lê comentários de conversa de PR, não comentários de review inline
  (veja Limitações Conhecidas); para seguir comentários em PRs que a conta do bot não
  abriu ou revisou, faça essa conta observar o repositório, e inclua
  `subscribed` se definir `reasonFilter`.
- Quando nenhuma sessão vinculada existe (ou não pode ser restaurada), eventos **comment**
  fazem fallback para o caminho normal do canal e seu contrato de resposta pública — em um
  snapshot de vínculo completo; enquanto o snapshot é parcial ou sua atualização está
  falhando, o fallback adia até que um snapshot completo estabeleça que nenhum
  seguidor existe. Uma sessão vinculada
  que está dormente após uma reinicialização do daemon é acordada automaticamente para
  a entrega, então reinicializações não desviam eventos para respostas públicas.
  **Eventos de watch (abaixo) são apenas privados**: sem alvo vinculado eles são
  registrados e aposentados, nunca publicados como comentários de PR.
- Uma fila de prompts cheia, um daemon com rate limit (HTTP 429) ou uma sessão
  temporariamente indisponível adiam o evento sem consumir o orçamento de retry;
  o adiamento é limitado (240 adiamentos consecutivos — ~4 horas no
  poll padrão de 60s, e proporcionalmente mais longo com um `pollInterval` maior),
  e eventos que o esgotam são aposentados em um log privado de dead-letter
  (`~/.qwen/channels/<workspace-scope>/<channel>-<name-hash>-github-bound-deadletter.jsonl`)
  com um alerta stderr em vez de serem descartados silenciosamente. Se a escrita de dead-letter
  em si falhar, a tarefa é mantida (não removida) para que o evento permaneça recuperável.
  Eventos vinculados adiados não seguram o cursor de notificação compartilhado: suas
  notificações são marcadas como lidas enquanto a tarefa durável continua tentando.
- **Dois estados visíveis ao operador param a entrega vinculada de processar eventos.**
  (1) _Cold start_: com `deliverToBoundSessions` ligado, a lane de comentários espera
  pela primeira busca de vínculo bem-sucedida. Enquanto a busca nunca
  teve sucesso — ou continua respondendo um snapshot **parcial vazio** (um workspace cujos
  arquivos o daemon não consegue ler) — `pollOnce` retorna antes de buscar notificações, então
  nenhum evento do GitHub é processado; uma linha stderr com throttle nomeia o
  estado. O adiamento de parcial vazio é limitado (30 polls consecutivos): depois
  disso a lane abre, e eventos cujo PR ainda está ausente do snapshot
  incompleto adiam por evento (backpressure acima) em vez de tomar o caminho
  público — um scan incompleto nunca estabelece que um PR não está vinculado. Esse
  adiamento por evento é escopo de PR: vínculos são apenas de PR, então uma vez que a lane está
  aberta um evento de issue nunca é adiado por ele (sua ausência não precisa de snapshot)
  e roteia publicamente mesmo sob um scan permanentemente parcial. Um snapshot
  parcial só surge quando parte do catálogo não pôde ser lido (um diretório de chats
  que o daemon não pôde listar, um sidecar de PR, uma lista de transcrições ou sessão
  ao vivo que não pôde ler, ou um workspace cujo runtime está faltando)
  ou quando o worker de canal teve que descartar uma linha de vínculo malformada (verifique que
  o worker e o daemon executam a mesma versão; o worker registra o
  descarte); o número de sessões ativas nunca o torna parcial. Enquanto tal falha persiste, um
  comentário em um PR que nenhuma sessão segue adia por evento até o
  horizonte de dead-letter (~4 horas no poll padrão) em vez de fazer fallback
  para o canal; eventos de issue não são afetados, já que o gate de ausência
  por evento é escopo de PR. O cold start
  no nível da lane acima ainda segura toda notificação, eventos de issue incluídos,
  até a primeira busca de vínculo bem-sucedida. Uma vez que um snapshot completo chega,
  eventos adiados são re-resolvidos: entregues privadamente a um seguidor, ou
  publicamente uma vez que o snapshot completo estabelece que não há nenhum. (2) _Backpressure_: um evento vinculado adiado mantém seu próprio retry
  durável (bullet anterior) enquanto o resto do canal continua normalmente.
- O prompt injetado nomeia o autor do comentário e marca truncamento
  explicitamente em todo nível: conteúdo de comentário é limitado a 6.000 code points
  com um aviso `[prompt truncated: N more characters omitted]`, um
  lote agregado que descarta comentários mais antigos diz isso, e cada comentário agregado
  com limite de exibição de 400 caracteres carrega seu próprio
  marcador `[comment truncated: N more characters]` — nenhuma cauda é consumida
  silenciosamente.
- Este recurso requer um canal gerenciado pelo daemon; `qwen channel start` standalone
  ignora a configuração com um aviso.

Com `prWatchEvents` (obsoleto) e as chaves `watch:*` de
`boundSessionActions`, este canal costumava observar PRs vinculados para transições
de estado. Não observa mais. O daemon os possui agora: configure
`serve.sessionPrWatch` nas configurações do daemon (veja a
[referência de configurações](../../configuration/settings.md)), e o refresh de PR
do daemon entrega `ci_failure`, `merge_conflict`, `head_change`,
`state_change`, `checks_passed`, `checks_awaiting_approval`, `no_checks`,
`merge_queue_removed`, `review_changes_requested`, `unresolved_review_threads`
e `new_comment` para as sessões vinculadas ao PR. O daemon precisa de uma credencial `gh`
que possa ler o PR. As regras de transição usam o predicado de rollup do core: execuções de check canceladas e obsoletas não contam como falha, e múltiplas
tentativas históricas do mesmo check colapsam para a execução decisiva ou ativa
mais recente (tentativas não-decisivas puladas, canceladas ou obsoletas nunca mascaram uma falha
anterior). Apenas o adapter REST do canal gerenciado separado do GitHub ainda usa
o predicado conservador que conta execuções canceladas e obsoletas como falha (então
execões canceladas rotineiramente substituídas ainda podem produzir ruído de `ci_failure` naquele
adapter).

Por uma release menor este canal ainda aceita todas as quatro chaves obsoletas —
`prWatchEvents`, as chaves `watch:*` de `boundSessionActions`, `prWatchLimit` e
`prWatchBudgetReserve` — e registra um aviso nomeando `serve.sessionPrWatch` e
essas quatro chaves. Apenas as duas primeiras são lidas como aliases: os dois knobs de limite são
ignorados, e o passo usa seu orçamento embutido. Quando aquela configuração e seu
override de ambiente não estão definidos, o daemon lê as chaves de cada canal hospedado como
um alias por host: os `prWatchEvents` do canal
são o conjunto de eventos para PRs em seu host web, e seus modelos `watch:*`
tornam-se as ações do daemon (`watch:<type>` → `<type>`,
`<role>:watch:<type>` → `<role>:<type>`; `default` e `<role>:default` são
mantidos). Dois canais em um host tomam a união de seus eventos; cada tipo
toma suas ações do primeiro canal por nome que pode entregá-lo, com um
conflito registrado. Um `serve.sessionPrWatch` explícito, ou um
`QWEN_SESSION_PR_WATCH_EVENTS` não vazio, vence. O alias termina uma release menor depois
desta mudança, quando as chaves são rejeitadas em `connect()`.

Uma consequência visível: trate `%title%` em um modelo de comentário como
obsoleto. Ele renderiza o último título que o watch de estado antigo registrou e nunca
é atualizado novamente; um canal que nunca teve uma assinatura de estado o renderiza
vazio, como antes.

Para proteger a lane de notificação interativa, o canal registra o
orçamento REST restante de cada resposta bem-sucedida e pula o passo quando
está em ou abaixo de 200; re-verifica antes de cada PR e cede no meio do passo. Pular
atrasa a entrega — um comentário que aparece e é deletado antes do próximo passo não é
visto — mas os cursores são duráveis, então um novo comentário é buscado uma vez que o
orçamento se recupera ou sua janela reseta.

A lista de notificações é uma **requisição condicional**. O canal lembra
o `ETag` de cada resposta e envia `If-None-Match` na próxima leitura da mesma
URL; quando nada mudou o GitHub responde `304 Not Modified`, que não conta
contra o rate limit primário, e o canal reutiliza o corpo retido.
A visão de PR que o daemon emite é condicional pelo mesmo motivo.

As leituras `issues.listComments` e `pulls.listReviewComments` do watch de comentários
**não** são condicionais: sua janela `since` move a cada passo, então
a chave de cache muda com ela, e cada passo gasta uma requisição completa por PR
vinculado (~60/hora no padrão de 60 segundos). O limite de fan-out removido é por que isso
é agora o custo dominante: com 50 PRs vinculados o watch de comentários sozinho é a maior parte
de um orçamento de 5.000/hora, e um 403/429 aborta o passo e trava a entrega de comentários
até a janela resetar. As requisições ainda saem na mesma taxa
para a lane de notificação; o que cai lá é o orçamento que elas consomem. O
cache é em memória e por conexão: uma reinicialização ou reconexão relê
uma vez ao custo total. Corpos acima de 256 KiB não são cacheados, a retenção total é
limitada a 64 MiB, e uma resposta sem `ETag` é passada sem ocupar
um slot. O endpoint de notificações também retorna `X-Poll-Interval`, e
um poll em estado estável não executará mais rápido que ele; isso dita o ritmo do estado estável
apenas, porque um erro faz retry no backoff compartilhado.

O fetch do watch de comentários é a única chamada de watch por PR. Uma resposta de rate limit ou
credencial falha rápido e aborta o passo, então nunca faz sleep-retry
antes da recuperação de tarefa e entrada de notificação.

### Watch de Comentários de PR Vinculados

Com `deliverToBoundSessions` ligado, o canal também faz poll de cada PR vinculado para novos
**comentários de conversa e comentários de review inline postados sob a própria
conta do GitHub do canal** e entrega cada um em toda sessão vinculada que
**não** o postou. Isso é ligado por padrão; defina `prCommentWatch: false` para desativá-lo.
É independente do `prWatchEvents` obsoleto: com entrega vinculada ligada está
sempre ativo, e o watch de transição de estado que costumava compartilhar seu passo
moveu-se para o daemon.

O watch fecha a **lacuna da mesma conta**: o GitHub não envia para a conta do canal nenhuma
notificação de sua própria atividade, então as lanes de comentários dirigidas por notificação
nunca veem um comentário postado sob aquele login por uma sessão, agente ou
modelo diferente — ou por você manualmente. O watch entrega esses, o que permite que uma sessão `fix`
feche o loop em achados postados por uma sessão verify/review separada.
Comentários de **conversa** de outra conta produzem notificações e são
entregues pelas lanes de notificação sob o motivo da thread e modelos de papel;
o watch deliberadamente os deixa em paz, porque consumi-los
sob sua classe `comment` mais estreita alcançaria apenas um subconjunto dos papéis
configurados e privaria os demais. Comentários de review **inline** de outra conta não são lidos
pelas lanes de notificação e ficam fora do escopo da mesma conta do watch, então
não alcançam nenhuma sessão vinculada (uma limitação conhecida). A autoria é atribuída por
sessão a partir de sua transcrição (a busca de comentários postados do daemon): um comentário é
retido apenas da sessão que efetivamente o escreveu, então a própria resposta de uma sessão
não a re-aciona. Nenhum marcador ou `@mention` é necessário. A entrega mantém a
seleção de vencedor do contrato vinculado: no modo legado (sem `boundSessionActions`)
há um único vencedor atualizado mais recentemente por PR, e com ações
conscientes do papel um vencedor atualizado mais recentemente por papel; a exclusão de autor executa
depois que o vencedor é escolhido, então um comentário que o próprio vencedor selecionado postou
não alcança ninguém naquele grupo.

Comentários são buscados em uma re-verificação periódica (cerca de cada 2 minutos), e a
primeira observação baseline silenciosamente — comentários que antecedem o watch não são
repetidos. Após uma lacuna de downtime — ou quando a janela entregável excede o
limite de comentários por passo — o backlog chega como um digest privado compacto (comentários mais novos
primeiro, dentro do orçamento de corpo de prompt compartilhado) em vez de um prompt por
comentário; membros que não cabem seguem em digest adicionais. O canal não emite
`pulls.get` por poll; o fetch de comentários é a única chamada de watch. Uma resposta de rate limit ou credencial falha rápido e aborta o
passo, então nunca faz sleep-retry antes da recuperação de tarefa e entrada de notificação. A entrega
reutiliza o contrato de sessão vinculada: modelos conscientes do papel (`comment` /
`fix:comment` / `default`), dedupe de id de comentário estável, backpressure e
dead-letter, e wake de dormente. O watch e as lanes de notificação são
disjuntos por remetente (mesma conta vs outra conta), então nunca entregam o mesmo
comentário. Um comentário da mesma conta sem alvo entregável — porque sua
classe `comment` mais estreita não corresponde a nenhum modelo (por exemplo quando apenas
`fix:mention` está configurado) ou todo alvo vinculado o escreveu — é descartado com
uma linha de diário `comment_watch_no_target`; as lanes de notificação nunca podem ver um
comentário da mesma conta, então nada mais o entrega. O cursor não é avançado
além de um comentário cuja entrega não foi reclamada duravelmente. Um comentário observado
nunca é respondido em público. Comentários de review inline carregam o caminho do arquivo e linha
no prompt. A atribuição é best-effort e falha aberta
em direção à entrega: um método de postagem que não deixa nenhum resultado de criação de comentário
reconhecível na transcrição não é atribuído, então tal comentário pode ser entregue
uma vez para a sessão de seu autor (o id estável ainda o limita a uma única
entrega). Vários caminhos não são atribuídos — chamadas shell em modo código omitem a
linha `Command:` que o detector lê; uma chamada shell feita através do wrapper
`tool_call` diferido registra aquele nome em vez de `run_shell_command`; e a
busca lê apenas a transcrição ativa, então uma sessão arquivada após postar
não tem seus próprios comentários atribuídos. Uma leitura nunca é tratada como uma
criação: um GET explícito é vetado mesmo com flags de campo, e uma flag de escrita deve
estar no mesmo estágio de pipeline que a coleta de comentários (um `stat -f` encadeado
ou um `grep 'gh pr comment'` entre aspas não atribui).

### Modelos de Ação Conscientes do Papel

Com `boundSessionActions` configurado, a entrega vinculada torna-se declarativa e
consciente do papel: o operador declara o que cada tipo de sessão deve fazer quando um
evento chega, em vez de depender do contexto da sessão para adivinhar.

**Papéis.** Um vínculo pode carregar um papel — `review`, `verify` ou `fix`. O
backfill de rota de prompt atribui `review` quando uma sessão executa `/review <N>` e
`verify` para `/verify-pr <N>`; `fix` é vinculado explicitamente através da API de
metadados de sessão (`PATCH /session/:id/metadata` com `pr: { number, url, role:
"fix" }`; `role: null` limpa, um papel omitido preserva). Vínculos
sem papel são _sem tipo_. Um comando de re-oferta posterior nunca sobrescreve um
papel existente.

**Chaves e resolução.** Cada chave é uma classe de evento, opcionalmente prefixada com
um papel: `comment`, `review:comment`, `verify:default`, ou o catch-all
`default`. As chaves prefixadas com `watch:` que esta seção costumava documentar estão
obsoletas com o watch de estado do canal: configure
`serve.sessionPrWatch.actions` para essas, sem o prefixo. Para cada grupo de papel
a cadeia resolve `<role>:<event>` → `<role>:comment` (para eventos de comentário)
→ `<role>:default` → `<event>` → `comment` → `default`; **nenhuma correspondência
pula aquele papel para o evento** — o mapa é uma assinatura por papel. Eventos de
comentário carregam o motivo de notificação da thread (`mention`, `subscribed`,
`author`, ...), então `fix:comment` captura um comentário entregue sob qualquer um
desses motivos, enquanto uma chave específica de motivo como `fix:mention` ainda vence
quando configurada. Vínculos sem tipo resolvem apenas a cadeia nua.

**Roteamento.** Um vencedor por papel (o seguidor atualizado mais recentemente dentro
do grupo), fan-out entre papéis correspondentes — no máximo quatro entregas por evento
(review, verify, fix, sem tipo), nunca uma por sessão. Cada entrega é sua
própria tarefa durável: um papel com fila cheia adia independentemente sem bloquear
os outros, e uma sessão perdida faz fallback apenas dentro de seu próprio papel. Uma vez que qualquer
papel aceitou um evento privadamente, ele nunca é também respondido publicamente —
um histórico de entrega durável impõe isso mesmo que todo seguidor depois
desapareça. Eventos de comentário fazem fallback para o caminho do canal apenas quando nenhum papel
tem um seguidor vivo em um snapshot completo e nenhum papel nunca aceitou o
evento.

**Modelos.** Valores são modelos de instrução do operador com variáveis `%repo%`,
`%pr%`, `%url%`, `%title%`, `%event%`, `%sender%` e `%role%`;
`%%` renderiza um `%` literal, e um `%foo%` desconhecido permanece literal para que erros de digitação sejam
visíveis. Valores do GitHub substituídos são sanitizados, e `%title%` e
`%sender%` também são limitados a 200 code points com um marcador visível. `%title%`
vem do último título de PR que o watch de estado antigo observou; não tem mais writer
então está obsoleto, e esta variável está obsoleta com as chaves `watch:*` — prefira omiti-la. Um canal que nunca teve uma assinatura de estado o renderiza
vazio, como antes.
A instrução renderizada aparece sob um rótulo `[Operator instruction — trusted]`
e uma linha `Source: this channel's configuration`; o aviso de dados não confiáveis
cobre explicitamente os valores substituídos. Os modelos de comentário do canal
são assim:

```json
{
  "deliverToBoundSessions": true,
  "boundSessionActions": {
    "review:comment": "New review comments arrived. Address the actionable ones.",
    "fix:comment": "New review comments arrived. Address the actionable ones."
  }
}
```

Transições de estado são configuradas no daemon em vez disso, na mesma
forma consciente do papel sem o prefixo `watch:`:

```json
{
  "serve": {
    "sessionPrWatch": {
      "events": ["head_change", "ci_failure", "merge_conflict"],
      "actions": {
        "review:head_change": "The PR head advanced. Run /review %pr% --resume and report the delta since your last review.",
        "verify:head_change": "The PR head advanced. Run /verify-pr %pr% --publish.",
        "fix:ci_failure": "CI failed on the current head. Diagnose the failed checks named below and fix them.",
        "fix:merge_conflict": "The PR has a merge conflict. Resolve it."
      }
    }
  }
}
```

Um avanço de head então produz dois turnos de prompt (review + verify); a sessão fix
é perturbada apenas por falhas de CI, conflitos e comentários.

**Limites.** Um modelo é uma instrução, não uma garantia de execução:
o modelo da sessão mantém discricionariedade e seu modo de aprovação governa ações.
Um modelo contendo `--publish` é o consentimento explícito de publicação
do operador para os rounds que dispara — configure-o deliberadamente. Com
`boundSessionActions` ausente, a entrega mantém o comportamento legado de vencedor único;
o prompt então carrega o guia embutido abaixo para um
vínculo com papel, e permanece byte por byte o prompt genérico para um
vínculo sem tipo.

### Orientação de Papel Embutida (Sem Modelos Configurados)

Você não precisa escrever modelos para manter papéis separados. Sem
`boundSessionActions`, um vínculo que carrega um papel ainda recebe uma linha `Role:`
nomeando aquele papel, e a frase de fluxo de trabalho do prompt é substituída por orientação
embutida para ele (resumida abaixo; o texto entregue é um pouco mais longo):

| Papel  | Orientação embutida                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `review` | Atue como o revisor: inspecione a mudança e reporte achados. Não faça push ou modifique o branch.                                    |
| `verify` | Atue como o verificador: verifique e reporte. Atribua falhas de CI em vez de corrigi-las. Não faça merge, rebase, resolva conflitos ou push. |
| `fix`    | Atue como o corrigidor: investigue e corrija; seu fluxo de trabalho decide se faz push. Releia o head atual primeiro.                |

Um vínculo sem tipo mantém a frase genérica ("Handle the event with your
normal workflow…"). Um modelo configurado sempre vence sobre a orientação
embutida, e a assinatura por papel é inalterada: um papel sem chave correspondente
ainda não recebe nada.

Corpos de evento declaram apenas fatos. `ci_failure` reporta o head e os checks
falhos, `merge_conflict` reporta `mergeable_state: dirty`, e um PR merged é
reportado como merged — nenhum deles diz à sessão para corrigir, fazer rebase ou encerrar.
O que fazer sobre um evento vem do seu modelo, da orientação de papel embutida,
ou do fluxo de trabalho da sessão, nunca dos dados do evento.

Como um modelo, esta orientação é uma instrução em vez de uma fronteira de autorização;
permissões de ferramenta permanecem sendo a fronteira.

## Limitações Conhecidas

- **A primeira inicialização ignora notificações não lidas existentes.** O cursor é inicializado para "agora" no primeiro lançamento. Notificações criadas antes do bot iniciar não são processadas a menos que a thread receba nova atividade depois.
- Se um usuário marcar uma notificação como lida no github.com antes do ciclo de poll do bot, o bot não a processará.
- O bot não lê comentários antes da janela de poll atual; notificações `author` e `comment` podem agregar até 20 comentários dessa janela.
- **Uma notificação atrasada pode perder seu comentário.** O cursor segue a notificação mais nova, então uma notificação que o GitHub entrega depois que uma mais nova foi marcada como lida pode nomear um comentário de antes do cursor. Comentários criados no próprio segundo do cursor ainda são lidos quando o cursor lista os comentários daquele segundo (veja [Como Funciona](#how-it-works)); anteriores não são, e o usuário precisa postar novamente.
- As lanes de notificação processam apenas comentários de conversa de issue/PR. O watch de comentários de PR adicionalmente enumera comentários de review inline da mesma conta, mas bodies de resumo de review não são enumerados por nenhum dos dois, e comentários de review inline de outra conta não alcançam nenhuma sessão vinculada.
- A credencial selecionada deve suportar a Notifications API. PATs fine-grained não a suportam; use autenticação local do `gh` ou um PAT clássico com escopo `notifications`.
- **Transições de estado são do daemon.** Este canal não entrega mais `head_change`, `ci_failure`, `merge_conflict` ou `state_change` (`serve.sessionPrWatch` também suporta os eventos opcionais `checks_passed`, `checks_awaiting_approval`, `no_checks`, `merge_queue_removed`, `review_changes_requested`, `unresolved_review_threads` e `new_comment`); `serve.sessionPrWatch` sim, a partir do refresh de PR do daemon. A latência do daemon, seu predicado de CI (checks cancelados e obsoletos não contam como falha, e re-execuções por check colapsam para a execução decisiva ou ativa mais recente), sua supressão de auto-push por destinatário e suas regras de confiança por workspace estão documentadas no [design principal](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-11-04-daemon-pr-state-transitions.md) e na [referência de configurações](../../configuration/settings.md). O próprio watch do canal agora é apenas o watch de comentários.

## Iniciando o Canal

```bash
qwen channel start my-github
```
