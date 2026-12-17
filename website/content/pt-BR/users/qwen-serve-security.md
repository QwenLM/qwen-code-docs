# Acesso e segurança


O [modo daemon](./qwen-serve.md) escuta em `127.0.0.1:4170` sem autenticação por padrão. Esta página cobre tudo que altera quem pode acessar o daemon: compartilhamento pela Web Shell, bind para uma interface de rede, bearer tokens, HTTPS, login OAuth e as regras que o daemon aplica em cada modo.

## Permitir conexões remotas pela Web Shell

Para se conectar a um daemon local em execução a partir de outra máquina, abra sua Web Shell
e vá em **Settings → Connections → Allow remote connections**. O acesso remoto
está desativado por padrão. Ative-o, escolha uma interface de rede se solicitado, e copie
o endereço e o bearer token exibidos para o formulário de conexão da outra Web Shell. Nenhum comando extra de terminal ou reinício do daemon é necessário.

O listener remoto atende aos mesmos workspaces e sessões que o listener
local. Ele usa primeiro a mesma porta numérica na interface selecionada. Se
esse endereço estiver ocupado, escolha uma porta diferente nas configurações avançadas; o Qwen
não altera portas silenciosamente nem interrompe outro serviço. Páginas HTTP em
`localhost` e `127.0.0.1` em qualquer porta são permitidas. As configurações avançadas aceitam
origens de navegador adicionais e exatas, incluindo páginas HTTPS.

Desativar o acesso ou resetar o token revoga as conexões remotas existentes;
clientes locais e tarefas em execução do daemon continuam. Reativar gera um
novo token. A configuração não é persistida entre reinícios do daemon. O token está
disponível apenas para o operador local autorizado. Um listener primário já
exposto por configuração explícita de inicialização/proxy é rotulado separadamente e
não é fechado por esse interruptor.

O endereço deve ser alcançável pela rede e pelo firewall. O HTTP não
criptografa o token; use uma rede confiável ou configure HTTPS. Uma página HTTPS
não pode se conectar a um endpoint HTTP remoto. A UI distingue erros de autenticação,
política e conteúdo misto; um erro genérico de rede do navegador não consegue
distinguir confiavelmente falhas de CORS, certificado e conectividade.

## Fazer bind para uma interface de rede

```bash
qwen serve --hostname 0.0.0.0
```

Quando nem `--token` nem `QWEN_SERVER_TOKEN` é fornecido, um listener não-loopback gera um bearer efêmero de 128 bits (22 caracteres URL-safe) e o imprime uma vez na inicialização. Valores explícitos de flag têm precedência sobre o ambiente; em um bind não-loopback, um valor explicitamente vazio ainda faz fail closed e recusa a inicialização, enquanto no loopback ele sobrepõe `QWEN_SERVER_TOKEN` e mantém o bind no modo confiável sem token descrito em `--require-auth`. O comportamento padrão de loopback permanece inalterado.

