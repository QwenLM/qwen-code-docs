# Qwen Code dans Zed

Utilisez Qwen Code comme agent externe dans [Zed](https://zed.dev/) via le Agent Client Protocol (ACP). Vous pouvez mentionner des fichiers avec ` @` dans le panneau Agent et revenir aux conversations précédentes dans la barre latérale des fils.

![Vue d'ensemble de Zed Editor](https://img.alicdn.com/imgextra/i1/O1CN01aAhU311GwEoNh27FP_!!6000000000686-2-tps-3024-1898.png)

## Installer depuis le registre ACP (recommandé)

Zed gère le package Qwen Code pour vous. Vous pouvez éviter l'installation globale de la CLI.

1. Ouvrez la palette de commandes de Zed et exécutez `zed: acp registry`. Vous pouvez aussi ouvrir **Agent Settings** → **External Agents** → **Add Agent** → **Install from Registry**.
2. Trouvez **Qwen Code** et cliquez sur **Install**.

   ![Registre ACP](https://img.alicdn.com/imgextra/i4/O1CN0186ybL61EeG35fHFjy_!!6000000000376-2-tps-3056-1705.png)

3. Dans le panneau Agent, démarrez un nouveau fil avec **Qwen Code**. Connectez-vous si vous y êtes invité, puis envoyez un message pour confirmer que vous recevez une réponse.

   ![Qwen Code ACP installé](https://img.alicdn.com/imgextra/i1/O1CN01OXHhoR1J8irAvjs8F_!!6000000000984-2-tps-1247-703.png)

## Migrer depuis l'extension Zed obsolète

[Zed a déprécié les extensions de serveur d'agents](https://zed.dev/docs/extensions/agent-servers) dans la v1.5.0. L'ancienne extension Qwen Code exécute la CLI `0.10.0` même si vous mettez à jour votre CLI globale.

Si vous avez installé Qwen Code depuis le panneau Extensions, vérifiez s'il apparaît déjà comme installé dans le registre ACP. Si nécessaire, installez-le en suivant les étapes ci-dessus. Confirmez que l'agent du registre répond dans un nouveau fil avant de supprimer l'ancienne extension du panneau Extensions.

## Utiliser une CLI locale comme agent personnalisé

Choisissez cette option si vous souhaitez gérer vous-même la version de la CLI. Installez [Node.js 22 ou ultérieur](https://nodejs.org/) et exécutez les commandes suivantes dans un terminal.

```bash
npm install -g @qwen-code/qwen-code
qwen --version
```

Dans Zed, ouvrez **Agent Settings** → **External Agents** → **Add Agent** → **Add Custom Agent**. Ajoutez l'entrée suivante à vos paramètres. Si vous avez déjà un objet `agent_servers`, ajoutez uniquement l'entrée `Qwen Code (local)` à l'intérieur.

```json
{
  "agent_servers": {
    "Qwen Code (local)": {
      "type": "custom",
      "command": "qwen",
      "args": ["--acp"]
    }
  }
}
```

Démarrez un nouveau fil avec **Qwen Code (local)** dans le panneau Agent.

![Intégration Qwen Code](https://img.alicdn.com/imgextra/i1/O1CN013s61L91dSE1J7MTgO_!!6000000003734-2-tps-2592-1234.png)

## Dépannage

- Si l'agent du registre est manquant, exécutez `zed: acp registry` et vérifiez que **Qwen Code** est installé.
- Si Zed ne trouve pas votre CLI locale, définissez `command` avec le chemin complet vers l'exécutable `qwen`.
- Si l'agent ne répond pas, exécutez `dev: open acp logs` depuis la palette de commandes. Lors du [signalement d'un problème](https://github.com/QwenLM/qwen-code/issues), incluez votre version de Zed, la méthode d'installation et les messages de log pertinents en ayant supprimé les secrets.