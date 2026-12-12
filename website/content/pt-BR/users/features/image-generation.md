# Geração de imagens

O Qwen Code inclui a ferramenta integrada `image_gen` que transforma um prompt de texto em
uma imagem PNG usando um modelo de imagem configurado. Peça uma imagem em uma
conversa — "desenhe um pôster para nossa festa de lançamento" — e o agente chama a ferramenta, salva
o resultado no workspace e o exibe para você. No Web Shell, as imagens
geradas aparecem como artefatos no painel Artifacts.

A ferramenta requer um modelo de imagem selecionado; também está indisponível em sessões `--bare`
ou `--safe-mode` e quando `tools.executionSandbox` está configurado.

## Configuração

### 1. Configure uma rota compatível com geração de imagens

A geração de imagens usa uma rota de [`modelProviders`](../configuration/model-providers.md)
marcada com `supportsImageGeneration: true` (ou o legado
`imageOnly: true`). A rota deve declarar um `baseUrl` HTTPS explícito
sem credenciais, query ou fragment, e um `envKey` não vazio; a chave da API
é lida dessa variável de ambiente. Endpoints de imagem compatíveis com DashScope
e MiniMax (`api.minimax.io` / `api.minimaxi.com`) são suportados.

A ferramenta adiciona o caminho de geração por conta própria, então insira a raiz da API como
`baseUrl`: para DashScope use `https://dashscope.aliyuncs.com/api/v1` — o
endpoint de chat `compatible-mode/v1` **não** é uma URL base de imagem e falha com
HTTP 404. Para MiniMax use `https://api.minimax.io/v1` (ou
`https://api.minimaxi.com/v1`).

O caminho mais fácil no Web Shell é **Settings → Models → + Add Model →
Custom Provider**, com **Model purpose** definido como **Image generation**: insira
o endpoint e a chave da API, depois o id do modelo. O campo Model purpose existe
apenas para o preset Custom Provider; o preset Alibaba/DashScope não o oferece,
e o preset MiniMax já inclui rotas de imagem. Adicionar um modelo de imagem
mantém o modelo de conversa atual.

### 2. Selecione o modelo de imagem

Qualquer um destes caminhos define [`imageModel`](../configuration/settings.md#imagemodel):

- A linha **Image Model** nas configurações abre um seletor de rotas compatíveis com geração de imagens
  (incluindo uma opção **Disabled**).
- `/model --image <model-id>` no terminal.
- `imageModel` no `settings.json`.

O composer do Web Shell não implementa `/model --image`; use o seletor
de configurações nesse caso.

Uma rota pode exercer ambos os papéis: com `supportsImageGeneration: true` e sem
`imageOnly`, ela continua selecionável como modelo de conversa e como modelo
de imagem. `imageOnly: true` reserva a rota para geração de imagens e a oculta
dos seletores de modelo comuns. Consulte
[Image generation routes](../configuration/model-providers.md#rotas-de-geração-de-imagens)
para a configuração completa.

## Gerar uma imagem

Peça em linguagem natural; o agente escreve o prompt e chama `image_gen`.
A ferramenta pede permissão por padrão, como outras ferramentas de execução.

Você pode solicitar uma proporção específica — a ferramenta aceita um tamanho opcional no
formato `width*height`, por exemplo `1536*864`. A contagem total de pixels deve estar
entre `512*512` e `2048*2048`.

Cada imagem gerada é:

- salva em `.qwen/generated-images/<session>/<uuid>.png` dentro do workspace;
- registrada como um artefato do workspace ("Generated image"), visível no painel
  Artifacts do Web Shell;
- reintegrada ao modelo de conversa quando esse modelo aceita entrada de imagem, para que
  o agente possa inspecionar sua própria saída e iterar sobre a solicitação.

## Solução de problemas

- **`image_gen` não é oferecido / o agente não consegue gerar imagens** —
  `imageModel` deve resolver para exatamente uma rota compatível com geração de imagens
  (uma rota `fastOnly` ou `voiceOnly` não se qualifica) com um `envKey`
  não vazio e um `baseUrl` HTTPS simples — sem credenciais, query ou
  fragment. Um seletor vazio ou não analisável, zero ou várias rotas
  correspondentes, ou qualquer campo ausente ou inválido deixa a ferramenta não
  registrada, sem mensagem de erro. Uma regra de negação de ferramenta inteira
  (incluindo `tools.disabled`) também remove a ferramenta antes do registro. Se o
  modelo era válido quando a sessão começou e é invalidado depois,
  a chamada de ferramenta falha com "Image generation is not configured with
  a valid endpoint".
- **"Image generation requires the … environment variable"** — o `envKey`
  da rota não está definido no ambiente do daemon (ou no bloco `env` do
  `settings.json`).
- **"Image generation failed with HTTP 404"** — o `baseUrl` da rota não é
  a raiz da API que a ferramenta espera. Para DashScope use
  `https://dashscope.aliyuncs.com/api/v1`, não o endpoint de chat `compatible-mode/v1`.
- **"Image generation returned an image URL that is not a safe public HTTPS
  URL"** — a solicitação de geração teve sucesso, mas a URL de download que o
  endpoint retornou é recusada: deve ser HTTPS, não conter credenciais e
  resolver para um endereço público (localhost e hosts de rede privada são
  recusados). Esta verificação é incondicional; gateways self-hosted ou
  internos de VPC devem retornar uma URL de imagem HTTPS pública.
- **O modelo não aparece no seletor** — a rota precisa de
  `supportsImageGeneration: true` (ou `imageOnly: true`); o suporte a entrada de imagem
  (`capabilities.vision`) sozinho não qualifica uma rota. O seletor também
  lista apenas rotas em um escopo de configurações gravável (usuário, ou workspace quando
  confiável) cuja combinação de tipo de autenticação/id/URL base seja única, então uma
  rota com escopo System ou duplicada está ausente mesmo sendo compatível com geração de imagens. No
  terminal, `/model --image <model-id>` resolve uma rota única do
  registro (incluindo as com escopo System); um id duplicado é recusado
  também — execute `/model --image` sem argumento e escolha o endpoint
  exato.

## Relacionados

- [Model Providers — Image generation routes](../configuration/model-providers.md#rotas-de-geração-de-imagens)
- [Settings reference — imageModel](../configuration/settings.md#imagemodel)
- [Commands — /model](./commands.md)
