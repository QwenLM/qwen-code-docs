# Implantação de referência do Managed Agent


Este guia é para operadores que instalam, executam e atualizam a distribuição de referência experimental standalone do Managed Agent em um host Linux confiável. Inclui a execução dos componentes como serviços systemd. A aceitação inicial cobre uma instância do plano de controle Java com seu Runtime Broker incorporado, um banco de dados MySQL e um Qwen Hosted Harness compatível. O manifesto de compatibilidade de cada release define seu escopo de aceitação.

## Escolha um tier

O Tier 2 adiciona ferramentas de Workspace à implantação do Tier 1. O Tier 3 aponta para a implantação separada com Kubernetes Helm.

| Tier                         | O que executa                                                                                | O que adiciona                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Sessões hosted apenas de texto | O plano de controle Java, um Hosted Harness e MySQL em um host Linux confiável           | —                                                                                                                                               |
| 2. Ferramentas de processo local | Ferramentas hosted no Workspace, como acesso a arquivos e, quando habilitado, um Shell em primeiro plano | O Runtime Broker incorporado, workers do Runtime no mesmo host, a chave de credencial do Runtime, um diretório de estado do Runtime e um Workspace registrado |
| 3. Kubernetes                | A API e duas instâncias do Harness no Pod da aplicação, com MySQL no cluster      | Imagens de container compiladas a partir do código-fonte, instaladas com um Helm chart, fora do escopo de aceitação desta distribuição                                   |

Cada tier agenda Sessões por meio do work poll do Hosted Harness: cada Harness faz poll do plano de controle com seu próprio `QWEN_HOSTED_HARNESS_INSTANCE_ID` e `QWEN_MANAGED_HARNESS_WORK_URL`, então executar múltiplas instâncias do Harness não requer lista de endpoints do plano de controle.

Comece pelo Tier 1 mesmo que o objetivo sejam as ferramentas. Uma Sessão que completa um Turn sem ferramentas prova o plano de controle, o Harness, o modelo e o banco de dados juntos, e o Tier 2 então habilita ferramentas na mesma implantação.

## Tier 1: Sessões hosted apenas de texto

Um plano de controle, um Harness e MySQL em um host. Os passos são executados em ordem: verificar o arquivo, gerar as credenciais, iniciar o Harness, verificar a configuração, iniciar o plano de controle e completar a primeira Sessão.

### Verificar e extrair

Baixe o arquivo, seu manifesto destacado e `SHA256SUMS.txt` a partir da mesma pré-release no GitHub. Verifique-os antes da extração:

```bash
sha256sum --check SHA256SUMS.txt
tar -xzf qwen-managed-agent-reference-<version>.tar.gz
cd qwen-managed-agent-reference-<version>
sha256sum --check SHA256SUMS
```

Inspecione `manifest.json`. Confirme que `source.revision` é a revisão avaliada, `compatibility.qwenCodeVersion` corresponde à instalação do CLI/Harness e `compatibility.databaseSchema.latestMigrationVersion` é aceitável para o banco de dados alvo. O release é inválido se qualquer verificação de checksum ou compatibilidade falhar.

### Pré-requisitos

- Linux no host confiável da aplicação.
- JDK 21 ou posterior.
- Node.js compatível com `compatibility.node` e Qwen Code compatível com `compatibility.qwenCodeVersion`.
- MySQL 8 com um banco de dados vazio ou um banco de dados previamente gerenciado por uma distribuição de referência compatível mais antiga.
- Um endpoint de modelo para o Harness, como um compatível com OpenAI com seu ID de modelo e chave de API.
- Um diretório privado e persistente de Workspace e, para o Tier 2, um diretório de estado do Runtime.
- Credenciais estáveis do banco de dados e token do Harness e, para o Tier 2, o key ring de credencial do Runtime, armazenados fora do arquivo.

O arquivo Java não contém o CLI npm. Instale ou compile a revisão compatível exata do Qwen Code separadamente: o Harness o executa como `qwen serve`, e os workers do Runtime do Tier 2 executam seu `dist/cli.js`.

### Bootstrap de credenciais

`bin/qwen-managed-agent-bootstrap` gera o token compartilhado do Harness e o digest de capability, a chave de vinculação do Session Store, o token do broker, a chave de credencial do Runtime e a senha do banco de dados. Escreve `config/harness.env`, `config/server.env`, `config/application.yml` e `config/mysql-setup.sql` com modo 0600, recusa sobrescrever arquivos existentes a menos que `--force` seja fornecido, e imprime apenas os caminhos:

```bash
bin/qwen-managed-agent-bootstrap
```

O token e o digest, e a URL e o token do Broker para o caminho de ferramentas, são escritos apenas em `harness.env`: `server.env` nomeia esse arquivo através de `QWEN_MANAGED_AGENT_HARNESS_CREDENTIALS_FILE`, e o plano de controle os lê a partir dele. Recusa iniciar quando o arquivo está definido junto com `QWEN_MANAGED_AGENT_HARNESS_TOKEN` ou `QWEN_MANAGED_AGENT_CAPABILITY_DIGEST`, ou quando o token do Broker do arquivo está definido junto com `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN`, então uma rotação altera um arquivo. Os `harness.env` e `server.env` gerados são shell-sourceable e também `EnvironmentFile`s válidos para systemd.

`server.env` nomeia `/srv/qwen-workspace` como o diretório do Workspace em `QWEN_MANAGED_AGENT_WORKSPACE_CWD`; crie-o ou aponte a variável para um diretório existente. O Session Store deriva seu ID de workspace desse diretório, então mantenha-o uma vez que existam Sessões.

`mysql-setup.sql` cria o banco de dados `qwen_managed_agent` e a conta `qwen` que `server.env` nomeia, para `localhost` e `127.0.0.1`, com a grant `performance_schema` que o Flyway precisa. Execute-o uma vez como administrador MySQL, por exemplo `mysql -u root < config/mysql-setup.sql`, depois exclua-o; `server.env` mantém a senha. Ele para na primeira instrução que falhar, então nunca altera um banco de dados ou conta existente. Um MySQL em um container vê o endereço do gateway em vez de `127.0.0.1`; crie a conta para esse host.

Para o layout systemd, execute-o como root com `--directory /etc/qwen-managed-agent --service-user qwen-managed-agent`. A conta então possui `harness.env` e `application.yml`, `server.env` é `0640 root:qwen-managed-agent`, um novo diretório é `0750 root:qwen-managed-agent`, e `mysql-setup.sql` permanece do root. O bootstrap recusa uma conta que não existe, ou um diretório que a conta não pode acessar. `server.env` também registra `QWEN_MANAGED_AGENT_SERVICE_USER`, então as verificações preflight testam o acesso a arquivos como essa conta mesmo quando executadas como root.

