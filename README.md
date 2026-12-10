# sogehtbowling.ch

Website des Bowlingteams **Hoppi Galoppi Solutions**. Reines HTML, CSS und JavaScript, ohne Build-Schritt. Läuft auf jedem statischen Hosting, zum Beispiel GitHub Pages.

## Aufbau

```
index.html        Seitengerüst (Navigation, Abschnitte, Spiel-Bereich)
content.json      Alle Inhalte, die sich ändern: Team, Turnier, Geschichte, Sprüche
css/styles.css    Gestaltung (Farben, Schriften, Layout, Animationen)
js/site.js        Lädt content.json, Countdown, Intro, Navigation
js/rules.js       Spielregeln ohne Grafik: offizielle Zählung, Frame-Ablauf, Spruchauswahl
js/comics.js      Comic-Einblendungen: Sprechblase, Spare-, Strike-, Abschluss- und Rekord-Stern
js/share.js       Bild zum Teilen am Spielende (Spieltafel, Bahn mit Stern, Adresse)
js/physics.js     Physik ohne Grafik: Kugel, Pins, Zusammenstösse, Einstellungen
js/tour.js        Einführung beim ersten Wurf: welche Schritte jemand noch sehen soll (ohne Grafik)
js/game.js        Das Bowling-Spiel: Ablauf eines Wurfs, Pinsetter, Zeichnen, Eingabe
assets/logo.svg   Logo inkl. funkelndem Feenstaub
assets/og.png     Vorschaubild beim Teilen auf Social Media (1200 × 630)
tests/            Automatische Tests und Vorschau aller Sprüche (siehe „Tests“)
```

Das Spiel zählt nach den offiziellen Regeln: 10 Frames, Strike = 10 plus die nächsten zwei Würfe, Spare = 10 plus der nächste Wurf, im 10. Frame bis zu drei Würfe. Oben im Spiel steht die übliche Bowling-Tafel. Nach dem 10. Frame zeigt ein Abschluss-Stern die Punktzahl, ein Tipp startet ein neues Spiel.

## Inhalte pflegen

Fast alles, was sich ändert, steht in **`content.json`**. HTML oder JavaScript müssen dafür nicht angefasst werden.

- **Nächstes Turnier:** `turnier.datum` (Format `JJJJ-MM-TTTHH:MM:SS`, z.B. `2027-03-13T10:00:00`) steuert den Countdown, `turnier.text` ist der Satz darüber.
- **Team:** Ein Eintrag pro Person mit `name`, `rolle`, `text` und den drei Farben der Kugel (`kugel`: hell, mittel, dunkel, als Hex-Farben wie `#ff7a1a`).
- **Geschichte:** `zahlen` sind die vier Kennzahlen. In `eintraege` steht die Turnierliste, das neueste Turnier zuoberst. Ein neues Turnier oben einfügen:
  ```json
  {"rang": 5, "liga": "Europa League", "datum": "Samstag, 20. März 2027", "turnier_nr": 21, "witz": "Euer Spruch."},
  ```
  Ränge 1 bis 3 werden automatisch hervorgehoben.
