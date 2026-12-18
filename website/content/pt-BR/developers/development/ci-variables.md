# Variáveis de CI e Release

Diversos parâmetros dos pipelines de CI e release são expostos como variáveis
de repositório do GitHub Actions (o contexto `vars.*`) para que os operadores
possam ajustá-los sem abrir um pull request. Esta página lista as variáveis que
afetam a execução de testes em `.github/workflows/ci.yml` e
`.github/workflows/release.yml`, junto com seus valores padrão e onde cada uma
se aplica.

## Definindo uma variável

Os mantenedores do repositório definem essas variáveis em **Settings → Secrets
and variables → Actions → Variables**. Uma variável não definida (ou vazia) usa
o fallback na expressão do workflow. O limite de workers se aplica apenas a
runners reservados, mesmo quando sua variável está definida.

Os arquivos de workflow são a fonte da verdade para esses parâmetros, e as
suites de teste fixam as expressões do workflow byte por byte:
`scripts/tests/package-scripts.test.js` fixa a expressão compartilhada de
limite de workers em `release.yml` (`QWEN_CI_VITEST_MAX_WORKERS` com a guarda
`ecs-qwen-`), `scripts/tests/no-ak-integration-ci.test.js` fixa a expressão de
limite de workers em `ci.yml`, e
`scripts/tests/release-workflow.test.js` fixa as expressões de retry e timeout
de workspace-test do `release.yml`. `scripts/tests/package-scripts.test.js`
também verifica os valores padrão documentados e as localizações dos workflows
em ambos os workflows. Como essa guarda é executada na lane de CI de perfil
completo (`test:scripts`) e não nas verificações exclusivas de docs, verifique
edições restritas a esta página localmente antes de abrir um pull request com
`npm run test:scripts` (ou `npx vitest run --config ./scripts/tests/vitest.config.ts scripts/tests/package-scripts.test.js`).
Se as docs e os workflows divergirem, confie nos workflows e atualize esta
página na mesma alteração.

## Variáveis

| Variável                                   | Padrão | Usada em                | Controla                                                                                    |
| ------------------------------------------ | ------ | ----------------------- | ------------------------------------------------------------------------------------------- |
| `QWEN_CI_VITEST_RETRY`                     | `2`    | `ci.yml`                | Contagem de retries para o step principal de teste de workspace e scripts do CI             |
| `QWEN_CI_HOST_LOAD_MAX_RATIO`              | `2.0`  | `ci.yml`                | Teto de carga por CPU no qual ou acima do qual um host Linux self-hosted é recusado antes das suites unitárias |
| `QWEN_CI_RPC_RETRY`                        | `1`    | `ci.yml`                | Re-execuções de uma suite de workspace toda verde que falhou apenas no timeout de RPC do worker do Vitest |
| `QWEN_RELEASE_VITEST_RETRY`                | `2`    | `release.yml`           | Contagem de retries para os shards de teste de workspace do release                         |
| `QWEN_RELEASE_WORKSPACE_TIMEOUT_MINUTES`   | `45`   | `release.yml`           | Timeout do job de cada shard de teste de workspace do release                               |
| `QWEN_CI_VITEST_MAX_WORKERS`               | `4`    | `ci.yml`, `release.yml` | Limite de workers para testes unitários do CI principal e testes de workspace/quality do release em runners reservados |
| `QWEN_RELEASE_INTEGRATION_MAX_FORKS`       | `2`    | `release.yml`           | Máximo de forks do Vitest para os jobs de integração no-sandbox e Docker do release              |

### Contagens de retry

`QWEN_CI_VITEST_RETRY` e `QWEN_RELEASE_VITEST_RETRY` são passados ao Vitest
como `--retry=<n>` no step principal de teste do CI (o `test:ci` de cada
workspace, que esse step executa em duas lanes concorrentes, e
`npm run test:scripts:unit`) e na lane de release
(`npm run test:release:workspaces`) respectivamente. As duas lanes têm
variáveis separadas para que possam ser ajustadas independentemente.

