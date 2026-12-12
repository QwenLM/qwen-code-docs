# Web Fetch Tool (`web_fetch`)

Dieses Dokument beschreibt das `web_fetch`-Tool für Qwen Code.

## Beschreibung

Verwenden Sie `web_fetch`, um eine Seite abzurufen und eine Frage dazu zu stellen. Die CLI verwendet normalerweise ein kleines, schnelles Modell, um den Prompt zu beantworten. Bei einigen Markdown-Antworten gibt es die Seite direkt zurück, damit das aufrufende Modell sie verwenden kann.

### Argumente

`web_fetch` erwartet drei Argumente:

- `url` (string, erforderlich): Die URL, von der Inhalte abgerufen werden sollen. Muss eine vollständig ausgebildete gültige URL sein, die mit `http://` oder `https://` beginnt.
- `prompt` (string, erforderlich): Der Prompt, der beschreibt, welche Informationen aus dem Seiteninhalt extrahiert werden sollen.
- `format` (string, optional): Steuert ausschließlich den `Accept`-Header, der an den Server gesendet wird, und gibt Ihre Inhaltspräferenz an. Der Server entscheidet, welcher Content-Typ zurückgegeben wird. Standardmäßig `"auto"`, wenn nicht angegeben.
  - `"auto"` (Standard): Bevorzugt Markdown über Content Negotiation (`Accept: text/markdown, text/html;q=0.9, text/plain;q=0.8, */*;q=0.1`), fällt dann auf HTML, Klartext oder andere Inhaltstypen zurück. **Für die meisten Anwendungsfälle empfohlen**, da es den Tokenverbrauch für Server, die Markdown unterstützen, um bis zu 80% reduzieren kann, während es weiterhin mit reinen JSON-APIs funktioniert.
  - `"markdown"`: Bevorzugt `Accept: text/markdown, */*;q=0.1`. Dies fordert Markdown an, ohne zu garantieren, dass das Tool den Body wortwörtlich zurückgibt.
  - `"html"`: Bevorzugt `Accept: text/html, */*;q=0.1`. Verwenden, wenn der Server HTML im Accept-Header erfordert. HTML-Antworten werden in lesbaren Text umgewandelt.
  - `"text"`: Bevorzugt `Accept: text/plain, */*;q=0.1`. Verwenden, wenn Sie gezielt Klartext-Inhalte benötigen.

## So verwenden Sie `web_fetch` mit Qwen Code