- **Sprüche im Spiel:** Unter `sprueche`, pro Situation drei Töpfe: `any` (immer möglich, mindestens ein Spruch), `schnell` (harter Wurf), `sanft` (weicher Wurf). Derselbe Spruch kommt nie zweimal hintereinander.
  - Situationen beim ersten Wurf: `strike`, `rinne1`, `luft1` (nichts getroffen), `wenig1`, `mittel1`, `viel1`, `neun1`, `mitte1` (nur die Aussenpins stehen)
  - beim zweiten Wurf: `spare`, `rinne2`, `luft2`, `knapp2` (einer bleibt stehen), `rest2gut`, `rest2mittel`, `rest2schwach`
  - letzter Wurf im 10. Frame auf neue Pins: `ende0`, `ende_wenig`, `ende_viel`
  - `keinekugel`: Klick auf die Bahn, bevor die Kugel aus dem Rücklauf geholt wurde (nur `any`). Am besten mit Hinweis, wo die Kugel liegt
  - `bier`, `bierzittrig` und `bierviel`: beim Trinken von Zielwasser (nur `any`). `bier`, wenn die Wette gewonnen ist (ruhigere Hand), `bierzittrig`, wenn sie verloren ist, `bierviel`, wenn sie verloren ist und das Ziel schon schwankt
  - `bierleer`: Klick auf die Harasse, obwohl seit dem letzten Wurf schon getrunken wurde (nur `any`). Am besten mit Hinweis, dass es erst nach dem nächsten Wurf wieder Bier gibt
  - `harasseleer`: Klick auf die Harasse, wenn alle sechs Flaschen leer sind (nur `any`)
  - `{rest}` wird durch die Zahl der stehenden Pins ersetzt („zwei“, „drei“ …). Nur dort verwenden, wo mindestens zwei Pins stehen, sonst entsteht „einer sind …“.
  - Strike- und Spare-Sprüche nicht mit „Strike!“ oder „Spare!“ beginnen, der Titel steht schon gross im Stern.
  - Schweizer Schreibweise: „ss“ statt „ß“.
- **Bewertung am Spielende:** Unter `endwertung` eine Liste mit Punktgrenze und Text, z.B. `{"ab": 150, "text": "Starkes Spiel."}`. Es gilt der höchste Eintrag, dessen `ab` erreicht ist. Die Liste beginnt bei 0 und ist aufsteigend.
- **Neuer Rekord:** Der Browser merkt sich die persönliche Bestmarke (`localStorage`, Eintrag `hg-bestmarke`, nirgends angezeigt). Wird sie übertroffen, erscheint statt der Bewertung ein goldener Stern mit einem Text aus `rekord` (Liste, Platzhalter `{bisher}` = alte Bestmarke). Das erste Spiel setzt die Bestmarke nur, ein Rekord ist es noch nicht.
- **Einführung:** Unter `einfuehrung` Titel und Text für jeden Schritt (`kugel`, `wurf`, `bier`) und für den Stern zum Schluss (`los`) sowie das Wort vor neuen Schritten (`neu`). Mehr dazu unter „Einführung beim ersten Wurf“.
- **Teilen:** Am Spielende erscheint auf der Bahn ein Knopf „Teilen“. Er teilt ein Bild (Spieltafel, Bahn mit Abschluss-Stern, Adresse; erzeugt in `js/share.js`) zusammen mit einem Text über das Teilen-Menü des Geräts. Ohne Teilen-Menü kommt das Bild in die Zwischenablage, sonst wird es heruntergeladen. Der Text dazu steht unter `teilen` (z.B. „Schaffst du mehr?“), der Link wird automatisch angehängt. Punkte und Rekord stehen schon im Bild; wer sie trotzdem im Text will, kann `{punkte}` verwenden. Der Link kommt aus `og:url` in `index.html`.