### Iniciar o Hosted Harness

Inicie o Harness com `config/harness.env`, que contém seu token, digest de capability, identidade da instância, URL de work poll e par do Broker, e com o modelo que ele chama. O Qwen Code lê um provider compatível com OpenAI de `OPENAI_API_KEY`, `OPENAI_BASE_URL` e `OPENAI_MODEL`; o [guia de autenticação](https://github.com/QwenLM/qwen-code/blob/main/docs/users/configuration/auth.md) cobre os outros.

```bash
set -a; . config/harness.env; set +a
export OPENAI_API_KEY='<model-api-key>'
export OPENAI_BASE_URL='https://<openai-compatible-endpoint>/v1'
export OPENAI_MODEL='<model-id>'
qwen serve --profile hosted-harness --no-web
```

No layout systemd, coloque as três variáveis de modelo em `harness.env` como linhas `KEY=value` simples.

No modo pull (`QWEN_MANAGED_HARNESS_WORK_URL` definido), o Hosted Harness não vincula nenhum listener HTTP e rejeita `--port`, `-p`, `--hostname`, `--tls-cert` e `--tls-key`. Escreve seu status de liveness e readiness em `$QWEN_RUNTIME_DIR/hosted-harness-health.json` (ou `QWEN_HOSTED_HARNESS_HEALTH_FILE`) e drena graciosamente as Sessões mantidas no `SIGTERM`.

Defina `QWEN_HOSTED_HARNESS_MESSAGE_BODY_CACHE_MIB` no processo do Hosted Harness para alterar o orçamento de memória para cache de corpos de mensagem verificados. O orçamento é compartilhado entre Sessões naquele processo e inclui a sobrecarga de contabilidade de cada entrada de cache. O Harness o lê na inicialização como um inteiro positivo em MiB. O padrão é `256`, inclusive quando o valor está vazio, inválido ou grande demais para ser representado exatamente em bytes.

Sem os arquivos do bootstrap, escolha um token e um digest de capability, forneça os mesmos valores ao Harness e ao plano de controle Java, e aponte o work poll do Harness para o plano de controle:

```bash
export QWEN_MANAGED_AGENT_HARNESS_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_CAPABILITY_DIGEST='sha256:<64-hex-digest>'

QWEN_SERVER_TOKEN="$QWEN_MANAGED_AGENT_HARNESS_TOKEN" \
QWEN_HOSTED_HARNESS_CAPABILITY_DIGEST="$QWEN_MANAGED_AGENT_CAPABILITY_DIGEST" \
QWEN_HOSTED_HARNESS_INSTANCE_ID='harness' \
QWEN_MANAGED_HARNESS_WORK_URL='http://127.0.0.1:8080' \
qwen serve --profile hosted-harness --no-web
```

### Verificação preflight

Em um segundo terminal, carregue `config/server.env`, ou sem os arquivos do bootstrap exporte as variáveis listadas abaixo para o plano de controle. Com o Harness em execução, execute o launcher incluído com `--check` antes da primeira inicialização e após instalar cada novo artefato. Ele lê a configuração da mesma forma que o servidor, então execute-o a partir da raiz da distribuição, o diretório de trabalho do servidor: o arquivo que `SPRING_CONFIG_ADDITIONAL_LOCATION` nomeia, `application.yml` e `config/application.yml` no diretório de trabalho, os arquivos que eles importam e suas variantes de perfil, e o ambiente. Onde o systemd executa o servidor, execute-o como `systemd/README.md` mostra, dentro do sandbox da unit, que oculta `/home`, `/root`, `/run/user` e `/tmp` e `/var/tmp` do host do servidor. A verificação não inicia nenhum listener e imprime uma linha por entrada, com uma linha `config` para cada arquivo lido, ou uma única linha explicando por que o servidor não iniciaria com eles:

```bash
set -a; . config/server.env; set +a
bin/qwen-managed-agent-server --check
```

Cobre o JDK, a conta de serviço, cada arquivo de configuração e suas permissões, ou por que o servidor não iniciaria com eles (um arquivo nomeado que não existe, um arquivo que a conta de serviço não pode ler, um erro YAML com sua linha e seu arquivo, a menos que um import dentro de outro arquivo o tenha nomeado), um arquivo ou diretório que a verificação não pode ler ou examinar onde a conta de serviço pode, que então diz para executá-la como essa conta ou como root, o key ring de credenciais, a validação de propriedades de inicialização, a combinação auth/bind, o Harness, os arquivos do Workspace e as configurações cruzadas do Shell (incluindo o mount, creation-root ou requisito de SSH-node), credenciais e diretórios do broker, o `cwd` do Workspace, portas livres, workers do Runtime que uma execução anterior deixou ativos, e conectividade MySQL, a grant `performance_schema` e a versão do Flyway contra `manifest.json`. Um arquivo de configuração que contém um segredo e que o grupo ou outros podem ler é um `WARN`. `WARN` e `SKIP` não falham; qualquer `FAIL` sai com 1.

A linha `harness` verifica o arquivo de credenciais do Harness, o token, o digest de capability, e que o Session Store está habilitado com uma chave de vinculação para Harnesses em modo pull; o plano de controle não disca para o Harness durante o preflight e verifica o contrato e as capabilities de cada Harness quando ele se conecta no work poll. A verificação `server-port` vincula o endereço do servidor configurado da mesma forma que o servidor; o Broker não adiciona listener ou porta. Uma porta que o servidor parado deixou em `TIME_WAIT` conta como livre, e a linha `workers` avisa sobre workers ainda em execução no diretório de estado do Runtime, então pare o serviço primeiro. Enquanto executa, adicione `--online`: a linha `server-port` então verifica esse listener, e a linha `workers` reporta apenas workers que um servidor parado deixou para trás, ou é ignorada para um Broker durável, que os adota. O comando não verifica o registro de armazenamento nativo do Workspace.

Antes da primeira inicialização, o banco de dados está vazio: a linha `database` reporta seu schema como ainda não migrado, e a linha `capacity` avisa que suas tabelas não existem. A primeira inicialização as cria, e ambas as linhas então passam.

A linha `database` avisa quando a versão do Flyway do banco de dados é mais antiga do que `manifest.json` nomeia: esse é um banco de dados atualizado antes da primeira inicialização da nova release, que o migra. Falha quando o banco de dados é mais recente. Na versão que `manifest.json` nomeia, valida o schema como o servidor faz na inicialização e falha quando o banco de dados não corresponde, como quando uma release experimental alterou sua baseline de schema no local.

### Iniciar o plano de controle Java

No mesmo terminal, inicie o plano de controle:

```bash
bin/qwen-managed-agent-server
```

Sem os arquivos do bootstrap, configure o mesmo Harness, o banco de dados e um diretório de Workspace existente:

```bash
export SPRING_DATASOURCE_URL='jdbc:mysql://127.0.0.1:3306/qwen_managed_agent'
export SPRING_DATASOURCE_USERNAME='qwen'
export SPRING_DATASOURCE_PASSWORD='<private-password>'
export QWEN_MANAGED_AGENT_HARNESS_ENABLED='true'
export QWEN_MANAGED_AGENT_HARNESS_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_CAPABILITY_DIGEST='sha256:<64-hex-digest>'
export QWEN_MANAGED_AGENT_SESSION_STORE_BINDING_KEY='<base64-encoded-32-byte-key>'
export QWEN_MANAGED_AGENT_WORKSPACE_CWD='/srv/qwen-workspace'

bin/qwen-managed-agent-server
```

Configurações que não podem ser expressas como variáveis de ambiente, como o key ring de credencial do Runtime, pertencem a `config/application.yml`. O bootstrap o escreve; caso contrário, comece a partir do template incluído e mantenha o arquivo privado:

```bash
cp config/application.example.yml config/application.yml
chmod 600 config/application.yml
```

Ambos os launchers carregam esse arquivo automaticamente quando ele existe. O launcher usa o JAR do servidor neste arquivo. O Spring Flyway aplica migrações progressivas do banco de dados antes de o serviço ficar pronto. Aguarde:

```bash
curl --fail http://127.0.0.1:8080/actuator/health
```

O Harness habilitado ativa o Managed Session Store. A URL base do Store usa como padrão o listener loopback em texto puro deste servidor. Seu ID de workspace usa como padrão aquele que o Runtime Broker deriva de `QWEN_MANAGED_AGENT_WORKSPACE_CWD`, então a identidade permanece a mesma quando o Tier 2 habilita o caminho de ferramentas. Uma implantação que já definiu `QWEN_MANAGED_AGENT_WORKSPACE_ID` deve mantê-lo: Sessões não vinculadas resolvem seu escopo do Store a partir desse ID. Defina `QWEN_MANAGED_AGENT_SESSION_STORE_BASE_URL` apenas quando o Harness alcança este servidor através de outro endereço, ou quando o listener serve TLS.

Esta configuração base suporta Sessões hosted apenas de texto sem um serviço de Runtime Broker ou rotas. O Tier 1 não requer `QWEN_MANAGED_RUNTIME_BROKER_URL` ou `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` no ambiente do Harness; deixar ambos não definidos é suportado enquanto `QWEN_MANAGED_AGENT_RUNTIME_BROKER_ENABLED` permanece falso. O bootstrap escreve o par apenas para que os mesmos arquivos possam depois habilitar o Tier 2; não habilita o Broker. Mantenha o listener no loopback a menos que um ingress assinado ou autenticado esteja configurado. Cada configuração, com sua variável e padrão, está listada na [referência de configuração](./managed-agent-configuration-reference.md), incluída como `docs/configuration.md`. A configuração completa de autenticação, API e capability está incluída como `docs/server-reference.md`.

### Executar a primeira Sessão

Com o listener loopback padrão, a API recebe o tenant do header `X-Qwen-Tenant-Id`. Uma Sessão não vinculada, uma criada sem um Workspace, pertence ao ator nomeado no header `X-Qwen-Actor-Id` que `QWEN_MANAGED_AGENT_TRUSTED_ACTOR_HEADER` seleciona, e sua criação falha com `401 actor_required` quando esse header está ausente; `server.env.example` deixa a configuração vazia, então defina-a em `server.env` no layout systemd. Crie uma Sessão cujo primeiro Turn faz uma pergunta ao modelo:

```bash
key="first-session-$(date +%s)"
curl --fail -X POST http://127.0.0.1:8080/v1/agents/sessions \
  -H 'X-Qwen-Tenant-Id: default' -H 'X-Qwen-Actor-Id: default' -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $key" \
  -d '{"agent_id":"qwen-code","input":[{"type":"input_text","text":"Say hello."}]}'
```

O header `Idempotency-Key` é obrigatório. Use uma nova chave para cada verificação e envie a mesma novamente apenas para repetir aquela requisição: a mesma chave retorna a mesma Sessão em vez de criar outra, então uma verificação posterior com uma chave antiga repete a Sessão antiga e seu resultado antigo. A Sessão é legível, listável e passível de replay apenas para esse ator; outro ator recebe `404 session_not_found` para a mesma chave. A resposta carrega o `id` da Sessão. Leia seus eventos, começando com `after=0`:

```bash
curl --fail -H 'X-Qwen-Tenant-Id: default' -H 'X-Qwen-Actor-Id: default' \
  'http://127.0.0.1:8080/v1/agents/sessions/<id>/events?after=<after>&limit=100'
```

Uma página contém no máximo `limit` eventos, em ordem de `sequence`. Defina `after` como o `sequence` do último evento recebido, mantenha-o quando uma página voltar vazia e faça poll novamente até que um evento tenha `"terminal": true`.

Um Turn bem-sucedido termina com `turn.completed`, e a resposta do modelo é o `text` dos eventos `item.output_text.delta` antes dele. Um `turn.failed` terminal, ou nenhum antes do prazo do Turn, aponta para o Harness ou o modelo: o log do Harness nomeia a causa. Repita este probe após cada atualização. No layout systemd com autenticação aberta, `verify --tenant <tenant> --actor <id> --turn` o executa. Com autenticação assinada, execute-o através do ingress.

### systemd

A distribuição inclui templates de unit e ambiente `systemd/` para a topologia single-host aceita. A unit do plano de controle usa `KillMode=process` para que os workers do Runtime sobrevivam a uma reinicialização do Broker; a unit do Harness usa `KillMode=mixed` para que seus processos de ferramentas terminem com ele. Siga `systemd/README.md` para instalá-los.

## Tier 2: ferramentas de processo local

O Tier 2 adiciona ferramentas hosted a uma implantação funcional do Tier 1. O Runtime Broker incorporado posiciona workers do Runtime, processos Node.js no mesmo host que executam as ferramentas no Workspace. A execução de ferramentas requer a configuração existente de Runtime e Workspace em modo fail closed. Além da configuração do Tier 1, no mínimo, configure:

```bash
export QWEN_MANAGED_AGENT_RUNTIME_BROKER_ENABLED='true'
# Omita quando harness.env carrega QWEN_MANAGED_RUNTIME_BROKER_TOKEN, como o bootstrap faz.
export QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN='<private-random-token>'
export QWEN_MANAGED_AGENT_RUNTIME_CREDENTIAL_KEY_ID='reference-v1'
export QWEN_MANAGED_AGENT_RUNTIME_CREDENTIAL_KEY='<base64-encoded-32-byte-key>'
export QWEN_MANAGED_AGENT_RUNTIME_STATE_DIRECTORY='/var/lib/qwen-managed-agent/runtime'
export QWEN_MANAGED_AGENT_NODE_EXECUTABLE='/usr/bin/node'
export QWEN_MANAGED_AGENT_RUNTIME_WORKER_ENTRY='/opt/qwen-code/dist/cli.js'
export QWEN_MANAGED_AGENT_RUNTIME_VERIFIED_WORKSPACE_RECOVERY_ENABLED='true'
```

O Hosted Harness alcança o mesmo Broker através de seu próprio ambiente, não sua linha de comando e nem as variáveis do plano de controle acima: defina `QWEN_MANAGED_RUNTIME_BROKER_URL='http://127.0.0.1:8080'` e `QWEN_MANAGED_RUNTIME_BROKER_TOKEN` como o token do Broker em `harness.env`, ou em qualquer ambiente que inicie o Harness. Esta URL é a origem do listener Spring do Managed Agent. Esse listener serve tanto o Session Store quanto as rotas `/internal/runtime-broker/v1/**` do Broker, e o próprio aplicativo Harness anexa o caminho do protocolo; não há listener ou porta independente do Broker. Com um conector interno separado, use sua origem tanto para a URL do Broker quanto para `QWEN_MANAGED_AGENT_SESSION_STORE_BASE_URL`. Um conector principal standalone vinculado além do loopback requer um conector interno separado quando o Broker está habilitado. Chamadas remotas do Harness usam o ingress interno protegido por TLS da implantação, com ambas as configurações de URL nomeando essa origem de ingress quando serve ambas as superfícies. `qwen serve` remove ambas do seu ambiente após a leitura, então nenhum processo que o Harness inicia herda o token, e o plano de controle mantém as variáveis `QWEN_MANAGED_RUNTIME_BROKER_` fora dos workers do Runtime. Com os arquivos do bootstrap, `harness.env` já contém ambos, e o plano de controle recebe seu token do Broker desse arquivo, então deixe `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` não definido; definir ambos recusa a inicialização. Defina as duas linhas do Harness juntas ou nenhuma, cada uma como uma linha `KEY=value` simples: a inicialização recusa um arquivo com apenas uma delas ou com qualquer uma vazia, o que o Harness também recusa, e uma linha como `export KEY=value`, que o systemd ignora. A linha `broker-url` do preflight lê a URL do arquivo com o mesmo gate de forma canônica que o resolvedor do Harness, então a grafia deve ser canônica: `http://127.1:8080`, IPv4 octal ou hex, um host com ponto final, ou um caminho não-raiz são recusados em vez de convertidos para `http://127.0.0.1:8080`. Passa quando essa URL nomeia o listener Spring compartilhado com o scheme que esse listener serve. Falha quando o Harness recusaria a URL, que deve ser uma origem `http` ou `https` e pode usar `http` simples apenas na interface loopback. Avisa quando a URL usa outro endereço, porta ou scheme, que apenas um proxy poderia encaminhar. As configurações antigas `qwen.managed-agent.runtime-broker.host`, `qwen.managed-agent.runtime-broker.port` e `qwen.managed-agent.runtime-broker.allow-non-loopback` não existem mais. Também avisa quando o arquivo não tem URL do Broker, que é o que um Harness que recebeu o par através de seu próprio ambiente ou linha de comando parece para o preflight; lá o aviso é esperado, e mover o par para o arquivo significa excluir `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` de `server.env`.

Antes de admitir trabalho de arquivo, Shell ou Git filho, conclua o registro de armazenamento nativo e a verificação de identidade de montagem descritos em "Verified physical Workspace recovery" em `docs/server-reference.md`. Uma montagem não registrada ou ambígua deve permanecer indisponível. A execução pública de Shell permanece desabilitada por padrão. O ciclo de vida v2 do Shell é anunciado por padrão; uma lista explícita de ciclo de vida substitui o padrão, e uma lista vazia o desabilita. O ciclo de vida MCP ainda requer inclusão explícita. A publicidade de capability não estabelece qualificação da implantação.

## Tier 3: Kubernetes

O [Helm chart](https://github.com/QwenLM/qwen-code/tree/main/deploy/kubernetes) instala a API assinada do Managed Agent e um pool privado de dois membros do Hosted Harness em um Pod da aplicação, com MySQL 8.4 em um volume persistente, a partir de imagens que você compila em uma revisão de código-fonte avaliada. Sua execução padrão executa Sessões de texto; configurações opcionais adicionam arquivos de Workspace de nó único confiável e um Shell em primeiro plano, e um gateway Managed WebShell. É instalado a partir do código-fonte em vez deste arquivo, segue seu próprio guia e não estende o escopo de aceitação desta distribuição. Os Workspaces residentes K2 CSI eram uma implantação separada, agora removida do `managed-agent-server` e arquivada em [`packages/sdk-java/managed-kubernetes-archive/deploy/k2-resident`](https://github.com/QwenLM/qwen-code/tree/main/packages/sdk-java/managed-kubernetes-archive/deploy/k2-resident).

## Operar a implantação

### Comandos de manutenção

`bin/qwen-managed-agent-admin <command> [arguments]` executa os entry points de manutenção offline — `storage-registration`, `workspace-recovery`, `workspace-migration`, `maintenance-recovery`, `operator-recovery`, `resolved-configuration` e `workspace-identity-reattest` — a partir do jar do servidor através do `PropertiesLauncher` do Spring Boot. Execute sem argumentos para listar os comandos e execute um comando sem argumentos para ver seu uso. Assim como o launcher do servidor, ele usa `config/application.yml` quando esse arquivo existe e `SPRING_CONFIG_ADDITIONAL_LOCATION` não está definido. A maioria dos comandos que abrem o banco de dados usa suas próprias credenciais em vez de `SPRING_DATASOURCE_*` do `server.env`: os comandos do Workspace leem `W1_JDBC_URL`, `W1_JDBC_USER` e `W1_JDBC_PASSWORD`. Uma é exceção: `operator-recovery` inicia a configuração Spring do servidor e usa seu datasource, então lê `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` e `SPRING_DATASOURCE_PASSWORD`, junto com as outras configurações do plano de controle, a partir do ambiente e de `config/application.yml`; execute-o com `server.env` carregado. `resolved-configuration` não abre banco de dados; ele imprime o diretório de estado do Runtime, o modo de autenticação e o header de ator confiável que a configuração do servidor resolve no ambiente em que é executado, e as URLs do plano de controle e de seu endpoint de saúde; o comando de upgrade o executa da mesma forma para encontrar o estado do Runtime e essas URLs. Cada comando é um procedimento offline com seus próprios pré-requisitos, documentados com ele; atenda-os antes de executá-lo. `workspace-identity-reattest` atualiza um registro de armazenamento legado macOS inalterado após uma reinicialização de host inteiro ter alterado seu dispositivo numérico: ele precisa das identidades de boot original e atual, faz fence de cada alias e aposenta as vinculações originais do Runtime através da prova de parada do Broker, então siga o procedimento de recuperação de reboot do macOS no README do pacote antes de executá-lo. `bin/qwen-managed-agent-admin operator-recovery` é o entry point para o procedimento de recuperação do Hosted Shell.

### Upgrade

No layout systemd, o `bin/qwen-managed-agent-upgrade` da nova distribuição executa o upgrade em fases. Execute cada uma como root a partir do arquivo extraído e verificado:

```bash
cd qwen-managed-agent-reference-<new-version>
# Passa as opções que o backup recebe, como --skip-database.
bin/qwen-managed-agent-upgrade check
# Interrompe novo ingress e deixa o trabalho admitido liquidar.
bin/qwen-managed-agent-upgrade stop
bin/qwen-managed-agent-upgrade backup --to /var/backups/qwen-managed-agent/<date>
bin/qwen-managed-agent-upgrade install --backup /var/backups/qwen-managed-agent/<date>
# Os passos manuais que o check imprimiu, como instalar o Qwen Code para o Harness.
bin/qwen-managed-agent-upgrade start
# Em autenticação aberta, nomeie o ator: --turn recusa sem --actor.
bin/qwen-managed-agent-upgrade verify --tenant <tenant> --actor <id> --turn
# Reabre o ingress.
```

Cada fase lê as units novamente, seus arquivos de ambiente e a release instalada, e recusa a menos que a fase anterior as tenha deixado como espera, então um upgrade interrompido retoma na fase que falhou. `--server-unit` e `--harness-unit` nomeiam units diferentes de `qwen-managed-agent-server` e `qwen-hosted-harness`; o comando encontra a release instalada, os arquivos de ambiente e a conta de serviço através deles.

- `check` não altera nada. Verifica a nova distribuição contra seu `SHA256SUMS`, compara ambas as releases (versão, os scripts Flyway nos jars do servidor, Java, Node.js e Qwen Code) e lê as configurações do Harness Broker, os templates de unit, os arquivos de operador no `config/` instalado e o layout da release. Suas linhas `backup-tools` e `runtime-state` indicam se `backup` será executado com as opções fornecidas, então passe a `check` as opções de backup também; o plano que ele imprime as repete. Um caractere de controle em um valor repetido é impresso dentro de `...'`, que bash, ksh e zsh leem de volta, mas o `/bin/sh` POSIX não; use um desses shells para um plano que contenha essa grafia. Ele imprime uma linha por entrada e um plano com os passos manuais onde eles se encaixam, e sai com 1 em qualquer FAIL. A linha `database` falha quando a nova release alterou ou removeu um script que o banco de dados instalado executou: até a primeira release formal, uma release pode reescrever sua baseline de schema no local, e tal release não pode iniciar no banco de dados existente. Também falha quando a release adiciona um script versionado que não se ordena após o mais recente que o banco de dados instalado executou, que o Flyway se recusa a aplicar.
- `stop` repete as verificações acima de `backup-tools` e não para nada a menos que elas passem. As linhas `backup-tools` e `runtime-state` controlam apenas `backup`, então resolva-as com `check` antes de `stop`. Ele para o plano de controle, para os workers do Runtime que `KillMode=process` deixa em seu cgroup e espera por eles (`--timeout`, 60 segundos por padrão), então para o Harness. Ele conta os workers nos nomes de cgroup do systemd, na hierarquia unificada ou no cgroup v1 no próprio systemd, e recusa quando não pode ler esse cgroup. Uma vez que a nova release é instalada, `stop` pula as verificações, então também para um plano de controle que `start` deixou executando. A JVM sai com 143 no `SIGTERM`, então uma unit de plano de controle instalada sem o `SuccessExitStatus=143` do template aparece como `failed` após a parada; `stop` avisa isso, e uma vez que a alteração do template é transferida, `systemctl reset-failed` limpa o estado.
- `backup --to <novo diretório vazio>` precisa de ambas as units paradas e nenhum worker restante, e recusa uma vez que a nova release é instalada, porque seu `from.release` nomearia então a nova release. Um diretório que já existe deve estar vazio e pertencer ao root. Ele escreve `database.sql` com `mysqldump`, passando as credenciais `SPRING_DATASOURCE_*` da unit através de um arquivo de opções em um diretório temporário fora do backup em vez de na linha de comando; `mysqldump` não lê outro arquivo de opções, então o `~/.my.cnf` do root não pode substituí-las. Ele escreve `runtime-state.tar` do diretório de estado do Runtime, `configuration.tar` dos arquivos de unit, seus arquivos de ambiente, o arquivo de credenciais do Harness e os arquivos de `SPRING_CONFIG_ADDITIONAL_LOCATION`, e `release-config.tar` do `config/` instalado e quaisquer desses arquivos que vivem na release, registrados por seu caminho na release. Um arquivo que é um link simbólico entra como o link e como o arquivo que ele nomeia. Cada arquivo é `0600` em um diretório `0700`, e `backup.json`, escrito por último, registra seus checksums, o banco de dados do qual o dump é feito, e onde `install` deixa a release anterior. `--mysqldump <path>` nomeia outro cliente, e `--skip-database` pula o dump quando o banco de dados é copiado de outra forma. Um backup que falha, ou que `SIGINT`, `SIGTERM` ou `SIGHUP` encerram, remove o que escreveu e o arquivo de opções. Um `SIGKILL` não remove nada; remova o diretório `${TMPDIR:-/tmp}/qwen-managed-agent-upgrade-*` que ele deixa, que contém as credenciais.
  - `check` e `backup` obtêm o diretório de estado do Runtime da própria configuração do servidor. Eles executam o jar do servidor da nova release como a unit do plano de controle executa o servidor: com sua conta, diretório de trabalho e ambiente, e o `config/application.yml` padrão do launcher quando `SPRING_CONFIG_ADDITIONAL_LOCATION` não está definido ou está vazio. O jar prepara o ambiente do Spring como o servidor faz, então cada arquivo de configuração, import e perfil contam, assim como `SPRING_APPLICATION_JSON`, propriedades de sistema de `JAVA_TOOL_OPTIONS` e nomes relaxados, e um diretório relativo é resolvido no diretório de trabalho da unit. Ele não inicia nada e não abre nenhuma conexão. Quando não pode resolver a configuração, ou a unit passa argumentos ao launcher, que o `systemctl` não imprime exatamente, `backup` recusa até que `--runtime-state <directory>` nomeie o diretório que o servidor usa, ou `--runtime-state none` diga que ele não mantém nenhum. Sem um diretório configurado, como em uma implantação sem o caminho de ferramentas, `backup` não arquiva nenhum estado do Runtime e avisa isso.
- `install --backup <diretório>` recusa um backup de outra release, um arquivo de backup que mudou, um backup que o plano de controle iniciou desde então, e um backup de outro banco de dados diferente do que `SPRING_DATASOURCE_URL` da unit nomeia. Ele copia a release para `<distribution>-releases/<version>`, como `/opt/qwen-managed-agent-releases/<version>` (`--releases` nomeia outro diretório; passe o mesmo para cada fase), copia arquivos de operador do `config/` instalado com seu proprietário e modo, e aponta o caminho da distribuição para a nova release com uma renomeação. Os próprios arquivos da cópia, aqueles que `SHA256SUMS` lista, são tornados legíveis por todas as contas, então a conta de serviço pode executar uma release extraída com um umask restritivo. A primeira execução move o diretório instalado para `<releases>/<old version>` e coloca um link em seu lugar, então as units mantêm seus caminhos. A release anterior permanece onde está. Um `<releases>/<version>` existente, como o arquivo extraído lá, é usado apenas quando seu `SHA256SUMS` é o da nova distribuição e seus arquivos correspondem a ele, e seus arquivos listados são tornados legíveis da mesma forma; uma cópia que falha é removida. Uma falha entre as duas renomeações da primeira execução deixa `<distribution>.upgrade-<suffix>` ao lado do caminho de distribuição ausente; cada fase então nomeia o `mv -T` que finaliza a instalação. Uma instalação morta em outra etapa pode deixar uma cópia parcial `.<version>.partial-<suffix>` no diretório de releases, um link `<distribution>.upgrade-<suffix>` ao lado do caminho de distribuição, ou uma cópia `.tmp-<suffix>` de um arquivo de operador no `config/` da nova release; a linha `layout` os lista, e o próximo `install` os remove. O sufixo são os oito dígitos hexadecimais que `install` gera, então um `<distribution>.upgrade-backup` próprio do operador é deixado intacto. Executado novamente uma vez que a release está instalada, como após uma sessão interrompida, `install` avisa isso e aponta para `start`.
- `start` recusa antes de `install`, e enquanto as configurações do Harness Broker ainda precisam do passo 5 abaixo. Ele inicia o Harness, ou reinicia um que um `start` anterior deixou executando para que leia o que foi corrigido desde então, executa `bin/qwen-managed-agent-server --check` como a conta de serviço com o ambiente da unit, inicia o plano de controle apenas quando isso passa, e espera por um actuator saudável (`--timeout`, 300 segundos por padrão; uma sondagem espera no máximo 5 segundos). O Flyway migra o schema durante esta inicialização. Um plano de controle que sai antes de estar saudável é parado e reportado, mesmo um que o `Restart=on-failure` do systemd traria quando o executasse novamente: uma saída durante a inicialização que migra o schema vale a pena ser lida no journal antes de `start` executar novamente. Um que ainda não está saudável no timeout continua executando; leia seu journal, então execute `verify`, ou `stop` e `start` novamente.
  - `start` e `verify` encontram o plano de controle e seu endpoint de saúde da mesma forma, então uma porta ou endereço definida onde `server.env` não mostra conta: em um arquivo de configuração, na linha de comando ou em `SPRING_APPLICATION_JSON`. O plano de controle está onde `server.port`, `server.address` e `server.ssl` o vinculam, com um endereço wildcard alcançável na interface loopback, e o endpoint de saúde segue as configurações de gerenciamento do Spring Boot: um `management.server.port` próprio o move para essa porta, em `management.server.address` e sob `management.server.base-path`. `--server-url <url>` nomeia o plano de controle em vez disso, por exemplo atrás de um proxy, e o endpoint de saúde é então `<url>/actuator/health`. Uma fase verifica apenas as URLs que ela discar: ambas sondam o endpoint de saúde, e `verify --tenant` também lê a API quando o modo de autenticação é `open` e, com `--actor`, o servidor nomeia um header de ator confiável. Uma porta de 0 ou abaixo não dá URL para esperar, então a fase recusa até que `--server-url` nomeie uma; também recusa uma URL que `fetch` recusa discar: um endereço IPv6 link-local com sua zona, uma porta que o padrão Fetch bloqueia (6000, por exemplo), ou um `--server-url` sem `http://` ou `https://`, com um nome de usuário ou senha, que a recusa imprime como `***` até o último ` @`, com uma query ou um fragment, onde os caminhos anexados a ele cairiam, ou com qualquer outro ` @`, que pode ser o resto de uma senha que começa com dígitos (escreva um ` @` em um caminho como `%40`), e `check` julga `--server-url` da mesma forma. Quando o endpoint de saúde não reporta UP, `start` e `verify` dizem o que ele respondeu por último; para um certificado que este host não confia, aponte `NODE_EXTRA_CA_CERTS` para seu CA ao executar o comando. Quando a configuração não resolve, ou a unit passa argumentos ao launcher, eles usam as URLs que `server.env` nomeia e imprimem uma linha dizendo isso.
- `verify` executa `--check --online` e lê o actuator, esperando até `--timeout` (300 segundos por padrão). No modo aberto, `--tenant <id>` lê a Session mais recente visível e seus Items. Com `--turn`, o comando requer `--actor <id>` e o `QWEN_MANAGED_AGENT_TRUSTED_ACTOR_HEADER` configurado no servidor. Ele cria uma Session, chama o modelo e espera por um evento Turn terminal, tentando novamente em `5xx` ou conexão caída. Sem um ator, apenas Sessions compartilhadas não vinculadas existentes são visíveis. No modo assinado, o comando reporta `SKIP` para as verificações de API e ainda verifica preflight e saúde. Execute a sondagem Turn assinada através do ingress.

O comando inicia e para units apenas. Ele nunca para ingress, instala Qwen Code, edita arquivos de ambiente ou unit, ou exclui uma release. Quando `check` avisa que um template de unit mudou, transfira a alteração para a unit instalada e execute `systemctl daemon-reload` antes de `start`.

#### Procedimento manual

Outros layouts seguem estes passos. No layout systemd, o comando executa `stop`, `backup`, `install`, `start` e `verify`, e `check` imprime os passos que deixa para o operador onde eles se encaixam: parar e reabrir ingress, instalar Qwen Code e editar `harness.env` no passo 5, e transferir templates de unit alterados.

1. Baixe e verifique o novo arquivo e leia ambos os manifestos. Confirme os novos requisitos de Qwen Code/Harness, Java, protocolo e banco de dados antes de mexer na implantação em execução.
2. Pare o novo ingress. Espere o trabalho admitido liquidar de acordo com o procedimento de drenagem existente da implantação.
3. Faça backup do MySQL, do diretório de estado do Runtime, do key ring completo de credenciais do Runtime, do `server.env` e `harness.env` pertencentes ao operador, e da distribuição antiga exata. Não rotacione a chave de credencial durante o upgrade de distribuição. Com `server.env` carregado, `bin/qwen-managed-agent-admin resolved-configuration` imprime o diretório de estado do Runtime que a configuração resolve.
4. Pare o serviço Java e o Hosted Harness. Preserve o Workspace e o estado durável do Runtime. A unit de plano de controle fornecida usa `KillMode=process`, então `systemctl stop` deixa workers do Runtime executando; colete-os com `systemctl kill --kill-whom=all -s TERM qwen-managed-agent-server` antes de iniciar a nova versão.
5. Instale o Qwen Code/Harness compatível com o manifesto e inicie-o com o token existente e o digest de capability. Em um host de caminho de ferramentas, primeiro substitua qualquer linha `QWEN_HOSTED_HARNESS_BROKER_ARGS` em `harness.env` por `QWEN_MANAGED_RUNTIME_BROKER_URL` e `QWEN_MANAGED_RUNTIME_BROKER_TOKEN`: nada lê essa linha mais, então sem elas o Harness inicia sem Broker. Quando `server.env` habilita o Harness e nomeia `harness.env` como seu arquivo de credenciais, como os arquivos do bootstrap fazem, também exclua `QWEN_MANAGED_AGENT_RUNTIME_BROKER_TOKEN` de `server.env`; o plano de controle então pega o token de `harness.env`, e manter ambas as cópias recusa a inicialização. A distribuição anterior não lê nenhuma nova linha e recusa iniciar seu Broker sem o token excluído, então um rollback para ela restaura ambos os arquivos do backup do passo 3. O `--check` da nova distribuição agora lista qualquer worker sobrevivente em sua linha `workers`; execute-o aqui, offline, com o serviço ainda parado e o Harness ativo, porque online um Broker durável faz essa linha pular. Para um upgrade de uma release com listener dedicado de Broker, também substitua `QWEN_MANAGED_RUNTIME_BROKER_URL` (padrão antigo `http://127.0.0.1:4182`) pela origem compartilhada do Managed Agent (padrão standalone `http://127.0.0.1:8080`, ou a origem interna/ingress real compartilhada com o Session Store), mantendo o mesmo token do Broker. Remova `QWEN_MANAGED_AGENT_RUNTIME_BROKER_HOST`, `QWEN_MANAGED_AGENT_RUNTIME_BROKER_PORT` e `QWEN_MANAGED_AGENT_RUNTIME_BROKER_ALLOW_NON_LOOPBACK`, junto com as chaves YAML correspondentes `runtime-broker.host`, `runtime-broker.port` e `runtime-broker.allow-non-loopback`. Se o `server.address` principal é não-loopback, configure o conector interno separado antes de iniciar e aponte tanto a URL do Broker do Harness quanto a URL base do Session Store para o ingress interno protegido por TLS. Um rollback para um binário com listener dedicado deve restaurar sua URL antiga e configurações de listener antigas juntas do backup do passo 3; não combine a nova URL de listener compartilhado com esse binário antigo.
6. Inicie o novo `bin/qwen-managed-agent-server` com o mesmo banco de dados e configurações duráveis. O Flyway migra o schema para frente.
7. Exija uma resposta saudável do actuator, leia uma Session existente e histórico, então complete um novo Turn sem ferramentas antes de reabrir o ingress. Requalifique qualquer capability de ferramenta opcional antes de habilitá-la.

Downgrade de banco de dados não é suportado. Se a inicialização ou validação falhar antes do tráfego retomar, corrija a configuração e tente novamente o mesmo artefato. Para retornar a uma versão cujo manifesto tem um intervalo de schema mais antigo, restaure o backup do banco de dados pré-upgrade e do estado do Runtime juntos antes de aceitar qualquer nova escrita; nunca execute um servidor mais antigo contra um banco de dados migrado por suposição. Qualquer retorno à distribuição anterior também restaura `server.env` e `harness.env` do mesmo backup, porque o passo 5 os reescreve para a nova versão.

Com o backup do comando, retorne à release anterior com ambas as units paradas. Os nomes entre colchetes angulares são campos de `<backup>/backup.json`. Execute as linhas `mysql` como o administrador que aplicou `config/mysql-setup.sql`: no host do banco de dados como mostrado, ou para um banco de dados remoto com `-h <datasource.host> -P <datasource.port>` e as credenciais dessa conta. Pule a linha de um arquivo que sua lista `files` não nomeia, e ambas as linhas `mysql` quando seu `database` é `skipped`; então restaure o banco de dados como ele foi copiado.

```bash
mysql -u root -e 'DROP DATABASE <datasource.database>'
mysql -u root < <backup>/database.sql   # recria o banco de dados
tar -C <runtimeState> --numeric-owner -xpf <backup>/runtime-state.tar
tar -C / --numeric-owner -xpf <backup>/configuration.tar
tar -C <from.release> --numeric-owner -xpf <backup>/release-config.tar
ln -sfn <from.release> <distribution>
systemctl daemon-reload
systemctl start <harness.unit> <server.unit>
```

Esvazie o diretório de estado do Runtime antes de extrair nele. `release-config.tar` vai para a release anterior em si em vez de através de `<distribution>`, que ainda aponta para a nova release até a linha `ln`. Quando o novo plano de controle recusou iniciar porque o banco de dados não correspondia ao seu schema, ele não migrou nada, e apenas o link e os arquivos voltam.

### Rotacionar a chave de credencial do Runtime

Rotacione a chave de credencial separadamente de um upgrade de distribuição. Faça backup do banco de dados e das chaves atuais, então configure o novo par ativo e retenha o par antigo sob `previous-credential-keys`:

```yaml
qwen:
  managed-agent:
    runtime-broker:
      credential-key-id: reference-v2
      credential-key: <base64-encoded-32-byte-v2-key>
      previous-credential-keys:
        '[reference-v1]': <base64-encoded-32-byte-v1-key>
```

Envolva cada chave de mapa em `[ ... ]`. O binder relaxado do Spring normaliza chaves simples — um ID como `legacy/v1`, `legacy:v1` ou `legacy v1` vincula como `legacyv1` esteja ele entre aspas no YAML ou não — então o ring nunca corresponde ao ID de chave persistido e linhas escritas sob esse ID permanecem ilegíveis mesmo que a chave esteja configurada. A forma com colchetes preserva o ID exato.

Reinicie o plano de controle Java único, verifique que as vinculações existentes carregam, e verifique que novas linhas de vinculação registram `reference-v2`. Novos segredos usam apenas a chave ativa; linhas antigas permanecem criptografadas sob seu ID de chave registrado. O servidor não recriptografa linhas antigas na leitura, e remover uma chave ainda referenciada torna essas linhas ilegíveis.

Aposente `reference-v1` apenas quando nenhuma linha persistida o referenciar. Vinculações do Runtime,
configurações completas do modelo de Session e configurações de extensão retêm IDs de chave.
Compare-os como bytes para que diferenças de caixa ou acento não possam esconder uma chave ainda necessária:

```sql
SELECT DISTINCT credential_key_id AS key_id
FROM ma_runtime_binding WHERE credential_key_id IS NOT NULL
UNION
SELECT DISTINCT runtime_credential_key_id AS key_id
FROM ma_runtime_binding WHERE runtime_credential_key_id IS NOT NULL
UNION
SELECT DISTINCT CAST(model_config_key_id AS BINARY) AS key_id
FROM ma_session WHERE model_config_key_id IS NOT NULL
UNION
SELECT DISTINCT CAST(encryption_key_id AS BINARY) AS key_id
FROM ma_extension_settings WHERE encryption_key_id IS NOT NULL;
```

O resultado lista os IDs de chave que linhas persistidas ainda requerem. Mantenha cada chave retornada configurada; `reference-v1` pode ser aposentado apenas quando está ausente do resultado.

Configurações de modelo de Session são escritas uma vez; fechar ou excluir uma Session retém suas linhas. Configurações de extensão retêm revisões anteriores. Rotacionar a chave ativa não recriptografa nem remove esses registros, então seus IDs de chave antigos permanecem no resultado enquanto os registros permanecem. Este procedimento não fornece etapa de recriptografia ou purge físico; mantenha as chaves necessárias configuradas e não exclua linhas apenas para limpar a verificação.

O key ring é um mapa e não pode ser fornecido através de uma variável de ambiente `QWEN_MANAGED_AGENT_*`: o binding relaxado resolve silenciosamente uma forma de variável de ambiente para um ring vazio ou com chave incorreta, sem erro de inicialização. Configure `previous-credential-keys` em `config/application.yml`. A distribuição fornece `config/application.example.yml`, e ambos os launchers exportam `SPRING_CONFIG_ADDITIONAL_LOCATION=file:<distribution-root>/config/application.yml` quando esse arquivo existe, então a localização não depende mais do diretório de trabalho do processo e nenhuma opção é adicionada aos argumentos posicionais do comando. Quando a variável já está definida, os launchers a deixam em vigor. Uma implantação que depende apenas de variáveis de ambiente inicia com um ring vazio, então rotacionar `credential-key-id` sem configuração da chave anterior torna linhas escritas sob ela ilegíveis. Um argumento de linha de comando `--spring.config.additional-location` explícito supera esse padrão de variável de ambiente; quando ambos estão presentes, o valor da linha de comando vence e o `config/application.yml` empacotado não é carregado.

O entry point operator-recovery lê o mesmo par ativo e o mapa `previous-credential-keys` que o servidor. Seu launcher carrega `config/application.yml` da mesma forma; quando o arquivo vive em outro lugar, defina `SPRING_CONFIG_ADDITIONAL_LOCATION=file:<absolute-path>/application.yml`. Mantenha a nova chave ativa enquanto retém cada chave ainda referenciada por uma linha persistida. O maintenance main de migração ainda lê um único par de chave de credencial; execute esse entry point com a chave que criptografou sua vinculação alvo como o par ativo.

Após configuração bem-sucedida do key ring, o servidor e o entry point de recuperação registram o ID ativo resolvido e os IDs configurados uma vez por instância de protetor. Esses IDs são identificadores não secretos já armazenados ao lado do texto cifrado; os diagnósticos fazem escape JSON de controles e caracteres não-ASCII, preservam espaços e caixa, e nunca incluem material de chave, texto cifrado ou tokens. Compare os IDs configurados com os IDs exatos retornados pela consulta de aposentadoria antes de usar a implantação rotacionada. Um erro de chave indisponível nomeia os IDs requisitado, ativo e configurados, então um mapeamento normalizado silenciosamente ou digitado incorretamente pode ser localizado sem expor segredos. Este diagnóstico não prova que cada linha armazenada pode ser descriptografada.

### Recuperação de operador

`bin/qwen-managed-agent-admin operator-recovery` executa o entry point de recuperação a partir do jar executável do servidor. Ele está desabilitado a menos que o ambiente específico de recuperação esteja definido e não inicia o serviço HTTP nem worker. Siga `docs/hosted-workspace-recovery.md`; nunca inferir parada física ou excluir linhas duráveis para limpar um gate de segurança.

## Limite de escopo

Testes de integração MySQL com duas instâncias do plano de controle Java compartilhando o mesmo Session Store e Hosted Harness cobrem reutilização de uma vinculação existente para o primeiro Turn, cancelamento do Turn original, e entrega de decisões de aprovação do Shell de uma réplica sem vinculação local. Veja [recuperação de vinculação entre instâncias](https://github.com/QwenLM/qwen-code/pull/18433).

Uma implantação multi-réplica precisa de aceitação de release para seu roteamento na topologia pretendida. Quando as ferramentas de Workspace estão habilitadas, a aceitação também cobre o Runtime Broker e a propriedade do Workspace. Takeover entre hosts, CSI público, aposentadoria do Kubernetes, Shell público, anúncio v2 e suporte de produção estável requerem evidência de release separada.