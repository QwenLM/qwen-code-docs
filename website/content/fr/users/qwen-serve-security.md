# Accès et sécurité


Le [mode démon](./qwen-serve.md) écoute sur `127.0.0.1:4170` sans authentification par défaut. Cette page couvre tout ce qui modifie qui peut atteindre le démon : le partager depuis le Web Shell, la liaison à une interface réseau, les bearer tokens, HTTPS, la connexion OAuth, et les règles appliquées par le démon dans chaque mode.

## Autoriser les connexions distantes depuis le Web Shell

Pour se connecter à un démon local en cours d'exécution depuis une autre machine, ouvrez son Web Shell
et allez dans **Settings → Connections → Allow remote connections**. L'accès distant
est désactivé par défaut. Activez-le, choisissez une interface réseau si demandé, et copiez
l'adresse affichée et le bearer token dans le formulaire de connexion de l'autre Web Shell. Aucune commande de terminal supplémentaire ni redémarrage du démon n'est nécessaire.

L'écouteur distant sert les mêmes workspaces et sessions que l'écouteur
local. Il utilise d'abord le même port numérique sur l'interface sélectionnée. Si
cette adresse est occupée, choisissez un port différent dans les paramètres avancés ; Qwen
ne modifie pas silencieusement les ports ni n'arrête un autre service. Les pages HTTP sur
`localhost` et `127.0.0.1` sur n'importe quel port sont autorisées. Les paramètres avancés acceptent
des origines de navigateur exactes supplémentaires, y compris les pages HTTPS.

Désactiver l'accès ou réinitialiser le token révoque les connexions distantes existantes ;
les clients locaux et les tâches en cours d'exécution appartenant au démon continuent. Réactiver génère un
nouveau token. Le paramètre n'est pas persisté entre les redémarrages du démon. Le token est
disponible uniquement pour l'opérateur local autorisé. Un écouteur principal déjà
exposé par une configuration explicite de démarrage/proxy est étiqueté séparément et n'est
pas fermé par ce commutateur.

L'adresse doit être accessible via le réseau et le pare-feu. HTTP ne chiffre pas
le token ; utilisez un réseau de confiance ou configurez HTTPS. Une page HTTPS
ne peut pas se connecter à un point de terminaison HTTP distant. L'interface distingue les erreurs d'authentification,
de politique et de contenu mixte ; une erreur réseau générique du navigateur ne peut pas
distinguer de manière fiable les échecs CORS, de certificat et de connectivité.

## Lier à une interface réseau

```bash
qwen serve --hostname 0.0.0.0
```

Lorsque ni `--token` ni `QWEN_SERVER_TOKEN` n'est fourni, un écouteur non-loopback génère un bearer éphémère de 128 bits (22 caractères URL-safe) et l'affiche une fois au démarrage. Les valeurs explicites de flag prennent le pas sur l'environnement ; sur une liaison non-loopback, une valeur explicitement vide échoue en fail closed et refuse de démarrer, tandis qu'en loopback elle masque `QWEN_SERVER_TOKEN` et laisse la liaison en mode sans token de confiance décrit sous `--require-auth`. Le comportement par défaut de loopback est inchangé.

Sur les liaisons wildcard, le démarrage liste les URLs locales/réseau sans token depuis les interfaces réelles et — pour le token généré, ou pour votre propre token sur un terminal interactif — un **code QR contenant un secret** pour une adresse étiquetée LAN privé. L'énumération wildcard liste uniquement la même population LAN privée/link-local que le Local Control annonce automatiquement (RFC 1918 / RFC 3927 IPv4, plus fc00::/7 ULA IPv6 sur les liaisons dual-stack) ; `--local-control-address` peut activer le Local Control sur une adresse en dehors de cet ensemble, que cette énumération n'imprime jamais ; le filtre d'interface logicielle qui exclut les adaptateurs VPN et les bridges de conteneurs est une **heuristique de nom** ([#9158](https://github.com/QwenLM/qwen-code/issues/9158)), pas une garantie, donc les noms d'overlay k8s (`cbr0`, `cali*`, `vxlan.*`) peuvent passer au travers. Une liaison non-loopback explicite imprime et QR-ise exactement l'adresse que vous avez choisie — y compris une adresse routable. Dans un conteneur, l'adresse énumérée est l'interface propre du conteneur, donc atteindre un port publié signifie remplacer par l'adresse hôte ; un conteneur avec pty alloué compte comme un terminal interactif, donc ses logs restent contenant un secret. Scannez le QR pour ouvrir le Web Shell intégré avec le bearer dans le fragment d'URL. Le navigateur supprime l'identifiant de l'URL et le conserve dans le `sessionStorage` par onglet. Alternativement, ouvrez une URL imprimée et entrez le token ; des identifiants manquants ou expirés affichent un formulaire de retry. Les tokens générés tournent au redémarrage. `--no-web` omet le QR, et un stdout pipé/redirigé ne republie jamais un token opérateur stable dans un QR — ce cas affiche un message de suppression nommant `--token-qr` plus un QR d'adresse uniquement (le Web Shell demande le token à l'arrivée) à la place ; passez `--token-qr` ou définissez `serve.tokenQr` dans les paramètres utilisateur, système ou système par défaut pour imprimer quand même le QR complet contenant le token ; `--no-token-qr` supprime le QR de token de démarrage quickstart pour cette exécution sur chaque chemin quickstart, y compris un terminal interactif et un token généré (qui s'imprime toujours comme sa propre ligne en texte brut) ; il ne régit pas le QR de pairing Local Control, que `--local-control` imprime par conception. Demander le QR là où aucun ne peut s'imprimer — `--no-web`, assets Web Shell non résolus, ou une liaison loopback — l'indique sur stderr au lieu de ne rien faire silencieusement. Les adresses n'impliquent pas l'accessibilité pare-feu ou NAT ; aucune IP publique n'est découverte automatiquement.

