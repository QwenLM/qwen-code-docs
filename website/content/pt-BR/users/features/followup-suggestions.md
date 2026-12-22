# Sugestões de Acompanhamento

O Qwen Code pode prever o que você deseja digitar em seguida e exibir como texto de placeholder na área de entrada. Esse recurso utiliza uma chamada de LLM para analisar o contexto da conversa e gerar uma sugestão natural para o próximo passo.

Esse recurso funciona de ponta a ponta tanto no CLI quanto na Web Shell. A geração é automática e ocorre no lado do servidor: após cada turno concluído corretamente (o motivo de parada `end_turn` do daemon — um turno `cancelled`, `refusal`, `max_tokens` ou `max_turn_requests` não recebe sugestão), o daemon emite a sugestão no stream da sessão (ativado por padrão; defina `ui.enableFollowupSuggestions` como `false` para desativar), e o composer da Web Shell já conecta o hook `useDaemonFollowupSuggestion`, então as sugestões são exibidas e aceitas sem necessidade de configuração adicional no host.

## Como Funciona

Após o Qwen Code terminar de responder, uma sugestão aparece como texto de placeholder atenuado na área de entrada após um breve atraso (~300ms). Por exemplo, após corrigir um bug, você pode ver:

```
> run the tests
```

A sugestão é gerada enviando o histórico da conversa ao modelo, que prevê o que você digitaria naturalmente a seguir. Se a resposta contiver uma dica explícita (por exemplo, `Tip: type post comments to publish findings`), a ação sugerida é extraída automaticamente.

## Aceitando sugestões no CLI

| Tecla          | Ação                                            |
| -------------- | ----------------------------------------------- |
| `Tab`          | Aceitar a sugestão e preenchê-la na entrada      |
| `Enter`        | Aceitar a sugestão e preenchê-la na entrada      |
| `Right Arrow`  | Aceitar a sugestão e preenchê-la na entrada      |
| Qualquer digitação    | Descartar a dica embutida única e digitar normalmente (chips de múltiplas opções permanecem visíveis até o envio) |

`Enter` preenche a entrada em vez de enviar, portanto, aceitar um comando slash sugerido (ex.: `/clear`) nunca é executado automaticamente — você mesmo o envia com um segundo `Enter`.

## Sugestões únicas na Web Shell

No desktop, pressione `Tab` ou `Right Arrow`, ou clique no texto sugerido, para preencher o editor sem enviar. Você pode editá-lo antes de enviar. Enviar e `Enter` enviam apenas seu rascunho, nunca a previsão. Por exemplo, se você digitar `run` e ver `run the tests`, pressionar `Enter` envia `run`. Um rascunho vazio não pode enviar uma sugestão. Tags e anexos ainda funcionam sem texto digitado.

A conclusão por teclado requer uma dica visível, um cursor no final do rascunho e nenhuma seleção. No touch, quando a digitação oculta a sugestão, a seta direita da linha de edição move o cursor em vez de completar o rascunho.

Use a barra de tarefas acima do composer para abrir detalhes de PR, conflitos locais ou subtarefas com falha. Use as teclas de seta esquerda e direita para mover entre tarefas e atalhos. Dispensar sugestões de status deixa suas tarefas e sugestão embutida disponíveis. Prompts de PR aparecem na barra compacta acima do composer, enquanto rascunhos de subtarefas permanecem abaixo da resposta e preenchem um rascunho editável. Enquanto ações de status estiverem disponíveis, a lista ordenada de sugestões do modelo permanece oculta sem descartar o grupo de sugestões em cache.

Pressionar `Escape` fecha primeiro um menu ` @` ou slash aberto. Com nenhum menu aberto, dispensa o grupo de sugestões do modelo atual (tanto o texto fantasma embutido quanto a lista de opções) sem alterar seu rascunho ou anexos. Um grupo dispensado explicitamente não é restaurado na mesma aba.

## Chips de acompanhamento clicáveis

Na Web Shell, defina `ui.followupSuggestionCount` como `2` ou `3` para exibir opções de acompanhamento para aquele turno abaixo da resposta mais recente do assistente, ordenadas da mais provável para a menos provável. No desktop, a primeira opção também é oferecida como a conclusão cinza embutida enquanto seu rascunho ainda corresponder a ela, e a lista de chips mostra apenas as alternativas restantes:

