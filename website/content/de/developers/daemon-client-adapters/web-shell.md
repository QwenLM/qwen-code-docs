# WebShell-Daemon-Adapter

## Ziel

Web-Chat- und Web-Terminal-Clients sollten `qwen serve` über die
Daemon-HTTP/SSE-APIs konsumieren und ein clientseitiges Transkript rendern. Native lokale TUI-,
Channel- und IDE-Integrationen behalten vorerst ihre bestehenden Standardpfade.

## Interface-Terminologie

Dieses Terminologie-Update deckt die Sidebar-Workspace-Überschrift und
Workspace-Erstellungs-/Verwaltungs-Labels, gewöhnliche Session-Erstellungsaktionen (einschließlich der
Workspace-Übersicht und der geteilten Managed-Workspace-Zeilenaktion), die Recent-Überschrift
und den Workspace-Memory-Geltungsbereich ab. Auf diesen Oberflächen verwenden die Labels
**Workspaces / 工作区**, **New session / 新建会话** und **Recent / 最近**;
ein einzelner verzeichnisbasierter Eintrag verwendet **Workspace / 工作区**. Der Memory-Geltungsbereich
verwendet **Workspace / 工作区级** und behält das chinesische Geltungsbereichs-Suffix.

Dies ist keine produktweite Terminologie-Migration. Bestehender Managed-Agent-Seitentext
und Registrierungsdialogtext (einschließlich 工作空间), der Session-Source-Tab
**Tasks / 任务**, Workspace-Ausführungshinweise, Offline-Host-Hinweise und anderer
Session-Hilfstext behalten ihre bestehende Formulierung. Agent-, Skills-, Workflow-, MCP-
und Genehmigungsbereichs-Labels liegen außerhalb dieses Updates. Geplante Aufgaben, Todo-Einträge,
Agent/Tool-Ausführungen, Projekte externer Dienste und Git-Worktrees behalten
ihre Fachbedeutungen. Die Gruppe **No-workspace sessions / 无工作区会话**
behält ihren Namen und ihre Platzierung; ihre Benennung und Hierarchie sind separate nachgelagerte
Arbeiten.

Bestehende Übersetzungs-Keys, SDK/API-Felder, gespeicherte Identifikatoren, Konfigurations-
Keys und Runtime-Logik bleiben unverändert. Label-abgeleitete DOM-Werte ändern sich
jedoch, einschließlich Dialog-`aria-label`, `data-web-shell-dialog-title` und Button-
Zugänglichkeitsnamen. Automatisierungen, die auf den alten Text passen, müssen ihre Selektoren aktualisieren;
beispielsweise lautet der Dialog-Titel jetzt **Add workspace** und nicht **Add Workspace**.
Der Sidebar-Trigger, die Dialog-Überschrift und der Nicht-Browse-Senden-Button verwenden alle
**Add workspace**; bereichsbasierte Dialog-Selektoren sind auf
`[data-web-shell-dialog]` zu beschränken, um sie vom Hintergrund-Trigger zu unterscheiden.
Die Recent-Überschrift und ihr Regionenname teilen sich weiterhin den gleichen Übersetzungs-
Key; ein separates beschreibendes Regionen-Label liegt außerhalb dieses reinen Text-Updates.

## Sidebar-Kategorie-Header

Pinned, Workspaces, No-workspace sessions und Recent sind gleichrangige einklappbare
Kategorien. Ihre aktiven Sidebar-Header verwenden die gleiche Höhe, Abstände, gedämpften
Text und den nachgestellten Erweiterungs-Chevron, einschließlich Hover- und Tastaturfokus-
Einblendregeln. No-workspace sessions behält seine unabhängige gespeicherte Erweiterungs-
Einstellung und sein Suchverhalten. Sein Header in den Archived-Einstellungen behält die
Workspace-Eintrags-Darstellung.

Chromium-Vergleich mit simulierten Daemon-Antworten (Hover über die eingeklappte
Kategorie No-workspace sessions):

| Before                                                                     | After                                                                   |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Workspace-entry header](../../assets/sidebar-category-header-before.png) | ![Peer category header](../../assets/sidebar-category-header-after.png) |

## Gemeinsamer UI-Vertrag

Verwende die TypeScript-SDK-Daemon-UI-Exports als gemeinsame Grenze:

```ts
import {
  DaemonClient,
  DaemonSessionClient,
  createDaemonTranscriptStore,
  normalizeDaemonEvent,
} from ' @qwen-code/sdk/daemon';
```

Die Aufteilung ist:

- `DaemonClient` verarbeitet Daemon-HTTP-Routen.
- `DaemonSessionClient` verwaltet Session-Erstellung/Anhängen und SSE-Replay.
- `normalizeDaemonEvent()` konvertiert Daemon-Wire-Events in UI-Events.
- `createDaemonTranscriptStore()` reduziert UI-Events in Transkript-Blöcke.

React-Clients können das von WebShell exportierte Binding verwenden:

```tsx
import {
  DaemonSessionProvider,
  useActions,
  useConnection,
  usePendingPermissions,
  useTranscriptBlocks,
} from ' @qwen-code/web-shell/daemon-react-sdk';
```

Minimale React-Struktur:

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

Der Provider erstellt oder hängt eine Daemon-Session an, abonniert SSE, speichert die letzte Event-ID
auf dem `DaemonSessionClient` und verbindet den Stream standardmäßig erneut. Caller können dies
mit `autoReconnect={false}` für Tests oder benutzerdefiniertes Verbindungsmanagement deaktivieren.

