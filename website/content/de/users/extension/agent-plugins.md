# Agent Plugins v1

Qwen Code lädt portable [Agent Plugins v1](https://agent-plugins.org/)-Pakete nativ. Das Paket behält seine Standarddateien `plugin.json`, `mcp.json` und `SKILL.md`: Die Installation erzeugt keine `qwen-extension.json` und schreibt portable Dateien nicht um.

Verwende die bestehenden Erweiterungs-Befehle mit einem lokalen Verzeichnis, Link, Archiv, Git-Repository, Archiv-URL oder npm-Paket:

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

Das Root-Manifest wählt das Format über `$schema` aus. Die eigene `version` des Pakets ist unabhängig. Dieses Beispiel zielt auf das veröffentlichte 1.0.0-Format.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## Unterstützte Capabilities

| Capability                                   | Unterstützung                            |
| -------------------------------------------- | ---------------------------------------- |
| Direct-child `skills/*/SKILL.md`             | Ja                                       |
| Stdio-MCP-Server                             | Ja                                       |
| Streamable-HTTP-MCP-Server                   | Ja                                       |
| Legacy-HTTP+SSE-MCP-Server                   | Nein; der Eintrag wird übersprungen      |
| Root `hooks.json`                            | Nur 1.1.0 Working Draft                  |
| Commands, Agents und Hook-Verzeichnisse      | Ignoriert                                |
| Workflows                                    | Nein; das Verzeichnis wird ignoriert       |
| Qwen-Kontext, Einstellungen, Channels und Apps | Nein                                   |
| `extensions.*`-Client-Namespaces             | Nein; nicht implementierte Namespaces werden ignoriert |

Skills folgen der [Agent Skills specification](https://agentskills.io/specification).
Ein ungültiger Skill wird übersprungen, ohne gültige Nachbar-Skills zu deaktivieren. Das experimentelle `allowed-tools`-Feld wird als String erkannt, gewährt aber keine vorab genehmigten Qwen-Tools.

Für Stdio-MCP-Server expandiert Qwen Code `${PLUGIN_ROOT}` und `${PLUGIN_DATA}` einmalig in `args`, Umgebungswerten und `cwd`. `PLUGIN_DATA` ist ein beschreibbares, installations-spezifisches Verzeichnis, dessen Inhalt über Updates und Neuinstallationen hinweg erhalten bleibt. Remote-MCP-Endpunkte müssen HTTPS verwenden, ausgenommen Loopback-HTTP-Endpunkte.

## Portable Hooks im 1.1.0-Entwurf

Um den [Working Draft](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks) zu aktivieren,
setze das Schema der Root-`plugin.json` auf
`https://agent-plugins.org/schemas/1.1.0/plugin.schema.json`. Wenn das Paket
`mcp.json` enthält, verwende dort ebenfalls `https://agent-plugins.org/schemas/1.1.0/mcp.schema.json`.
Platziere `hooks.json` neben `plugin.json`. Ein 1.0.0-Paket ignoriert
diese Datei. Clientspezifische Dateien wie `hooks/hooks.json` bleiben in
beiden Versionen inaktiv.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

Speichere dies beispielsweise als `check.mjs` im Plugin-Root.

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

Installiere nur Hooks, denen du vertraust. Jeder Handler läuft als neuer lokaler Prozess im
Plugin-Root mit direkten Argumenten und ohne implizite Shell. Er erhält
`PLUGIN_ROOT` und `PLUGIN_DATA` in seiner Umgebung. Qwen Code expandiert
`${PLUGIN_ROOT}` und `${PLUGIN_DATA}` einmalig in Argumenten.

Jeder Prozess liest ein JSON-Ereignis von stdin. Beende erfolgreich mit leerem
stdout für keine Meinung, oder schreibe eines der folgenden JSON-Ergebnisse.

| Ereignis           | Beispiel-Ergebnis                                                     |
| ------------------ | --------------------------------------------------------------------- |
| `SessionStart`     | `{"additional_context":"Read the project guide."}`                    |
| `UserPromptSubmit` | `{"decision":"deny","reason":"Private prompt"}` oder zusätzlicher Kontext |
| `PreToolUse`       | `{"decision":"allow"}` oder `{"decision":"deny","reason":"Read only"}`  |
| `PostToolUse`      | `{"additional_context":"Check the result."}`                          |
| `Stop`             | `{"decision":"continue","reason":"Verify the change."}`               |

Eine Ablehnung hat Vorrang vor einer Genehmigung. Eine Genehmigung deckt nur die aktuelle Tool-
Eingabe ab und kann keine explizite Richtlinie oder erforderliche Benutzerinteraktion außer Kraft setzen.
Tool-Ereignisse tragen die nativen Daten von Qwen Code und lassen das optionale `tool_profile` weg.
Ungültige Ausgabe, Timeouts und Exit-Codes ungleich null liefern keine Entscheidung.
Die Headless-CLI meldet den Grund eines blockierten Prompts auf stderr.