Les requêtes **HTTP** same-origin du Web Shell intégré fonctionnent sans `--allow-origin` ; les autres origines de navigateur ont encore besoin de cette allowlist, et `Origin: null` reste rejeté. Les fonctionnalités WebSocket (terminal, voix) et les navigateurs atteignant le démon via un reverse proxy à terminaison TLS nécessitent toujours une entrée explicite `--allow-origin <origin>` — les headers forwardés ne sont jamais approuvés pour établir same-origin. Il en va de même pour tout intermédiaire HTTP clair qui réécrit le header `Host` : le `proxy_set_header Host $proxy_host` par défaut de nginx et l'Ingress k8s font tous deux voir au démon un `Host` qui ne correspond plus à l'`Origin` du navigateur. Passez `--allow-origin <origin>` pour l'origine que votre navigateur voit réellement, ou configurez le proxy pour forwarder `Host` verbatim. Sur une liaison **non-loopback**, la traduction de port seule (`docker -p 8080:4170`) n'a besoin de rien — la vérification same-origin compare `Origin` au `Host` forwardé et ne consulte jamais le port d'écoute. Sur la liaison **loopback** par défaut, ce n'est pas le cas : l'allowlist Host anti-DNS-rebinding accepte uniquement le port propre du démon, donc un tunnel avec traduction de port (`ssh -L 8080:localhost:4170`) est rejeté avec `403 Invalid Host header` pour chaque requête, y compris le document shell, et `--allow-origin` ne peut pas le contourner — forwarder le même port (`ssh -L 4170:localhost:4170`) ou lier en non-loopback. Le QR de pairing **Mobile access** est construit à partir du scheme et du `Host` de la requête qui le demande — jamais à partir des headers forwardés — donc derrière un proxy à terminaison TLS il conserve le scheme `http` propre du démon, et l'échange rejette la page `https` du téléphone car l'invitation est liée à l'origine pour laquelle elle a été émise. Effectuez le pairing en naviguant vers l'adresse directe du démon, ou entrez le token sur le téléphone à la place. Avec OAuth activé et `allowBearer: false`, le QR de pairing Mobile access est intentionnellement indisponible — ouvrez le `publicOrigin` du démon dans le navigateur du téléphone et connectez-vous avec OAuth à la place. Le bearer accorde l'autorité complète de l'API du démon, y compris l'exécution de code. Considérez les tokens de terminal et les captures QR comme des secrets. HTTP n'est pas chiffré ; les options existantes `--tls-cert` et `--tls-key` fournissent HTTPS avec votre propre certificat.

## Se connecter à un démon distant depuis votre Web Shell

Pour utiliser un démon distant depuis le Web Shell de votre propre machine, entrez l'origine du démon distant (par exemple `https://dev-box.example:4170`) et son bearer token dans l'écran de connexion ou **Daemon Status**. Le démon distant doit autoriser l'origine de votre page locale. Un onglet de navigateur sur un port fixe peut lister cette origine, par exemple `qwen serve --hostname 0.0.0.0 --allow-origin http://localhost:4170` ; le WebSocket du terminal a aussi besoin de cette entrée. Le **client desktop** est différent : il charge son propre shell depuis `http://127.0.0.1:<port assigné par l'OS>`, donc l'origine de sa page change à chaque lancement et aucune entrée fixe ne peut correspondre. Activez explicitement cette classe d'origine avec `--allow-origin http://127.0.0.1:*`, qui admet n'importe quel port sur exactement cet hôte loopback pour l'API REST et le WebSocket terminal/voix. Préférez-le à `*` : `*` admet toute origine de navigateur et ne couvre que REST, pas la porte WebSocket. Le token est conservé par onglet et par origine de démon et n'est jamais réutilisé pour un autre démon. La barre latérale liste les workspaces d'un démon sélectionné à la fois ; changer de démon recharge la page et ne combine pas les listes de projets locaux et distants. Utilisez le formulaire existant **Add workspace** pour enregistrer un chemin absolu sur le démon sélectionné. Un lien dont `?daemon=` nomme une origine à laquelle ce navigateur ne s'est jamais connecté n'est pas contacté avant que vous le confirmiez sur l'écran de connexion. Les connexions cross-origin n'offrent pas le bridge de fichiers local du navigateur, ni dans le Web Shell autonome ni intégré. Une page HTTPS ne peut pas se connecter à un démon HTTP, donc servez les deux en HTTPS en dehors des réseaux de confiance.

## Authentification

