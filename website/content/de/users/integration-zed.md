# Qwen Code in Zed

Verwende Qwen Code als externen Agent in [Zed](https://zed.dev/) über das Agent Client Protocol (ACP). Du kannst Dateien mit ` @` im Agent-Panel erwähnen und in der Threads-Seitenleiste zu früheren Gesprächen zurückkehren.

![Zed Editor Übersicht](https://img.alicdn.com/imgextra/i1/O1CN01aAhU311GwEoNh27FP_!!6000000000686-2-tps-3024-1898.png)

## Aus der ACP-Registry installieren (empfohlen)

Zed verwaltet das Qwen-Code-Paket für dich. Du kannst die globale CLI-Installation überspringen.

1. Öffne die Befehlspalette von Zed und führe `zed: acp registry` aus. Du kannst auch **Agent Settings** → **External Agents** → **Add Agent** → **Install from Registry** öffnen.
2. Suche **Qwen Code** und klicke auf **Install**.

   ![ACP Registry](https://img.alicdn.com/imgextra/i4/O1CN0186ybL61EeG35fHFjy_!!6000000000376-2-tps-3056-1705.png)

3. Starte im Agent-Panel einen neuen Thread mit **Qwen Code**. Melde dich an, falls du dazu aufgefordert wirst, und sende dann eine Nachricht, um zu bestätigen, dass du eine Antwort erhältst.

   ![Qwen Code ACP installiert](https://img.alicdn.com/imgextra/i1/O1CN01OXHhoR1J8irAvjs8F_!!6000000000984-2-tps-1247-703.png)

## Von der Legacy-Zed-Erweiterung migrieren

[Zed hat Agent-Server-Erweiterungen](https://zed.dev/docs/extensions/agent-servers) in v1.5.0 als veraltet markiert. Die alte Qwen-Code-Erweiterung führt CLI `0.10.0` aus, auch wenn du deine globale CLI aktualisierst.

Falls du Qwen Code über das Erweiterungs-Panel installiert hast, prüfe, ob es bereits in der ACP-Registry als installiert erscheint. Installiere es gegebenenfalls mit den obigen Schritten. Bestätige, dass der Registry-Agent in einem neuen Thread antwortet, bevor du die alte Erweiterung aus dem Erweiterungs-Panel entfernst.

## Lokale CLI als benutzerdefinierten Agent verwenden

Wähle diese Option, wenn du die CLI-Version selbst verwalten möchtest. Installiere [Node.js 22 oder höher](https://nodejs.org/) und führe die folgenden Befehle in einem Terminal aus.

```bash
npm install -g @qwen-code/qwen-code
qwen --version
```

Öffne in Zed **Agent Settings** → **External Agents** → **Add Agent** → **Add Custom Agent**. Füge den folgenden Eintrag zu deinen Einstellungen hinzu. Wenn du bereits ein `agent_servers`-Objekt hast, füge nur den Eintrag `Qwen Code (local)` darin hinzu.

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

Starte einen neuen Thread mit **Qwen Code (local)** im Agent-Panel.

![Qwen Code Integration](https://img.alicdn.com/imgextra/i1/O1CN013s61L91dSE1J7MTgO_!!6000000003734-2-tps-2592-1234.png)

## Fehlerbehebung

- Falls der Registry-Agent fehlt, führe `zed: acp registry` aus und stelle sicher, dass **Qwen Code** installiert ist.
- Falls Zed deine lokale CLI nicht findet, setze `command` auf den vollständigen Pfad zur `qwen`-Executable.
- Falls der Agent nicht antwortet, führe `dev: open acp logs` aus der Befehlspalette aus. Wenn du [ein Problem meldest](https://github.com/QwenLM/qwen-code/issues), gib deine Zed-Version, die Installationsmethode und die relevanten Log-Nachrichten ohne Secrets an.