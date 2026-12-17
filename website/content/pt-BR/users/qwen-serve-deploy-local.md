# Modelos de inicialização local para `qwen serve`

Modelos de referência para executar `qwen serve` como um processo em segundo plano de longa duração em uma estação de trabalho de desenvolvedor. Para uso local comum em segundo plano, comece com os comandos de ciclo de vida integrados `qwen daemon start` no [guia de gerenciamento do daemon](./qwen-serve-manage.md#inspect-and-control-a-local-daemon). Use estes modelos quando precisar de supervisão por gerenciador de serviço, inicialização após reinicialização ou uma configuração de log personalizada. Revise as [notas de implantação e segurança](./qwen-serve.md#before-you-expose-it) antes de expor o listener além do loopback.

> **Público‑alvo**: desenvolvedores que querem o daemon ativo após reinicializações, com logs indo para algum local durável e uma história limpa de `restart-on-failure`. Se você precisa do daemon apenas durante uma única sessão de shell, o `qwen serve` simples (em primeiro plano, Ctrl‑C para parar) funciona; se você precisa apenas de um processo local desacoplado, `qwen daemon start` é mais simples.

Para acesso por telefone, primeiro teste [Controle local e HTTPS](./qwen-serve-mobile.md) em primeiro plano. Os modelos abaixo não habilitam o Controle Local.

## Gerar um bearer token (uma vez)

```bash
openssl rand -hex 32 > ~/.qwen-serve-token  # exemplo de caminho gerenciado pelo usuário
chmod 600 ~/.qwen-serve-token
export QWEN_SERVER_TOKEN="$(cat ~/.qwen-serve-token)"
```

O caminho e o nome do arquivo acima são exemplos para estes modelos de gerenciador de serviço, não um local embutido que o Qwen Code descobre automaticamente. Daemons iniciados via `qwen daemon start` podem, em vez disso, optar pelo sidecar integrado `--save-token` e pelo comando `qwen daemon token`; veja [Inspecionar e controlar um daemon local](./qwen-serve.md#inspect-and-control-a-local-daemon). Os modelos de systemd e launchd abaixo ainda passam o token explicitamente porque invocam `qwen serve` diretamente. Veja [Autenticação](./qwen-serve-security.md#authentication) para as regras de seleção de token.

> **Mantenha este `export` no escopo apenas da sessão atual do shell.** Não o adicione ao `~/.bashrc` / `~/.zshrc` — uma exportação em nível de perfil expõe o bearer token a todo processo iniciado a partir desse shell (subprocessos da IDE, depuradores de navegador, scripts `npm` de projetos não relacionados). Para configurações de longa duração, use os mecanismos `EnvironmentFile=` do systemd / `EnvironmentVariables` do launchd descritos abaixo — ambos limitam o token apenas ao processo do daemon.

O daemon lê o bearer token de `--token <valor>` na CLI ou da variável de ambiente `QWEN_SERVER_TOKEN` (espaços em branco são removidos de ambos). O construtor `DaemonClient` do SDK TypeScript usa `QWEN_SERVER_TOKEN` como fallback quando nenhuma opção `token` é passada (fallback do PR 27 — clientes com a variável de ambiente definida nunca precisam passar o valor por meio do script).

Uma única exportação no nível do shell cobre tanto a inicialização do servidor quanto a construção do cliente do SDK (apenas mantenha‑a no escopo da sessão, conforme a observação acima).

## Ciclo de vida do workspace e limites de processo

Um daemon pode hospedar vários runtimes de workspace isolados sob o mesmo listener.
Repita `--workspace` com diretórios absolutos para criar runtimes de inicialização
explícitos; o primeiro é o primário. Runtimes primários e outros runtimes de
inicialização explícitos/estáticos não podem ser removidos sem reiniciar o processo.

Workspaces adicionais também podem ser registrados enquanto o daemon está em
execução através de `POST /workspaces`. Passe `persist: true` para reter um
secundário dinâmico no store de registro do nível do usuário para que seja
restaurado na próxima inicialização. Registros não confiáveis permanecem visíveis
para diagnósticos, leituras limitadas de arquivos e leituras persistidas declaradas,
mas não podem iniciar ACP. Secundários dinâmicos e restaurados de persistência são
removíveis: uma remoção normal recusa enquanto o runtime está ocupado, enquanto uma
remoção forçada solicita o término de recursos ativos e confirma a remoção lógica
antes que o mesmo cwd possa ser readicionado. A limpeza é limitada e de melhor
esforço após o ponto de confirmação de persistência; falhas são registradas em log
em vez de restaurar o runtime removido.

O isolamento de runtime cobre cwd, overlay de ambiente, limite de sistema de
arquivos/confiança, serviços de workspace, bridge, estado de lease de Voice, worker
de canal e o limite de recursos ACP/MCP. A produção tenta pré-aquecer o filho ACP
primário confiável para compatibilidade; secundários confiáveis iniciam no primeiro
comando com suporte de runtime ou Session, e secundários não confiáveis não iniciam ACP.
Autenticação, limites de taxa HTTP, admissão do listener e de Voice, admissão total
de sessões, métricas, desligamento e o raio de falha do processo permanecem globais
ao daemon. Execute daemons separados quando esses limites de nível de processo
precisarem ser independentes.

## Linux: unidade de usuário do systemd

> **Encontre primeiro o binário `qwen` e os diretórios confiáveis de ferramentas.** O `ExecStart=` do arquivo de unidade deve conter um **caminho absoluto**, e seu `PATH` explícito deve incluir diretórios confiáveis para ferramentas que as sessões do daemon precisam, como `gh`, `git`, `npm` e o interpretador `node` usado por um launcher `qwen` baseado em script. Gerenciadores de serviço não leem o perfil do seu shell. Execute `which qwen gh git npm node` no seu shell normal e substitua o executável real e os diretórios em todos os lugares onde o modelo abaixo mostra `/PATH/TO/qwen` e `/PATH/TO/USER/BIN`.

`~/.config/systemd/user/qwen-serve.service`:

```ini
[Unit]
Description=Qwen Code daemon (loopback HTTP + SSE)
After=network.target

[Service]
Type=simple
# Replace with your project; %h expands to $HOME under user units.
WorkingDirectory=%h/project-a
# Run `which qwen` to find the absolute path. systemd does NOT read $PATH.
ExecStart=/PATH/TO/qwen serve --hostname 127.0.0.1 --port 4170 --workspace %h/project-a --workspace %h/project-b
# Replace the first entry with trusted directories that contain qwen's
# interpreter and user-installed tools. systemd does not read shell profiles.
Environment=PATH=/PATH/TO/USER/BIN:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Read the bearer token from a chmod 600 file rather than inlining it
# in the unit. `Environment=` would expose the token in the unit file
# (typically 644 = world-readable). EnvironmentFile keeps the token in
# the user-owned secret file you already created with `chmod 600`.
EnvironmentFile=%h/.qwen-serve-token-env
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

Crie o arquivo de ambiente uma vez (o arquivo de token da etapa de configuração contém o valor bruto; este o envolve no formato `KEY=value` para que o systemd o leia como uma atribuição de ambiente):

```bash
echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
chmod 600 ~/.qwen-serve-token-env
```

Gerenciamento:

```bash
systemctl --user daemon-reload
systemctl --user enable --now qwen-serve.service
loginctl enable-linger "$(whoami)"               # mantém o gerenciador de usuário em execução após logout / reinicialização
journalctl --user -u qwen-serve -f               # exibe os logs em tempo real
systemctl --user restart qwen-serve.service     # após rotação de token
systemctl --user disable --now qwen-serve.service
```

Sem `loginctl enable-linger`, a instância do systemd em nível de usuário é encerrada quando o usuário faz logout e só reinicia no próximo login — em uma máquina de desenvolvimento headless, o daemon não sobreviveria ao término de uma sessão SSH. `enable-linger` é o que faz com que as reinicializações realmente funcionem.

**Alternativa em todo o sistema** (máquinas de desenvolvimento compartilhadas, menos comum): coloque a unidade em `/etc/systemd/system/qwen-serve@.service` com `User=%i`, gerencie via `sudo systemctl enable --now qwen-serve@<username>.service`. O mesmo corpo de `[Service]` caso contrário. O `PATH` não sensível pode permanecer em `Environment=`, mas nunca coloque o bearer token lá: use `EnvironmentFile=` apontando para o arquivo `chmod 600` do usuário. Prefira nível de usuário + linger para estações de trabalho de usuário único.

## macOS: agente de usuário do launchd

> **Encontre primeiro o binário `qwen` e os diretórios confiáveis de ferramentas.** Mesma restrição do systemd: `ProgramArguments` deve conter um **caminho absoluto**, enquanto `EnvironmentVariables.PATH` deve incluir diretórios confiáveis contendo ferramentas que as sessões do daemon precisam. Execute `which qwen gh git npm node` no seu shell normal. Locais comuns no macOS incluem `/opt/homebrew/bin` (Homebrew no Apple Silicon), `/usr/local/bin` (Homebrew no Intel e instalações manuais), `~/.nvm/versions/node/vX.Y.Z/bin` (nvm) e `~/.volta/bin` (Volta). Substitua os caminhos absolutos reais abaixo; o launchd não expande `~` nem variáveis de shell.

`~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.qwenlm.qwen-serve</string>
  <key>ProgramArguments</key>
  <array>
    <!-- Run `which qwen` to find the absolute path; launchd does NOT read $PATH. -->
    <string>/PATH/TO/qwen</string>
    <string>serve</string>
    <string>--hostname</string>
    <string>127.0.0.1</string>
    <string>--port</string>
    <string>4170</string>
    <string>--workspace</string>
    <string>/Users/YOUR-USERNAME/project-a</string>
    <string>--workspace</string>
    <string>/Users/YOUR-USERNAME/project-b</string>
  </array>
  <!-- launchd does NOT expand `~` or `$HOME` — use absolute paths. -->
  <key>WorkingDirectory</key>
  <string>/Users/YOUR-USERNAME/project-a</string>
  <key>EnvironmentVariables</key>
  <dict>
    <!-- launchd does not read shell profiles. Replace the first entry with
         trusted directories containing qwen's interpreter and user tools. -->
    <key>PATH</key>
    <string>/PATH/TO/USER/BIN:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <!-- DO NOT COMMIT this file with a real token. Also chmod 600 the
         plist itself so the inlined token is not world-readable. -->
    <key>QWEN_SERVER_TOKEN</key>
    <string>PASTE-YOUR-TOKEN-HERE</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <!-- Restart only on non-zero exits (matches systemd Restart=on-failure).
       A bare `<true/>` would respawn even after a clean SIGTERM, making
       `kill <pid>` impossible to use as a stop signal — operator would
       have to `launchctl unload`. SuccessfulExit=false fixes that. -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <!-- Throttle restart storms on persistent failures (mirrors systemd
       RestartSec=5; launchd's default would respawn every <1s). -->
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <!-- Log into the user's Library, not /tmp. /tmp is world-writable
       (symlink-attack risk on shared workstations) and gets cleaned by
       periodic-daily after 3 days; `~/Library/Logs/qwen-serve/` is
       user‑scoped and survives. launchd truncates these on every
       `load`, so the unload→load token‑rotation cycle wipes prior
       diagnostic logs — back them up if you need post‑incident
       inspection. -->
  <key>StandardOutPath</key>
  <string>/Users/YOUR-USERNAME/Library/Logs/qwen-serve/out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/YOUR-USERNAME/Library/Logs/qwen-serve/err.log</string>
</dict>
</plist>
```

Gerenciamento:

```bash
mkdir -p ~/Library/Logs/qwen-serve                                       # apenas na primeira vez
chmod 600 ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist             # o plist contém o token inline
launchctl load   ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist
launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist      # para parar
tail -f ~/Library/Logs/qwen-serve/out.log ~/Library/Logs/qwen-serve/err.log
```

Após iniciar ou reiniciar qualquer serviço, abra uma nova sessão do daemon e verifique se as ferramentas que ele precisa são resolvidas sem alterar o `PATH` dentro do comando, por exemplo `command -v gh`. Se uma ferramenta estiver faltando, adicione seu diretório absoluto confiável ao `PATH` do serviço e recarregue o serviço; não dependa de `~/.zshrc`, `~/.bashrc` ou outro perfil de shell interativo.

Após editar o plist (por exemplo, rotacionando o token), você deve executar `unload` e depois `load` novamente — o `launchctl` não recarrega automaticamente alterações no plist como o `systemd daemon-reload` faz. Observação: cada `load` trunca os arquivos de log; salve‑os se estiver investigando um incidente antes de rotacionar.

## Sessão tmux (supervisão interativa)

Supondo que `QWEN_SERVER_TOKEN` já esteja exportado em seu shell (veja a seção de configuração acima):

```bash
tmux new -d -s qwen-serve "qwen serve --hostname 127.0.0.1 --workspace /absolute/path/project-a --workspace /absolute/path/project-b"
tmux attach -t qwen-serve   # veja logs ao vivo; Ctrl‑b d para desanexar
tmux kill-session -t qwen-serve
```

`tmux new -d` herda o ambiente do shell pai, portanto `QWEN_SERVER_TOKEN` é propagado automaticamente. Melhor quando você deseja ocasionalmente observar a saída padrão do daemon (avisos de autenticação, progresso de descoberta MCP, avisos de cliente lento) sem se comprometer com uma unidade de serviço. Sobrevive ao fechamento do terminal, mas não à reinicialização do sistema.

## One‑liner com nohup (rápido e sujo)

Supondo que `QWEN_SERVER_TOKEN` já esteja exportado em seu shell:

```bash
nohup qwen serve --hostname 127.0.0.1 \
  --workspace /absolute/path/project-a \
  --workspace /absolute/path/project-b \
  > qwen-serve.log 2>&1 &
echo $!  # PID do daemon; capture se quiser usar `kill` de forma limpa depois
```

Valores absolutos explícitos de `--workspace` mantêm o daemon independente do diretório atual do shell. Um cliente deve selecionar uma das entradas `capabilities.workspaces[]` anunciadas e passar seu cwd ao criar uma sessão.

OK para fluxos de trabalho pontuais do tipo "deixe eu executar isso em segundo plano enquanto testo a API". **Não recomendado** para nada além de uma única sessão — sem reinicialização em caso de falha, o arquivo de log cresce sem limites, não há uma maneira limpa de encontrar o daemon se você esquecer o PID. Prefira tmux para supervisão interativa ou systemd / launchd para qualquer coisa que você queira que sobreviva a uma reinicialização.

## Verificando se o daemon está ativo

```bash
curl http://127.0.0.1:4170/health                                   # → {"status":"ok"}
curl -H "Authorization: Bearer $QWEN_SERVER_TOKEN" \
  http://127.0.0.1:4170/capabilities | jq .protocolVersions         # conjunto de recursos do daemon
```

Quando a autenticação está configurada (`--token` ou `QWEN_SERVER_TOKEN`), toda rota normal da API exceto `/health` em um bind de loopback comum exige `Authorization: Bearer <token>`; a entrada de webhook do canal sempre usa seu `x-qwen-webhook-secret` configurado, e as rotas de documento e ativo do Web Shell permanecem pré‑auth. `--require-auth=true` exige um token na inicialização e adicionalmente move o `/health` do loopback para trás do gate do bearer sem alterar a autenticação do webhook. Se você iniciou o daemon sem um token no padrão do loopback (o caminho sem configuração do `qwen serve`), nenhuma das chamadas exige cabeçalho e qualquer processo local que possa alcançar o listener principal recebe autoridade completa da API de operador, incluindo execução de código como o usuário do daemon. Os modelos acima configuram todos um token, portanto o cabeçalho `Authorization` é necessário na prática. Se `/capabilities` retornar `401`, o token da unidade / plist não corresponde ao token exportado no ambiente que seu `curl` está usando.

## Rotação de token

1. Gere um novo token + escreva o arquivo de ambiente referenciado pela unidade:
   ```bash
   openssl rand -hex 32 > ~/.qwen-serve-token
   chmod 600 ~/.qwen-serve-token
   echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
   chmod 600 ~/.qwen-serve-token-env
   ```
   (Para os modelos launchd / nohup / tmux: edite o valor da `<string>` no plist ou re‑exporte `QWEN_SERVER_TOKEN`. Não se esqueça do `chmod 600` no plist se você o regenerar.)
2. Reinicie o daemon:
   - **systemd**: `systemctl --user restart qwen-serve.service`
   - **launchd**: `launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist && launchctl load ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`
   - **tmux / nohup**: `kill <pid>` e execute novamente com o novo token no ambiente
3. Atualize os SDKs / scripts dos clientes. O `DaemonClient` do SDK TypeScript lê `QWEN_SERVER_TOKEN` automaticamente (fallback do PR 27) — re‑exporte o novo valor no shell do cliente e reconstrua o cliente.

## Comportamento de reinicialização e falhas

As semânticas de reinicialização dos gerenciadores de serviço diferem entre os modelos:

- **systemd `Restart=on-failure`** — reinicia apenas em saída diferente de zero / sinal. Um SIGTERM limpo (`systemctl stop`) **não** desencadeia um loop de reinicialização.
- **launchd `KeepAlive` com `SuccessfulExit=false`** (o modelo acima) — corresponde ao comportamento do systemd. Um `<true/>` simples teria reiniciado mesmo após uma saída limpa. `ThrottleInterval=10` limita a taxa de reinicializações em falhas persistentes, espelhando `RestartSec=5` do systemd.
- **tmux / nohup** — sem reinicialização automática. Uma falha do daemon deixa um PID morto até que você execute novamente.

Dentro de **um único tempo de vida do processo do daemon**, as desconexões de cliente são recuperadas via retomada SSE `Last‑Event‑ID` conforme a seção [Modelo de durabilidade](./qwen-serve.md#durability-model) do guia do usuário — o anel de replay está na memória.

Uma **reinicialização** do daemon interrompe todas as sessões ao vivo em andamento e limpa o anel de replay em memória. O conteúdo de sessão persistido permanece no disco e pode ser carregado no novo processo do daemon, sujeito às mesmas regras de vinculação de workspace. Veja [Carregando e retomando uma sessão persistida](./qwen-serve.md#loading-and-resuming-a-persisted-session) para as rotas de recuperação disponíveis.

## Escopo e orientação relacionada de implantação

- **Contêineres e proxies reversos** — esta página fornece apenas modelos de gerenciador de serviço local. Para requisitos de listener, origem do navegador e certificado, veja [Vincular a uma interface de rede](./qwen-serve-security.md#bind-to-a-network-interface) e [HTTPS / TLS](./qwen-serve-security.md#https--tls). Implantações multi-tenant requerem um orquestrador externo com daemons separados para principais de segurança independentes.
- **Federação entre hosts / coordenação de múltiplos daemons** — um daemon pode hospedar múltiplos runtimes de workspace registrados, mas daemons não coordenam estado de sessão entre si.
- **Serviço nativo do Windows** (`nssm`, wrapper do Service Control Manager) — por enquanto use [WSL2](https://learn.microsoft.com/en-us/windows/wsl/) e siga a seção do systemd acima.

Veja [Antes de expor](./qwen-serve.md#before-you-expose-it) e [Autenticação](./qwen-serve-security.md#authentication) para o modelo de segurança atual e opções de token.