Wichtig beim Bearbeiten: Texte in `"Anführungszeichen"`, Kommas zwischen Einträgen, kein Komma nach dem letzten Eintrag. Wer unsicher ist, prüft die Datei kurz auf [jsonlint.com](https://jsonlint.com).

## Schwierigkeit anpassen

Alle Werte für das Spielgefühl stehen oben in **`js/physics.js`** im Block `TUNING`, jeder mit einem kurzen Kommentar. Die wichtigsten:

- `pinImpulse`: Stoss von Pin zu Pin, der Hauptregler für die Strike-Quote. Schon ±0.01 ist spürbar.
- `pocketCarry` / `headOnCarry`: Bonus für einen Treffer in die Tasche (knapp neben den vordersten Pin) bzw. Abzug für einen frontalen Treffer.
- `aimNoise` / `hookNoise`: wie stark der Zufall den Wurf ablenkt.
- `pushLen`: wie weit man für volle Wucht nach vorne ziehen muss.
- `pushAim`: wie stark seitliches Ziehen die Richtung ändert (kleiner = verzeihender).
- `pushWobble`: wie stark der Pfeil bei viel Wucht zittert.
- `speedMin` / `speedMax`: Tempo der Kugel bei wenig bzw. voller Wucht.
- `beerOdds`, `beerCalm`, `beerShaky`, `beerHandMin`, `beerHandMax`, `beerRecover`, `beerSafe`, `beerSway`, `beerSwayMax`, `beerDecay`: Zielwasser (siehe unten).

**Zielwasser:** Links neben der Bahn steht eine Harasse mit sechs Flaschen, leicht von oben gesehen. Ein Klick nimmt die angeklickte volle Flasche heraus (daneben geklickt: die nächstgelegene), der Kronkorken springt ab, getrunken wird zum Spieler hin, dann kommt die leere Flasche zurück in ihr Fach. Wie viele Bier es waren, zeigen die leeren Flaschen (ohne Kronkorken). Pro Wurf gibt es ein Bier, nach sechs ist die Harasse leer. Jedes Bier ist eine Wette: Mit der Chance aus `beerOdds` wird das Zittern schwächer (mal `beerCalm`), sonst stärker (mal `beerShaky`). Die Chance hängt vom Pegel ab: 80 % beim ersten Bier, dann 55 %, 30 % und ab dem vierten am Stück 10 %. Der Pegel steigt pro Bier um eins und sinkt bei jedem Wurf ohne Bier um `beerDecay`, die Hand erholt sich dabei um `beerRecover`. Ab `beerSafe` schwankt zudem der Zielpfeil langsam hin und her (`beerSway` pro Bier darüber), die Bahn bleibt ruhig. Zudem sieht man die Pins doppelt (nur Grafik, Einstellung `BEER_GHOST` in `js/game.js`). Der Spruch verrät, wie die Wette ausgegangen ist. Ein neues Spiel beginnt mit voller Harasse und nüchtern. Aussehen, Blickwinkel und Ablauf von Harasse und Flaschen stehen in `js/game.js` unter `CRATE…` und `BEER_…`.

**Einführung beim ersten Wurf:** Statt einer Anleitung zum Lesen zeigt die Bahn beim ersten Besuch Schritt für Schritt, was zu tun ist. Sie beginnt, sobald die Bahn zu sehen und ihr Licht angesprungen ist. Zuerst fragt ein Zettel in der Mitte „Na? Zum ersten Mal hier?“ mit „Kurze Einführung starten“ oder „Nein danke, ich weiss, was zu tun ist“. Bei Nein (oder wenn man einfach wirft) fällt die Einführung weg. Sonst zeigt ein kleiner Zettel mit Pfeil auf die Stelle. Ablauf: 1. Kugel holen (Ring um die Kugel im Rücklauf). 2. Übungswurf (eine Hand zeigt die Wisch-Geste): Ohne Spruch, eingetragen wird nichts. 3. Der Pinsetter stellt zehn neue Pins auf. 4. Gross in der Mitte „Los geht's!“ (Stern-Art `los` in `js/comics.js`), dann zählt es. Das Zielwasser gehört nicht zur Einführung: Im ersten Spiel kommt nach dem ersten Frame einmal ein Hinweis (ein wippender Pfeil zeigt auf die Harasse, ab welchem Frame: `BEER_TIP_FRAME` in `js/game.js`). Er geht weg mit einem Bier, einem Tipp auf den Hinweis bzw. die Bahn oder dem nächsten Wurf. Das gilt für alle, auch für frühere Spieler und wer die Einführung ablehnt. Ein Schritt geht weiter, sobald man es gemacht hat. Übungswurf und „Los geht's!“ gibt es nur, wenn der Wurf-Schritt dran ist, frühere Spieler bekommen nur den Zielwasser-Hinweis im Spiel. Nach der Frage gibt es bewusst kein Überspringen mehr, sonst klickt man weg und weiss nicht, wie man spielt. Der Browser merkt sich die gesehenen Schritte (`localStorage`, Eintrag `hg-einfuehrung`). Wer schon vor der Einführung gespielt hat (Eintrag `hg-anleitung` oder `hg-bestmarke`), sieht nur, was neu ist, mit „Neu:“ davor. Neue Funktion erklären: in `js/tour.js` hinten in `STEPS` einen Schritt anhängen, in `js/game.js` unter `TOUR_STEPS` festlegen, wann er passt und wann er erledigt ist (dazu die Stelle für den Zettel in `TOUR_TIP`, evtl. Ring in `TOUR_MARK` oder Pfeil in `TOUR_ARROW`), Text in `content.json`. Wer die Einführung schon kennt, bekommt dann nur diesen Schritt. Zum erneuten Ansehen den Eintrag `hg-einfuehrung` löschen oder ein privates Fenster nutzen. Die ausführliche Anleitung bleibt hinter dem i-Knopf.

Ablauf und Grafik (Zeiten der Meldungen, Pinsetter, umgefallene Pins, Kugelrücklauf, Zielwasser, Bahnlogo) lassen sich im Abschnitt **Einstellungen** am Anfang von `js/game.js` verstellen.

Nach einer Änderung `node --test` laufen lassen: `tests/physics.test.js` wirft ein paar tausend simulierte Kugeln und meldet die aktuelle Strike-Quote. Er schlägt fehl, wenn das Spiel deutlich zu leicht oder zu schwer wird oder die Tasche sich nicht mehr lohnt.

## Lokal testen

`content.json` wird per `fetch` geladen. Das funktioniert nicht, wenn man `index.html` direkt per Doppelklick öffnet. Stattdessen im Ordner einen kleinen Server starten:

```
python3 -m http.server 8000
```

und `http://localhost:8000` öffnen.

**Vorschau aller Sprüche:** `http://localhost:8000/tests/vorschau.html` zeigt jeden Spruch aus `content.json` in seiner echten Einblendung. Auch der Stern „Los geht's!“ der Einführung ist dabei. Rot markiert = Text passt nicht in die Form, gelb = Schrift musste auf die Mindestgrösse schrumpfen. Praktisch nach dem Bearbeiten der Sprüche. Ganz unten stehen die Bilder zum Teilen mit festen Beispielspielen (normal, neuer Rekord, perfektes Spiel) auf einer vereinfachten Bahn; fehlt eines, ist die Kachel rot. Mit der echten Bahn zeigt sie das Spiel über die Abkürzung `?ende` (siehe unten).

**Direkt ans Spielende:** `http://localhost:8000/?ende` springt mit einem zufälligen Spiel ans Ende und zeigt Abschluss-Stern und Teilen-Knopf, ohne zehn Frames zu spielen. `?ende=rekord` zeigt den goldenen Rekord-Stern, `?ende=300` das perfekte Spiel. Wirkt nur lokal (`localhost`, `0.0.0.0`, `[::]`, `*.local` und Adressen im eigenen Netz, also auch auf dem Handy über die IP des Rechners), die gespeicherte Bestmarke bleibt unberührt.

## Tests

Die Tests brauchen nur [Node.js](https://nodejs.org) (ab Version 18), keine Zusatzpakete. Im Projektordner:

```
node --test
```

- `tests/tour.test.js`: welche Schritte der Einführung neue Besucher, frühere Spieler und solche, die sie schon kennen, zu sehen bekommen
- `tests/rules.test.js`: Zählung (ganze Spiele inkl. 300 und Sonderfälle im 10. Frame), Frame-Ablauf, Wahl der Spruchgruppe, Spruchauswahl, Bewertung, Bestmarke
- `tests/physics.test.js`: Aufstellung, Rinnenwurf, gleicher Zufall ergibt gleichen Wurf, und eine Simulation der Spielbarkeit (Strike-Quote in der Tasche zwischen 25 und 55 %, Tasche besser als die Mitte, im Schnitt hilft ein Bier und schaden drei am Stück)
- `tests/content.test.js`: prüft `content.json` auf typische Bearbeitungsfehler (fehlende oder falsch geschriebene Gruppen, leere oder doppelte Sprüche, `{rest}` an falscher Stelle, „Strike!“ am Anfang, „ß“, Lücken in `endwertung`, Platzhalter in `rekord` und `teilen`, Texte der Einführung). Die Meldungen nennen Gruppe und Spruch.
- `tests/csp.test.js`: prüft die Sicherheitsregeln (Content-Security-Policy) in `index.html`. Wer das kleine Skript im Kopf von `index.html` ändert, muss dessen Hash in der CSP nachführen; der Test nennt den neuen Wert.
- `tests/layout.test.js`: öffnet die Vorschau in Chrome im Hintergrund und schlägt fehl, wenn ein Spruch nicht in seine Einblendung passt. Speichert dabei ein Bild aller Einblendungen unter `tests/vorschau.png` (nicht im Repository). Ohne Chrome wird dieser Test übersprungen, ein anderer Pfad geht mit `CHROME_PATH=/pfad/zu/chrome node --test`.

Am besten vor jedem Veröffentlichen laufen lassen, vor allem nach Änderungen an `content.json`.

## Veröffentlichen mit GitHub Pages

1. Auf GitHub ein Repository anlegen und den Inhalt dieses Ordners hochladen (die Dateien direkt ins Hauptverzeichnis, nicht in einen Unterordner).
2. Im Repository: **Settings → Pages → Build and deployment**, Quelle „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
3. Nach ein bis zwei Minuten ist die Seite unter `https://<benutzername>.github.io/<repository>/` erreichbar.
4. Eigene Domain: unter **Settings → Pages → Custom domain** `sogehtbowling.ch` eintragen und beim Domain-Anbieter die DNS-Einträge setzen, die GitHub dort anzeigt. Danach „Enforce HTTPS“ aktivieren.

Jede gespeicherte Änderung (auch direkt im Browser auf github.com, z.B. an `content.json`) wird automatisch neu veröffentlicht.

## Vorschau beim Teilen

Wird der Link auf Social Media oder in Messengern geteilt, erscheint `assets/og.png` als Vorschaubild, dazu Titel und Beschreibung aus den `og:`-Angaben im Kopf von `index.html`. Ein neues Bild muss 1200 × 630 Pixel gross sein, das Wichtigste gehört in die Mitte (manche Apps schneiden quadratisch zu). Nach dem Austauschen die Zahl in `og.png?v=…` hochzählen, sonst zeigen Facebook, LinkedIn und Co. noch lange das alte Bild. Prüfen lässt sich die Vorschau z.B. mit [opengraph.xyz](https://www.opengraph.xyz).

## Sicherheit

Die Seite lädt nichts von fremden Servern. Eine Content-Security-Policy im Kopf von `index.html` erzwingt das: Skripte, Schriften, Bilder und Daten nur von der eigenen Adresse. Neue externe Quellen (z.B. ein Zählpixel oder eine Schrift von Google) funktionieren darum erst, wenn sie dort eingetragen sind. Texte aus `content.json` werden vor dem Einfügen in die Seite maskiert.

## Schriften

Die Google Fonts Schriften (Bowlby One, Space Grotesk, Yellowtail) sind mit den eigenen Lizenzen lokal unter `assets/fonts/` abgelegt.

Sie liegen als WOFF2 vor und enthalten nur die Zeichen für Latein (Umlaute, Akzente, Satzzeichen wie „“ – …) und zusätzlich → ≈ ★. Das spart rund drei Viertel der Ladezeit für Schriften. Braucht ein neuer Text ein Zeichen, das fehlt (es erscheint dann in einer Ersatzschrift), die Dateien aus den Original-TTF von Google Fonts neu erzeugen (Werkzeug: `pip install fonttools brotli`):

```
pyftsubset BowlbyOne-Regular.ttf --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215,U+2248,U+2605,U+FEFF,U+FFFD" --layout-features='*' --flavor=woff2 --output-file=BowlbyOne-Regular.woff2
```

Gleich für `SpaceGrotesk-VariableFont_wght` und `Yellowtail-Regular`; neue Zeichen in `--unicodes` ergänzen.

## Copyright

© 2026 Daniel Tschumi, sogehtbowling.ch
