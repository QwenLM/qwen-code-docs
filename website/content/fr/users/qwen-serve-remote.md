# Utiliser Qwen Code depuis son téléphone hors de chez soi


Votre [lien d'appairage Wi-Fi](./qwen-serve-mobile.md) ne fournit pas à votre téléphone un accès à distance via les données cellulaires. Connectez les deux appareils à un **VPN privé** qui leur permet de communiquer entre eux. Utilisez HTTPS à l'intérieur du VPN. Pour un seul téléphone, connectez-vous directement. Si vous utilisez déjà un reverse proxy privé, utilisez un nom de domaine et connectez-vous avec OAuth à la place.

> Un navigateur autorisé peut exécuter des commandes sur votre ordinateur. Ne redirigez pas les ports du routeur, n'activez pas de tunnel public et ne liez pas à `0.0.0.0`. Un nom de domaine et HTTPS seuls ne restreignent pas l'accès.

## Se connecter directement via le VPN

1. Trouvez l'adresse VPN de l'ordinateur dans son client VPN. Remplacez `10.8.0.12` ci-dessous. Restreignez le port TCP `4170` à votre téléphone dans la politique VPN et le pare-feu de l'hôte. Maintenez l'ordinateur éveillé.
2. Obtenez un certificat pour **cette adresse VPN** auquel le téléphone fait confiance. Vous pouvez suivre [Configurer HTTPS](./qwen-serve-mobile.md#set-up-https) avec l'IP VPN au lieu de l'IP Wi-Fi. Conservez la clé privée sur l'ordinateur. Arrêtez-vous avant l'étape de redémarrage de Local Control.
3. Une fois les tâches actives terminées, arrêtez l'ancien démon au premier plan avec `Ctrl+C`. Dans le répertoire du projet, exécutez :

   ```sh
   qwen serve --hostname 10.8.0.12 --port 4170 --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem" --allow-origin https://10.8.0.12:4170
   ```

4. Ouvrez `https://10.8.0.12:4170/` sur le téléphone. Vérifiez l'adresse et le certificat avant de saisir le token du démon. Sans `--token` ni `QWEN_SERVER_TOKEN`, ce listener affiche un nouveau token au démarrage. Gardez-le confidentiel ainsi que le code QR. N'utilisez pas une clé API de modèle ni un ancien token Local Control.

Désactivez le Wi-Fi sur le téléphone, maintenez la connexion VPN active et envoyez **Reply with OK. Do not use tools.** Vérifiez la réponse. Vous pouvez maintenant [ajouter cette adresse à votre écran d'accueil](./qwen-serve-mobile.md#add-qwen-code-to-your-home-screen).

## Alternative : un domaine privé, un reverse proxy et OAuth

Utilisez un nom dédié tel que `qwen.example.com`. Remplacez-le partout. Pointez le DNS privé vers l'adresse VPN de l'ordinateur. Sur cet ordinateur, configurez le proxy pour accepter HTTPS uniquement sur l'interface VPN, avec un certificat de confiance pour ce nom. Restreignez le port `443` à votre téléphone. Maintenez le démon sur loopback.

- Proxyez `/` et tous les chemins vers `http://127.0.0.1:4170`. Définissez le `Host` upstream à `127.0.0.1:4170`. Préservez l'`Origin` du navigateur, les cookies et les chaînes de requête. Ne journalisez pas les cookies ni les paramètres de callback OAuth.
- Transférez les upgrades WebSocket et désactivez la mise en tampon des réponses pour les Server-Sent Events (SSE). Ne mettez pas les réponses en cache. Utilisez l'origine exacte du navigateur pour `--allow-origin`, sans chemin ni slash final.

Enregistrez une application OAuth GitHub avec le callback `https://qwen.example.com/auth/oauth/callback/github`. Enregistrez ce qui suit dans `$HOME/qwen-oauth.json` en dehors du projet. Remplacez le client ID et **votre ID utilisateur numérique GitHub**. Pour OIDC ou DingTalk, consultez [OAuth intégré](./qwen-serve-security.md#built-in-third-party-oauth-login-github--oidc--dingtalk).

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

Fournissez `QWEN_GITHUB_CLIENT_SECRET` via un gestionnaire de secrets. Un `QWEN_SERVER_TOKEN` n'est requis que lorsque la connexion bearer reste activée (`allowBearer: true`) ; avec `allowBearer: false`, le navigateur se connecte exclusivement via OAuth. Même lorsque `--allow-origin` ne le répète pas, le démon fait confiance à `publicOrigin` comme origine navigateur pour les requêtes HTTP OAuth et les upgrades WebSocket ; lister l'origine exacte du navigateur dans `--allow-origin` rend la surface navigateur configurée explicite. Si l'hôte atteint GitHub ou votre fournisseur OIDC via un proxy HTTP, définissez `HTTPS_PROXY` ou `HTTP_PROXY` (et `NO_PROXY` pour les exclusions) dans l'environnement du démon ; les requêtes de découverte OAuth, de token, JWKS et userinfo les respectent. Arrêtez le démon direct avant de démarrer celui-ci :

```sh
qwen serve --hostname 127.0.0.1 --port 4170 --require-auth --allow-origin https://qwen.example.com --oauth-config "$HOME/qwen-oauth.json"
```

Activez la route du proxy uniquement après que le démarrage signale `allowBearer=false`. Désactivez la route avant d'arrêter le démon. Sinon, le proxy pourrait exposer un service non authentifié ultérieur sur le même port.

Ouvrez `https://qwen.example.com/` sur le téléphone et connectez-vous avec GitHub, pas avec un code QR d'appairage. Répétez le test cellulaire ci-dessus.

## Révoquer l'accès

Si vous perdez votre téléphone, révoquez l'appareil dans le VPN et arrêtez le démon. Un redémarrage régénère un token généré. Remplacez vous-même un token configuré. Avec `persistSessions: false` ci-dessus, le redémarrage met fin à toutes les sessions OAuth émises par cette exécution du démon. Sécurisez le compte du fournisseur d'identité avant d'autoriser à nouveau l'accès. Supprimer une icône d'écran d'accueil ou déconnecter Local Control ne ferme pas ces listeners principaux.

## Dépannage

- **Timeout :** Vérifiez les deux connexions VPN, l'adresse actuelle de l'ordinateur, le DNS privé et la règle du pare-feu pour le port sélectionné.
- **Avertissement de certificat :** Arrêtez-vous. Vérifiez la confiance du téléphone et si le certificat couvre l'IP ou le nom exact que vous avez ouvert.
- **403 ou échec de connexion :** Pour `Invalid Host header`, vérifiez le `Host` upstream et le port. Pour une erreur d'origine, comparez l'origine du navigateur avec `--allow-origin` et `publicOrigin`. Vérifiez le callback et l'ID de compte si GitHub redirige en retour mais que l'accès échoue.
- **Les mises à jour du chat arrivent groupées ou la voix échoue :** Vérifiez la mise en tampon SSE, les upgrades WebSocket, l'origine autorisée et la permission du microphone.