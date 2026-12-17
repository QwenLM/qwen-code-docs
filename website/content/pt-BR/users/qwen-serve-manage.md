# Executar e gerenciar o daemon


Estes comandos localizam, inspecionam e controlam os processos do [daemon](./qwen-serve.md) em execução nesta máquina. Para supervisão via gerenciador de serviços e inicialização após reinicialização, use os [modelos de inicialização local](./qwen-serve-deploy-local.md) em vez disso.

## Inspecionar e controlar um daemon local

`qwen serve` publica um registro de descoberta local para cada listener ativo, de modo que um segundo terminal não precisa analisar o stdout nem procurar em `ps`:

```bash
qwen daemon start --port 4170      # detached; aguarda o registro de descoberta
qwen daemon status                 # portas, PIDs, workspaces e saúde
qwen daemon status --json          # um objeto JSON por daemon
qwen daemon status --detail        # versão, uptime, sessões e problemas
qwen daemon logs --port 4170 -f    # acompanha o arquivo de log registrado
qwen daemon stop --port 4170       # envia SIGTERM para o processo registrado
qwen daemon restart --port 4170    # para e depois inicia com as configurações registradas
qwen daemon cleanup --dry-run      # pré-visualiza o que a limpeza em background recuperaria
qwen daemon cleanup                # executa uma passagem de limpeza agora
```

Os registros ficam no diretório de runtime (`$QWEN_RUNTIME_DIR`, `$QWEN_HOME` ou `~/.qwen`) em `daemon/daemon-<port>.json`. Eles têm permissão `0600` em POSIX e nunca contêm o bearer token. Um registro deixado por um daemon que travou é reportado como `stale`; `status --prune` ou `stop` o remove. `stop` envia `SIGTERM` somente após o listener responder a `/health` ou seu PID ainda estar ativo; `--force` adiciona `SIGKILL` após o timeout gracioso. Quando mais de um daemon está registrado, passe `--port`; `stop` também aceita `--all`.

`qwen daemon cleanup` executa uma passagem da recuperação de disco em background do daemon (payloads de resultado de ferramenta expirados, versões de atualização npm gerenciadas não referenciadas e worktrees efêmeros obsoletos de agentes) sem aguardar o intervalo agendado. `--dry-run` reporta contagens e bytes recuperáveis sem deletar nada; `--category tool-results,updates` limita a passagem; `--json` imprime o relatório completo. Ele usa as mesmas regras de descoberta, verificação de identidade do listener e token que `status --detail`, e sai com código `1` quando o relatório contém erros ou quando toda categoria solicitada foi ignorada — uma categoria ignorada significa que a recuperação não foi executada, portanto nunca é reportada como uma passagem concluída. A cadência agendada e a retenção são configuradas por [`serve.cleanup.*`](./configuration/settings.md); varreduras com escopo de sessão pertencem ao motor de housekeeping controlado por `general.cleanupPeriodDays`.

`status --detail` pergunta ao daemon seu próprio status: versão, uptime, sessões ativas e contagem de problemas. Ele envia `QWEN_SERVER_TOKEN` somente quando o registro indica que o daemon usa um bearer e o processo registrado está ativo, endereçável e iniciado quando o registro diz que foi; um registro cujo PID namespace registrado este processo não pode endereçar nunca recebe o bearer. Sem um token, um daemon que requer bearer reporta que autenticação é necessária.

Com `status --detail --json`, o `detail` de cada daemon também preserva os diagnósticos disponíveis `runtime.process`, `runtime.memory` e `limits.memory` de `/daemon/status`. Os valores mantêm suas unidades originais e nulos; campos indisponíveis em daemons mais antigos são omitidos. `runtime.process` descreve o processo do daemon, não sua árvore de processos. O RSS dos filhos é uma soma amostrada: verifique `children.sampled` e `oldestReadingAgeMs`, pois a amostragem requer um watcher SSE/WS ativo e zero amostras não significam zero uso de memória dos filhos.

