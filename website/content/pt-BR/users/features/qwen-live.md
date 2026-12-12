# Qwen Live (Voz em tempo real)

O Qwen Live é uma conversa de voz experimental em tempo real na Web Shell. Você
fala, e um modelo Realtime (fala-para-fala) como
`qwen3.5-omni-plus-realtime` responde em voz alta — sem push-to-talk, sem
digitação. Quando uma solicitação precisa de ferramentas ou um trabalho mais
profundo, o modelo Realtime transfere a tarefa para o agente do Qwen Code, e o
progresso do agente é transmitido de volta para a chamada ainda ativa. Você pode
continuar falando para orientar ou interromper o trabalho.

O Qwen Live não é ditado: o modelo Realtime controla a conversa e decide quando
a execução no backend é útil. Para entrada de prompt por fala-para-texto,
consulte [Voice Input](./voice-input.md).

## Requisitos

- Um daemon com a Web Shell habilitada (`qwen serve` sem `--no-web`) e a
  superfície HTTP ACP habilitada (ativa por padrão; `QWEN_SERVE_ACP_HTTP=0` ou
  o perfil `hosted-harness` a desabilita).
- Abra a Web Shell via `https` ou `localhost` — a aba do navegador é o
  microfone e o alto-falante, e os navegadores só concedem acesso ao microfone
  em um [contexto seguro](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts).
  Para acesso via LAN ou remoto, configure
  [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- Uma chave de API DashScope Realtime, ou um
  [rota de modelo `realtimeOnly`](../configuration/model-providers.md#rotas-live-voice)
  configurada, cujo `envKey` forneça a chave.
- Um workspace primário confiável.

O endpoint do navegador funciona em todas as plataformas. O app nativo de macOS
[Qwen Live Host](#native-macos-host-optional) é um extra opcional.

## Configuração

Abra a seção **Live** na barra lateral da Web Shell. A página de configurações
mostra o cartão **Qwen Live** (marcado como Experimental):

1. Ative **Enable Qwen Live**.
2. **Realtime endpoint** — a URL base compatível com OpenAI da região da sua
   chave ou domínio dedicado, por exemplo
   `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. Se deixado vazio,
   o Live usa Pequim (`https://dashscope.aliyuncs.com/compatible-mode/v1`); uma
   chave de outra região é rejeitada com `401`. Quando uma rota `realtimeOnly`
   é selecionada como modelo Realtime, este campo segue o `baseUrl` da rota.
3. **DashScope Realtime API key** — cole uma chave, ou pule este campo
   selecionando uma rota `realtimeOnly` configurada como **Realtime model** no
   passo 4; a rota então fornece tanto o endpoint (derivado do seu `baseUrl`)
   quanto a chave (lida do seu `envKey`), e esta linha mostra que a chave vem
   do modelo selecionado. Uma chave colada aqui é salva em texto claro no seu
   arquivo de configurações de usuário. Para mantê-la fora das configurações,
   exporte a variável no ambiente do daemon e selecione uma rota `realtimeOnly`
   cujo `envKey` a nomeie como modelo Realtime: a rota lê o ambiente do daemon
   primeiro, depois faz fallback para o bloco `env` em texto claro do
   `settings.json`, então uma chave deixada nesse bloco ainda é armazenada nas
   configurações.
4. **Realtime model** — escolha uma das suas rotas `realtimeOnly` configuradas,
   ou selecione **Other model id…** para inserir qualquer id de modelo Realtime.
   O padrão é `qwen3.5-omni-plus-realtime`.
5. **Voice** — o nome da voz de saída do modelo selecionado (padrão `Tina`).
   É verificado com o provedor enquanto o Live está ativo.
6. **Save**. Alterações de modelo e voz se aplicam na próxima chamada.

A configuração baseada em rotas é declarada apenas nas configurações de nível
usuário ou sistema — o `.qwen/settings.json` de um projeto não pode adicionar
ou redirecionar uma rota Live. Consulte
[Live Voice routes](../configuration/model-providers.md#rotas-live-voice) para
o formato de `modelProviders` e as chaves `experimental.liveVoice.*`.

## Iniciar uma chamada

Clique no botão Live na barra de ferramentas do compositor e escolha **Talk in
this browser**, depois permita o acesso ao microfone. O painel da chamada mostra:

- o estado da conexão — _Listening_, _Thinking_, _Speaking_;
- um medidor de nível do microfone e controles de mute para microfone e alto-falante;
- um toggle **Captions** para o texto da conversa.

Fones de ouvido dão o melhor resultado: mantêm a resposta fora do microfone.

### Compartilhar sua tela

Use **Share screen** no painel da chamada para transmitir uma tela ou janela
para o modelo, e depois pergunte sobre o que ela mostra. O Qwen também pode
pedir para ver sua tela durante uma chamada ("Qwen asked to see your screen") —
compartilhe uma para permitir que ele olhe. Mantenha a página e a chamada
abertas enquanto o compartilhamento de tela estiver ativo.

### Transferência de tarefa

Perguntas autônomas são respondidas diretamente pelo modelo Realtime. Quando
você pede algo que precisa de execução — ler arquivos, executar comandos,
editar código — o Live transfere a tarefa para o agente como um turno normal em
uma sessão Live persistente, com a superfície de ferramentas e os prompts de
permissão usuais. Responda às solicitações de permissão na Web Shell como de
costume; a conversa por voz permanece ativa enquanto o agente trabalha, e nova
fala orienta ou interrompe o mesmo turno.

### Apenas um microfone por vez

Apenas um endpoint mantém uma chamada Live. Se outra aba da Web Shell já
estiver conectada, o painel oferece **Take over in this tab**. Um Host nativo
sempre substitui uma aba do navegador, e uma aba do navegador nunca pode
deslocar um Host nativo.

## Host nativo de macOS (opcional) [#native-macos-host-optional]

Por padrão, o Live é executado inteiramente no navegador. No macOS, você pode
optar pelo app nativo **Qwen Live Host**, que adiciona um atalho global em todo
o sistema (padrão `Command+E`) e captura de tela Appshot:

1. Inicie o daemon com `QWEN_SERVE_LIVE_NATIVE_HOST=1`.
2. Habilite o Qwen Live na seção Live; o cartão baixa, verifica e instala o
   app Host assinado.
3. Conceda as permissões de macOS solicitadas: Microfone, Acessibilidade e
   Gravação de Tela. O Live permanece indisponível até que todas as permissões
   estejam prontas.

Sem a variável de ambiente, um app Host já instalado não pode se conectar.
Consulte [Qwen Live (experimental)](../qwen-serve.md#qwen-live-experimental)
no guia do daemon para os detalhes de implantação.

## Solução de problemas

- **`401` ao iniciar** — a chave de API pertence a uma região diferente do
  endpoint; defina o endpoint para a região da sua chave ou domínio dedicado.
- **"Live Voice is turned off, or this workspace is not trusted"** — habilite
  o Qwen Live na seção Live e use um workspace primário confiável.
- **Microphone could not be opened** — verifique a permissão do site e a
  permissão de microfone do SO para o seu navegador; use `https` ou
  `localhost`.
- **No Live button** — o daemon deve servir a Web Shell (sem `--no-web`) com a
  superfície HTTP ACP habilitada (`QWEN_SERVE_ACP_HTTP=0` e o perfil
  `hosted-harness` a desabilitam) e anunciar suporte a Live; daemons mais
  antigos podem não ter o endpoint do navegador.

## Relacionado

- [Voice Input](./voice-input.md) — ditado fala-para-texto.
- [Model Providers — Live Voice routes](../configuration/model-providers.md#rotas-live-voice)
- [Daemon mode — Qwen Live](../qwen-serve.md#qwen-live-experimental)