- Com um rascunho vazio ou correspondente, pressione `Tab` ou `Right Arrow`, ou clique na conclusão cinza, para preencher a primeira opção no editor. Se seu rascunho não corresponder mais à primeira opção, a primeira opção retorna à lista para que permaneça visível.
- Selecione uma sugestão para colocar o texto completo no composer. Você também pode focá-la e pressionar `Enter` ou `Space`. Em dispositivos touch, selecionar uma sugestão abre o composer se ele estiver recolhido.
- Se você já tiver um rascunho, a sugestão começa em uma nova linha após ele. Seu texto existente, tags e anexos permanecem no lugar. Revise o rascunho combinado antes de enviá-lo. Sugestões deixam o modo shell e rascunhos começando com `!` ou `/` inalterados.
- Atalhos de PR na barra compacta do composer preenchem as instruções completas, incluindo a URL do PR. Nos detalhes separados do cabeçalho do PR, selecionar o rótulo ainda envia o prompt e o lápis abre uma pré-visualização.
- Digitar não oculta a lista. Se você retornar à sessão ou recarregar a página na mesma aba dentro de 30 minutos de a lista ter aparecido pela primeira vez, a Web Shell pode restaurar uma lista em cache sem outra chamada de modelo. Você ainda deve estar usando o mesmo servidor, credenciais e workspace, e a lista ainda deve corresponder à resposta em primeiro plano concluída mais recente. Listas usadas ou dispensadas não retornam. Apenas os prompts que você enviar aparecem no histórico de prompts.
- Cada chip tem de 2 a 80 caracteres sem limite de contagem de palavras; comandos slash (`/`) e shell (`!`) nunca são emitidos como chips clicáveis, para que um único clique não possa executar um comando automaticamente.
- `1` (o padrão) mantém a sugestão embutida única (ou o único chip de preenchimento tocável em touch).

O valor é limitado a `1`–`3`; um valor fracionário é arredondado para baixo.

### Em dispositivos touch

Celulares e tablets usam o composer de textarea simples com controles de sugestão específicos para touch. Lá, a sugestão aparece como um único chip tocável acima da entrada, mostrando o texto sugerido com um ícone de inserção; a linha de edição não carrega nenhuma tecla específica de acompanhamento:

- Toque no chip para preencher a sugestão na entrada, depois edite ou envie você mesmo — a mesma semântica de preencher-não-enviar do Tab no desktop.
- Toque no botão de dispensar do chip para ignorar a sugestão; dispensar nunca move o foco para a entrada nem abre o teclado.
- Enviar nunca preenche ou envia uma previsão, mesmo para comandos slash. Toque no chip único ou use a tecla → da linha de edição para preencher uma sugestão, depois revise o rascunho antes de enviar. Um comando totalmente digitado ainda funciona como de costume.
- O chip é ocultado assim que você começa a digitar.
- No touch, um grupo de sugestões mostra inicialmente a primeira opção abaixo da resposta. Use o chevron para ver as demais, ou o × para dispensar o grupo inteiro sem enviar.
- A entrada mantém seu placeholder comum enquanto o chip é exibido, então o texto da sugestão aparece apenas uma vez; no desktop, ela continua aparecendo como placeholder e texto fantasma. No editor expandido em tela cheia, a sugestão aparece como placeholder dessa textarea enquanto seu rascunho está vazio.
- No layout touch avançado, a linha de edição também oferece teclas de cursor: cima/baixo movem entre as linhas que você vê na tela (incluindo linhas com quebra suave), mantêm sua coluna em linhas curtas e rolam rascunhos longos para manter o cursor visível; direita move um caractere inteiro — nunca dividindo um emoji — ou aceita a sugestão visível quando ainda há texto a adicionar, exatamente como a seta direita no desktop; uma tecla slash insere `/` sem sair do teclado de letras. Elas pausam enquanto uma composição IME está ativa.

## Quando as Sugestões Aparecem

O CLI interativo e o daemon decidem isso separadamente, e eles não aplicam as mesmas condições: o CLI controla a geração em si, enquanto o daemon controla no lado do servidor para cada cliente conectado à sessão.

Ambos os lados requerem todas as seguintes condições:

- O modelo respondeu pelo menos uma vez, mesmo que a primeira resposta contenha apenas texto
- O modo de aprovação não está definido como `plan`
- O recurso está habilitado (ativado por padrão — defina `ui.enableFollowupSuggestions` como `false` para desativá-lo)

O CLI interativo adicionalmente requer:

- A sessão é interativa — o CLI nunca gera sugestões em seu próprio modo não interativo ou SDK
- O modelo concluiu sua resposta (não durante o streaming)
- Não há erros na resposta mais recente
- Nenhum diálogo de confirmação está pendente (ex.: confirmação do shell, permissões). Um renderizador lê esse estado diretamente; o outro controla com base em suas próprias chamadas de ferramenta pendentes e não consegue ver um diálogo do shell aberto no meio do turno, então uma sugestão ainda pode ser gerada por trás dele. Nada é exibido nesse caso — o composer é desmontado enquanto o diálogo está ativo — então o custo é a chamada de geração daquele turno, não uma sugestão que você possa acionar por engano.

O daemon adicionalmente requer:

- O turno terminou corretamente, ou seja, seu motivo de parada é `end_turn` — um turno cancelado, recusado ou truncado não recebe sugestão
- Os turnos automáticos não estão sendo retidos pelo todo stop guard, e nenhum prompt enfileirado está aguardando execução
- A entrada mais recente no histórico da conversa é uma resposta do modelo
- Um canal não enviou o turno: um turno de um canal, incluindo um entregue a uma sessão vinculada a um pull request, não recebe sugestão