`qwen daemon start` spawns `qwen serve` detached, aguarda seu registro de descoberta e imprime a URL vinculada, PID, caminho do log e comando de parada. Ele descarta os identificadores da sessão de lançamento e os bindings privados de capability para que o filho seja um daemon novo, mantém o ambiente de model/auth do operador e passa `--no-token-qr` para que o log de inicialização não contenha um token. Os workspaces são canonicizados, diretórios de runtime relativos são fixados no diretório de lançamento antes do spawn e raízes relativas a drive do Windows são resolvidas contra o drive de lançamento. Um bind não-loopback requer `QWEN_SERVER_TOKEN`; use `qwen serve` diretamente se quiser um token efêmero. O log de inicialização tem permissão `0600` e é removido após um início bem-sucedido. Sem `--wait`, um registro publicado é re-sondado por uma breve janela de graça: se o daemon sair ou reportar um erro de inicialização do runtime, o comando imprime o final do log de inicialização e sai com código não-zero; um runtime ainda inicializando quando a janela fecha é reportado como iniciado. `--wait` aguarda até o runtime estar servindo (sem issue `daemon_runtime_starting` e não `error`); um timeout mantém o log de inicialização e sai com código não-zero.

Para um daemon autenticado em background com uma credencial local reutilizável, forneça um token estável via variável de ambiente e opte pelo sidecar de token:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen daemon start --require-auth --save-token --wait
qwen daemon token --port 4170          # imprime o bearer salvo; trate a saída como um segredo
qwen daemon token --port 4170 --remove # deleta apenas o sidecar local
```

Prefira `QWEN_SERVER_TOKEN` a `--token`, que é visível na lista de processos do shell. `--save-token` requer um token fornecido explicitamente e recusa iniciar sem um. O sidecar é `daemon/daemon-<port>-<pid>.token` no mesmo diretório de runtime do registro de descoberta; ele tem permissão `0600` em POSIX e nunca é incluído no registro de descoberta nem no log do daemon. `qwen daemon stop` o remove, enquanto `qwen daemon restart` o leva para a instância substituta. `qwen daemon token --remove` deleta a cópia local mas não altera nem revoga a credencial do daemon em execução; pare e inicie o daemon com um novo token para rotacioná-lo. O `qwen serve` comum, incluindo `--open-with-auth`, não escreve este sidecar.

`qwen daemon restart` para um daemon registrado via `daemon stop` e o inicia novamente via `daemon start --wait` na porta e hostname registrados, com os workspaces de inicialização registrados, raiz do diretório de trabalho de Conversations, modo Web Shell e configuração `--require-auth`; `--web`/`--no-web` e `--require-auth`/`--no-require-auth` sobrescrevem o registro. Os registros de workspace persistidos são restaurados pelo próprio novo daemon, não re-executados como `--workspace`. Todas as outras opções do `qwen serve` (por exemplo `--profile`, `--channel`, `--allow-origin` ou limites de taxa) resetam para o padrão, então relance um daemon configurado com essas opções via `qwen serve`. Antes de parar qualquer coisa, o restart recusa um daemon HTTPS, um workspace de inicialização que não existe mais, uma execução de dentro de um shell que o daemon hospeda (como seu terminal Web Shell) e um daemon bearer sem `--token` ou `QWEN_SERVER_TOKEN`; um daemon bearer em execução deve aceitar o token, então o restart nunca rotaciona a credencial. Um token mantido apenas em um `.env` do workspace ou arquivo de configurações não é lido pelo `qwen daemon`. `--force` é encaminhado para `daemon stop` somente quando você o passa. Se a porta registrada estiver ocupada, o daemon inicia na próxima porta livre e o restart sai com código não-zero.

A raiz de Conversations registrada por um daemon atual é preservada pelo `daemon restart`, mesmo se `QWEN_CONVERSATIONS_DIR` no shell de reinicialização mudou. Registros de descoberta mais antigos sem este campo usam o ambiente de lançamento ou o padrão novamente; eles não podem garantir a seleção anterior. Para escolher uma raiz diferente, pare o daemon e inicie-o com o novo valor. Veja [Diretório de trabalho de Conversations](./qwen-serve-config.md#conversations-working-directory) para requisitos de persistência e recuperação.

## Arquivo de log do daemon

`qwen serve` adiciona registros de diagnóstico entre reinicializações normais no caminho ativo
estável:

```
${QWEN_RUNTIME_DIR or ~/.qwen}/debug/daemon/daemon.log
```

Cada registro de arquivo inclui um `runId` aleatório por início e o PID do daemon, e
uma vez que o listener está ativo, a `port=` real também. O cabeçalho de cada
registro de stderr começa com `pid=` e, após ouvir, `port=` (os frames de
stack de um erro seguem como linhas de continuação indentadas sob esse cabeçalho),
então daemons que compartilham um sink de log permanecem atribuíveis por registro
quando você filtra por PID. Um proprietário estável bem-sucedido também atualiza
`debug/daemon/latest` para `daemon.log` em plataformas que suportam symlinks. No
macOS/Linux, acompanhe a rotação com:

```bash
tail -F ~/.qwen/debug/daemon/daemon.log
```

Em outras plataformas, configure o visualizador para reabrir o pathname após ele ser
substituído. Um visualizador que mantém apenas o handle antigo do arquivo permanecerá
no arquivo após a rotação.

O log captura mensagens de ciclo de vida, erros de rota (com contexto `route=` e `sessionId=`), stderr de filhos ACP e — quando `QWEN_SERVE_DEBUG=1` está definido — breadcrumbs adicionais da bridge. Mensagens de ciclo de vida, avisos e erros logados via `info` / `warn` / `error` ainda vão para stderr; para eles o log em arquivo é **aditivo**, não um substituto. O registro de boot é exclusivo do arquivo. O stderr de filhos ACP não é: a bridge escreve cada linha do filho no stderr conforme chega, prefixada com o pid e workspace do filho, e também a registra no arquivo. Um filho verboso portanto ainda cresce uma captura externa, e esta mudança não faz nada quanto a isso.

As exceções são o registro de acesso por requisição rotineiro (`INFO ... request completed`) e o resumo agregado `access polls aggregated` descrito abaixo; ambos carregam a mesma opt-in. Enquanto o log de arquivo estável está saudável, esse registro é escrito apenas no arquivo, então o polling de UI em estado estável não pode crescer uma captura externa que não tem rotação própria (`launchd`, `systemd` ou redirecionamento de shell). Leia esses registros com `tail -F ~/.qwen/debug/daemon/daemon.log`. Registros de acesso para status 400 e acima são WARN e ainda chegam ao stderr, assim como todo registro de acesso quando o log de arquivo está degradado, quando este daemon escreve em uma família fallback, ou quando o log em arquivo está desabilitado com `QWEN_DAEMON_LOG_FILE=0`. Um registro cuja cópia em arquivo é recusada ou perdida enquanto o daemon está executando — pressão na fila, uma escrita falha, uma rotação falha — também chega ao stderr. Um registro ainda na fila quando o processo sai pode ser perdido como qualquer escrita de arquivo em buffer, então as últimas requisições antes de um kill podem estar faltando em ambos os destinos; o mesmo vale se a própria escrita no stderr falhar, por exemplo quando o volume da captura está cheio. Uma vez que qualquer problema de log é reportado, este daemon espelha registros de acesso no stderr novamente pelo restante de sua execução.

O polling de `304 Not Modified` em estado estável é agregado em vez de registrado por requisição. Cada revalidação é contada por rota, e aproximadamente uma vez por minuto o log recebe uma linha `INFO ... access polls aggregated` por rota rastreada carregando `polls=` e `windowMs=` (medido a partir do primeiro `304` contado naquela janela). No máximo 32 rotas distintas são rastreadas por janela; além disso, as contagens das rotas menos consultadas são consolidadas em uma única linha `route=(other routes)` e não são mais individualmente visíveis. Apenas revalidações `304` são agregadas; todo outro status que o log de acesso registra ainda é escrito por requisição, além das exclusões `GET /health`, `POST */heartbeat` e `GET */events` bem-sucedidos e do limite de 60 registros / 2 por segundo do log de acesso, que agrupa linhas excedentes em um aviso `access logs suppressed`. A janela pendente também é escrita durante o desligamento gracioso.

Falha na criação de sessão standalone adiciona `Standalone session creation failed.` com o `sessionId` alvo validado, `phase` falho, `reason` seguro, `dispatchState` e `cleanupOutcome`. A criação de filhos retém o ID do filho e registra o pai validado separadamente como `relatedSessionId`. Correlacione linhas `source_persistence_failed` por ID de sessão para reconhecimento de fonte privada ou detalhes de transporte; `write_not_confirmed` não identifica uma causa de sistema de arquivos. Uma quarentena concluída é distinta de rollback, e `unknown` não estabelece sucesso da limpeza. Códigos de erro públicos e comportamento de retry permanecem inalterados. Estes diagnósticos omitem causas brutas, prompts e payloads de fonte.

O arquivo ativo rotaciona antes que exceda 10 MiB. Cada família retém
quatro arquivos em `archive/`, e cada registro de arquivo tem limite de 256 KiB. A
fila em memória aceita no máximo 4 MiB de payload de arquivo não liquidado. Pressão na fila,
falhas de rotação ou falhas de sistema de arquivos podem portanto descartar cópias em arquivo;
`GET /daemon/status?detail=full` expõe saúde do logger, problemas e contadores de
registros/bytes descartados.

Apenas um daemon pode possuir a família estável em um namespace de log. Um daemon
concorrente escreve em `debug/daemon/runs/run-<runId>/daemon.log`; o banner de inicialização
e o status completo contêm o caminho autoritativo. `runs/recent-fallback` é um
localizador de melhor esforço para uma família fallback recente e pode apontar para uma que
ainda está ativa. Um namespace saudável converge para aproximadamente 100 MiB: cerca de 50 MiB para
o estável mais uma família fallback inativa. Famílias fallback ativas ou ainda não obsoletas
são retidas, então daemons concorrentes ou tempestades de crash/restart podem
usar temporariamente mais.

Um diretório de runtime é um namespace de propriedade e retenção. Use valores distintos
de `QWEN_RUNTIME_DIR` quando daemons precisam de histórico independente. Novos diretórios de log
do daemon são privados para o usuário (`0700`) e novos arquivos usam `0600` em POSIX.
Não há expiração baseada em idade.

### Desabilitando

Defina `QWEN_DAEMON_LOG_FILE=0` (ou `false`/`off`/`no`) para pular o log em arquivo inteiramente. Todo registro que chegava ao stderr antes ainda chega, e registros de acesso rotineiros voltam ao stderr também, porque não há mais arquivo para contê-los. Esta configuração portanto não reduz o crescimento de uma captura externa; ela o aumenta.

### Relação com logs de debug de sessão

Logs de debug com escopo de sessão (`~/.qwen/debug/<sessionId>.txt` e o symlink `~/.qwen/debug/latest`) são independentes. O log do daemon fica em um subdiretório irmão `daemon/`; a semântica de debug por sessão não é alterada por este recurso.

### Rotação externa

Não aponte uma regra externa de logrotate para o `daemon.log` ativo. O daemon
é o único escritor e rotacionador suportado; renomeação, deleção ou truncação
externa invalida seu modelo de tamanho. Copiar ou enviar registros sem
mutar a família é seguro. Arquivos `serve-<pid>.log` e
`serve-<pid>-<workspaceHash>.log` mais antigos são deixados intactos e não são contados
pela nova política de retenção.