### Ausgewählte Sessions löschen

Die Session-Übersicht unterstützt das Löschen von mehr als 100 ausgewählten Sessions. Sie gruppiert
die Auswahl nach besitzendem Workspace und sendet sequenzielle Anfragen mit jeweils höchens
100 Session-IDs über den Client jedes Workspaces. Erfolgreiche Löschungen werden
berücksichtigt, auch wenn eine spätere Anfrage fehlschlägt, einschließlich der Bereinigung einer gelöschten aktuellen
Session, während der Fehlschlag in der Übersicht angezeigt wird.

Die Batch-Größe folgt der gemeinsamen 100-ID-Anfragevalidierung des Daemons für
Session-Löschung und -Archivierung, einschließlich Workspace-qualifizierter Routen. Während
der Löschung werden pro-Session- und Anfragefehler über Batches und
Workspaces hinweg beibehalten, unabhängig von ihrer Reihenfolge. Eine abgelehnte Anfrage stoppt die verbleibenden
Batches in ihrem Workspace; andere Workspace-Gruppen werden weiterhin verarbeitet.

### Composer-Anhänge entfernen

Im Desktop-WebShell-Composer entfernt Backspace oder Delete zuerst einen entfernbaren Kontext-Tag in der bestehenden Reihenfolge des Keys, wenn der Textbereich leer ist, sich der Cursor am Anfang befindet und keine Auswahl vorhanden ist. Wenn kein entfernbarer Kontext-Tag mehr vorhanden ist, wird der letzte Dateianhang entfernt, oder das letzte eingefügte Bild, wenn keine Dateien vorhanden sind. Datei- und Bildanhänge bleiben erhalten, solange der Textbereich nicht leer ist. Anhänge können auch über ihre individuellen Entfernen-Schaltflächen entfernt werden.

## Browser-Deployment-Formen

### Same-Origin lokaler POC

Eine vom Daemon bereitgestellte Seite kann den Daemon direkt aufrufen, da Seite und API eine
Origin teilen. Dies ist die bevorzugte frühe POC-Form für die Validierung von lokalem Web-Chat und
Web-Terminal.

### Remote-Web-Chat / Web-Terminal

Eine produktive Remote-Web-App sollte normalerweise mit einem Backend-for-Frontend kommunizieren. Das
BFF verwaltet Daemon-URL, Token, Workspace-Routing und Session-Metadaten und
leitet browser-sichere App-Events an den Browser weiter. Dies hält Bearer-Tokens aus dem
Browser-Speicher heraus und lässt das Deployment entscheiden, welchen Daemon/Workspace ein Benutzer
erreichen darf.

### Lokaler Browser gegen lokalen Daemon

Ein separater lokaler Dev-Server ist cross-origin zu `qwen serve`; er muss entweder
Daemon-Routen durch die gleiche Origin proxyen oder vom Daemon bereitgestellt werden. Der
Daemon weist willkürliche Browser-Origin-Anfragen absichtlich zurück.

## Rendering-Verantwortlichkeiten

WebShell hebt zeilenführende Slash-Tokens wie `/review` in Benutzernachrichten mit der gleichen blauen, fetten Darstellung wie im Composer hervor. Das Highlighting wird aus dem aufgezeichneten Text abgeleitet, daher gilt es auch beim erneuten Öffnen einer Session. Es ist ein Syntax-Hinweis, keine Bestätigung, dass ein Befehl existiert oder ausgeführt wurde. Nachrichtentext, klickbare URLs und annotierte Referenz-Chips bleiben erhalten.

Das gemeinsame Transkript-Modell ist semantisch, nicht visuell. UI-Clients entscheiden, wie sie
rendern:

- Benutzer- und Assistenten-Nachrichtenblöcke
- eingeklappte Thought-Blöcke
- Tool-Statuskarten
- Shell-Ausgabeblöcke
- Genehmigungsanfrage-Steuerelemente
- Status-/Fehler-/Debug-Blöcke

Das Web-Terminal ist ein browser-nativer semantischer Renderer. Es sollte terminalähnlich aussehen und
sich so anfühlen, mit Monospace-Layout, Scrollback, Prompt-Eingabe, Shortcuts und
Streaming-Blöcken, aber es ist kein roher PTY-Proxy und erfordert kein serverseitiges
Ink-Rendering.

## Merge-Sicherheit

- Die native `qwen`-TUI bleibt direkt und unverändert.
- `--acp`-, Channel- und IDE-Pfade bleiben standardmäßig unverändert.
- Der SDK-UI-Kern ist additiv.
- Das WebShell-React-Binding ist optional und läuft nur in Clients, die es
  importieren.
- Entfernter Daemon-TUI-Spike-Code sollte nicht als Produktmigration behandelt werden.

## Nachfolgende Schritte

- Das Verhalten des vom Daemon bereitgestellten WebShells und des eingebetteten IDE-Hosts abgestimmt
  halten.
- Erstklassige Chat- und Terminal-Renderer weiter auf Transkript-Blöcken
  aufbauen.
- Reichhaltigere typisierte Events nur dort hinzufügen, wo bestehende Daemon-Events für stabiles
  Browser-UI-Verhalten zu niedrig sind.
- Ein dediziertes ` @qwen-code/daemon-ui-core`-Paket in Betracht ziehen, wenn Nicht-SDK-Consumer
  den UI-Kern als unabhängige Abhängigkeit benötigen.