Pour tout ce qui dépasse le loopback, chaque requête API nécessite un bearer token. Fournissez-en un stable pour les clients réutilisables, ou démarrez sans et utilisez le token éphémère que le démon génère et affiche :

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --hostname 0.0.0.0 --port 4170
# → uses QWEN_SERVER_TOKEN; generates an ephemeral token if neither token source is supplied
```

Les clients envoient ensuite `Authorization: Bearer <token>` sur les requêtes API normales — `$QWEN_SERVER_TOKEN` lorsque vous en avez exporté un, ou le bearer affiché au démarrage lorsque le démon l'a généré (ce chemin ne définit jamais la variable d'env, donc copiez la valeur depuis la sortie de démarrage). `/health` est exempté **uniquement sur les liaisons loopback ordinaires** pour que les sondes de liveness k8s/Compose dans le pod n'aient pas besoin d'identifiants. Sur les liaisons non-loopback (`--hostname 0.0.0.0` etc.) `/health` nécessite le token comme les autres routes API normales — sinon un attaquant peut sonder des adresses arbitraires pour confirmer l'existence du démon. L'entrée webhook de canal est séparée dans chaque mode et utilise son `x-qwen-webhook-secret` configuré au lieu du bearer du démon. Utilisez `/capabilities` pour vérifier que votre token configuré est correct de bout en bout :

> **Loopback renforcé (`--require-auth`).** Le comportement par défaut sans token en loopback convient pour un ordinateur portable mono-utilisateur mais est dangereux sur les hôtes de développement partagés, les runners CI, ou les stations de travail multi-locataires où tout utilisateur local peut `curl 127.0.0.1:4170`. Passez `--require-auth` pour rendre le bearer token obligatoire sur chaque route API normale — y compris `/health` et `/capabilities` — même lié à `127.0.0.1`. L'entrée webhook de canal reste authentifiée indépendamment par `x-qwen-webhook-secret`. Les routes de documents et d'assets du Web Shell restent pré-auth ; utilisez `--no-web` pour les supprimer. Le démarrage échoue lorsqu'aucune source de token ne se résout, et en loopback cela signifie `--token`, `QWEN_SERVER_TOKEN`, ou `--open-with-auth` — ce dernier installe son propre token généré avant le démarrage, donc `--require-auth --open-with-auth` démarre. Orthographe de `--hostname` pour les clés de génération : les orthographes loopback (`127.0.0.0/8`, `localhost`, `::1`, `[::1]`) ne génèrent jamais, tandis que toute autre orthographe — y compris un nom DNS qui se résout en loopback — génère un bearer éphémère qui satisfait `--require-auth` et est affiché au démarrage (token uniquement lorsque le socket a lié en loopback), tournant à chaque redémarrage, donc épinglez `--token` ou `QWEN_SERVER_TOKEN` pour les clients réutilisables. Avec le flag activé, un client **non authentifié** ne peut pas lire `/capabilities` pour découvrir que l'auth est requise ; la surface de découverte est le corps de réponse 401 lui-même. Une fois authentifié, le tag `caps.features.require_auth` est une confirmation post-auth que le déploiement est renforcé (utile pour les interfaces d'audit / conformité) :
>
> ```bash
> qwen serve --require-auth --token "$(openssl rand -hex 32)"
> # → /health, /capabilities, /session, … all require Authorization: Bearer …
> curl http://127.0.0.1:4170/health
> # → 401
> curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4170/capabilities | jq '.features | index("require_auth")'
> # → 13   (or whatever index — non-null after authenticating means the tag is present)
> ```

```bash
# Collez le bearer que le démon a affiché au démarrage, ou votre propre QWEN_SERVER_TOKEN.
TOKEN='<printed bearer>'
curl -H "Authorization: Bearer $TOKEN" http://your-host:4170/capabilities
# → {"v":1,"mode":"http-bridge","features":[...],"modelServices":[],"workspaceCwd":"/path/to/your-project"}
# Wrong token → 401
```

La comparaison de token est en temps constant (SHA-256 + `crypto.timingSafeEqual`) ; les réponses 401 sont uniformes entre « header manquant », « scheme incorrect » et « token incorrect » donc un canal auxiliaire ne peut pas les distinguer.

### Lancement du Web Shell authentifié

Pour un lancement authentifié mono-utilisateur sans créer manuellement de token, activez explicitement :

```bash
qwen serve --open-with-auth
```

Ce mode loopback uniquement génère un bearer token de 256 bits lorsque ni `--token` ni `QWEN_SERVER_TOKEN` n'en fournit un, puis le donne au Web Shell ouvert comme fragment d'URL `#token=`. Le shell supprime le fragment et conserve l'identifiant dans le `sessionStorage` de cet onglet ; le rafraîchissement fonctionne, mais fermer l'onglet ou redémarrer le démon perd l'identifiant. En CI, SSH, ou un autre environnement où l'auto-ouverture est indisponible, le démon démarre et affiche l'URL fragment pour ouverture manuelle. L'URL affichée contient un secret.