Em binds curinga, a inicialização lista URLs locais/de rede sem token a partir das interfaces reais e — para o token gerado, ou para seu próprio token em um terminal interativo — um **QR code contendo segredos** para um endereço rotulado como LAN privada. A enumeração curinga lista apenas a mesma população de LAN privada/link-local que o Local Control anuncia automaticamente (RFC 1918 / RFC 3927 IPv4, mais fc00::/7 ULA IPv6 em binds dual-stack); `--local-control-address` pode incluir no Local Control um endereço fora desse conjunto, que esta enumeração nunca imprime; o filtro de interface de software que mantém adaptadores VPN e bridges de container fora é uma **heurística de nome** ([#9158](https://github.com/QwenLM/qwen-code/issues/9158)), não uma garantia, então nomes de overlay k8s (`cbr0`, `cali*`, `vxlan.*`) podem passar. Um bind não-loopback explícito, por outro lado, imprime e gera QR exatamente do endereço que você escolheu — incluindo um roteável. Dentro de um container, o endereço enumerado é a própria interface do container, então alcançar uma porta publicada significa substituir o endereço do host; um container com pty alocado conta como terminal interativo, então seus logs continuam contendo segredos. Escaneie o QR para abrir a Web Shell integrada com o bearer no fragmento da URL. O navegador remove a credencial da URL e a mantém no `sessionStorage` por aba. Alternativamente, abra uma URL impressa e insira o token; credenciais ausentes ou expiradas mostram um formulário de nova tentativa. Tokens gerados são rotacionados na reinicialização. `--no-web` omite o QR, e um stdout com pipe/redirecionamento nunca republica um token estável do operador dentro de um QR — nesse caso, imprime uma dica de supressão nomeando `--token-qr` mais um QR somente com endereço (a Web Shell pede o token na chegada); passe `--token-qr` ou defina `serve.tokenQr` nas configurações de usuário, sistema ou padrões do sistema para imprimir o QR completo com token mesmo assim; `--no-token-qr` suprime o QR de token de inicialização rápida para aquela execução em todos os caminhos de inicialização rápida, incluindo um terminal interativo e um token gerado (que ainda é impresso como sua própria linha em texto simples); ele não governa o QR de pareamento do Local Control, que `--local-control` imprime por design. Solicitar o QR onde nenhum pode ser impresso — `--no-web`, assets da Web Shell não resolvidos, ou um bind loopback — informa isso no stderr em vez de fazer nada silenciosamente. Endereços não implicam alcançabilidade de firewall ou NAT; nenhum IP público é descoberto automaticamente.

As requisições **HTTP** same-origin da Web Shell integrada funcionam sem `--allow-origin`; outras origens de navegador ainda precisam dessa allowlist, e `Origin: null` continua rejeitado. Recursos baseados em WebSocket (terminal, voz) e navegadores alcançando o daemon através de um proxy reverso com terminação TLS ainda requerem uma entrada explícita `--allow-origin <origin>` — headers encaminhados nunca são confiáveis para estabelecer same-origin. Assim como qualquer intermediário HTTP puro que reescreve o header `Host`: o `proxy_set_header Host $proxy_host` padrão do nginx e o Ingress do k8s fazem o daemon ver um `Host` que não corresponde mais ao `Origin` do navegador. Passe `--allow-origin <origin>` para a origem que seu navegador realmente vê, ou configure o proxy para encaminhar `Host` literalmente. Em um bind **não-loopback**, a tradução de porta sozinha (`docker -p 8080:4170`) não precisa de nada — a verificação same-origin compara `Origin` contra o `Host` encaminhado e nunca consulta a porta de escuta. No bind **loopback** padrão, ela faz: a allowlist de Host contra DNS-rebinding aceita apenas a própria porta do daemon, então um túnel com tradução de porta (`ssh -L 8080:localhost:4170`) é rejeitado com `403 Invalid Host header` para toda requisição, incluindo o documento do shell, e `--allow-origin` não pode sobrescrever isso — encaminhe a mesma porta (`ssh -L 4170:localhost:4170`) ou faça bind não-loopback. O QR de pareamento **Mobile access** é construído a partir do scheme e `Host` da requisição que o solicita — nunca de headers encaminhados — então atrás de um proxy com terminação TLS ele mantém o próprio scheme `http` do daemon, e a troca rejeita a página `https` do telefone porque o convite está vinculado à origem para a qual foi emitido. Faça o pareamento enquanto navega no endereço direto do daemon, ou insira o token no telefone. Com OAuth habilitado e `allowBearer: false`, o QR de pareamento Mobile access fica intencionalmente indisponível — abra o `publicOrigin` do daemon no navegador do telefone e faça login com OAuth. O bearer concede autoridade total da API do daemon, incluindo execução de código. Trate tokens de terminal e capturas de QR como segredos. O HTTP não é criptografado; as opções existentes `--tls-cert` e `--tls-key` fornecem HTTPS com seu próprio certificado.

## Conectar a um daemon remoto pela sua Web Shell

Para usar um daemon remoto pela Web Shell na sua própria máquina, insira a origem do daemon remoto (por exemplo `https://dev-box.example:4170`) e seu bearer token na tela de conexão ou em **Daemon Status**. O daemon remoto deve permitir a origem da sua página local. Uma aba do navegador em uma porta fixa pode listar essa origem, por exemplo `qwen serve --hostname 0.0.0.0 --allow-origin http://localhost:4170`; o WebSocket do terminal também precisa dessa entrada. O **cliente desktop** é diferente: ele carrega seu próprio shell de `http://127.0.0.1:<porta atribuída pelo SO>`, então sua origem de página muda a cada inicialização e nenhuma entrada fixa pode corresponder a ele. Inclua essa classe de origem explicitamente com `--allow-origin http://127.0.0.1:*`, que admite qualquer porta exatamente nesse host loopback tanto para a API REST quanto para o WebSocket de terminal/voz. Prefira isso em vez de `*`: `*` admite toda origem de navegador e cobre apenas REST, não o gate de WebSocket. O token é mantido por aba e por origem de daemon e nunca é reutilizado para outro daemon. A barra lateral lista workspaces de um daemon selecionado por vez; trocar de daemon recarrega a página e não combina listas de projetos locais e remotos. Use o formulário existente **Add workspace** para registrar um caminho absoluto no daemon selecionado. Um link cujo `?daemon=` nomeia uma origem à qual este navegador nunca se conectou antes não é contatado até que você confirme na tela de conexão. Conexões cross-origin não oferecem a bridge de arquivos local do navegador, nem na Web Shell standalone nem na incorporada. Uma página HTTPS não pode se conectar a um daemon HTTP, então sirva ambos sobre HTTPS fora de redes confiáveis.

## Autenticação

Para qualquer coisa além do loopback, toda requisição de API requer um bearer token. Forneça um token estável para clientes reutilizáveis, ou inicie sem um e use o token efêmero que o daemon gera e imprime:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --hostname 0.0.0.0 --port 4170
# → usa QWEN_SERVER_TOKEN; gera um token efêmero se nenhuma fonte de token for fornecida
```

Os clientes então enviam `Authorization: Bearer <token>` nas requisições normais de API — `$QWEN_SERVER_TOKEN` quando você exportou um, ou o bearer impresso na inicialização quando o daemon o gerou (esse caminho nunca define a variável de ambiente, então copie o valor da saída de inicialização). `/health` é isento **apenas em binds loopback comuns** para que sondas de liveness do k8s/Compose dentro do pod não precisem de credenciais. Em binds não-loopback (`--hostname 0.0.0.0` etc.) `/health` requer o token junto com as outras rotas normais de API — caso contrário, um atacante pode sondar endereços arbitrários para confirmar a existência do daemon. A entrada de webhook de canal é separada em cada modo e usa seu `x-qwen-webhook-secret` configurado em vez do bearer do daemon. Use `/capabilities` para verificar se seu token configurado está correto de ponta a ponta:

> **Loopback endurecido (`--require-auth`).** O comportamento padrão de loopback sem token é adequado para um laptop de usuário único, mas inseguro em hosts de desenvolvimento compartilhados, runners de CI, ou workstations multi-tenant onde qualquer usuário local pode executar `curl 127.0.0.1:4170`. Passe `--require-auth` para tornar o bearer token obrigatório em toda rota normal de API — incluindo `/health` e `/capabilities` — mesmo quando vinculado a `127.0.0.1`. A entrada de webhook de canal continua autenticada independentemente por `x-qwen-webhook-secret`. As rotas de documento e assets da Web Shell continuam pré-autenticação; use `--no-web` para removê-las. A inicialização falha quando nenhuma fonte de token é resolvida, e no loopback isso significa `--token`, `QWEN_SERVER_TOKEN`, ou `--open-with-auth` — o último instala seu próprio token gerado antes da inicialização, então `--require-auth --open-with-auth` funciona. Atenção à grafia em `--hostname`: grafias de loopback (`127.0.0.0/8`, `localhost`, `::1`, `[::1]`) nunca geram, enquanto qualquer outra grafia — incluindo um nome DNS que por acaso resolve para loopback — gera um bearer efêmero que satisfaz `--require-auth` e é impresso na inicialização (somente token quando o socket vinculou ao loopback), rotacionando a cada reinicialização, então fixe `--token` ou `QWEN_SERVER_TOKEN` para clientes reutilizáveis. Com a flag ativa, um cliente **não autenticado** não pode ler `/capabilities` para descobrir que a autenticação é necessária; a superfície de descoberta é o próprio corpo da resposta 401. Uma vez autenticado, a tag `caps.features.require_auth` é uma confirmação pós-autenticação de que o deployment está endurecido (útil para UIs de auditoria / compliance):
>
> ```bash
> qwen serve --require-auth --token "$(openssl rand -hex 32)"
> # → /health, /capabilities, /session, … todos requerem Authorization: Bearer …
> curl http://127.0.0.1:4170/health
> # → 401
> curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4170/capabilities | jq '.features | index("require_auth")'
> # → 13   (ou qualquer índice — não-nulo após autenticar significa que a tag está presente)
> ```

```bash
# Cole o bearer que o daemon imprimiu na inicialização, ou seu próprio QWEN_SERVER_TOKEN.
TOKEN='<bearer impresso>'
curl -H "Authorization: Bearer $TOKEN" http://seu-host:4170/capabilities
# → {"v":1,"mode":"http-bridge","features":[...],"modelServices":[],"workspaceCwd":"/path/to/your-project"}
# Token errado → 401
```

A comparação de token é em tempo constante (SHA-256 + `crypto.timingSafeEqual`); respostas 401 são uniformes entre "header ausente", "scheme errado" e "token errado" para que um canal lateral não possa distinguir.

### Inicialização autenticada da Web Shell

Para uma inicialização autenticada de usuário único sem criar um token manualmente, opte explicitamente:

```bash
qwen serve --open-with-auth
```

Este modo exclusivo de loopback gera um bearer token de 256 bits quando nem `--token` nem `QWEN_SERVER_TOKEN` fornece um, então o entrega à Web Shell aberta como um fragmento de URL `#token=`. O shell remove o fragmento e mantém a credencial no `sessionStorage` daquela aba; atualizar funciona, mas fechar a aba ou reiniciar o daemon perde a credencial. Em CI, SSH ou outro ambiente onde o auto-open não está disponível, o daemon inicia e imprime a URL com fragmento para abertura manual. A URL impressa contém segredos.

A flag é desativada por padrão, inclui o comportamento de abertura do navegador e requer a Web Shell, assets da Web Shell compilados e um bind loopback. O `qwen serve --open` simples continua sem token no loopback. No modo de abertura autenticada, rotas normais de API rejeitam outros clientes locais sem o bearer; assets estáticos da Web Shell e o `/health` de loopback mantêm seu comportamento pré-autenticação existente, a menos que `--require-auth` também esteja definido. Para múltiplos clientes ou uma Web Shell reabrível, use um token compartilhado estável:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --open
```

`--open-with-auth` é uma conveniência do CLI, não outra fonte de token do daemon: ele seleciona `--token` quando essa opção está definida (mesmo que vazia), caso contrário `QWEN_SERVER_TOKEN`, então corta o valor selecionado e gera apenas se o resultado estiver vazio. O daemon não persiste o valor gerado nem o exporta como `QWEN_SERVER_TOKEN`; o handoff interno autenticado-filho existente permanece inalterado. A Web Shell armazena sua cópia no navegador apenas no `sessionStorage` da aba receptora; este modo não adiciona mecanismo de descoberta de credenciais entre abas ou para clientes externos. O token não é revogável independentemente nem vinculado a uma identidade de cliente. A posse concede a mesma autoridade do daemon que qualquer outro bearer token. Veja o [design de inicialização autenticada da Web Shell](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-08-22-serve-open-with-auth.md) e trabalhos futuros relacionados em [#4514](https://github.com/QwenLM/qwen-code/issues/4514).

## HTTPS / TLS

Por padrão, o daemon serve HTTP puro. Isso funciona em `localhost`, mas um telefone ou tablet acessando um IP da LAN (`https://192.168.x.x:4170`) **não** é um [contexto seguro](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) sobre `http://` — então navegadores bloqueiam `getUserMedia` (entrada de voz), WebRTC e outras APIs exclusivas de contexto seguro. Passe `--tls-cert` + `--tls-key` para servir a Web Shell sobre HTTPS e desbloqueá-las:

```bash
# 1. Instale uma CA local e confie nela (uma vez). O dispositivo móvel também
#    deve confiar nesta CA — o mkcert imprime onde o certificado raiz está.
mkcert -install

# 2. Gere um certificado para o IP da LAN da sua máquina. Adicione localhost / 127.0.0.1
#    aos SANs também: com `--open`, o daemon reescreve a URL do navegador para
#    127.0.0.1, então um certificado restrito apenas ao IP da LAN seria rejeitado com
#    ERR_CERT_COMMON_NAME_INVALID. (O mkcert nomeia a saída com base em todos os hosts.)
mkcert 192.168.1.100 localhost 127.0.0.1

# 3. Inicie o daemon sobre HTTPS. Binds não-loopback ainda requerem um token,
#    e a Origin do navegador deve ser permitida via CORS.
qwen serve \
  --hostname 0.0.0.0 \
  --token "$(openssl rand -hex 32)" \
  --tls-cert "./192.168.1.100+2.pem" \
  --tls-key "./192.168.1.100+2-key.pem" \
  --allow-origin "https://192.168.1.100:4170"
# → qwen serve listening on https://0.0.0.0:4170
```

Observações:

- **Ambas as flags ou nenhuma** — a inicialização falha se apenas uma for fornecida (um certificado sem chave não pode iniciar um listener HTTPS).
- **TLS é ortogonal à autenticação** — HTTPS criptografa o transporte; quando um bearer token está configurado, ele protege as rotas normais de API exceto `/health` em um bind loopback comum. Passe `--require-auth` para proteger também o `/health` de loopback. A entrada de webhook de canal sempre usa seu próprio segredo compartilhado. Binds não-loopback sempre carregam um token com ou sem TLS — o que você passar, ou o efêmero que o daemon gera e imprime na inicialização.
- **O escopo é apenas terminação TLS** — sem geração automática, sem ACME / Let's Encrypt. Esta é uma conveniência de LAN / desenvolvimento; para deployments voltados à internet, termine o TLS em um proxy reverso (veja o [modelo de ameaças](#default-deployment-threat-model) abaixo).
- **Os channel workers discam de volta para o daemon via `https://`** — então precisam confiar no certificado de serviço também. Um certificado autoassinado (ou um fullchain que carrega sua própria raiz) não precisa de nada: o daemon o injeta no `NODE_EXTRA_CA_CERTS` de cada worker. O fluxo mkcert acima é **emitido por CA**, então a folha sozinha não pode ancorar a cadeia — exporte `NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem"` no ambiente de inicialização do daemon antes de iniciar com `--channel`. Um valor definido pelo operador é _combinado_ com o certificado do daemon, não substituído. Sem isso, o daemon inicia normalmente enquanto cada channel worker entra em loop de reinicialização com `UNABLE_TO_VERIFY_LEAF_SIGNATURE`; o log do daemon nomeia a lacuna na inicialização.
- **Um bind curinga IPv6 é discado de volta no loopback que este host realmente atribui** — `--hostname ::` (ou `[::]`) vincula um socket IPv6. (Um `--hostname` vazio nunca chega ao listener: a inicialização recusa como erro do operador antes de vincular, então um arquivo compose com `HOSTNAME` não definido falha explicitamente em vez de fazer wildcard silenciosamente.) Esse socket é dual-stack (o Node fixa `IPV6_V6ONLY=0` nele, então o sysctl `net.ipv6.bindv6only` não altera isso), e ambos os loopbacks geralmente o alcançam — mas um host sem IPv4 tem apenas `::1`, enquanto um host que faz bind de `::` mas não tem `::1` em seu loopback (por exemplo `net.ipv6.conf.lo.disable_ipv6=1`) tem apenas `127.0.0.1`. Workers são enviados para `[::1]` quando este host o atribui e para `127.0.0.1` caso contrário. Um certificado de serviço para um bind curinga IPv6 deve carregar ambos os loopbacks em seus SANs (`mkcert localhost 127.0.0.1 ::1` cobre isso); o diagnóstico de confiança na inicialização inspeciona a URL exata que os workers vão discar e nomeia a lacuna. `--hostname 0.0.0.0` permanece inalterado e ainda precisa de `127.0.0.1`.
- **Rotacionar `--tls-cert` em lugar requer reinício do daemon** — o daemon serve os bytes que leu na inicialização, então até reiniciar, workers respawnados podem carregar conteúdos mais novos do que o daemon apresenta e seus handshakes falham.

## Login OAuth integrado de terceiros (GitHub / OIDC)

Para substituir bearer tokens estáticos de longa duração em navegadores remotos por cookies de sessão `HttpOnly` de curta duração e revogáveis (`__Host-qwen_session` sobre HTTPS), configure o OAuth integrado para **GitHub** e/ou qualquer provedor de identidade **OpenID Connect (OIDC)** padrão que suporte Authorization Code + PKCE e ID tokens JWKS assimétricos.

Configure-o nas configurações do operador (`~/.qwen/settings.json`, sob `serve.oauth` — configurações de workspace são ignoradas por segurança) ou via um arquivo JSON standalone passado a `--oauth-config <path>` (ou `QWEN_SERVE_OAUTH_CONFIG`):

```json
{
  "enabled": true,
  "publicOrigin": "https://daemon.example.com",
  "allowBearer": true,
  "sessionTtlSeconds": 86400,
  "sessionIdleTtlSeconds": 28800,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "label": "GitHub",
      "clientId": "Ov23li...",
      "clientSecretEnv": "QWEN_SERVE_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["123456"]
    },
    {
      "id": "corp",
      "type": "oidc",
      "label": "Company SSO",
      "issuer": "https://idp.example.com",
      "clientId": "qwen-daemon",
      "clientSecretEnv": "QWEN_SERVE_OIDC_CLIENT_SECRET",
      "allowedSubjects": ["user-sub-1"],
      "allowedEmails": ["alice@example.com"]
    }
  ]
}
```

Registre a URL de callback do provedor como `<publicOrigin>/auth/oauth/callback/<provider-id>` (por exemplo `https://daemon.example.com/auth/oauth/callback/github`), exporte a variável de ambiente do segredo e inicie:

```bash
export QWEN_SERVE_GITHUB_CLIENT_SECRET="..."
qwen serve --hostname 0.0.0.0 --oauth-config /etc/qwen/oauth.json
```

Postura de segurança e opções:

- **Allowlist de autorização fail-closed** — A autenticação OAuth prova identidade, não permissão de host. Todo provedor deve listar pelo menos uma entrada em `allowedSubjects` (preferível: ID numérico imutável de usuário GitHub ou `sub` OIDC), `allowedLogins` (GitHub), ou `allowedEmails` (OIDC, requerendo estritamente `email_verified: true`). A inicialização falha se uma allowlist estiver vazia.
- **HTTPS obrigatório para origens remotas** — valores não-loopback de `publicOrigin` e `issuer` OIDC devem usar `https://`. URIs de redirecionamento são sempre construídos a partir de `publicOrigin`, nunca de headers de requisição encaminhados.
- **Sessões `HttpOnly` same-origin + proteção CSRF/CSWSH** — sessões de navegador usam cookies `HttpOnly; SameSite=Lax` (`Secure` sobre HTTPS). Mutações autenticadas por cookie requerem `Origin` same-origin exata / `Sec-Fetch-Site: same-origin`, e upgrades de WebSocket autenticados por cookie requerem uma `Origin` same-origin verificada. Apenas hashes de sessão SHA-256 são persistidos (`0600`) em `$RUNTIME_DIR/daemon/oauth-sessions.json`; sessões persistidas são ignoradas quando a configuração de `publicOrigin` ou allowlist/cliente do provedor muda.
- **Coexistência com bearer tokens** — `allowBearer` é `true` por padrão para que CLI, SDK e channel workers continuem usando `QWEN_SERVER_TOKEN` enquanto navegadores fazem login via OAuth (com um fallback de bearer recolhível na tela de login). Defina `allowBearer: false` para desativar a autenticação por bearer no listener primário; o QR/convite de pareamento da Web Shell e os endpoints de troca ficam intencionalmente indisponíveis nesse modo, então o pareamento **Mobile access** não pode criar tokens de dispositivo — faça login no telefone com OAuth.
- **Gerenciamento de sessões** — abra **Daemon Status** na Web Shell para visualizar sessões ativas do navegador, revogar dispositivos perdidos ou sair.

## Modelo de ameaças do deployment padrão

- **Apenas loopback** — `127.0.0.0/8`, `localhost` ou `::1`; sem autenticação necessária.
- **`localhost` é resolvido uma vez, fixado e verificado após a escuta** — se seu endereço de listener real estiver fora de `127.0.0.0/8` ou `::1`, a inicialização sem token fecha o listener e falha.
- **`--hostname 0.0.0.0` requer um token** — um é gerado quando nenhuma fonte de token é fornecida; fontes explicitamente vazias ainda fazem fail closed.
- **`LOOPBACK_BINDS` inclui IPv6** — `::1` e `[::1]` contam como loopback para a regra sem token.
- **Allowlist de Host header** — em binds **loopback**, o daemon verifica se `Host:` corresponde a `localhost:port` / `127.0.0.1:port` / `[::1]:port` / `host.docker.internal:port` ou ao endereço e porta loopback vinculados exatamente (case-insensitive conforme RFC 7230 §5.4) para defender contra DNS rebinding. Quando escutando na porta 80 ou 443, as formas sem porta correspondentes também são aceitas porque navegadores omitem portas padrão de scheme. Isso suporta o intervalo completo de loopback IPv4 (`127.0.0.0/8`) sem admitir Hosts não relacionados. **Binds não-loopback (`--hostname 0.0.0.0`) ignoram intencionalmente a allowlist de Host** — o operador escolheu a superfície, então o gate de bearer token é a única camada de autenticação para rotas normais de API; proxies reversos / SNI / fixação de certificado de cliente são responsabilidade do operador, não do daemon. Se você precisa de isolamento baseado em Host em um bind não-loopback, termine TLS + verifique Host em um proxy frontal.
- **CORS nega qualquer Origin de navegador por padrão** — retorna JSON `403`. Passe **`--allow-origin <pattern>`** (repetível) para incluir origens de navegador específicas. Cada valor é o literal `*` (qualquer origem — em um bind **loopback**, a inicialização recusa se nenhum bearer token estiver configurado, enquanto um bind não-loopback inicializa porque a geração de token fornece um; `--require-auth` no loopback é recomendado para endurecimento completo, já que `/health` permanece pré-autenticação no loopback por padrão — note que os assets estáticos da Web Shell (`/`, `/assets/*`, `/manifest.webmanifest`, `/sw.js`, `/session/:id`, `/plugins`, `/channels`, `/channel-events`, `/live`, `/scheduled-tasks`, `/pr-watches`, `/goals`, `/artifacts` e navegações de documento `/settings`) são montados antes do bearer em cada modo e permanecem pré-autenticação mesmo sob `--require-auth`, então use `--no-web` quando a superfície residual do navegador importa) ou uma origem URL canônica (`<scheme>://<host>[:<port>]`, sem trailing slash / path / userinfo). Um host loopback pode usar um wildcard de porta (`<scheme>://<loopback-host>:*`); requer um bearer token configurado (a inicialização recusa sem um), corresponde ao scheme e host exatamente (`127.0.0.1`, `localhost` e `[::1]` são entradas distintas), e é a única forma de wildcard além do `*` apenas REST. Em um bind **loopback** sem token, entradas HTTP(S) devem usar um host loopback; um bind não-loopback sempre carrega um token — fornecido ou gerado — precisamente porque origens de navegador hospedadas remotamente podem executar código através da API do operador como o usuário do daemon. Origens de extensão de navegador explícitas mantêm seu caminho de automação local sem token. Origens correspondidas recebem headers de resposta CORS adequados (`Access-Control-Allow-Origin: <ecoado>`, `Vary: Origin`, mais métodos / headers / max-age padrão e `Retry-After` exposto); origens não correspondidas ainda recebem um 403 com o mesmo envelope do muro padrão. `caps.features.allow_origin` é anunciado condicionalmente para que clientes SDK / webui possam fazer pre-flight para verificar se o daemon honra acessos cross-origin antes de emiti-los. Exemplo: `qwen serve --allow-origin http://localhost:3000 --allow-origin http://localhost:5173`. Acessos de self-origin loopback (por exemplo, a UI da Web Shell) não são afetados — um shim separado de remoção de Origin os trata independentemente de `--allow-origin`. As requisições **HTTP** same-origin da Web Shell remota integrada também funcionam sem `--allow-origin`: em um listener primário não-loopback, uma `Origin` igual ao scheme do socket direto mais a autoridade `Host` normalizada é autenticada por bearer e então removida antes do muro CORS, enquanto suas rotas estáticas públicas existentes permanecem não autenticadas. Duas exclusões ainda precisam de `--allow-origin` — headers encaminhados nunca estabelecem confiança same-origin, então uma origem `https` de navegador de um proxy reverso com terminação TLS não é same-origin (nem um intermediário HTTP puro que reescreve o header `Host`, como o `proxy_set_header Host $proxy_host` padrão do nginx ou o Ingress do k8s; o remédio é `--allow-origin <origin>` para a origem que seu navegador vê, ou um proxy que encaminha `Host` literalmente — tradução de porta sozinha não precisa de nada, porque apenas o `Host` encaminhado é comparado, com apenas as portas padrão de scheme `:80`/`:443` removidas), e as rotas de upgrade de WebSocket (terminal, voz) mantêm um gate CSWSH separado que admite apenas origens loopback de mesma porta, origens explicitamente incluídas na allowlist (incluindo wildcards de porta loopback), e a própria origem do listener do Local Control; o literal `*` não se aplica ali.
- **Automação de navegador por extensão Chrome é separada do framing.** `qwen serve --allow-origin chrome-extension://<id>` permite que a extensão faça framing da Web Shell e se conecte ao daemon. Ferramentas de console/rede/screenshot/clique requerem um comando adaptador CDP MCP externo: `QWEN_CDP_MCP_COMMAND=/path/to/cdp-mcp-adapter qwen serve --allow-origin chrome-extension://<id>`. O pacote principal do CLI não inclui um adaptador de automação de navegador; clientes podem verificar `caps.features.includes('browser_automation_mcp')` antes de apresentar essas ferramentas como disponíveis.
- **Um filho `qwen --acp` spawned recebe o ambiente efetivo de seu runtime proprietário.** O daemon congela uma base de process-env, aplica a sobreposição de configurações/env-file daquele workspace a um snapshot local do runtime, e nunca escreve a sobreposição de volta em `process.env`; chaves com o mesmo nome em outro runtime não se cruzam. `QWEN_SERVER_TOKEN` é removido antes do spawn porque o agente não precisa do bearer do daemon. Variáveis que afetam o loader (`NODE_OPTIONS`, `npm_config_node_options` e redirecionamentos de arquivo de configuração do npm, `NODE_PATH`, `OPENSSL_CONF`, `NODE_REPL_EXTERNAL_MODULE`, `npm_config_node_gyp`, `npm_config_init_module`, `LD_PRELOAD`, `LD_AUDIT`, `DYLD_INSERT_LIBRARIES`, `BASH_ENV`, `ZDOTDIR`, definições de função bash exportadas `BASH_FUNC_*`) também nunca são passadas para subprocessos de sessão — o daemon as remove de seu próprio `process.env` e da base de ambiente congelada com a qual filhos hospedeiros de sessão fazem spawn (a base as mantém apenas sob o harness `DEV=true`, cujas entradas `.ts` ainda precisam do loader tsx), e fontes `.env` / `settings.json` `env` as rejeitam (veja [configurações](./configuration/settings.md)); isso se aplica a toda sessão que o daemon hospeda. Credenciais base como `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `QWEN_*` e `DASHSCOPE_API_KEY` passam normalmente, a menos que a sobreposição do runtime as altere. **Isso é intencional, não é um sandbox.** O agente executa como o mesmo UID com acesso à ferramenta de shell, então qualquer coisa em `~/.bashrc`, `~/.aws/credentials` ou `~/.npmrc` é alcançável por injeção de prompt de qualquer forma. O isolamento de ambiente entre runtimes não é um limite de segurança do sistema operacional; não execute `qwen serve` sob uma identidade que tenha credenciais que você não confiaria ao agente.
- **Leituras de texto do agente são locais ao filho e seguem as regras de permissão regulares do CLI, não o limite do sistema de arquivos do workspace.** `read_file` direto pode alcançar caminhos de texto do host fora de todo workspace registrado: caminhos externos usam confirmação por padrão, e regras de permissão ou modos de aprovação podem aprová-los automaticamente. Leituras aprovadas usam os limites configuráveis de saída do CLI em vez dos limites de saída retornada, snapshot completo e scan de texto grande do sistema de arquivos do workspace. Isso se aplica a todo consumidor compartilhado de leitura de texto, então as pré-leituras realizadas por operações de escrita, edição, notebook, sed e artifact perdem esses limites junto com a auditoria de leitura do sistema de arquivos do workspace, rejeição de symlink e proteções TOCTOU do lado da leitura — veja [o design de leitura](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-local-text-reads.md) para a lista exata. Como uma carga de confirmação é construída lendo o arquivo, um diff fora do workspace é distribuído para **todo** assinante SSE anexado antes que alguém o aprove — no CLI interativo, esse conteúdo é visto apenas pela pessoa no terminal. Trate clientes daemon autenticados como o mesmo principal de segurança. Rotas de sistema de arquivos HTTP permanecem no escopo do workspace e o comportamento da ferramenta de descoberta do agente não muda.
- **Escritas finais aprovadas de ferramentas de texto integradas têm uma rota estreita no mesmo host.** `write_file`, `edit`, `notebook_edit` e o editor sed simulado da ferramenta shell anexam proveniência interna apenas depois que a política de permissão existente permite a execução. Sua escrita final de texto ACP pode, portanto, ter como alvo um caminho absoluto fora do workspace proprietário sem uma segunda confirmação; regras de permissão, AUTO/AUTO_EDIT e YOLO se comportam como o CLI, enquanto rejeição, Plan, recusa de Hook/Guard e cancelamento pré-execução não enviam a escrita final. O cancelamento após uma ferramenta já ter entrado em uma operação de sistema de arquivos não cancelável mantém o comportamento existente dessa ferramenta. Alvos de workspace ainda usam WFS. Alvos externos usam um escritor de host do daemon com o mesmo snapshot de confiança, limite de 5 MiB codificado, rejeição de symlink folha, lock de caminho canônico, rename atômico, preservação de modo, modo `0600` para novos arquivos por padrão (configurável — veja [Modo de novo arquivo para escritas de texto do agente](./qwen-serve-config.md#new-file-mode-for-agent-text-writes)), guarda de geração e auditoria de sistema de arquivos. Escritas HTTP, escritas ACP genéricas ou não marcadas, integrações injetadas de bridge/registro de workspace/factory e redirecionamento de shell arbitrário não recebem essa exceção. Veja [o design de escrita externa](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-external-tool-text-writes.md).
- **Filas SSE limitadas por assinante** — um cliente lento que transborda sua fila recebe um frame terminal `client_evicted` e é fechado; um consumidor travado não pode prender o daemon.
- **Limite de admissão de prompt por sessão** — padrão de 5 prompts aceitos mas não liquidados por sessão. Um cliente com bug não pode enfileirar promessas de prompt ilimitadas ou esperas SSE temporárias para uma sessão.
- **Desligamento gracioso** — SIGINT/SIGTERM drenam os filhos do agente antes de fechar o listener (prazo de 10s por filho).

> ⚠️ **Votos de permissão são por sessão — mais uma ressalva permanente de bearer compartilhado.** Prefira `POST /session/:id/permission/:requestId`: ele roteia para o runtime que possui a sessão ao vivo nomeada e nunca faz fallback para a bridge primária — novas integrações multi-workspace devem sempre usar esta rota (pre-flight `caps.features.session_permission_vote`). O `POST /permission/:requestId` legado global do processo permanece para clientes antigos de workspace único: ele é vinculado ao primário e retorna `404` para uma sessão pertencente a outro runtime registrado — o mesmo corpo de um voto perdido sob a política padrão `first-responder` — então um `404` ali não significa por si só que a requisição já foi respondida. Tabela de rotas: [referência da API REST do daemon](../developers/daemon-rest-api-reference.md#permissions). Ressalva permanente: todo cliente que possui o bearer token é o mesmo principal de segurança — não execute `qwen serve` atrás de um bearer compartilhado com partes não confiáveis.
>
> ⚠️ **Limite conhecido — corpo de `POST /session/:id/prompt` limitado a 10 MB.** Prompts multimodais contendo imagens / PDFs / áudio que excedam 10 MB falharão no momento de parse do corpo antes que a lógica da rota execute (sem streaming, sem abort no meio do upload). Solução: reduza o conteúdo no lado do cliente, ou passe uma referência de caminho e deixe o agente ler o arquivo via `readTextFile`.
>
> **Conexões SSE fantasmas atrás de NAT — limitadas por padrão.** Um cliente
> que desaparece SEM um TCP RST (por exemplo, uma caixa NAT descartando
> silenciosamente fluxos ociosos) ou simplesmente para de ler mantém seu socket
> "vivo" no nível do kernel. Três camadas ativadas por padrão limitam o dano:
>
> 1. **Ceifeiro de travamento de escrita** — no stream de eventos de sessão REST
>    (`GET /session/:id/events`), o heartbeat de 15s continua tentando
>    escritas; uma vez que o buffer de envio do kernel enche, a escrita trava em
>    `drain`, e um stream travado por mais tempo que o orçamento (padrão 60s,
>    [`--writer-idle-timeout-ms <n>`](./qwen-serve-config.md#deadlines-and-writer-idle-timeout)
>    para sobrescrever) recebe um frame terminal `client_evicted` com
>    `reason: 'writer_idle_timeout'` e é forçado a fechar (RST, para que o
>    slot do listener seja liberado mesmo contra um peer com janela zero). Streams
>    ociosos saudáveis cujos heartbeats continuam sendo liberados nunca são
>    removidos, em nenhum orçamento.
> 2. **TCP keepalive** — todo socket aceito nos listeners primário,
>    local-control e remote-access habilita keepalive com um
>    delay ocioso de 30s, permitindo que o kernel recolha conexões half-open
>    cujo peer desapareceu enquanto o socket está ocioso.
> 3. **Limite de admissão SSE** — `--max-sse-connections` (padrão 80% do
>    limite do listener) rejeita streams em excesso com `503` + `Retry-After`
>    ANTES que possam ocupar todos os slots de `server.maxConnections`, então
>    `/health` e a Web Shell permanecem alcançáveis mesmo sob saturação.
>    O limite cobre toda superfície de stream de longa duração: o stream de
>    eventos de sessão REST, session-events do agente, geração de sessão/workspace,
>    streams de artifact-library e side-question, o handler de eventos do
>    harness hospedado, e os transportes ACP SSE/WebSocket. Cada listener de
>    pareamento (local-control / remote-access) é adicionalmente limitado a
>    80% de seu próprio orçamento de 64 sockets (51 streams), então uma frota
>    de LAN também não pode derrubar a superfície de pareamento.
>
> Escopo: o ceifeiro de travamento de escrita (camada 1) cobre apenas o stream
> de eventos de sessão REST; as outras superfícies terminam com seus próprios
> ciclos de vida (o gerador completa, o ACP idle-TTL recolhe, heartbeats
> continuam liberando) e são limitadas pelo limite compartilhado enquanto isso.
> Um peer que para de ler trava escritas nessas superfícies sem ceifeiro para
> reclaimar o slot: o stream mantém sua parcela do limite até seu ciclo de vida
> terminar ou o desligamento forçá-lo a fechar, então uma frota não-REST travada
> pode consumir espaço que o ceifeiro reclaimaria no REST; o limite compartilhado
> limita quantos desses slots podem existir de uma vez. A ocupação é reportada
> duas vezes: `restSseActive` mantém apenas a superfície de eventos REST, enquanto
> `runtime.transport.streamOccupancy` (total, por superfície, por listener)
> e `connectedClients` do deep-health cobrem toda superfície contra o
> mesmo limite (`limits.maxSseConnections`,
> `limits.maxSseConnectionsPerListener`, `connectedClientsMax`). O
> limite de assinante EventBus por sessão (64) e o limite de conexão ACP
> por montagem permanecem como limites adicionais em nível de protocolo.
>
> Operadores em redes que engolem RSTs podem apertar o orçamento do ceifeiro
> (por exemplo `30000`); a tag de capability `writer_idle_timeout` é anunciada
> quando um valor de flag explícito é definido.