Um `web_fetch` mit Qwen Code zu verwenden, geben Sie eine URL und einen Prompt an, der beschreibt, was Sie aus dieser URL extrahieren möchten. Das Tool fragt vor dem Abruf der URL um eine Bestätigung. Nach der Bestätigung ruft das Tool den Inhalt ab und gibt ihn wie unter [Inhaltsverarbeitung](#wichtige-hinweise) beschrieben zurück.

Das Tool tut automatisch Folgendes:

- Konvertiert HTML in Text, wenn nötig
- Verarbeitet GitHub-Blob-URLs (konvertiert sie zu Raw-URLs)
- Stuft HTTP-URLs aus Sicherheitsgründen auf HTTPS hoch
- Unterstützt Content Negotiation für Markdown (reduziert den Tokenverbrauch signifikant)

Verwendung:

```
web_fetch(url="https://example.com", prompt="Summarize the main points of this article")
```

Mit Formatangabe:

```
web_fetch(url="https://example.com", prompt="Get the raw content", format="markdown")
```

## `web_fetch`-Beispiele

Fassen Sie einen einzelnen Artikel zusammen:

```
web_fetch(url="https://example.com/news/latest", prompt="Can you summarize the main points of this article?")
```

Bestimmte Informationen extrahieren:

```
web_fetch(url="https://arxiv.org/abs/2401.0001", prompt="What are the key findings and methodology described in this paper?")
```

GitHub-Dokumentation analysieren:

```
web_fetch(url="https://github.com/QwenLM/Qwen/blob/main/README.md", prompt="What are the installation steps and main features?")
```

Markdown-Inhalt abrufen (für Server, die Markdown for Agents unterstützen):

```
web_fetch(url="https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/", prompt="Extract the key information", format="markdown")
```

## Wichtige Hinweise

- **Einzelne URL-Verarbeitung:** `web_fetch` verarbeitet jeweils eine URL. Um mehrere URLs zu analysieren, tätigen Sie separate Aufrufe an das Tool.
- **URL-Format:** Das Tool stuft HTTP-URLs automatisch auf HTTPS hoch und wandelt GitHub-Blob-URLs zur besseren Inhaltsabfrage in das Raw-Format um.
- **Content Negotiation:** Das Tool unterstützt Content Negotiation gemäß „Markdown for Agents". Bei Verwendung von `format="auto"` (Standard) sendet es `Accept: text/markdown, text/html;q=0.9, text/plain;q=0.8, */*;q=0.1`, sodass Server, die Markdown unterstützen, diesen direkt statt HTML zurückgeben können. Der niedrig priorisierte Fallback `*/*` stellt sicher, dass JSON-only-APIs und andere Nicht-Text-Endpunkte weiterhin abrufbar sind. Dies kann den Tokenverbrauch um bis zu 80 % reduzieren.
- **Inhaltsverarbeitung:** Die CLI gibt Markdown wortwörtlich zusammen mit den Fetch-Metadaten zurück, wenn die finale URL (nach Rewrites und Redirects) auf der [Vorab-genehmigten Dokumentationsliste](https://github.com/QwenLM/qwen-code/blob/main/packages/core/src/tools/web-fetch-preapproved.ts) steht, der Content-Typ der Antwort `text/markdown` enthält und der Inhalt höchstens 100.000 Zeichen umfasst und nicht gekürzt wurde. In diesem Fall erfolgt kein Modell-Call. Das aufrufende Modell kann den Prompt auf das zurückgegebene Dokument anwenden. Bei anderen Text-Antworten sendet das Tool den Prompt und den normalisierten Inhalt an das schnelle Modell. Schlägt diese Verarbeitung nach einem erfolgreichen Fetch fehl, wird der verfügbare Text mit einer Warnung zurückgegeben.
- **Ausgabequalität:** Die Qualität der Ausgabe hängt von der Klarheit der Anweisungen im Prompt ab.
- **MCP-Tools:** Wenn ein von MCP bereitgestelltes Web-Fetch-Tool verfügbar ist (beginnt mit „mcp\_\_"), bevorzugen Sie die Verwendung dieses Tools, da es möglicherweise weniger Einschränkungen hat.

## Unterstützung für Markdown for Agents

Das `web_fetch`-Tool von Qwen Code implementiert Unterstützung für die [Markdown for Agents](https://blog.cloudflare.com/markdown-for-agents/)-Spezifikation von Cloudflare. Diese Funktion ermöglicht es Websites, Markdown-Inhalte direkt an KI-Agenten auszuliefern, was den Tokenverbrauch im Vergleich zum Parsen von HTML erheblich reduziert.

### So funktioniert's

1. Der Parameter `format` steuert **nur** den an den Server gesendeten `Accept`-Header (er beeinflusst nicht das Ausgabeformat):
   - `format="auto"`: sendet `Accept: text/markdown, text/html;q=0.9, text/plain;q=0.8, */*;q=0.1`
   - `format="markdown"`: sendet `Accept: text/markdown, */*;q=0.1`
   - `format="html"`: sendet `Accept: text/html, */*;q=0.1`
   - `format="text"`: sendet `Accept: text/plain, */*;q=0.1`
2. Wenn der Server Markdown unterstützt, gibt er `Content-Type: text/markdown` zurück.
3. Das Tool verwendet Markdown- oder Klartext-Inhalte direkt ohne Konvertierung.
4. Wenn der Server HTML zurückgibt, konvertiert es diesen in ein lesbares Textformat für die LLM-Verarbeitung; Markdown, Klartext und Fallback-Inhaltstypen wie JSON werden unverändert verwendet.
5. Die CLI gibt entweder berechtigtes Markdown direkt zurück oder verarbeitet den Text wie unter [Inhaltsverarbeitung](#wichtige-hinweise) beschrieben.

### Vorteile

- **Token-Effizienz:** Markdown-Inhalte verwenden typischerweise 80 % weniger Token als äquivalentes HTML.
- **Bessere Struktur:** Markdown bewahrt die semantische Struktur (Überschriften, Listen usw.).
- **Abwärtskompatibel:** Funktioniert mit allen Websites, verbesserte Erfahrung für unterstützende Server.

### Beispielserver, die Markdown unterstützen

- Cloudflare Developer Documentation
- Cloudflare-Blog
- Jede Website, die die Funktion „Markdown for Agents" von Cloudflare verwendet.