Le flag est désactivé par défaut, inclut le comportement d'ouverture du navigateur, et nécessite le Web Shell, les assets Web Shell construits, et une liaison loopback. `qwen serve --open` nu reste sans token en loopback. En mode ouverture authentifiée, les routes API normales rejettent les autres clients locaux sans le bearer ; les assets statiques du Web Shell et `/health` en loopback conservent leur comportement pré-authentification existant sauf si `--require-auth` est aussi défini. Pour plusieurs clients ou un Web Shell réouvrable, utilisez plutôt un token partagé stable :

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --open
```

`--open-with-auth` est une commodité appartenant au CLI, pas une autre source de token du démon : il sélectionne `--token` lorsque cette option est définie (même vide), sinon `QWEN_SERVER_TOKEN`, puis tronçonne la valeur sélectionnée et génère uniquement si le résultat est vide. Le démon ne persiste pas la valeur générée ni ne l'exporte comme `QWEN_SERVER_TOKEN` ; le handoff interne existant pour enfant authentifié reste inchangé. Le Web Shell stocke sa copie navigateur uniquement dans le `sessionStorage` de l'onglet récepteur ; ce mode n'ajoute aucun mécanisme de découverte d'identifiants inter-onglets ou client externe. Le token n'est pas indépendamment révocable ni lié à une identité client. La possession accorde la même autorité de démon que n'importe quel autre bearer token. Consultez la [conception du lancement Web Shell authentifié](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-08-22-serve-open-with-auth.md) et les travaux futurs connexes dans [#4514](https://github.com/QwenLM/qwen-code/issues/4514).

## HTTPS / TLS

Par défaut, le démon sert du HTTP clair. C'est correct sur `localhost`, mais un téléphone ou une tablette atteignant une IP LAN (`https://192.168.x.x:4170`) n'est **pas** un [contexte sécurisé](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) en `http://` — donc les navigateurs bloquent `getUserMedia` (entrée vocale), WebRTC, et les autres API réservées aux contextes sécurisés. Passez `--tls-cert` + `--tls-key` pour servir le Web Shell en HTTPS et les débloquer :

```bash
# 1. Installez une CA locale et faites-lui confiance (une seule fois). L'appareil mobile doit
#    aussi faire confiance à cette CA — mkcert indique où vit le certificat racine.
mkcert -install

# 2. Générez un certificat pour l'IP LAN de votre machine. Ajoutez localhost / 127.0.0.1 aux
#    SAN aussi : avec `--open`, le démon réécrit l'URL du navigateur vers
#    127.0.0.1, donc un certificat limité à l'IP LAN uniquement serait rejeté avec
#    ERR_CERT_COMMON_NAME_INVALID. (mkcert nomme la sortie d'après tous les hôtes.)
mkcert 192.168.1.100 localhost 127.0.0.1

# 3. Démarrez le démon en HTTPS. Les liaisons non-loopback nécessitent toujours un token,
#    et l'Origin du navigateur doit être autorisée via CORS.
qwen serve \
  --hostname 0.0.0.0 \
  --token "$(openssl rand -hex 32)" \
  --tls-cert "./192.168.1.100+2.pem" \
  --tls-key "./192.168.1.100+2-key.pem" \
  --allow-origin "https://192.168.1.100:4170"
# → qwen serve listening on https://0.0.0.0:4170
```

Remarques :

