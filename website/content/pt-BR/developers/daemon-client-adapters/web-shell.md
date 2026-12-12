# Adaptador do Daemon Web Shell

## Objetivo

Clientes de chat web e terminal web devem consumir o `qwen serve` por meio
das APIs HTTP/SSE do daemon e renderizar uma transcrição no lado do cliente.
Integrações nativas de TUI local, canal e IDE mantêm seus caminhos padrão
existentes por enquanto.

## Terminologia da interface

Esta atualização de terminologia cobre o heading do workspace na sidebar e os rótulos de criação/gerenciamento de workspace, as ações comuns de criação de sessão (incluindo a visão geral do workspace e a ação compartilhada de linha do workspace Managed), o heading Recent e o escopo Memory do workspace. Nessas superfícies, os rótulos usam **Workspaces / 工作区**, **New session / 新建会话** e **Recent / 最近**;
uma única entrada baseada em diretório usa **Workspace / 工作区**. O escopo Memory usa **Workspace / 工作区级**, mantendo o sufixo chinês de nível de escopo.

Esta não é uma migração de terminologia em todo o produto. A documentação existente das páginas de agente gerenciado e dos diálogos de registro (incluindo 工作空间), a aba **Tasks / 任务** de origem de sessão, dicas de execução de workspace, dicas de host offline e outros textos de ajuda de sessão mantêm sua redação atual. Rótulos de Agent, Skills, Workflow, MCP e escopo de aprovação estão fora desta atualização. Tarefas agendadas, itens de todo, execuções de agente/ferramenta, projetos de serviços externos e Git worktrees mantêm seus significados de domínio. O grupo **No-workspace sessions / 无工作区会话** mantém seu nome e posicionamento; sua nomenclatura e hierarquia são trabalhos de acompanhamento separados.

As chaves de tradução existentes, campos de SDK/API, identificadores armazenados, chaves de configuração e lógica de runtime permanecem inalterados. Valores DOM derivados de rótulos mudam, incluindo `aria-label` de diálogos, `data-web-shell-dialog-title` e nomes acessíveis de botões. A automação que casa com o texto antigo deve atualizar seus seletores; por exemplo, o título do diálogo agora é **Add workspace**, não **Add Workspace**. O trigger da sidebar, o heading do diálogo e o botão de submit não-navegação todos usam **Add workspace**; delimite seletores de diálogo baseados em texto de escopo para `[data-web-shell-dialog]` para distingui-los do trigger de fundo. O heading Recent e seu nome de região continuam compartilhando a mesma chave de tradução; um rótulo de região descritivo separado está fora desta atualização apenas de cópia.

## Cabeçalhos de categoria da sidebar

Pinned, Workspaces, No-workspace sessions e Recent são categorias peer recolhíveis. Seus cabeçalhos ativos na sidebar usam a mesma altura, espaçamento, texto silenciado e chevron de expansão ao final, incluindo regras de revelação no hover e foco de teclado. No-workspace sessions mantém sua preferência de expansão salva independente e comportamento de busca. Seu cabeçalho nas configurações de Archived mantém a apresentação de entrada de workspace.

Comparação no Chromium com respostas simuladas do daemon (hover na categoria recolhida No-workspace sessions):

| Antes                                                                      | Depois                                                                  |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Cabeçalho de entrada de Workspace](../../assets/sidebar-category-header-before.png) | ![Cabeçalho de categoria peer](../../assets/sidebar-category-header-after.png) |

## Contrato de UI Compartilhado

Use as exportações de UI do daemon do SDK TypeScript como limite comum:

```ts
import {
  DaemonClient,
  DaemonSessionClient,
  createDaemonTranscriptStore,
  normalizeDaemonEvent,
} from ' @qwen-code/sdk/daemon';
```

A divisão é:

- `DaemonClient` lida com as rotas HTTP do daemon.
- `DaemonSessionClient` é responsável pela criação/anexação de sessão e replay de SSE.
- `normalizeDaemonEvent()` converte eventos de rede do daemon em eventos de UI.
- `createDaemonTranscriptStore()` reduz eventos de UI em blocos de transcrição.

Clientes React podem usar o binding exportado pelo Web Shell:

```tsx
import {
  DaemonSessionProvider,
  useActions,
  useConnection,
  usePendingPermissions,
  useTranscriptBlocks,
} from ' @qwen-code/web-shell/daemon-react-sdk';
```

Formato mínimo React:

```tsx
function App() {
  return (
    <DaemonSessionProvider baseUrl="http://127.0.0.1:4170">
      <Transcript />
      <PromptBox />
    </DaemonSessionProvider>
  );
}

function Transcript() {
  const blocks = useTranscriptBlocks();
  return blocks.map((block) => <RenderBlock key={block.id} block={block} />);
}
```