Como a geração no lado do daemon ocorre para cada cliente conectado à sessão, ela também ocorre para clientes que não conseguem exibir o resultado. Um cliente assim — um consumidor headless ou SDK de uma sessão do daemon, que não é o modo não interativo do CLI mencionado acima — deve definir `ui.enableFollowupSuggestions` como `false` para evitar o custo de LLM por turno para uma saída que descarta.

As sugestões são descartadas automaticamente quando:

- Você começa a digitar (apenas dica embutida única)
- Você envia um novo prompt ou um novo turno em primeiro plano começa (notificações em segundo plano não dispensam a lista)
- A sugestão é aceita

## Modelo Rápido

Por padrão, as sugestões usam o mesmo modelo da sua conversa principal. Para sugestões com menor latência, configure um modelo rápido dedicado:

### Via comando

```
/model --fast qwen3-coder-flash
```

Ou use `/model --fast` (sem um nome de modelo) para abrir um diálogo de seleção.

### Via settings.json

```json
{
  "fastModel": "qwen3-coder-flash"
}
```

O modelo rápido é usado para sugestões de prompt e execução especulativa. Quando não configurado, o modelo da conversa principal é usado como fallback.

> **Nota de custo:** Um modelo rápido reduz a latência, mas nem sempre reduz o custo. A geração de sugestões reutiliza o cache de prefixo da sua conversa (via `ui.enableCacheSharing`, ativado por padrão) — mas um cache de prefixo é por modelo. Apontar `fastModel` para um modelo diferente bifurca para um cache separado, de modo que todo o histórico da conversa é re-faturado como entrada não cacheada no modelo rápido. Em conversas longas, o padrão (modelo principal + cache compartilhado) pode ser **mais barato** do que um modelo rápido, já que a maior parte do histórico é cobrada à taxa descontada de cache. Defina `fastModel` quando a latência importar mais que o custo por turno.

O modo thinking/reasoning é desabilitado automaticamente para todas as tarefas em segundo plano (geração de sugestões e especulação), independentemente da configuração de pensamento do seu modelo principal. Isso evita desperdiçar tokens com raciocínio interno que não é necessário para essas tarefas.

## Configuração

Estas configurações podem ser definidas em `settings.json`:

| Configuração                     | Tipo    | Padrão | Descrição                                                                         |
| -------------------------------- | ------- | ------ | --------------------------------------------------------------------------------- |
| `ui.enableFollowupSuggestions`   | boolean | `true`  | Habilitar ou desabilitar sugestões de acompanhamento                               |
| `ui.followupSuggestionCount`     | number  | `1`     | Número de opções de acompanhamento na Web Shell (`1` embutido, `2`–`3` chips)        |
| `ui.enableCacheSharing`          | boolean | `true`  | Usar consultas bifurcadas com cache para reduzir custo (experimental)              |
| `ui.enableSpeculation`           | boolean | `false` | Executar sugestões especulativamente antes do envio (experimental)                |
| `fastModel`                      | string  | `""`   | Modelo para sugestões de prompt e execução especulativa                           |

### Exemplo

```json
{
  "fastModel": "qwen3-coder-flash",
  "ui": {
    "enableFollowupSuggestions": true,
    "enableCacheSharing": true
  }
}
```

## Monitoramento

O uso do modelo de sugestão aparece na saída de `/stats`, mostrando os tokens consumidos pelo modelo rápido para geração de sugestões.

O modelo rápido também é mostrado na saída de `/about` em "Fast Model".

## Qualidade das Sugestões

As sugestões passam por filtros de qualidade para garantir que sejam úteis:

- Devem ter de 2 a 12 palavras (CJK: de 2 a 30 caracteres), no máximo 100 caracteres no total. Textos em tailandês, laosiano, khmer e birmanês escritos sem espaços são contados por segmentação de palavras por dicionário (até 12 palavras), e textos em tibetano e dzongkha escritos sem espaços são contados por segmentação de sílabas (até 20 sílabas). Em builds Node sem ICU completo, essas janelas de segmentação são substituídas por limites de caracteres (60 caracteres para tailandês, laosiano, khmer e birmanês; 80 caracteres para tibetano e dzongkha)
- São instruídas a evitar frases avaliativas ("parece bom", "obrigado") em todos os idiomas; o filtro determinístico rejeita frases avaliativas comuns em inglês
- São instruídas a evitar voz de IA ("Deixe-me...", "Eu vou...") em todos os idiomas; o filtro determinístico rejeita prefixos comuns de voz de IA em inglês
- Não podem ter múltiplas frases ou conter formatação (markdown, quebras de linha)
- Não podem ser metacomentários ("nada a sugerir", "silêncio")
- Não podem ser mensagens de erro ou rótulos prefixados ("Sugestão: ...")
- Em scripts delimitados por espaços, sugestões de uma palavra só são permitidas para comandos comuns (yes, commit, push, etc.). Uma palavra ou sílaba em tailandês, laosiano, khmer, birmanês, tibetano ou dzongkha é permitida
- Comandos slash (ex.: `/commit`) são sempre permitidos como sugestões de uma palavra