- **Les deux flags ou aucun** — le démarrage échoue si un seul est donné (un certificat sans clé ne peut pas démarrer un écouteur HTTPS).
- **TLS est orthogonal à l'auth** — HTTPS chiffre le transport ; lorsqu'un bearer token est configuré, il bloque les routes API normales sauf `/health` sur une liaison loopback ordinaire. Passez `--require-auth` pour bloquer aussi `/health` en loopback. L'entrée webhook de canal utilise toujours son propre secret partagé. Les liaisons non-loopback portent toujours un token avec ou sans TLS — celui que vous passez, ou l'éphémère que le démon génère et affiche au démarrage.
- **La portée est la terminaison TLS uniquement** — pas de génération automatique, pas d'ACME / Let's Encrypt. C'est une commodité LAN / dev ; pour les déploiements exposés sur Internet, terminez TLS au niveau d'un reverse proxy (voir le [modèle de menace](#default-deployment-threat-model) ci-dessous).
- **Les workers de canal rappellent le démon en `https://`** — ils doivent donc aussi faire confiance au certificat de service. Un certificat auto-signé (ou une fullchain qui porte sa propre racine) n'a besoin de rien : le démon l'injecte dans le `NODE_EXTRA_CA_CERTS` de chaque worker. Le flux mkcert ci-dessus est **émis par une CA**, donc la feuille seule ne peut pas ancrer la chaîne — exportez `NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem"` dans l'environnement de lancement du démon avant de démarrer avec `--channel`. Une valeur définie par l'opérateur est _fusionnée_ avec le certificat du démon, pas remplacée. Sans cela, le démon démarre normalement tandis que chaque worker de canal boucle en restart sur `UNABLE_TO_VERIFY_LEAF_SIGNATURE` ; le log du démon nomme le manque au démarrage.
- **Une liaison wildcard IPv6 est rappelée sur le loopback que cet hôte assigne réellement** — `--hostname ::` (ou `[::]`) lie un socket IPv6. (Un `--hostname` vide n'atteint jamais l'écouteur : le démarrage le refuse comme erreur d'opérateur avant la liaison, donc un fichier compose avec un `HOSTNAME` non défini échoue bruyamment au lieu de wildcarder silencieusement.) Ce socket est dual-stack (Node épingle `IPV6_V6ONLY=0` dessus, donc le sysctl `net.ipv6.bindv6only` ne change pas cela), et les deux loopbacks l'atteignent généralement — mais un hôte sans IPv4 du tout n'a que `::1`, tandis qu'un hôte qui lie `::` mais ne porte pas de `::1` sur son loopback (par exemple `net.ipv6.conf.lo.disable_ipv6=1`) n'a que `127.0.0.1`. Les workers sont envoyés à `[::1]` lorsque cet hôte l'assigne et à `127.0.0.1` sinon. Un certificat de service pour une liaison wildcard IPv6 doit porter les deux loopbacks dans ses SANs (`mkcert localhost 127.0.0.1 ::1` couvre tout) ; le diagnostic de confiance au démarrage inspecte l'URL exacte que les workers appelleront et nomme le manque. `--hostname 0.0.0.0` est inchangé et nécessite toujours `127.0.0.1`.
- **Faire tourner `--tls-cert` en place nécessite un redémarrage du démon** — le démon sert les octets lus au démarrage, donc jusqu'à ce qu'il redémarre, les workers relancés peuvent charger des contenus plus récents que ceux présentés par le démon et leurs handshakes échouent.

## Connexion OAuth tierce intégrée (GitHub / OIDC)

Pour remplacer les bearer tokens statiques de longue durée dans les navigateurs distants par des cookies de session `HttpOnly` de courte durée et révocables (`__Host-qwen_session` en HTTPS), configurez l'OAuth intégré pour **GitHub** et/ou tout fournisseur d'identité **OpenID Connect (OIDC)** standard qui prend en charge Authorization Code + PKCE et les jetons ID JWKS asymétriques.

Configurez-le soit dans les paramètres appartenant à l'opérateur (`~/.qwen/settings.json`, sous `serve.oauth` — les paramètres de workspace sont ignorés pour des raisons de sécurité) soit via un fichier JSON autonome passé à `--oauth-config <path>` (ou `QWEN_SERVE_OAUTH_CONFIG`) :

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

Enregistrez l'URL de callback du fournisseur comme `<publicOrigin>/auth/oauth/callback/<provider-id>` (par exemple `https://daemon.example.com/auth/oauth/callback/github`), exportez la variable d'environnement secrète, et lancez :

```bash
export QWEN_SERVE_GITHUB_CLIENT_SECRET="..."
qwen serve --hostname 0.0.0.0 --oauth-config /etc/qwen/oauth.json
```

Posture de sécurité et options :

- **Allowlist d'autorisation fail closed** — L'authentification OAuth prouve l'identité, pas la permission d'hôte. Chaque fournisseur doit lister au moins une entrée dans `allowedSubjects` (préféré : ID utilisateur numérique GitHub immuable ou `sub` OIDC), `allowedLogins` (GitHub), ou `allowedEmails` (OIDC, exigeant strictement `email_verified: true`). Le démarrage échoue si une allowlist est vide.
- **HTTPS requis pour les origines distantes** — les valeurs `publicOrigin` non-loopback et `issuer` OIDC doivent utiliser `https://`. Les URI de redirection sont toujours construites à partir de `publicOrigin`, jamais à partir des headers de requête forwardés.
- **Sessions `HttpOnly` same-origin + protection CSRF/CSWSH** — les sessions navigateur utilisent des cookies `HttpOnly; SameSite=Lax` (`Secure` en HTTPS). Les mutations authentifiées par cookie nécessitent une `Origin` same-origin exacte / `Sec-Fetch-Site: same-origin`, et les upgrades WebSocket authentifiées par cookie nécessitent une `Origin` same-origin vérifiée. Seuls les hashs de session SHA-256 sont persistés (`0600`) sous `$RUNTIME_DIR/daemon/oauth-sessions.json` ; les sessions persistées sont ignorées lorsque le `publicOrigin` ou la configuration allowlist/client du fournisseur change.
- **Coexistence avec les bearer tokens** — `allowBearer` est par défaut à `true` pour que le CLI, le SDK et les workers de canal continuent d'utiliser `QWEN_SERVER_TOKEN` tandis que les navigateurs se connectent via OAuth (avec un fallback bearer rétractable sur l'écran de connexion). Définissez `allowBearer: false` pour désactiver l'authentification bearer sur l'écouteur principal ; les points de terminaison QR/invitation et échange de pairing du Web Shell sont intentionnellement indisponibles dans ce mode, donc le pairing **Mobile access** ne peut pas créer de tokens d'appareil — connectez-vous sur le téléphone avec OAuth à la place.
- **Gestion des sessions** — ouvrez **Daemon Status** dans le Web Shell pour voir les sessions navigateur actives, révoquer les appareils perdus, ou vous déconnecter.

## Modèle de menace du déploiement par défaut

- **Loopback uniquement** — `127.0.0.0/8`, `localhost`, ou `::1` ; pas d'auth nécessaire.
- **`localhost` est résolu une fois, épinglé et vérifié après l'écoute** — si son adresse d'écoute réelle est en dehors de `127.0.0.0/8` ou `::1`, le démarrage sans token ferme l'écouteur et échoue.
- **`--hostname 0.0.0.0` nécessite un token** — un est généré lorsqu'aucune source de token n'est fournie ; les sources explicitement vides échouent toujours en fail closed.
- **`LOOPBACK_BINDS` inclut IPv6** — `::1` et `[::1]` comptent comme loopback pour la règle sans token.
- **Allowlist du header Host** — sur les liaisons **loopback**, le démon vérifie que `Host:` correspond à `localhost:port` / `127.0.0.1:port` / `[::1]:port` / `host.docker.internal:port` ou l'adresse et le port loopback liés exactement (insensible à la casse selon RFC 7230 §5.4) pour se défendre contre le DNS rebinding. En écoute sur le port 80 ou 443, les formes sans port correspondantes sont aussi acceptées car les navigateurs omettent les ports par défaut de scheme. Cela supporte la plage complète de loopback IPv4 (`127.0.0.0/8`) sans admettre des Hosts non liés. **Les liaisons non-loopback (`--hostname 0.0.0.0`) contournent intentionnellement l'allowlist Host** — l'opérateur a choisi la surface, donc la porte du bearer-token est la seule couche d'authentification pour les routes API normales ; les reverse proxies / SNI / le pinning de certificat client sont la responsabilité de l'opérateur, pas du démon. Si vous avez besoin d'isolation basée sur Host sur une liaison non-loopback, terminez TLS + vérifiez Host au niveau d'un front proxy.
- **CORS refuse toute Origin de navigateur par défaut** — renvoie du JSON `403`. Passez **`--allow-origin <pattern>`** (répétable) pour autoriser des origines de navigateur spécifiques. Chaque valeur est soit le littéral `*` (toute origine — sur une liaison **loopback**, le démarrage refuse si aucun bearer token n'est configuré, tandis qu'une liaison non-loopback démarre car la génération de token en fournit un ; `--require-auth` en loopback est recommandé pour un renforcement complet car `/health` reste pré-auth en loopback par défaut — notez que les assets statiques du Web Shell (`/`, `/assets/*`, `/manifest.webmanifest`, `/sw.js`, `/session/:id`, `/plugins`, `/channels`, `/channel-events`, `/live`, `/scheduled-tasks`, `/pr-watches`, `/goals`, `/artifacts`, et les navigations de document `/settings`) sont montés avant le bearer dans chaque mode et restent pré-auth même sous `--require-auth`, donc utilisez `--no-web` quand la surface navigateur résiduelle compte) ou une origine URL canonique (`<scheme>://<host>[:<port>]`, pas de slash final / chemin / userinfo). Un hôte loopback peut utiliser à la place un wildcard de port (`<scheme>://<loopback-host>:*`) ; il nécessite un bearer token configuré (le démarrage refuse sans), correspond exactement au scheme et à l'hôte (`127.0.0.1`, `localhost`, et `[::1]` sont des entrées distinctes), et est la seule forme wildcard à part le `*` REST-only. Sur une liaison **loopback** sans token, les entrées HTTP(S) doivent utiliser un hôte loopback ; une liaison non-loopback porte toujours un token — fourni ou généré — précisément parce que les origines de navigateur hébergées à distance peuvent exécuter du code via l'API opérateur en tant qu'utilisateur du démon. Les origines d'extension de navigateur explicites conservent leur chemin d'automatisation locale sans token. Les origines correspondantes reçoivent les headers de réponse CORS appropriés (`Access-Control-Allow-Origin: <echoed>`, `Vary: Origin`, plus les méthodes / headers / max-age standard et `Retry-After` exposé) ; les origines non correspondantes obtiennent toujours un 403 avec la même enveloppe que le mur par défaut. `caps.features.allow_origin` est annoncé conditionnellement pour que les clients SDK / webui puissent pré-vérifier si le démon honore les hits cross-origin avant de les émettre. Exemple : `qwen serve --allow-origin http://localhost:3000 --allow-origin http://localhost:5173`. Les hits auto-origin en loopback (par ex. l'interface Web Shell) ne sont pas affectés — un shim séparé de suppression d'Origin les gère indépendamment de `--allow-origin`. Les requêtes **HTTP** same-origin du Web Shell distant intégré fonctionnent aussi sans `--allow-origin` : sur un écouteur principal non-loopback, une `Origin` égale au scheme de socket direct plus l'autorité `Host` normalisée est authentifiée par bearer puis supprimée avant le mur CORS, tandis que ses routes statiques publiques existantes restent non authentifiées. Deux exclusions nécessitent encore `--allow-origin` — les headers forwardés n'établissent jamais la confiance same-origin, donc une origine navigateur `https` d'un reverse proxy à terminaison TLS n'est pas same-origin (et un intermédiaire HTTP clair qui réécrit le header `Host` ne l'est pas non plus, comme le `proxy_set_header Host $proxy_host` par défaut de nginx ou l'Ingress k8s ; le remède est `--allow-origin <origin>` pour l'origine que votre navigateur voit, ou un proxy qui forwarder `Host` verbatim — la traduction de port seule n'a besoin de rien, car seul le `Host` forwardé est comparé, avec seulement les ports par défaut de scheme `:80`/`:443` supprimés), et les routes d'upgrade WebSocket (terminal, voix) gardent une porte CSWSH séparée qui admet uniquement les origines loopback same-port, les origines explicitement en allowlist (y compris les wildcards de port loopback), et l'origine propre de l'écouteur Local Control ; le littéral `*` ne s'applique pas là.
- **L'automatisation de navigateur par extension Chrome est séparée du framing.** `qwen serve --allow-origin chrome-extension://<id>` permet à l'extension de framér le Web Shell et de se connecter au démon. Les outils console/réseau/capture d'écran/clic nécessitent une commande d'adaptateur CDP MCP externe : `QWEN_CDP_MCP_COMMAND=/path/to/cdp-mcp-adapter qwen serve --allow-origin chrome-extension://<id>`. Le paquet CLI principal ne bundle pas d'adaptateur d'automatisation de navigateur ; les clients peuvent vérifier `caps.features.includes('browser_automation_mcp')` avant de présenter ces outils comme disponibles.
- **Un enfant `qwen --acp` lancé reçoit l'environnement effectif de son runtime propriétaire.** Le démon gèle une base d'environnement de processus, applique le overlay settings/fichier env de ce workspace à un snapshot local au runtime, et ne réécrit jamais le overlay dans `process.env` ; les clés de même nom dans un autre runtime ne débordent pas. `QWEN_SERVER_TOKEN` est supprimé avant le lancement car l'agent n'a pas besoin du bearer du démon. Les variables affectant le loader (`NODE_OPTIONS`, `npm_config_node_options` et les redirections de fichier de configuration npm, `NODE_PATH`, `OPENSSL_CONF`, `NODE_REPL_EXTERNAL_MODULE`, `npm_config_node_gyp`, `npm_config_init_module`, `LD_PRELOAD`, `LD_AUDIT`, `DYLD_INSERT_LIBRARIES`, `BASH_ENV`, `ZDOTDIR`, les définitions de fonctions bash exportées `BASH_FUNC_*`) ne sont pas non plus passées aux sous-processus de session — le démon les supprime de son propre `process.env` et de la base d'env gelée avec laquelle les enfants hébergeant des sessions lancent (la base d'env les conserve uniquement sous le harnais `DEV=true`, dont les entrées `.ts` ont encore besoin du loader tsx), et les sources `.env` / `settings.json` `env` les rejettent (voir [settings](./configuration/settings.md)) ; cela s'applique à chaque session que le démon héberge. Les identifiants de base comme `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `QWEN_*`, et `DASHSCOPE_API_KEY` passent autrement sauf si le overlay runtime les modifie. **C'est intentionnel, pas une sandbox.** L'agent s'exécute avec le même UID et l'accès à l'outil shell, donc tout dans `~/.bashrc`, `~/.aws/credentials`, ou `~/.npmrc` est accessible par injection de prompt quoi qu'il arrive. L'isolation d'environnement entre runtimes n'est pas une frontière de sécurité du système d'exploitation ; n'exécutez pas `qwen serve` sous une identité qui possède des identifiants que vous ne confieriez pas à l'agent.
- **Les lectures de texte par l'agent sont locales à l'enfant et suivent les règles de permission CLI régulières, pas la limite de système de fichiers du workspace.** `read_file` direct peut atteindre des chemins de texte hôte en dehors de chaque workspace enregistré : les chemins externes sont par défaut en confirmation, et les règles allow ou les modes d'approbation peuvent les approuver automatiquement. Les lectures approuvées utilisent les limites de sortie CLI configurables plutôt que les limites de sortie retournée, snapshot complet et scan de texte grand du système de fichiers de workspace. Cela s'applique à chaque consommateur partagé de lecture de texte, donc les pré-lectures effectuées par les opérations d'écriture, édition, notebook, sed et artifact perdent ces limites ainsi que l'audit de lecture, le rejet de symlink et les protections TOCTOU côté lecture du système de fichiers de workspace — consultez [la conception de lecture](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-local-text-reads.md) pour la liste exacte. Parce qu'une charge de confirmation est construite en lisant le fichier, un diff hors-workspace est diffusé à **chaque** abonné SSE attaché avant que quiconque l'approuve — dans le CLI interactif, ce contenu n'est vu que par la personne au terminal. Considérez les clients démon authentifiés comme le même principal de sécurité. Les routes de système de fichiers HTTP restent limitées au workspace et le comportement de l'outil de découverte de l'agent est inchangé.
- **Les écritures finales approuvées des outils de texte intégrés ont une route same-host étroite.** `write_file`, `edit`, `notebook_edit` et l'éditeur sed simulé de l'outil shell attachent une provenance interne uniquement après que la politique de permission existante autorise l'ex��cution. Leur écriture finale ACP de texte peut donc cibler un chemin absolu en dehors du workspace propriétaire sans une deuxième confirmation ; les règles allow, AUTO/AUTO_EDIT et YOLO se comportent comme le CLI, tandis que le rejet, Plan, le refus Hook/Guard et l'annulation pré-exécution n'envoient pas l'écriture finale. L'annulation après qu'un outil est déjà entré dans une opération de système de fichiers non-annulable conserve le comportement existant de cet outil. Les cibles de workspace utilisent toujours WFS. Les cibles externes utilisent un writer hôte du démon avec le même snapshot de confiance, la limite encodée de 5 Mio, le rejet de symlink feuille, le verrou de chemin canonique, le rename atomique, la préservation de mode, le mode de nouveau fichier `0600` par défaut (configurable — voir [New-file mode for agent text writes](./qwen-serve-config.md#new-file-mode-for-agent-text-writes)), la garde de génération et l'audit de système de fichiers. Les écritures HTTP, les écritures ACP génériques ou non marquées, les intégrations injectées de bridge/registre de workspace/factory et les redirections shell arbitraires ne reçoivent pas cette exception. Voir [la conception d'écriture externe](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-external-tool-text-writes.md).
- **Files SSE bornées par abonné** — un client lent qui déborde sa file reçoit une trame terminale `client_evicted` et est fermé ; un consommateur bloqué ne peut pas épingler le démon.
- **Limite d'admission de prompt par session** — par défaut 5 prompts acceptés mais non résolus par session. Un client bogué ne peut pas mettre en file d'attente des promesses de prompt illimitées ou des attentes SSE temporaires pour une session.
- **Arrêt gracieux** — SIGINT/SIGTERM drainent les enfants agent avant de fermer l'écouteur (délai de 10s par enfant).

> ⚠️ **Les votes de permission sont limités à la session — plus une mise en garde partagée sur le bearer.** Préférez `POST /session/:id/permission/:requestId` : il route vers le runtime qui possède la session live nommée et ne retombe jamais sur le bridge principal — les nouvelles intégrations multi-workspace doivent toujours utiliser cette route (pré-vérifiez `caps.features.session_permission_vote`). Le `POST /permission/:requestId` global au processus legacy reste pour les anciens clients mono-workspace : il est lié au primaire et retourne `404` pour une session appartenant à un autre runtime enregistré — le même corps qu'un vote perdu sous la politique `first-responder` par défaut — donc un `404` là-bas ne signifie pas en soi que la requête a déjà été répondue. Table de routage : [référence de l'API REST du démon](../developers/daemon-rest-api-reference.md#permissions). Mise en garde permanente : chaque client détenant le bearer token est le même principal de sécurité — n'exécutez pas `qwen serve` derrière un bearer partagé avec des parties non fiables.
>
> ⚠️ **Limite connue — corps de `POST /session/:id/prompt` limité à 10 Mo.** Les prompts multimodaux contenant des images / PDFs / audio dépassant 10 Mo échoueront au moment de l'analyse du corps avant que la logique de route ne s'exécute (pas de streaming, pas d'annulation en cours d'upload). Solution : réduisez le contenu côté client, ou passez une référence de chemin et laissez l'agent lire le fichier via `readTextFile`.
>
> **Connexions SSE fantômes derrière NAT — bornées par défaut.** Un client
> qui disparaît SANS TCP RST (par ex. une boîte NAT supprimant silencieusement les flux
> inactifs) ou arrête simplement de lire garde son socket "vivant" au niveau
> du noyau. Trois couches activées par défaut bornent les dégâts :
>
> 1. **Reaper de stall d'écriture** — sur le flux d'événements de session REST
>    (`GET /session/:id/events`), le heartbeat de 15s continue de tenter
>    des écritures ; une fois le buffer d'envoi du noyau plein, l'écriture stalle sur
>    `drain`, et un flux en stall plus longtemps que le budget (par défaut 60s,
>    [`--writer-idle-timeout-ms <n>`](./qwen-serve-config.md#deadlines-and-writer-idle-timeout)
>    pour remplacer) reçoit une trame terminale `client_evicted` avec
>    `reason: 'writer_idle_timeout'` et est forcé-fermé (RST, donc
>    l'emplacement d'écouteur est libéré même face à un pair à fenêtre zéro). Les flux
>    idle sains dont les heartbeats continuent de flusher ne sont jamais évincés,
>    à aucun budget.
> 2. **TCP keepalive** — chaque socket accepté sur les écouteurs
>    primaire, local-control et remote-access active le keepalive avec un
>    délai idle de 30s, permettant au noyau de moissonner les connexions demi-ouvertes dont
>    le pair a disparu pendant que le socket est inactif.
> 3. **Limite d'admission SSE** — `--max-sse-connections` (par défaut 80% de la
>    limite d'écouteur) rejette les flux en dépassement avec `503` + `Retry-After`
>    AVANT qu'ils ne puissent occuper chaque emplacement `server.maxConnections`, donc
>    `/health` et le Web Shell restent accessibles même en saturation.
>    La limite couvre chaque surface de flux longue durée : le flux
>    d'événements de session REST, les événements de session agent, la génération de session/workspace,
>    les flux de bibliothèque d'artifacts et de questions annexes, le gestionnaire
>    d'événements de harnais hébergé, et les transports ACP SSE/WebSocket. Chaque écouteur
>    de pairing (local-control / remote-access) est en plus limité à
>    80% de son propre budget de 64 sockets (51 flux), donc une flotte LAN ne peut
>    pas non plus faire tomber la surface de pairing.
>
> Portée : le reaper de stall d'écriture (couche 1) couvre le flux d'événements
> de session REST uniquement ; les autres surfaces se terminent avec leurs propres cycles de vie (le
> générateur se termine, le TTL idle ACP moissonne, les heartbeats continuent de flusher) et
> sont bornées par la limite partagée en attendant. Un pair qui arrête de lire
> fait staller les écritures sur ces surfaces sans reaper pour récupérer l'emplacement :
> le flux conserve sa part de la limite jusqu'à ce que son cycle de vie se termine ou que
> l'arrêt le force-ferme, donc une flotte non-REST en stall peut consommer de la marge
> que le reaper récupérerait sur REST ; la limite partagée borne combien de tels emplacements
> peuvent exister à la fois. L'occupation est rapportée deux fois :
> `restSseActive` reste la surface d'événements REST seule, tandis que
> `runtime.transport.streamOccupancy` (total, par surface, par écouteur)
> et `connectedClients` de deep-health couvrent chaque surface par rapport à la
> même limite (`limits.maxSseConnections`,
> `limits.maxSseConnectionsPerListener`, `connectedClientsMax`). La
> limite d'abonnés EventBus par session (64) et la limite de connexions
> ACP par montage restent comme limites supplémentaires au niveau protocole.
>
> Les opérateurs sur des réseaux qui avalent les RST peuvent resserrer le budget du reaper
> (par ex. `30000`) ; le tag de capacité `writer_idle_timeout` est annoncé
> lorsqu'une valeur de flag explicite est définie.