# Use o Qwen Code no celular ou tablet


Inicie o Qwen Code no seu computador e continue no celular. Envie tarefas, acompanhe o progresso e aprove alterações no navegador. Seu computador executa as ferramentas e mantém os arquivos do projeto.

## Antes de começar

1. Conecte ambos os dispositivos à mesma rede Wi-Fi privada confiável.
2. [Configure o Qwen Code](./quickstart.md) no computador. Execute `qwen` no seu projeto, verifique se um modelo responde e saia da sessão interativa. O pareamento não configura um modelo.
3. Escolha **uma** opção abaixo. Se o seu celular já abre o Web Shell via HTTPS sem aviso, [adicione-o à tela inicial](#adicione-o-qwen-code-à-tela-inicial).

| No Wi-Fi       | [Testar HTTP](#testar-http) | [Configurar HTTPS](#configurar-https) |
| -------------- | --------------------------- | ------------------------------------- |
| Pareamento QR  | Sim                         | Sim                                   |
| Criptografia   | Não                         | Sim                                   |
| Microfone      | Bloqueado                   | Com permissão                         |
| Service worker | Bloqueado                   | Suportado                             |
| Certificado    | Nenhum                      | Confiado pelo celular                 |

> Mantenha o código QR e o link de pareamento em sigilo. Qualquer pessoa que os tiver pode executar comandos no seu computador. Não compartilhe capturas de tela ou logs que os contenham. Não encaminhe a porta para a internet.

## Testar HTTP

O HTTP envia o token e seus dados sem criptografia. Para um teste breve em uma rede confiável, execute isto no diretório do projeto:

```sh
qwen serve --local-control
```

Se for solicitado a escolher uma rede, execute `qwen serve --local-control --local-control-address 192.168.1.42` com o endereço IPv4 Wi-Fi do seu computador. Não adicione `--hostname 0.0.0.0`. O Local Control abre seu próprio listener.

[Escaneie e verifique a conexão](#escaneie-e-verifique-a-conexão). Para uso regular, mude para HTTPS.

## Configurar HTTPS

Você pode começar por aqui sem executar o HTTP primeiro. O Web Shell inclui um progressive web app (PWA). Você não precisa de um servidor separado.

### Criar um certificado no computador

Encontre seu endereço IPv4 Wi-Fi nos detalhes de rede no macOS, com `ipconfig` no Windows ou com `ip -4 addr` no Linux. Evite endereços de VPN. Se possível, reserve o endereço no seu roteador.

[Instale o mkcert](https://github.com/FiloSottile/mkcert#installation). No macOS com Homebrew, execute `brew install mkcert`. Abra um terminal no seu projeto. Defina `LAN_IP` com o seu endereço usando **um** destes comandos:

- Bash ou Zsh: `LAN_IP=192.168.1.42`
- PowerShell: `$LAN_IP = '192.168.1.42'`

Use o mesmo terminal para o restante da configuração. Mantenha as chaves fora do seu projeto.

```sh
mkdir "$HOME/qwen-mobile"
mkcert -install
mkcert -cert-file "$HOME/qwen-mobile/serve.pem" -key-file "$HOME/qwen-mobile/serve-key.pem" localhost 127.0.0.1 "$LAN_IP"
mkcert -CAROOT
```

`mkcert -install` solicita confiança para uma autoridade certificadora (CA) local no computador. Pode exigir aprovação do administrador. O último comando imprime o diretório da CA.

### Confiar no certificado no celular

O celular precisa da sua própria configuração de confiança. Uma CA confiável pode emitir certificados para outros sites também. Instale apenas uma CA que você controla. Transfira **apenas `rootCA.pem`** do diretório da CA por um canal confiável como um cabo USB ou AirDrop. Nunca compartilhe `rootCA-key.pem` ou `serve-key.pem`.

- **iPhone ou iPad:** Abra o certificado e permita o download do perfil. Em **Ajustes → Geral → Gerenciamento de VPN e Dispositivos**, selecione o perfil baixado e instale-o. Depois vá em **Ajustes → Geral → Sobre → Ajustes de Confiabilidade de Certificados**. Ative a confiança total para esse certificado raiz.
- **Android:** Nas Configurações, pesquise **Instalar um certificado**. Escolha **Certificado CA**, confirme sua identidade e selecione o arquivo. Se o seletor de arquivos ocultar arquivos `.pem`, renomeie uma cópia para `rootCA.crt`. Os nomes dos menus variam por dispositivo.

Se sua organização bloquear a instalação de CAs, peça ao administrador um endpoint HTTPS confiável. Não ignore avisos de certificado.

### Iniciar HTTPS

Se você executou o teste HTTP, aguarde as tarefas terminarem e pressione `Ctrl+C` nesse terminal de teste. No terminal onde você definiu `LAN_IP`, execute:

```sh
qwen serve --local-control --local-control-address "$LAN_IP" --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem"
```

## Escaneie e verifique a conexão

1. Mantenha o terminal aberto. Escaneie o código QR atual do **Local Control** com a câmera do celular. Abra o link no Safari ou Chrome. Use o endereço e porta exibidos, não `localhost` (o celular em si).
2. **Para HTTPS**, verifique se o endereço começa com `https://` e o navegador não mostra aviso de certificado.
3. **Verifique a conexão:** Confirme o projeto selecionado na caixa de mensagem.
4. **Verifique o modelo:** Envie **Reply with OK. Do not use tools.** Procure a resposta abaixo da sua mensagem.

![Modelo de teste respondendo OK em uma viewport de celular simulada](../assets/qwen-serve-mobile/phone.png)

## Adicione o Qwen Code à tela inicial

Use a página HTTPS confiável. Se você testou HTTP, [configure HTTPS](#configurar-https) primeiro.

- **iPhone ou iPad:** No Safari, toque em **Compartilhar → Adicionar à Tela de Início**. Se exibido, ative **Abrir como Web App**. Toque em **Adicionar**.
- **Android:** No Chrome, toque em **⋮ → Adicionar à tela inicial → Instalar** ou **Instalar app**, dependendo da versão.

Abra o **Qwen Code** a partir da tela inicial. O app inicia em `/`, não no link de pareamento. Se for solicitado um token do Local Control, insira o valor após `#token=` no link atual do terminal. Não insira sua chave de API do modelo.

**Verifique o app:** Abra uma sessão na barra lateral. Se você enviou a mensagem de teste, procure a resposta. Caso contrário, envie uma mensagem agora e verifique se recebe uma resposta.

## Continuar o trabalho e desconectar

Selecione uma sessão ou escolha **Nova sessão** e verifique o workspace. Expanda o resumo de ferramentas para ver o que foi executado. Se for solicitada aprovação, verifique o comando e os arquivos alvo primeiro. Outro cliente conectado pode responder primeiro.

![Entrada WriteFile expandida em uma viewport de celular simulada com um modelo de teste local](../assets/qwen-serve-mobile/task.png)

Para revogar o acesso sem parar o daemon, abra o Web Shell local do computador. Vá em **Configurações → Daemon → Local Control → Desconectar acesso do celular**. Verifique se o cartão mostra **Desativado**.

![Cartão Local Control no Web Shell desktop com acesso desativado](../assets/qwen-serve-mobile/control.png)

Isso desconecta todos os clientes usando esse listener. Excluir o ícone não revoga o acesso. Se você desativar a CA, remova o perfil ou certificado do celular também.

## Sobre o app instalado

Qualquer navegador suportado pode instalar o Web Shell, inclusive no desktop: use a ação **Instalar app** ou **Adicionar à tela inicial** do navegador. O app instalado abre o mesmo servidor em uma janela independente com o nome e ícone do Qwen Code. A disponibilidade depende do navegador e do dispositivo.

Use uma conexão HTTPS confiável para um celular ou outro dispositivo remoto; HTTP em `localhost` ou endereço de loopback é suportado para desenvolvimento local. HTTP simples em um IP de LAN não habilita o service worker, e a instalação não ignora verificações de certificado ou autenticação.

A instalação sempre inicia na raiz do servidor. Um token, link de sessão ou workspace no endereço atual nunca é incluído na URL de inicialização do app. Pode ser necessário inserir o token novamente no app instalado: ele usa o fluxo de autenticação existente do Web Shell e não adiciona armazenamento persistente de credenciais.

O servidor deve permanecer em execução e acessível. O service worker armazena em cache apenas assets de build com hash de conteúdo; requisições de API, streams de eventos e requisições autenticadas sempre vão para a rede. Nenhuma conversa, arquivo, resposta de API ou credencial é salvo no seu cache. Depois que o worker controla uma página, abrir a raiz ou um link de sessão enquanto a conexão falha exibe uma página de nova tentativa. O app não fornece trabalho offline, Web Push ou notificações enquanto está fechado. Um novo worker substitui o antigo para abas abertas sem forçar o recarregamento da página.

Os metadados de instalação usam a identidade integrada do Qwen Code; a marca personalizada de runtime ainda se aplica dentro do Web Shell. Consumidores de bibliotecas incorporadas não registram o worker. Para remover a instalação, use o gerenciamento de apps do seu navegador ou sistema operacional; para remover o service worker e os dados de site armazenados, use as configurações de site do navegador.

## Solução de problemas

- **E se eu bloquear meu celular?** Bloquear o celular ou fechar a página não para o daemon. As tarefas podem continuar enquanto o computador estiver ativo. Reabra a sessão para verificar aprovações pendentes.
- **Posso desligar o computador?** Não. O app armazena assets estáticos em cache, mas não pode executar tarefas offline. Para inicialização após reinicialização, consulte [modelos de inicialização local](./qwen-serve-deploy-local.md). Eles não habilitam acesso por celular por padrão. Proteja logs que contenham links de pareamento.
- **Posso mudar para dados móveis?** Não apenas com esta configuração. Seu celular precisa de uma rota de rede até o computador.
- **O link QR expira:** Verifique a porta atual, o estado de suspensão do computador, as regras de firewall e o isolamento de Wi-Fi para visitantes. Não desabilite o firewall.
- **O aviso de certificado retorna:** Verifique a confiança do celular. Se o IP mudou, defina `LAN_IP` novamente, repita o comando `mkcert -cert-file`, reinicie o HTTPS, escaneie novamente e substitua o ícone antigo.
- **Nenhuma ação de instalação:** Abra a página HTTPS confiável no navegador completo, não em uma pré-visualização de scanner. O navegador decide se oferece a instalação. Um atalho sozinho não prova que o service worker está ativo.
- **O app pede um token após reiniciar:** Use o link de pareamento mais recente. Se o endereço mudou, reinstale a partir do novo endereço.
- **O chat funciona mas a voz não:** Verifique o HTTPS e a permissão do microfone. Para outro listener ou proxy, verifique os [requisitos de origem do navegador](./qwen-serve-security.md#bind-to-a-network-interface).
