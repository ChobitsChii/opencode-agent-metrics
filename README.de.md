> **Eigenständiger Fork:** [ChobitsChii/opencode-agent-metrics](https://github.com/ChobitsChii/opencode-agent-metrics) wird unabhängig als **Chii Agent Metrics** gepflegt. Das Projekt basiert auf [OpenCode Agent Metrics](https://github.com/LynnGuo666/opencode-agent-metrics) von [Lynn Guo](https://github.com/LynnGuo666) und steht weiterhin unter der ursprünglichen [MIT-Lizenz](./LICENSE).
>
> [English](./README.md) · [Deutsch](./README.de.md)

# Chii Agent Metrics

Ein kompaktes Session-Observability-HUD für OpenCode Desktop. Drei Composer-Pills zeigen Laufzeit, Generierungsgeschwindigkeit und Cache-Kennzahlen; ihre Detailmenüs erhalten Token- und Agentenmetriken.

## Status und Kompatibilität

- Eigenständiger Fork, nicht Teil des Originalprojekts und ohne automatische Releases des Originals.
- Version **2.0.0** ist als [`v2.0.0`](https://github.com/ChobitsChii/opencode-agent-metrics/releases/tag/v2.0.0) auf GitHub veröffentlicht und wurde nativ in OpenCode 2.6.4 abgenommen. Es gibt keine npm-Veröffentlichung.
- Ziel ist OpenCode Desktop **2.6.4** mit Psychoscript-GUI-Contract **1.15**. Andere Versionen gehören noch nicht zur geprüften Kompatibilitätsmatrix.
- MIT-Lizenz und ursprünglicher Copyright-Hinweis für Lynn Guo bleiben erhalten. Die GUI-Migration basiert teilweise auf der ersten Implementierung aus [ZouHuaixins Upstream-PR #4](https://github.com/LynnGuo666/opencode-agent-metrics/pull/4/commits/6b4e7d26ec79c7080c5b6fc7dacec76413a4b677); Details stehen im [CHANGELOG.md](./CHANGELOG.md).

## Installation von GitHub

Der vorgesehene Installationsweg ist das öffentliche GitHub-Repository. Installiere die veröffentlichte Version:

```sh
opencode plugin add 'github:ChobitsChii/opencode-agent-metrics#v2.0.0'
```

Für reproduzierbare Installationen `v2.0.0` durch eine geprüfte vollständige Commit-SHA ersetzen. Ein Tag ist fixiert, während sich ein Branch bei Fork-Updates bewegen kann. OpenCode installiert das Plugin über den regulären Plugin-Befehl. Das Originalpaket `opencode-agent-metrics` nicht parallel zu diesem Fork installieren.

Eine Git-Branch-Installation kann mit `opencode plugin update` aktualisiert werden. Vor Nutzung neuer Metriken die installierte Revision prüfen. Bei einem fehlgeschlagenen Update eine bekannte Revision pinnen oder erneut installieren. Zum Entfernen den von der OpenCode-Version unterstützten Plugin-Verwaltungsbefehl verwenden oder den Eintrag aus der globalen `plugins`-Konfiguration und das zugehörige installierte Paket entfernen.

Das Repository lässt sich auch lokal verwenden. Den gewünschten Commit klonen/auschecken und OpenCodes reguläre Git-/lokale Plugin-Installation nutzen. Das Plugin deklariert zusätzlich ein Psychoscript-GUI-Fenster; nicht annehmen, dass der CLI-Plugin-Loader allein die Desktop-Pills einbindet.

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "/absoluter/pfad/zu/opencode-agent-metrics"
  ]
}
```

Den Pfad in das bestehende `plugins`-Array integrieren und keine anderen Konfigurationseinträge ersetzen. Dasselbe Plugin nicht zusätzlich als npm-Paket eintragen.

## Funktionen

Drei Pills erscheinen oberhalb des Composers:

- **Laufzeit:** zuletzt verwendetes Modell, aktuelle Runde, gesamte Session, Haupt-Agent, SubAgents und Komprimierungen.
- **Geschwindigkeit:** kumulierte und aktuelle Ausgabe- plus Reasoning-Token pro Streamingsekunde; `~` kennzeichnet eine abgesicherte Live-Schätzung.
- **Cache:** Trefferrate, Lese- und Schreibzugriffe, frische und gesamte Eingabe, Fehlerrate, Leseanteil, durchschnittliche Eingabe pro Aufruf und Modellaufrufe.

Die Detailmenüs erhalten die Token-Aufschlüsselungen: generierte, Ausgabe-, Reasoning-, Eingabe- und Cache-Token. Große Zähler nutzen kompakte `K`/`M`/`B`-Formatierung. Das zuletzt verwendete Modell wird aus der Assistant-Nachrichtenhistorie oder einer Live-`session.step.started`-Modellreferenz gelesen. Es ist eine Anzeige und ändert nicht die Modellauswahl.

Englisch, Deutsch und Chinesisch folgen der OpenCode-Oberflächensprache. Andere Sprachen fallen auf Englisch zurück. Platzierung, Theme und Menüdarstellung steuert der Host. Die früheren CSS-Animationen wurden nicht in den nativen Psychoscript-Renderer übernommen.

### Screenshots

Die anonymisierten Aufnahmen aus OpenCode Desktop zeigen das dunkle Theme. Das Plugin nutzt semantische Theme-Farben und passt sich auch an das helle Host-Theme an. Modellkennung und umgebender Gesprächsinhalt wurden aus den Bildern entfernt.

![Laufzeit-, Tempo- und Cache-Pills auf Deutsch (dunkles Theme)](docs/screenshots/de-dark-pills.webp)

| Laufzeit | Tempo | Cache |
| --- | --- | --- |
| ![Deutsches Laufzeitmenü, dunkles Theme](docs/screenshots/de-dark-duration.webp) | ![Deutsches Tempomenü, dunkles Theme](docs/screenshots/de-dark-speed.webp) | ![Deutsches Cache-Menü, dunkles Theme](docs/screenshots/de-dark-cache.webp) |

## Metrikdefinitionen und Grenzen

- **Laufzeit:** Summe der abgeschlossenen Haupt-Agent- und SubAgent-Ausführungen plus aktiver Ausführungszeit. Gleichzeitige Agenten werden addiert; die kumulierte Agentenlaufzeit kann daher länger als die reale Wandzeit sein.
- **Generierungsgeschwindigkeit:** `(Ausgabe + Reasoning-Token) / Streaming-Millisekunden`. Eine Live-Schätzung wird erst ab mindestens 200 geschätzten Token und 500 ms angezeigt. Wenn keine Streaming-Endzeit verfügbar ist, kann der Schrittabschluss nach der Generierung liegende Arbeit einschließen; historische Werte verwenden Nachrichtenzeitstempel.
- **Cache-Trefferrate:** `cache.read / (input + cache.read + cache.write)`. Bei Nenner null ist der Wert undefiniert.
- **Token gesamt:** `input + output + reasoning + cache.read + cache.write`.
- Abgeschlossene Compaction-Nutzung zählt zu Token-/Kostenwerten und Modellaufrufen, aber nicht zur Streaminggeschwindigkeit.
- Die historische Laufzeit wird aus Nachrichtenzeitstempeln geschätzt. Das Plugin lädt bereinigte serverseitige Session-Historie nach, um auch aus dem aktiven Kontext entfernte Nachrichten und Historie rund um Compaction zu erfassen.
- Die Suche nach SubAgent-Sitzungen ist begrenzt, damit sie nicht unbegrenzt Ressourcen verbraucht. Serverfehler oder sehr große Agentenfamilien können unvollständige Summen verursachen; bei auffälligen SubAgent-Zahlen die Logs prüfen.

Das Plugin liest Sitzungsmetadaten und bereinigte Nachrichtenhistorie über die bestehenden OpenCode-Serverdienste. Es fordert keine privilegierten Netzwerk-, Prozess-, Schreibzugriffs- oder sonstigen Fähigkeiten an. Prompts und Nachrichtentexte werden nicht angezeigt.

## Konfiguration

Es gibt keine pluginspezifischen Einstellungen. Den bestehenden globalen Plugin-Eintrag beibehalten; OpenCode bestimmt Sprache und Theme. Das Plugin fügt keine Tastenbelegungen, Einstellungsseite, Befehle oder separaten Dienste hinzu.

## Entwicklung

Voraussetzungen: Node.js 22.6 oder neuer und npm.

```sh
npm ci
npm run typecheck
npm test
npm pack --dry-run --ignore-scripts --json
```

`npm run build` kompiliert den Metrik-Reducer aus `src/metrics.ts` nach `gui/metrics.js` und prüft das Psychoscript-Fenstermodul gegen die OpenCode-2.6.4-GUI-Typen. `gui/metrics.js` wird eingecheckt; eine direkte Git-Installation darf keinen Lifecycle-Build voraussetzen. Die Tests führen das echte GUI-Modul in einem Host-Mock aus und decken Pill-Menüs, historische und Live-Metriken, Modellreferenzen, Sprachen, SubAgents, Compaction, Fehlerzustände und Historienverhalten ab.

Es sind keine GitHub-Actions-Workflows aktiv. Version 2.0.0 ist ausschließlich auf GitHub veröffentlicht; eine npm-Veröffentlichung unter `@chobitschii/opencode-agent-metrics` gehört nicht zu diesem Release.

Der Installationsbaum von `@opencode/plugin@2.6.4` meldet derzeit bei `npm audit --omit=dev` 15 moderate und eine hohe Schwachstellenmeldung. Der Paket-Dry-Run enthält 16 Projektdateien, aber keine eingebündelten Abhängigkeiten, kein `node_modules` und kein Lockfile; `@opencode/plugin` bleibt eine Runtime-Abhängigkeit, deren Baum OpenCode bei der GitHub-Installation auflöst. Die betroffenen `glob`-/`minimatch`- und `tar`-Pfade liegen laut Quellprüfung in den npm-/Installationswerkzeugen des Host-Pakets und werden von der Metrik-/GUI-Ausführung dieses Plugins nicht aufgerufen. Das reduziert das Runtime-Risiko des Plugins, beseitigt aber nicht die Host-/Installations-Advisories; vor einer Verteilung erneut bewerten.

## Fehlerbehebung

1. Prüfen, ob OpenCode Desktop einer getesteten Version entspricht und nur dieses Fork-Plugin installiert ist.
2. In den Desktop-Plugin-Einstellungen prüfen, ob das Plugin aktiviert ist. Lokale OpenCode-Logs auf Manifest-, Export-, Modul- oder Serverfehler untersuchen.
3. Fehlen die Pills, eine Session mit Assistant-Nutzungsdaten öffnen und den Abschluss des Historienladens abwarten. Leere Sessions haben keine anzuzeigenden Metriken.
4. Zeigt das Modell `—`, prüfen, ob die bereinigte Assistant-Historie eine `model`-Referenz enthält und `session.step.started` ankommt. Die Modellauswahl selbst wird nicht geändert.
5. Bei unvollständigen SubAgent- oder Cache-Summen Serververbindung und Historien-Logs prüfen. Datenbankänderungen und Cache-Löschungen sind nicht erforderlich.
6. Nach einer lokalen Codeänderung das Plugin nur in einer sicheren Testsitzung über Desktop neu laden. Keinen gemeinsam genutzten OpenCode-Dienst neu starten, während andere Sessions davon abhängen.

Die native Desktop-Abnahme wurde für OpenCode 2.6.4 bestätigt: Das Plugin wurde erkannt und aktiviert, alle drei Pills samt Detailmenüs wurden angezeigt und die deutschen Übersetzungen funktionierten. Die oben eingebundenen Screenshots sind zugeschnitten und Metadaten-bereinigt; Modellkennung und Gesprächshintergrund wurden entfernt.

## Danksagung und Lizenz

Originalprojekt: [Lynn Guo – OpenCode Agent Metrics](https://github.com/LynnGuo666/opencode-agent-metrics). Die deutsche und englische GUI-Lokalisierung in Upstream-PR #1 stammt von [Jennifer Graßl / ChobitsChii](https://github.com/ChobitsChii). Die Psychoscript-Portierung würdigt die Arbeit aus Upstream-PR #4 von [ZouHuaixin](https://github.com/zouhhx).

MIT-Lizenz, siehe [LICENSE](./LICENSE). Der ursprüngliche Copyright-Hinweis und ein zusätzlicher Hinweis auf Fork-Änderungen bleiben erhalten.
