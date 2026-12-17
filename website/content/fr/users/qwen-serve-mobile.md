# Utiliser Qwen Code sur un téléphone ou une tablette


Lancez Qwen Code sur votre ordinateur et continuez sur votre téléphone. Envoyez des tâches, vérifiez la progression et approuvez les modifications dans le navigateur. Votre ordinateur exécute les outils et conserve les fichiers du projet.

## Avant de commencer

1. Connectez les deux appareils au même réseau Wi-Fi privé de confiance.
2. [Configurez Qwen Code](./quickstart.md) sur l'ordinateur. Lancez `qwen` dans votre projet, vérifiez qu'un modèle répond, puis quittez la session interactive. L'appairage ne configure pas de modèle.
3. Choisissez **une** option ci-dessous. Si votre téléphone ouvre déjà le Web Shell via HTTPS sans avertissement, [ajoutez-le à votre écran d'accueil](#add-qwen-code-to-your-home-screen).

| Sur Wi-Fi        | [Essayer HTTP](#try-http) | [Configurer HTTPS](#set-up-https) |
| ---------------- | ------------------------- | --------------------------------- |
| Appairage QR     | Oui                       | Oui                               |
| Chiffrement      | Non                       | Oui                               |
| Microphone       | Bloqué                    | Avec autorisation                 |
| Service worker   | Bloqué                    | Pris en charge                    |
| Certificat       | Aucun                     | Approuvé par le téléphone         |

> Gardez le code QR et le lien d'appairage privés. Toute personne qui les possède peut exécuter des commandes sur votre ordinateur. Ne partagez pas de captures d'écran ou de journaux les contenant. Ne redirigez pas le port vers Internet.

## Essayer HTTP

HTTP envoie le jeton et vos données sans chiffrement. Pour un test bref sur un réseau de confiance, exécutez ceci dans le répertoire du projet :

```sh
qwen serve --local-control
```

Si on vous demande de choisir un réseau, exécutez `qwen serve --local-control --local-control-address 192.168.1.42` avec l'adresse IPv4 Wi-Fi de votre ordinateur. N'ajoutez pas `--hostname 0.0.0.0`. Local Control ouvre son propre écouteur.

[Scannez et vérifiez la connexion](#scan-and-check-the-connection). Pour une utilisation régulière, passez à HTTPS.

## Configurer HTTPS

Vous pouvez commencer ici sans avoir lancé HTTP d'abord. Le Web Shell inclut une progressive web app (PWA). Vous n'avez pas besoin d'un serveur séparé.

### Créer un certificat sur l'ordinateur

Trouvez votre adresse IPv4 Wi-Fi dans les détails du réseau sur macOS, avec `ipconfig` sur Windows ou avec `ip -4 addr` sur Linux. Évitez les adresses VPN. Si possible, réservez l'adresse dans votre routeur.

[Installez mkcert](https://github.com/FiloSottile/mkcert#installation). Sur macOS avec Homebrew, exécutez `brew install mkcert`. Ouvrez un terminal dans votre projet. Définissez `LAN_IP` avec votre adresse en utilisant **une** de ces commandes :

- Bash ou Zsh : `LAN_IP=192.168.1.42`
- PowerShell : `$LAN_IP = '192.168.1.42'`

Utilisez le même terminal pour le reste de la configuration. Gardez les clés en dehors de votre projet.

```sh
mkdir "$HOME/qwen-mobile"
mkcert -install
mkcert -cert-file "$HOME/qwen-mobile/serve.pem" -key-file "$HOME/qwen-mobile/serve-key.pem" localhost 127.0.0.1 "$LAN_IP"
mkcert -CAROOT
```

`mkcert -install` demande l'approbation d'une autorité de certification locale (CA) sur l'ordinateur. Cela peut nécessiter une approbation administrateur. La dernière commande affiche le répertoire de la CA.

### Approuver le certificat sur le téléphone

Le téléphone a besoin de sa propre configuration d'approbation. Une CA approuvée peut également émettre des certificats pour d'autres sites. N'installez qu'une CA que vous contrôlez. Transférez **uniquement `rootCA.pem`** depuis le répertoire de la CA via un canal de confiance tel qu'un câble USB ou AirDrop. Ne partagez jamais `rootCA-key.pem` ni `serve-key.pem`.

- **iPhone ou iPad :** Ouvrez le certificat et autorisez le téléchargement du profil. Dans **Réglages → Général → Gestion des profils et des appareils**, sélectionnez le profil téléchargé et installez-le. Ensuite, allez dans **Réglages → Général → Informations → Réglages des certificats**. Activez la confiance complète pour ce certificat racine.
- **Android :** Dans les paramètres, recherchez **Installer un certificat**. Choisissez **Certificat CA**, confirmez votre identité et sélectionnez le fichier. Si le sélecteur de fichiers masque les fichiers `.pem`, renommez une copie en `rootCA.crt`. Les noms de menus varient selon l'appareil.

Si votre organisation bloque l'installation de CA, demandez à votre administrateur un point d'accès HTTPS de confiance. Ne contournez pas les avertissements de certificat.

### Démarrer HTTPS

Si vous avez lancé le test HTTP, attendez que les tâches se terminent et appuyez sur `Ctrl+C` dans ce terminal de test. Dans le terminal où vous avez défini `LAN_IP`, exécutez :

```sh
qwen serve --local-control --local-control-address "$LAN_IP" --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem"
```

## Scanner et vérifier la connexion

1. Gardez le terminal ouvert. Scannez le code QR **Local Control** actuel avec la caméra du téléphone. Ouvrez le lien dans Safari ou Chrome. Utilisez l'adresse et le port affichés, pas `localhost` (le téléphone lui-même).
2. **Pour HTTPS**, vérifiez que l'adresse commence par `https://` et que le navigateur n'affiche aucun avertissement de certificat.
3. **Vérifiez la connexion :** Vérifiez le projet sélectionné dans la zone de message.
4. **Vérifiez le modèle :** Envoyez **Reply with OK. Do not use tools.** Recherchez la réponse sous votre message.

![Test du modèle répondant OK dans une fenêtre de téléphone simulée](../assets/qwen-serve-mobile/phone.png)

## Ajouter Qwen Code à votre écran d'accueil

Utilisez la page HTTPS de confiance. Si vous avez essayé HTTP, [configurez HTTPS](#set-up-https) d'abord.

- **iPhone ou iPad :** Dans Safari, appuyez sur **Partager → Ajouter à l'écran d'accueil**. Si affiché, activez **Ouvrir comme app Web**. Appuyez sur **Ajouter**.
- **Android :** Dans Chrome, appuyez sur **⋮ → Ajouter à l'écran d'accueil → Installer** ou **Installer l'application**, selon la version.

Ouvrez **Qwen Code** depuis l'écran d'accueil. L'application démarre à `/`, pas au lien d'appairage. Si un jeton Local Control vous est demandé, saisissez la valeur après `#token=` dans le lien actuel du terminal. Ne saisissez pas votre clé API de modèle.

**Vérifiez l'application :** Ouvrez une session depuis la barre latérale. Si vous avez envoyé le message de test, recherchez la réponse. Sinon, envoyez un message maintenant et vérifiez que vous obtenez une réponse.

## Continuer le travail et se déconnecter

Sélectionnez une session ou choisissez **Nouvelle session** et vérifiez le workspace. Développez le résumé des outils pour voir ce qui a été exécuté. Si une approbation est demandée, vérifiez d'abord la commande et les fichiers cibles. Un autre client connecté peut répondre en premier.

![Entrée WriteFile développée dans une fenêtre de téléphone simulée avec un modèle de test local](../assets/qwen-serve-mobile/task.png)

Pour révoquer l'accès sans arrêter le démon, ouvrez le Web Shell local de l'ordinateur. Allez dans **Settings → Daemon → Local Control → Disconnect phone access**. Vérifiez que la carte affiche **Off**.

![Carte Local Control dans le Web Shell de bureau avec l'accès désactivé](../assets/qwen-serve-mobile/control.png)

Cela déconnecte tous les clients utilisant cet écouteur. Supprimer l'icône ne révoque pas l'accès. Si vous retirez la CA, supprimez également son profil ou certificat du téléphone.

## À propos de l'application installée

Tout navigateur pris en charge peut installer le Web Shell, y compris sur un bureau : utilisez l'action **Installer l'application** ou **Ajouter à l'écran d'accueil** du navigateur. L'application installée ouvre le même serveur dans une fenêtre autonome avec le nom et l'icône Qwen Code. La disponibilité dépend du navigateur et de l'appareil.

Utilisez une connexion HTTPS de confiance pour un téléphone ou un autre appareil distant ; HTTP sur `localhost` ou une adresse de boucle locale est pris en charge pour le développement local. HTTP simple sur une IP LAN n'active pas le service worker, et l'installation ne contourne pas les vérifications de certificat ou d'authentification.

L'installation lance toujours la racine du serveur. Un jeton, un lien de session ou un workspace dans l'adresse actuelle n'est jamais inclus dans l'URL de lancement de l'application. Vous devrez peut-être saisir à nouveau le jeton dans l'application installée : elle utilise le flux d'authentification existant du Web Shell et n'ajoute pas de stockage persistant d'identifiants.

Le serveur doit rester en cours d'exécution et accessible. Le service worker met en cache uniquement les assets de build avec un hachage de contenu ; les requêtes API, les flux d'événements et les requêtes authentifiées passent toujours par le réseau. Aucune conversation, fichier, réponse API ou identifiant n'est enregistré dans son cache. Une fois que le worker contrôle une page, ouvrir la racine ou un lien de session alors que la connexion échoue affiche une page de réessai. L'application ne fournit pas de travail hors ligne, de Web Push ni de notifications lorsqu'elle est fermée. Un nouveau worker remplace l'ancien pour les onglets ouverts sans forcer le rechargement de la page.

Les métadonnées d'installation utilisent l'identité Qwen Code intégrée ; le branding personnalisé d'exécution s'applique toujours à l'intérieur du Web Shell. Les consommateurs de bibliothèque embarquée n'enregistrent pas le worker. Pour supprimer l'installation, utilisez la gestion des applications de votre navigateur ou de votre système d'exploitation ; pour supprimer son service worker et les données de site stockées, utilisez les paramètres de site du navigateur.

## Dépannage

- **Que se passe-t-il si je verrouille mon téléphone ?** Verrouiller le téléphone ou fermer la page n'arrête pas le démon. Les tâches peuvent continuer tant que l'ordinateur reste éveillé. Rouvrez la session pour vérifier les approbations en attente.
- **Puis-je éteindre l'ordinateur ?** Non. L'application met en cache les assets statiques mais ne peut pas exécuter de tâches hors ligne. Pour le démarrage après un redémarrage, consultez les [modèles de lancement local](./qwen-serve-deploy-local.md). Ils n'activent pas l'accès par téléphone par défaut. Protégez les journaux contenant les liens d'appairage.
- **Puis-je passer aux données cellulaires ?** Pas avec cette configuration seule. Votre téléphone a besoin d'une route réseau vers l'ordinateur.
- **Le lien QR expire :** Vérifiez le port actuel, l'état de veille de l'ordinateur, les règles du pare-feu et l'isolation du Wi-Fi invité. Ne désactivez pas le pare-feu.
- **L'avertissement de certificat revient :** Vérifiez l'approbation du téléphone. Si l'IP a changé, définissez à nouveau `LAN_IP`, répétez la commande `mkcert -cert-file`, redémarrez HTTPS, scannez à nouveau et remplacez l'ancienne icône.
- **Aucune action d'installation :** Ouvrez la page HTTPS de confiance dans le navigateur complet, pas dans un aperçu de scanner. Le navigateur décide s'il propose l'installation. Un raccourci seul ne prouve pas que le service worker est actif.
- **L'application demande un jeton après le redémarrage :** Utilisez le dernier lien d'appairage. Si l'adresse a changé, réinstallez depuis la nouvelle adresse.
- **Le chat fonctionne mais pas la voix :** Vérifiez HTTPS et l'autorisation du microphone. Pour un autre écouteur ou proxy, vérifiez les [exigences d'origine du navigateur](./qwen-serve-security.md#bind-to-a-network-interface).