O provider cria ou anexa uma sessão do daemon, assina o SSE, mantém o último
id de evento no `DaemonSessionClient` e reconecta o stream por padrão.
Chamadores podem desativar isso com `autoReconnect={false}` para testes ou
gerenciamento personalizado de conexão.

### Excluindo sessões selecionadas

O Session Overview suporta a exclusão de mais de 100 sessões selecionadas. Ele agrupa a seleção por workspace proprietário e envia requisições sequenciais de no máximo 100 IDs de sessão através do cliente de cada workspace. Exclusões bem-sucedidas são contabilizadas mesmo se uma requisição posterior falhar, incluindo a limpeza de uma sessão atual excluída, enquanto a falha é mostrada no overview.

O tamanho do lote segue a validação compartilhada de requisição de 100 IDs do daemon para exclusão e arquivamento de sessões, incluindo rotas qualificadas por workspace. Durante a exclusão, falhas por sessão e por requisição são retidas entre lotes e workspaces, independentemente da ordem. Uma requisição rejeitada interrompe os lotes restantes em seu workspace; outros grupos de workspace ainda são processados.

### Removendo anexos do compositor

No compositor do Web Shell desktop, quando o corpo do texto está vazio e o cursor
está no início sem seleção, Backspace ou Delete primeiro remove uma tag de
contexto removível usando a ordem existente dessa tecla. Se nenhuma tag de
contexto removível permanecer, remove o último anexo de arquivo ou a última
imagem colada quando não há arquivos. Anexos de arquivo e imagem são mantidos
enquanto o corpo do texto não estiver vazio. Anexos também podem ser removidos
usando seus botões individuais de remoção.

## Formas de Implantação no Navegador

### POC Local de Mesma Origem

Uma página servida pelo daemon pode chamar o daemon diretamente porque a página
e a API compartilham a mesma origem. Esta é a forma preferida de POC inicial
para validação de chat web e terminal web locais.

### Chat Web / Terminal Web Remoto

Um app web remoto de produção deve normalmente falar com um backend-for-frontend.
O BFF é dono da URL do daemon, token, roteamento de workspace e metadados de
sessão, e encaminha eventos de app seguros para o navegador. Isso mantém os
tokens bearer fora do armazenamento do navegador e permite que a implantação
decida qual daemon/workspace um usuário tem permissão de acessar.

### Navegador Local Contra Daemon Local

Um servidor de desenvolvimento local separado está em origem cruzada com
`qwen serve`; ele deve fazer proxy das rotas do daemon pela mesma origem ou
ser servido pelo daemon. O daemon rejeita intencionalmente requisições de
`Origin` arbitrárias do navegador.

## Responsabilidades de Renderização

O Web Shell destaca tokens slash no início de linhas, como `/review`, nas
mensagens do usuário com o mesmo tratamento azul e negrito do compositor.
O destaque é derivado do texto gravado, portanto também se aplica ao reabrir
uma sessão. É um indício de sintaxe, não confirmação de que um comando existe
ou foi executado. O texto da mensagem, URLs clicáveis e chips de referência
anotados são preservados.

O modelo de transcrição compartilhado é semântico, não visual. Clientes de UI
decidem como renderizar:

- blocos de mensagens de usuário e assistente
- blocos de pensamento recolhidos
- cartões de status de ferramenta
- blocos de saída do shell
- controles de requisição de permissão
- blocos de status/erro/debug

O terminal web é um renderizador semântico nativo do navegador. Deve parecer
e ter a sensação de um terminal com layout monoespaçado, histórico de scroll,
entrada de prompt, atalhos e blocos de streaming, mas não é um proxy PTY bruto
e não requer renderização Ink no lado do servidor.

## Segurança de Mesclagem

- O TUI nativo do `qwen` permanece direto e inalterado.
- Caminhos `--acp`, de canal e de IDE permanecem inalterados por padrão.
- O núcleo de UI do SDK é aditivo.
- O binding React do Web Shell é opcional e só executa em clientes que o
  importam.
- Código removido do spike de TUI do daemon não deve ser tratado como uma
  migração de produto.

## Próximos Passos

- Manter o Web Shell servido pelo daemon e o comportamento do host de IDE
  incorporado alinhados.
- Continuar construindo renderizadores de chat e terminal de primeira classe
  sobre blocos de transcrição.
- Adicionar eventos tipados mais ricos apenas onde os eventos existentes do
  daemon são de nível baixo demais para comportamento estável de UI no
  navegador.
- Considerar um pacote dedicado ` @qwen-code/daemon-ui-core` se consumidores
  fora do SDK precisarem do núcleo de UI como dependência independente.