O Vitest reexecuta testes que falharam dentro da mesma execução. Isso pode
ajudar com contenção intermitente, mas uma falha que se recupera dentro do
orçamento de retry torna o check verde e não é registrada como falha pelo
rastreador de flaky-rerun. Mantenha o orçamento modesto em vez de usar retries
para mascarar uma suite instável. Ambas as variáveis também aceitam o valor
literal `off`, que omite inteiramente a flag `--retry` em vez de passar
`--retry=0` (um `--retry=0` na linha de comando sobrepõe a configuração
própria do Vitest do workspace e desabilitaria uma política de retry
deliberada).

### Timeouts de RPC do worker em um host com contenção

`QWEN_CI_RPC_RETRY` é uma alavanca diferente do `--retry`: ele re-executa uma suite
de workspace inteira, e somente quando o relatório próprio dessa suite não mostra
nenhum teste com falha e o orçamento de RPC worker-to-main do Vitest
(`Timeout calling "onTaskUpdate"`) foi o único erro não tratado. Nesse pool esse
formato é contenção de host e não uma regressão — as execuções principais
43018456551 e 43016357976 ficaram vermelhas com 902 de 902 testes passando em
`packages/channels/github`. A primeira tentativa mantém a chamada em lote própria
do npm; Cada workspace elegível faz retry sozinho com metade do limite de workers
da lane (arredondado para baixo, mínimo um, fallback dois se não definido). A suite
de scripts usa a mesma regra. Com uma contagem de retry acima de um, cada nova
tentativa requer evidência fresca de timeout da tentativa precedente. Uma suite para
em sucesso ou qualquer outra falha, mesmo que uma suite diferente ainda precise de um retry.

A lane de release já concede essa mesma passagem em seus próprios shards
(`.github/scripts/run-release-workspace-tests.sh`), e as regras de evidência são
as que `scripts/tests/release-workflow.test.js` fixa lá: a execução deve ter
alcançado uma contagem de aprovação, não deve ter sido morta por um sinal, e a
contagem própria do Vitest de erros não tratados deve ser igual a quantos timeouts
de transporte o relatório contém. Uma contagem, não o cabeçalho de crash — o
cabeçalho é escolhido pelo produtor, então qualquer padrão sobre cabeçalhos é
incompleto. O número de `Errors` é uma soma sobre o relatório inteiro, enquanto o
número de transporte conta somente dentro das seções `Unhandled Errors` do Vitest
— a saída de console de um teste também é ecoada na coluna 0, então uma cópia
impressa não deve movê-lo — e dentro dessas seções ele corresponde à própria linha
de cabeçalho do erro (um `Error: [vitest-worker]: Timeout calling` na coluna
zero), nunca uma mensagem, stack ou frame de código que meramente cita o prefixo.
A contagem verde de uma tentativa portanto não pode cobrir o crash de uma tentativa
posterior.

