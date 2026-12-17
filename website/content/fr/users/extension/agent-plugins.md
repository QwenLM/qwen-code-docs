# Agent Plugins v1

Qwen Code charge nativement les packages portables [Agent Plugins v1](https://agent-plugins.org/). Le package conserve ses fichiers standard `plugin.json`, `mcp.json` et `SKILL.md` : l'installation ne génère pas de `qwen-extension.json` et ne réécrit pas les fichiers portables.

Utilisez les commandes d'extension existantes avec un répertoire local, un lien, une archive, un dépôt Git, une URL d'archive ou un package npm :

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

Le manifeste racine sélectionne le format avec `$schema`. La `version` du package est indépendante. Cet exemple cible le format 1.0.0 publié.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## Capacités prises en charge

| Capacité                                   | Support                                  |
| ------------------------------------------ | ---------------------------------------- |
| `skills/*/SKILL.md` en enfant direct       | Oui                                      |
| Serveurs MCP stdio                         | Oui                                      |
| Serveurs MCP Streamable HTTP               | Oui                                      |
| Serveurs MCP HTTP+SSE legacy               | Non ; l'entrée est ignorée               |
| `hooks.json` racine                        | Brouillon de travail 1.1.0 uniquement    |
| Commandes, agents et répertoires de hooks  | Ignorés                                  |
| Workflows                                  | Non ; le répertoire est ignoré           |
| Contexte, paramètres, canaux et apps Qwen  | Non                                      |
| Namespaces client `extensions.*`           | Non ; les namespaces non implémentés sont ignorés |

Les skills suivent la [spécification Agent Skills](https://agentskills.io/specification).
Un skill invalide est ignoré sans désactiver les skills valides frères. Le
champ expérimental `allowed-tools` est reconnu comme une chaîne mais n'accorde
pas d'outils Qwen pré-approuvés.

Pour les serveurs MCP stdio, Qwen Code développe `${PLUGIN_ROOT}` et `${PLUGIN_DATA}`
une fois dans `args`, les valeurs d'environnement et `cwd`. `PLUGIN_DATA` est un
répertoire accessible en écriture par installation dont le contenu persiste à travers les mises à jour et réinstallations.
Les endpoints MCP distants doivent utiliser HTTPS, à l'exception des endpoints HTTP en loopback.

## Hooks portables dans le brouillon 1.1.0

Pour opt-in au [brouillon de travail](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks),
définissez le schéma du `plugin.json` racine sur
`https://agent-plugins.org/schemas/1.1.0/plugin.schema.json`. Si le package
inclut `mcp.json`, utilisez `https://agent-plugins.org/schemas/1.1.0/mcp.schema.json`
à cet endroit également. Placez `hooks.json` à côté de `plugin.json`. Un package 1.0.0 ignore
ce fichier. Les fichiers spécifiques au client tels que `hooks/hooks.json` restent inactifs dans
les deux versions.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

Par exemple, enregistrez ceci sous `check.mjs` à la racine du plugin.

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

N'installez que les hooks auxquels vous faites confiance. Chaque handler s'exécute comme un nouveau processus local dans
la racine du plugin avec des arguments directs et sans shell implicite. Il reçoit
`PLUGIN_ROOT` et `PLUGIN_DATA` dans son environnement. Qwen Code développe
`${PLUGIN_ROOT}` et `${PLUGIN_DATA}` une fois dans les arguments.

Chaque processus lit un événement JSON depuis stdin. Quittez avec succès avec un stdout vide
pour ne pas donner d'avis, ou écrivez l'un des résultats JSON suivants.

| Événement          | Exemple de résultat                                                     |
| ------------------ | ----------------------------------------------------------------------- |
| `SessionStart`     | `{"additional_context":"Read the project guide."}`                      |
| `UserPromptSubmit` | `{"decision":"deny","reason":"Private prompt"}` ou contexte supplémentaire |
| `PreToolUse`       | `{"decision":"allow"}` ou `{"decision":"deny","reason":"Read only"}`    |
| `PostToolUse`      | `{"additional_context":"Check the result."}`                            |
| `Stop`             | `{"decision":"continue","reason":"Verify the change."}`                 |

Un refus l'emporte sur une approbation. Une approbation couvre uniquement l'entrée d'outil
actuelle et ne peut pas outrepasser une politique explicite ou une interaction utilisateur requise.
Les événements d'outil portent les données natives de Qwen Code et omettent le `tool_profile` optionnel.
Une sortie invalide, les timeouts et les codes de sortie non nuls ne fournissent aucune décision.
Le CLI headless signale la raison d'un prompt bloqué sur stderr.
