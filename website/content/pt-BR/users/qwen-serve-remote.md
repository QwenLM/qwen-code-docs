# Use o Qwen Code pelo celular fora de casa


Seu [link de pareamento Wi-Fi](./qwen-serve-mobile.md) não fornece ao seu celular uma rota para casa via dados móveis. Conecte ambos os dispositivos a uma **VPN privada** que permita que eles se alcancem. Use HTTPS dentro da VPN. Para um único celular, conecte diretamente. Se você já executa um reverse proxy privado, use um nome de domínio e faça login com OAuth.

> Um navegador autorizado pode executar comandos no seu computador. Não encaminhe portas do roteador, não ative um túnel público e não faça bind para `0.0.0.0`. Um nome de domínio e HTTPS sozinhos não restringem o acesso.

## Conecte diretamente pela VPN

1. Encontre o endereço VPN do computador no cliente VPN dele. Substitua `10.8.0.12` abaixo. Restrinja a porta TCP `4170` ao seu celular na política da VPN e no firewall do host. Mantenha o computador ativo.
2. Obtenha um certificado para **esse endereço VPN** que o celular confie. Você pode seguir [Configurar HTTPS](./qwen-serve-mobile.md#set-up-https) usando o IP da VPN em vez do IP Wi-Fi. Mantenha a chave privada no computador. Pare antes da etapa de reinício do Local Control.
3. Após o término de quaisquer tarefas ativas, pare o daemon em primeiro plano antigo com `Ctrl+C`. No diretório do projeto, execute:

   ```sh
   qwen serve --hostname 10.8.0.12 --port 4170 --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem" --allow-origin https://10.8.0.12:4170
   ```

4. Abra `https://10.8.0.12:4170/` no celular. Verifique o endereço e o certificado antes de inserir o token do daemon. Sem `--token` ou `QWEN_SERVER_TOKEN`, esse listener imprime um novo token na inicialização. Mantenha-o privado, assim como o QR code. Não use uma chave de API de modelo nem um token antigo do Local Control.

Desative o Wi-Fi no celular, mantenha a VPN conectada e envie **Reply with OK. Do not use tools.** Verifique a resposta. Agora você pode [adicionar este endereço à tela inicial](./qwen-serve-mobile.md#add-qwen-code-to-your-home-screen).

## Alternativa: domínio privado, reverse proxy e OAuth

Use um nome dedicado como `qwen.example.com`. Substitua-o em todos os lugares. Aponte o DNS privado para o endereço VPN do computador. Nesse computador, configure o proxy para aceitar HTTPS apenas na interface VPN, com um certificado confiável para o nome. Restrinja a porta `443` ao seu celular. Mantenha o daemon no loopback.

- Faça proxy de `/` e todos os caminhos para `http://127.0.0.1:4170`. Defina o `Host` do upstream como `127.0.0.1:4170`. Preserve o `Origin`, os cookies e as query strings do navegador. Não registre cookies nem parâmetros de callback OAuth em log.
- Encaminhe upgrades de WebSocket e desabilite o buffering de respostas para Server-Sent Events (SSE). Não faça cache das respostas. Use a origin exata do navegador para `--allow-origin`, sem caminho ou barra final.

Registre um app OAuth do GitHub com callback `https://qwen.example.com/auth/oauth/callback/github`. Salve o seguinte como `$HOME/qwen-oauth.json` fora do projeto. Substitua o client ID e **seu ID numérico de usuário do GitHub**. Para OIDC ou DingTalk, consulte [OAuth integrado](./qwen-serve-security.md#built-in-third-party-oauth-login-github--oidc--dingtalk).

```json
{
  "enabled": true,
  "publicOrigin": "https://qwen.example.com",
  "allowBearer": false,
  "persistSessions": false,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "clientId": "YOUR_CLIENT_ID",
      "clientSecretEnv": "QWEN_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["YOUR_NUMERIC_USER_ID"]
    }
  ]
}
```

Forneça `QWEN_GITHUB_CLIENT_SECRET` por meio de um gerenciador de secrets. Um `QWEN_SERVER_TOKEN` só é necessário quando o login bearer permanece habilitado (`allowBearer: true`); com `allowBearer: false`, o navegador faz login exclusivamente via OAuth. Mesmo quando `--allow-origin` não o repete, o daemon confia no `publicOrigin` como sua origin de navegador para requisições HTTP OAuth e upgrades de WebSocket; listar a origin exata do navegador em `--allow-origin` mantém a superfície de navegador configurada de forma explícita. Se o host alcança o GitHub ou seu provedor OIDC por meio de um proxy HTTP, defina `HTTPS_PROXY` ou `HTTP_PROXY` (e `NO_PROXY` para exclusões) no ambiente do daemon; as requisições de descoberta OAuth, de token, JWKS e userinfo os respeitam. Pare o daemon direto antes de iniciar este:

```sh
qwen serve --hostname 127.0.0.1 --port 4170 --require-auth --allow-origin https://qwen.example.com --oauth-config "$HOME/qwen-oauth.json"
```

Habilite a rota do proxy somente após a inicialização reportar `allowBearer=false`. Desabilite a rota antes de parar o daemon. Caso contrário, o proxy poderia expor um serviço não autenticado posterior na mesma porta.

Abra `https://qwen.example.com/` no celular e faça login com o GitHub, não com um QR code de pareamento. Repita o teste celular acima.

## Revogar acesso

Se você perder seu celular, revogue o dispositivo na VPN e pare o daemon. Reiniciar rotaciona um token gerado. Substitua um token configurado por conta própria. Com `persistSessions: false` acima, reiniciar encerra todas as sessões OAuth emitidas por essa execução do daemon. Proteja a conta do provedor de identidade antes de permitir acesso novamente. Remover um ícone da tela inicial ou desconectar o Local Control não fecha esses listeners primários.

## Solução de problemas

- **Timeout:** Verifique ambas as conexões VPN, o endereço atual do computador, o DNS privado e a regra de firewall para a porta selecionada.
- **Aviso de certificado:** Pare. Verifique a confiança do celular e se o certificado cobre o IP ou nome exato que você abriu.
- **403 ou login falho:** Para `Invalid Host header`, verifique o `Host` e a porta do upstream. Para um erro de origin, compare a origin do navegador com `--allow-origin` e `publicOrigin`. Verifique o callback e o ID da conta se o GitHub redirecionar de volta mas o acesso falhar.
- **Atualizações do chat chegam juntas ou a voz falha:** Verifique o buffering de SSE, os upgrades de WebSocket, a origin permitida e a permissão do microfone.