As lanes de Linux deliberadamente mantêm erros não tratados como fatais
(`scripts/tests/unit-vitest-configs.test.ts`, #10438), então isso não os ignora:
qualquer teste com falha, qualquer segundo erro não tratado, ou um processo que
morreu antes de reportar recusa o retry. Um travamento que sobreviva a ambas as
tentativas ainda falha. Defina `0` para fazer a primeira falha prevalecer.

**A contagem é o único limite.** Uma re-execução não tem condição de tempo: uma
revisão anterior desta lane pulava uma re-execução quando menos da metade do
orçamento do step de teste restava, e essa guarda foi removida em vez de reparada.
Ela recusou uma re-execução com 74% do orçamento porque adicionava o tempo
decorrido do lote duas vezes, e uma versão correta não está disponível de dentro do
script da lane — o step começa antes do script (`chown -R`, `mktemp`, o amostrador
de disco), então o `SECONDS` próprio do script não é o relógio do step, e passar o
início do step de dentro do workflow seria mais superfície nova do que a única
truncação que evitaria. O custo aceito: uma re-execução emitida tarde o suficiente
pode ser morta pelo `timeout-minutes: 55` do step. Quando isso acontece, o job
falha e o log da primeira tentativa ainda está lá, porque a primeira tentativa é
gravada em um arquivo — uma truncação que mantém a evidência, em vez de uma recusa
que descarta um retry enquanto um quarto do orçamento está sem uso.

### Qual é a base de cálculo do limite de 55 minutos do step de teste unitário

O step executa duas lanes concorrentes e **bloqueia em ambas**: a lane principal executa
`@qwen-code/qwen-code`, `@qwen-code/serve` e `@qwen-code/qwen-code-core` um
após o outro (`run-unit-test-lanes.sh:65`), enquanto uma lane lateral executa todos
os outros workspaces, `scripts/tests` e — apenas no shard 1 —
`npm run test:standalone:runtimes:ci`. O step então espera pela lane lateral
(`tail --pid` e depois `wait "$side_pid"`, `:359-360`), então seu tempo de relógio é
`max(lane principal, lane lateral)` mais a configuração própria do step, as pausas entre pernas e o teardown,
**não** apenas a lane principal.

Formato atual, medido em `a95c13c2b4e` (jobs `148780887265` e
`148780887224`, lane principal de três pernas, ambos os shards, `pull_request` com cobertura
desligada):

| Shard | Perna CLI | Perna serve | Perna core | Lane principal | Relógio do step |
| ----- | --------- | ----------- | ---------- | -------------- | --------------- |
| 1/2   | 968.9s    | 12.6s       | 404.7s     | 23.1 min       | 23 min 19 s     |
| 2/2   | 1137.8s   | 1.4s        | 382.1s     | 25.4 min       | 25 min 33 s     |

Nessa medição nenhuma lane lateral durou mais que o retorno da lane principal por mais de um
segundo: o replay do log lateral e sua linha `Side lane exited with 0.` estão
a 0.9 s de distância no shard 1 e 0.6 s no shard 2, e `tail --pid` só continua esperando
por um processo que ainda está vivo. O relógio do step era portanto a lane principal
mais 12.7 s / 11.9 s de tempo fora das pernas, e apenas cerca de 1.3 s disso é configuração
pré-lane em qualquer shard — o resto são as pausas entre pernas (cerca de 7.1 s / 6.4 s)
e o replay e espera pós-lane (4.3 s em ambos). Essa é uma observação em
uma medição, não um limite: uma lane lateral do shard 1 carregando a regressão standalone
pode durar mais que a lane principal, e a tabela abaixo nunca registrou a lane lateral.

As duas linhas `pull_request` saudáveis do shard 2/2 sendo comparadas aqui —
`de66bf803a8` na tabela abaixo e `a95c13c2b4e` acima — são ambas execuções sem cobertura
com cerca de 18.5 horas de diferença (`05:40Z` em 2026-12-09 vs `00:13Z` em 2026-12-10).
`de66bf803a8` executou a perna CLI em 1653 s em 824 arquivos no `ecs-qwen-hz8-18`;
`a95c13c2b4e` a executou em 1137.8 s em 821 arquivos no `ecs-qwen-hz10-11`. O
tamanho da suite é essencialmente o mesmo, então um re-shard não explica a diferença de 515 s.
As duas execuções diferem em host e em árvore, e esse par não isola
qual dos dois explica a diferença. A execução mais antiga tinha duas pernas na lane principal e a mais nova três,
mas a mais nova é mais barata — então a contagem de pernas sozinha também não explica o custo.

**Nenhuma das execuções `pull_request` saudáveis do shard 2/2 define o piso ou o limite.** O
piso `>= 41 + 10` em `scripts/tests/ci-platform-lanes.test.js` está ancorado na
lane `push` com cobertura — `fd77fae7a92` a 41.1 min, a execução saudável mais cara
medida aqui — exigindo pelo menos dez minutos acima de seu piso inteiro de 41 minutos,
enquanto 55 deixa **13.9 min** acima de 41.1 min. Essa âncora precede
`serve` entrando na lane; medições do formato atual em um host saudável e em
hosts com contenção estão nas duas próximas tabelas. O limite em si (55, dez minutos
acima do 45 violado) cobre ambos os eventos porque execuções com contenção
violaram 45 em ambos, incluindo a execução `pull_request` sem cobertura da linha 4
(`43be0fb3a4f`). As duas linhas `pull_request` saudáveis do shard 2/2 (25.4 min e
34.5 min; o shard 1/2 foi mais rápido a 23.1 min) não são a âncora do piso nem uma
razão para deixar `pull_request` em 45.

**Formato atual em um host saudável.** A lane de três pernas também foi medida:
uma execução `push` com cobertura de 2026-12-10, no shard 2/2, cuja razão de carga de cinco minutos
permaneceu abaixo de 1.0 durante todo o step — pico 0.95, nunca em ou acima de 1.0
em qualquer uma de suas 229 amostras, e no máximo 28 processos de teste concorrentes no host:

| Execução      | Commit        | Job            | Host              | Razão de entrada | Pico razão 5-min | Perna CLI  | Perna serve | Perna core | Lane principal | Relógio do step |
| ------------- | ------------- | -------------- | ----------------- | ---------------- | ---------------- | ---------- | ----------- | ---------- | -------------- | --------------- |
| `48544931297` | `50ba252ebef` | `149153409692` | `ecs-qwen-hz7-13` | 0.76             | 0.95             | 1681.00s   | 2.15s       | 546.16s    | 37.2 min       | 37 min 53 s     |

Mesmo formato de suite das linhas com contenção abaixo (821 arquivos CLI, 12 serve, 556 core),
zero testes com falha neste step e zero linhas `##[error]`. A 37 min 53 s
(37.9 min) a lane saudável atual é **mais barata** que a âncora de duas pernas, então 55
deixa **17.1 min** acima dela e a regra de dez minutos que o piso codifica se mantém no
formato atual também; 41.1 min continua sendo a âncora conservadora.

**Formato atual sob contenção.** As quatro amostras com contenção na tabela histórica
abaixo foram mortas aos 45 e nunca reportaram um custo completo da lane, então essa tabela
carrega apenas uma violação. Estas três execuções `push` com cobertura de 2026-12-10,
todas no shard 2/2 com o mesmo formato de suite, completaram com zero testes com falha
nestes steps e zero linhas `##[error]`, então o registro agora carrega custos completos
da lane com contenção:

| Execução      | Commit        | Job            | Host               | Razão de entrada | Pico razão 5-min | Pico testes host | Perna CLI  | Perna serve | Perna core | Lane principal | Relógio do step |
| ------------- | ------------- | -------------- | ------------------ | ---------------- | ---------------- | ---------------- | ---------- | ----------- | ---------- | -------------- | --------------- |
| `48532197888` | `c2c60ec7ed2` | `149107617941` | `ecs-qwen-hz18-13` | 0.44             | 1.66             | 99               | 2141.99s   | 3.53s       | 660.49s    | 46.8 min       | 47 min 29 s     |
| `48532042537` | `885513cbd40` | `149106267712` | `ecs-qwen-hz7-6`   | 0.38             | 1.71             | 84               | 2040.21s   | 3.62s       | 689.8s     | 45.6 min       | 46 min 19 s     |
| `48532221160` | `5b66ec89812` | `149108661747` | `ecs-qwen-hz11-7`  | 0.47             | 1.37             | 59               | 1962.71s   | 2.41s       | 707.33s    | 44.5 min       | 45 min 17 s     |

**A razão de admissão é uma amostra no momento de entrada, não um limite na execução.** Todas
as três foram admitidas bem abaixo do teto de `2.0` (0.38–0.47 em 64 CPUs), mas a carga
subiu durante o step para razões de pico de cinco minutos de 1.37–1.71 com até 99
processos de teste concorrentes no host — com contenção, não saudável. Nenhuma amostra alcançou 2.0 na
medida de cinco minutos que o gate usa. Os shards 1/2 das duas primeiras execuções falharam no
`ts-file-size-ratchet` herdado do `main` na época; os steps do shard 2/2 medidos
aqui passaram, e a terceira execução passou integralmente. A mais cara delas, 47 min 29 s
(47.5 min), ainda cabe sob o limite de 55 minutos com **7.5 min** de sobra, então o
limite acomoda os custos com contenção realmente observados no formato atual —
que as execuções mortas não puderam mostrar.

Recalcular o limite é uma decisão do mantenedor e não é feita aqui. Qualquer novo limite de step
deve manter `job cap − step cap ≥ 15`, então sob o limite de job de 75 minutos o step pode
subir no máximo para 60.

Por que 45 era baixo demais — seis amostras de 2026-12-09, quando a lane principal ainda tinha
**duas** pernas (`serve` entrou nela depois no #19554), todas no shard 2/2:

| Execução                  | Evento       | Cobertura | Perna CLI | Perna core | Lane principal | Resultado                                      |
| ------------------------- | ------------ | --------- | --------- | ---------- | -------------- | ---------------------------------------------- |
| `de66bf803a8`             | pull_request | off       | 1653s     | 416s       | 34.5 min       | passou                                         |
| `fd77fae7a92`             | push         | on        | 1818s     | 649s       | 41.1 min       | passou, sobra inferior a 4 min                 |
| `2efb2f55276`             | push         | on        | 2082s     | morta      | > 45 min       | timeout do step, 0 falhas de asserção          |
| `43be0fb3a4f` (tentativa 1) | pull_request | off     | 2088s     | morta      | > 45 min       | timeout do step; tentativa 2 em outro host passou |
| `7cc8cdb7f70`             | push         | on        | 2053.8s   | morta      | > 45 min       | timeout do step, 0 falhas de asserção          |
| `4b2730ee879`             | push         | on        | 2213.1s   | morta      | > 45 min       | timeout do step, 0 falhas de asserção          |

As duas últimas linhas são as execuções `48267801289` e `48271296421` — o par
que a justificativa do `.github/workflows/ci.yml` nomeia como tendo atingido o limite de 45 minutos, então
o registro e o comentário citam a mesma evidência. Na linha 3 (`2efb2f55276`, job
`148066584892`), 19 testes em `keychain-token-storage.test.ts` imprimiram `ENOENT`
no cache SSR do Vitest sob `$TMPDIR` em `06:06:50Z` — 13.8 s após a marca de 45 minutos
(`05:21:36Z` → `06:06:36Z`) e 1.2 s antes do erro de timeout do runner —
quando o teardown do timeout removeu `/var/tmp/qwen-ci-BNHzlC` (o step registra
`trap 'rm -rf "$TMPDIR" 2>/dev/null || true' EXIT`, e `DFSAMPLE 06:06:51`
mostra `space[] inodes[]`). Zero falhas de asserção ocorreram em todas as quatro
execuções mortas; as outras três tinham zero testes com falha na saída por arquivo também.

Três conclusões se seguem, e todas as três importam para quem está recalculando este limite:

- **Cobertura não é o único caminho para a cauda.** A quarta linha tinha
  `QWEN_CI_COVERAGE` vazio. Contenção de host sozinha violou o antigo limite de 45 minutos
  em uma execução pull_request, então uma divisão por evento (mais alto em push, 45 em
  pull_request) deixaria o evento mais barato exposto.
- **O fator medido pertence apenas à perna CLI e não compõe.**
  As amostras de CLI com contenção são +13.0% (2053.8 vs 1818), +14.5% (2082 vs 1818)
  e +21.7% (2213.1 vs 1818) em push, e +26.3% (2088 vs 1653) em
  `pull_request`. Multiplicar qualquer um deles em um total da lane inteira assume que
  a perna core tem contenção igual, e a linha 4 refuta isso: morta aos 2700s com a
  perna CLI em 2088s, sua perna core tinha ≤ 612s e ainda não havia terminado, contra
  416s saudável — **≥ +47% e sem limite**. Compor a faixa mais ampla da CLI no
  evento mais barato dá 34.5 × 1.130–1.263 = 39.0–43.6 min, ambos _abaixo_ dos
  45 que a linha 4 já violou. Então nenhuma dessas execuções mortas produz uma medida
  completa da lane com contenção; a cauda do pull_request é precificada a partir da violação
  observada de **> 45 min** da linha 4, não de um produto composto. 55 compra dez minutos
  acima do limite que foi violado, e como essas execuções nunca reportaram um custo completo
  da lane essa compra era margem em vez de um ajuste comprovado — os custos completos
  com contenção medidos no formato atual estão registrados acima.
- **A derivação da margem, dita claramente.** `job cap − step cap` é 20
  minutos, o que assume que os steps pré-step consomem bem menos que isso. Medido
  em um host aquecido: o job `148373469245` começou às 14:26:34Z e alcançou este step às
  14:28:36Z, dois minutos. **Não** é uma garantia contra uma instalação a frio —
  `Install dependencies` neste mesmo job tem `timeout-minutes: 30`
  (`ci.yml:1191`), então uma instalação dentro de seu próprio limite pode empurrar o início do step
  para depois do minuto 20 e fazer o limite do **job** disparar primeiro, o que cancela a execução e
  pula os coletores condicionados a falha. Esse residual é real e não é fechado
  pelo pino da margem.

`scripts/tests/ci-platform-lanes.test.js` fixa ambos os literais e a margem
(`job cap − step cap ≥ 15`). O limite do **job** deve permanecer um literal numérico:
`.github/scripts/check-ci-budget.mjs` lê apenas o `timeout-minutes` do nível do job
e conta um com valor de expressão como um job sem limite, o que o retiraria
do total de orçamento declarado. Essa restrição não se aplica à chave do step,
que o verificador nunca lê.

### Admissão de carga do host

`QWEN_CI_HOST_LOAD_MAX_RATIO` é o teto de carga por CPU do step
`Host load gate (self-hosted)` nos shards de teste unitário. O gate amostra a
média de carga de cinco minutos de `/proc/loadavg` contra `nproc`, espera até seis
amostras com dez segundos de intervalo, e admite o job assim que uma amostra
ultrapassa o teto. Um host ainda nesse nível ou acima falha o step antes das suites
começarem.

O gate não pode mover um job: o GitHub já o posicionou, e somente uma re-execução
o leva para outro host. O que muda é quando o job falha. O gate de piso de disco ao
lado admite por bytes e inodes livres, que não dizem nada sobre contenção de CPU;
em 2026-11-11 o pool hk1 executou hosts de 64 CPUs com carga 53-98 com 28-140
processos concorrentes do Vitest, e essa ocupação é o que esgota os orçamentos de
teste de 60 segundos, o orçamento de RPC worker-to-main do Vitest, e o orçamento
inteiro de 45 minutos do step de teste. Recusar custa o install já gasto e devolve
esse orçamento, com uma mensagem que diz para re-executar em vez de uma falha de
teste que nenhuma branch autorizou.

**O gate é uma retaguarda, não um preditor.** O padrão `2.0` é calibrado contra a
carga de cinco minutos por CPU dos shards que falharam em 2026-11-11 e de quatro
shards que passaram no mesmo pool na mesma hora:

| Shard | Host   | Na entrada | Mediana | Pico | Resultado              |
| ----- | ------ | ---------- | ------- | ---- | ---------------------- |
| 2/2   | hk1-4  | 1.34       | 1.43    | 1.54 | worker RPC timeout     |
| 2/2   | hk1-30 | 1.45       | 1.42    | 1.54 | worker RPC timeout     |
| 2/2   | hk1-29 | 0.85       | 1.42    | 1.54 | 45-minute step timeout |
| 1/2   | hk1-7  | 0.94       | 1.40    | 1.49 | passed                 |
| 2/2   | hk5-27 | 1.03       | 1.03    | 1.19 | passed                 |
| 1/2   | hk2-32 | 0.75       | 0.97    | 1.18 | passed                 |
| 1/2   | hk3-28 | 0.48       | 0.67    | 0.87 | passed                 |

As faixas se sobrepõem. Um host que passou alcançou 1.49, enquanto um host que
falhou começou em 0.85 — a ocupação cresceu durante a execução, e somente dois dos
três hosts com falha já estavam com contenção quando suas suites começaram. Nenhum
limiar de entrada os separa, então um teto justo o suficiente para pegar os dois
com contenção também recusaria hosts que comprovadamente passam. `2.0` fica acima
de cada leitura medida em um host que completou suas suites: ele recusa um host que
nenhuma dessas amostras sobreviveu, e não teria disparado em nenhum incidente da
tabela. Apertá-lo deve produzir falsas recusas; aumentá-lo muito mais torna o gate
inerte.

O RPC flake nessa tabela é um problema diferente e este gate não é sua correção:
decidi-lo precisa do relatório próprio da suite, que não existe antes das suites
executarem. #16945 adiciona uma re-execução no nível da lane exatamente para esse
formato — um relatório todo verde cujo único erro não tratado foi o timeout de RPC
do worker. Os dois são independentes e podem ser ajustados ou desabilitados
separadamente.

O teto é uma razão, não uma carga absoluta, porque o pool mistura tamanhos de host.
Defina `off` para admitir todo host enquanto a frota está sendo redimensionada. O
gate roda somente em Linux self-hosted; lanes hospedadas pelo GitHub e macOS não
são afetadas, e uma contagem de CPU ou média de carga ilegível, ou um `awk`
ausente, admite o job com um aviso em vez de bloquear uma lane. Um limiar
malformado falha como o erro de configuração que é em vez de desabilitar
silenciosamente o gate.

### Timeout de teste de workspace

`QWEN_RELEASE_WORKSPACE_TIMEOUT_MINUTES` define o `timeout-minutes` no nível
do job de cada um dos três shards de `workspace_tests` no pipeline de release.
O timeout é dimensionado pelo nível de ocupação do host reservado e não pela
suite em si, então aumente-o quando o host estiver com contenção em vez de
assumir uma regressão de teste.

### Limite de workers do Vitest em runners self-hosted

`QWEN_CI_VITEST_MAX_WORKERS` limita os processos do Vitest nos steps listados
abaixo (`VITEST_MAX_THREADS` / `VITEST_MAX_FORKS`, com o mínimo correspondente
forçado para `1`) nos runners self-hosted reservados cujo nome começa com
`ecs-qwen-`. O prefixo `ecs-qwen-` corresponde intencionalmente tanto ao pool
compartilhado Linux ECS (`ecs-qwen-*`) quanto aos runners Windows ECS self-hosted
(`ecs-qwen-runner-win-hk-*`, rotulados `ecs-win`): embora `QWEN_CI_VITEST_MAX_WORKERS`
seja exportado apenas pelo step principal de teste de workspace do CI Linux e pelos
steps `workspace_tests` e `quality_scripts` do release, as configurações do Vitest
por workspace e os branches de timeout ECS por teste leem `RUNNER_NAME` diretamente,
então a lane Windows ECS herda esses tetos de 60 s e branches ECS também. Outros
testes de integração executando Vitest que caem no mesmo pool reservado nos workflows
de CI e release não consomem `QWEN_CI_VITEST_MAX_WORKERS`. Os jobs `integration_none` e
`integration_docker` do release têm seu próprio limite de forks,
`QWEN_RELEASE_INTEGRATION_MAX_FORKS` (padrão `2`), exportado como
`VITEST_MAX_FORKS`.
O smoke E2E do web-shell roda no pool ARM64 com seus próprios dois
workers do Playwright, então o limite não se aplica a ele. Em runners hospedados pelo GitHub, a
variável é ignorada e o Vitest usa seus próprios valores padrão.

Cada execução do Vitest aplica o limite por conta própria. O step principal de teste de workspace do CI executa duas lanes ao mesmo tempo (`.github/scripts/ci/run-unit-test-lanes.sh`): a lane principal executa as suites da CLI, serve e core no limite, e a lane lateral executa as suites dos outros workspaces e `npm run test:scripts:unit` com metade do limite, no mínimo 1, então no pico o step executa o limite mais essa metade. Em runners hospedados pelo GitHub, as execuções do Vitest da lane lateral usam 2 workers.

O step é executado em dois shards (`Linux unit tests (shard N/2)`), cada um passando `--shard=N/2` para cada uma dessas execuções do Vitest. Os shards também aplicam o limite por conta própria, então o pool vê até dois desses steps ao mesmo tempo. Eles instalam sem o build `prepare` e desempacotam a árvore que o `test_build` construiu uma vez. `Test (ubuntu-latest, Node 22.x)` passa somente quando o build e todos os shards passam.

`test_build` é o único job que faz o build. Ele faz o build através de `scripts/ci-build-cache.mjs`: um pull request restaura o build que o push do commit base dele na `main` salvou (`key --at <base>`), com fallback para o build cacheado mais recente, e reconstrói somente os workspaces cujas entradas mudaram: os arquivos rastreados de um workspace exceto testes, os arquivos raiz na allowlist,
`tsconfig*.json`, `patches/`, os scripts de build na allowlist, e os workspaces dos quais ele depende. Um push para `main` sempre faz o build do zero e salva esse build. A chave do cache não carrega arquitetura de CPU: o pool rotulado como x64 inclui hosts ARM64, e a única saída específica de arquitetura, a biblioteca nativa opentui do bundle, é recopiada para o host após cada restauração e desempacotamento (`ci-build-cache.mjs host-assets`).

Os shards de teste unitário, os dois shards de `Integration Tests (no-AK, shard N/2)` e os dois shards de smoke do web-shell desempacotam essa única árvore. `test_build` também executa as verificações que leem essa árvore, o closure do bundle fast-path de serve, as exportações de subpath do core e a verificação de freshness do schema de configurações, que o `Lint & Static` costumava construir.
`Integration Tests (no-AK, No Sandbox)` passa somente quando o build e todos os shards de integração passam. Um pull request draft pula os shards de integração e o smoke do browser; marcá-lo como pronto para revisão inicia a execução que os inclui. Uma mudança confinada a `packages/managed-agent-server/` ou `packages/sdk-java/` (exceto os arquivos que as suites TypeScript leem) é classificada como `java_only`: `Lint & Static` executa seu payload mais as suites `scripts/tests` que nomeiam essas árvores, e as lanes de build e teste TypeScript pulam.

### Variáveis relacionadas fora da execução de testes

`release.yml` também expõe `QWEN_RELEASE_STATIC_TIMEOUT_MINUTES` (padrão `60`,
controlando a lane de lint `quality_static`) e
`QWEN_RELEASE_BUILD_TIMEOUT_MINUTES` (padrão `45`, controlando a lane de
empacotamento `quality_build`). Como elas governam lint estático e builds de
artefatos em vez de execução de testes, estão fora do escopo de execução de
testes desta página.