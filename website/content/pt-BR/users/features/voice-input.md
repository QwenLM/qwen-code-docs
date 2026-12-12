# Entrada por voz

O Qwen Code pode transcrever sua fala em texto de prompt. No Web Shell, um
botão de microfone no composer grava sua voz, transcreve com um
modelo ASR e insere a transcrição no composer para você revisar
antes de enviar. O terminal interativo também oferece ditado com a tecla
`Space` (consulte [Atalhos de teclado](../reference/keyboard-shortcuts.md)), com uma
diferença: o modo tap do terminal envia o prompt quando a gravação para (consulte
[Ditar um prompt](#dictate-a-prompt)).

A entrada por voz é ditado, não uma conversa: ela produz texto para o prompt
atual. Para uma conversa falada em tempo real com o agente, consulte
[Qwen Live](./qwen-live.md).

## Requisitos

- Um daemon com o Web Shell habilitado (`qwen serve` sem `--no-web`).
- Um modelo de transcrição selecionado em [`voiceModel`](../configuration/settings.md#voicemodel).
  IDs de modelos ASR suportados, por transporte:
  - `qwen3-asr-flash` (com snapshots datados opcionais) — transcrição em lote
    por um endpoint Chat Completions compatível com OpenAI, como o DashScope.
  - `qwen3-asr-flash-realtime`, a família `fun-asr-*realtime` e a
    família `paraformer-realtime-*` (por exemplo `fun-asr-realtime`,
    `paraformer-realtime-v2`) — transcrição em streaming por um WebSocket
    no estilo DashScope derivado do `baseUrl` da rota (`/api-ws/v1/realtime` ou
    `/api-ws/v1/inference`). O endpoint deve atender a esses caminhos WebSocket; um
    gateway HTTP genérico compatível com OpenAI não pode atendê-los. O áudio é capturado
    a 16 kHz, portanto modelos exclusivos de 8 kHz (como `fun-asr-flash-8k-realtime`) não
    correspondem à taxa de captura.
- Ditado por voz habilitado com `general.voice.enabled: true`.
- Um [contexto seguro](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts):
  abra o Web Shell via `localhost` / `127.0.0.1` ou por HTTPS. Navegadores bloqueiam
  o acesso ao microfone em HTTP simples por IP de LAN — consulte
  [HTTPS / TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- Permissão de microfone para o site no seu navegador (e para o navegador nas
  configurações de privacidade do seu sistema operacional).

Os requisitos de daemon, contexto seguro e permissão do navegador acima se aplicam
ao Web Shell. O terminal interativo executa o ditado localmente sem um
daemon, mas ainda precisa de um modelo de voz selecionado e `general.voice.enabled`.

## Configuração

### 1. Adicionar e selecionar um modelo de voz

Se você ainda não tem uma rota compatível com voz, adicione uma em **Settings → Models
→ + Add Model → Custom Provider**, com **Model purpose** definido como **Voice
transcription** (o campo Model purpose existe apenas para o preset Custom Provider):
insira a base URL compatível com OpenAI do provedor e a chave de API, e então o
ID do modelo ASR. Isso registra uma rota exclusiva para voz e mantém seu modelo de
conversa atual; ele **não** seleciona o modelo de transcrição ainda. A
chave de API inserida aqui é armazenada em texto claro no bloco `env` das configurações.

Em seguida, selecione o modelo de transcrição por qualquer um destes caminhos:

- Digite `/model --voice` no composer para abrir o seletor de modelo de voz, ou
  `/model --voice <model-id>` para definir um diretamente.
- A linha **Voice Model** nas Settings abre o mesmo seletor.
- Defina `voiceModel` no `settings.json` (consulte a
  [referência de configurações](../configuration/settings.md#voicemodel)).

Para o DashScope, o `baseUrl` da rota de voz é a raiz compatível com OpenAI
`https://dashscope.aliyuncs.com/compatible-mode/v1`: o modelo em lote chama
Chat Completions ali, e os modelos em streaming derivam seu WebSocket do
mesmo host. A raiz da API de geração de imagens (`.../api/v1`, apresentada pelo
guia [Image Generation](./image-generation.md)) **não** é uma base URL de voz
e quebra ambos os transportes.

O `baseUrl` da rota deve ser HTTPS. Endpoints de loopback (`http://localhost`,
`http://127.0.0.1`, `http://[::1]`) são permitidos, e um endpoint HTTP gerenciado confiável ou
de rede privada pode ser isento listando sua URL completa e exata em
`security.allowedInsecureVoiceBaseUrls` (honrado apenas no escopo user, system ou
system-defaults; consulte a
[referência de configurações](../configuration/settings.md)). Endereços de metadados, link-local
e faixas de transição, e hostnames que resolvem para loopback, permanecem
bloqueados mesmo quando listados.

### 2. Habilitar o ditado

Defina `general.voice.enabled` como `true` no `settings.json` do seu usuário ou workspace:

```json
{
  "general": {
    "voice": {
      "enabled": true,
      "mode": "hold"
    }
  }
}
```

O comando [`/voice`](./commands.md) do terminal gerencia as mesmas configurações
(`/voice hold`, `/voice tap`, `/voice off`, `/voice status`).

Uma vez habilitado, o botão de microfone aparece na barra de ferramentas do composer. Em um
daemon multi-workspace, cada workspace confiável resolve seu próprio modelo de voz e
configurações; workspaces secundários não confiáveis não oferecem entrada por voz.

## Ditar um prompt [#dictate-a-prompt]

- **Modo Hold** (padrão): pressione e segure o botão de microfone, fale e então
  solte para parar.
- **Modo Tap** (`general.voice.mode: "tap"`): clique uma vez para iniciar a gravação,
  clique novamente para parar.

Durante a gravação, o botão exibe uma forma de onda ao vivo e o tempo decorrido; com um
modelo ASR em streaming, o texto parcial da transcrição também aparece ao lado dele. Quando você
para, a transcrição final é inserida no composer — edite-a se necessário,
e então envie como de costume. Se nada for reconhecido, um aviso "No speech detected"
oferece uma nova tentativa; erros de transporte e permissão são exibidos inline com uma ação
de nova tentativa.

No terminal interativo, o modo hold também insere a transcrição sem
enviar. O modo tap se comporta de forma diferente: ele para e **envia** o prompt —
no segundo pressionamento de `Space`, ou automaticamente após silêncio prolongado quando o
backend de áudio suporta detecção de silêncio (o gravador nativo e o SoX suportam; o
fallback `arecord` não, então nele o modo tap grava até você pressionar `Space`
novamente) — assim a execução de ferramentas e prompts de permissão podem começar imediatamente.

## Ajustando a transcrição

Todas as configurações ficam em `general.voice` (consulte a
[referência de configurações](../configuration/settings.md) para os padrões):

| Configuração                       | Efeito                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `general.voice.mode`               | `"hold"` (segure para falar) ou `"tap"` (toque para iniciar, toque novamente para parar).                                                                                      |
| `general.voice.language`           | Idioma falado preferido, por exemplo `"english"` ou `"chinese"`. Vazio detecta automaticamente.                                                                                |
| `general.voice.keytermsFile`       | Caminho para um arquivo de termos-chave (um termo por linha, comentários `#`) que adiciona termos de domínio à lista de viés de reconhecimento. Apenas escopo user/system; o conteúdo é enviado ao provedor ASR. |
| `general.voice.refineTranscript`   | Limpa a transcrição com o modelo rápido antes de inseri-la (padrão ativado). Apenas terminal interativo; o Web Shell insere a transcrição do ASR sem alterações.                |

Em cada ditado `qwen3-asr-*`, um vocabulário de desenvolvedor integrado (termos como
`Qwen`, `MCP`, `grep`, `TypeScript`) é enviado ao provedor ASR para orientar
o reconhecimento; seu arquivo de termos-chave adiciona termos por cima. O arquivo usa como padrão
`.qwen/voice-keyterms.txt` quando presente, é lido apenas em workspaces confiáveis,
e se aplica apenas a modelos ASR do Qwen. A configuração `keytermsFile` é honrada
apenas nas configurações user/system (um valor de workspace é ignorado), e o conteúdo do arquivo
é enviado ao provedor junto com a lista integrada.

No terminal interativo, o refinamento da transcrição remove palavras de preenchimento e
corriga erros de reconhecimento preservando o significado. Ele usa fallback para a transcrição
bruta em caso de falha e é ignorado quando nenhum modelo rápido está configurado. O Web
Shell não refina transcrições.

## Solução de problemas

- **Sem botão de microfone** — `general.voice.enabled` está desativado, ou o daemon não
  anuncia o recurso de voz (por exemplo quando a superfície HTTP ACP está
  desabilitada com `QWEN_SERVE_ACP_HTTP=0`).
- **"Microphone needs a secure context"** — abra o Web Shell via
  `localhost`/`127.0.0.1` ou configure [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access).
- **"Microphone blocked"** — permita o microfone para o site (ícone de câmera/cadeado na barra de endereços)
  e para o navegador nas configurações de privacidade do seu sistema operacional.
- **"No voice model is configured for this workspace"** — selecione um modelo com
  `/model --voice` ou o seletor das Settings.
- **"must use an https baseUrl" / "must not use a private-network baseUrl"** —
  o endpoint da rota de voz é HTTP em texto claro ou está em uma rede privada. Use
  HTTPS ou um endereço de loopback, ou adicione a URL completa e exata do endpoint em
  `security.allowedInsecureVoiceBaseUrls` (apenas escopo user, system ou
  system-defaults). Endereços de metadados, link-local e faixas de transição, e
  hostnames que resolvem para loopback, permanecem bloqueados mesmo quando listados.
- **"Streaming voice transcription requires native audio capture"
  (terminal)** — os modelos ASR em streaming precisam do gravador nativo.
  Instale/recompile `@qwen-code/audio-capture`, ou troque `voiceModel` para
  `qwen3-asr-flash` para transcrição em lote.
- **Deployments remotos** — o WebSocket de voz precisa de uma entrada
  `--allow-origin` explícita em algumas configurações de proxy; consulte
  [Modo daemon](../qwen-serve.md).

## Relacionado

- [Qwen Live](./qwen-live.md) — conversas por voz em tempo real.
- [Model Providers](../configuration/model-providers.md) — rotas de provedores e
  credenciais.
- [Referência de configurações](../configuration/settings.md) — `voiceModel` e
  `general.voice.*`.
