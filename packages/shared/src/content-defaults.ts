import type { ManualEntry, RoadmapItem, Tutorial, UpdateNote } from "./content.js";

/**
 * Field Manual and tutorial texts a new server starts with (and Test mode shows). Admins change them in Command.
 * Rules here describe the Crowns and Blades defaults; values marked TEMPORARY in the mode files can differ.
 */
export const DEFAULT_HANDBOOK: ManualEntry[] = [
  {
    id: "rounds",
    order: 1,
    tags: ["basics"],
    question: { en: "How does a round work?", de: "Wie läuft eine Runde ab?" },
    answer: {
      en: "Every realm gives its orders (moves, buildings, research, edicts) and presses Ready. The host then ends the round: armies march, battles start, the economy produces and a new round with new action points begins.",
      de: "Jedes Reich gibt seine Befehle (Züge, Gebäude, Forschung, Edikte) und drückt Bereit. Dann beendet der Spielleiter die Runde: Armeen marschieren, Schlachten beginnen, die Wirtschaft produziert und eine neue Runde mit neuen Aktionspunkten beginnt.",
    },
  },
  {
    id: "action-points",
    order: 2,
    tags: ["basics"],
    question: { en: "What are action points (AP)?", de: "Was sind Aktionspunkte (AP)?" },
    answer: {
      en: "AP pay for moves, retreats and edicts. Each round adds the campaign's AP per round up to its maximum; unused AP carry over. Moves cost more the further a force marches in one round, and seasons and terrain change the price.",
      de: "AP bezahlen Züge, Rückzüge und Edikte. Jede Runde kommen die AP pro Runde der Kampagne hinzu, bis zum Maximum; nicht genutzte AP bleiben erhalten. Züge kosten mehr, je weiter eine Truppe in einer Runde marschiert, und Jahreszeiten und Gelände ändern den Preis.",
    },
  },
  {
    id: "claiming",
    order: 3,
    tags: ["map"],
    question: { en: "How do I claim a field?", de: "Wie beanspruche ich ein Feld?" },
    answer: {
      en: "Unclaimed fields next to your land gain 25 % control each round, no troops needed; a force of yours standing there adds another 25 %. Fields farther away need a force. At 100 % you can claim the field (prestige and AP); a settlement appears on it. The field sheet shows your share, the gain per round and how many rounds are left.",
      de: "Unbeanspruchte Felder neben deinem Land gewinnen jede Runde 25 % Kontrolle, ganz ohne Truppen; steht eine deiner Truppen darauf, kommen weitere 25 % dazu. Weiter entfernte Felder brauchen eine Truppe. Bei 100 % kannst du das Feld beanspruchen (Ansehen und AP); darauf entsteht eine Siedlung. Das Feldblatt zeigt deinen Anteil, den Zuwachs pro Runde und wie viele Runden noch fehlen.",
    },
  },
  {
    id: "fog",
    order: 4,
    tags: ["map"],
    question: { en: "Why are parts of the map dark?", de: "Warum sind Teile der Karte dunkel?" },
    answer: {
      en: "With fog of war you only see what your land, buildings and armies see. Fields you once saw stay drawn but show no armies. Allies, blood pacts, teams and spies share or add vision.",
      de: "Mit Nebel des Krieges siehst du nur, was dein Land, deine Gebäude und Armeen sehen. Einmal gesehene Felder bleiben gezeichnet, zeigen aber keine Armeen. Verbündete, Blutpakte, Teams und Spione teilen oder erweitern die Sicht.",
    },
  },
  {
    id: "harvest",
    order: 5,
    tags: ["economy"],
    question: { en: "When do I get resources?", de: "Wann bekomme ich Ressourcen?" },
    answer: {
      en: "Buildings produce at the end of every round if they have workers. Farms harvest by season and weather: rain and storms change the next harvest. The Economy tab shows what comes in and goes out per round.",
      de: "Gebäude produzieren am Ende jeder Runde, wenn sie Arbeiter haben. Bauernhöfe ernten je nach Jahreszeit und Wetter: Regen und Stürme ändern die nächste Ernte. Der Wirtschafts-Reiter zeigt, was pro Runde herein- und hinausgeht.",
    },
  },
  {
    id: "food",
    order: 6,
    tags: ["economy"],
    question: { en: "What happens if food runs out?", de: "Was passiert, wenn die Nahrung ausgeht?" },
    answer: {
      en: "Every inhabitant eats one food per round. Without food the realm starves: the population shrinks and starving armies fight worse. Build farms early and watch the forecast.",
      de: "Jeder Einwohner isst eine Nahrung pro Runde. Ohne Nahrung hungert das Reich: die Bevölkerung schrumpft und hungernde Armeen kämpfen schlechter. Baue früh Bauernhöfe und beobachte die Vorhersage.",
    },
  },
  {
    id: "research",
    order: 7,
    tags: ["economy"],
    question: { en: "How does research work?", de: "Wie funktioniert Forschung?" },
    answer: {
      en: "Your capital and some buildings produce research points. Spend them on the research tree; a discovery completes at the start of the next round and unlocks buildings, treaties or abilities.",
      de: "Dein Hauptgebäude und manche Gebäude erzeugen Forschungspunkte. Gib sie im Forschungsbaum aus; eine Entdeckung wird zu Beginn der nächsten Runde fertig und schaltet Gebäude, Verträge oder Fähigkeiten frei.",
    },
  },
  {
    id: "recruit",
    order: 8,
    tags: ["military"],
    question: { en: "How do I get an army?", de: "Wie bekomme ich eine Armee?" },
    answer: {
      en: "Realms start without an army. Recruit characters and units at your capital or an outpost: the gold price is the unit's points, and it needs one round below 100 gold plus one round per further 100 gold.",
      de: "Reiche beginnen ohne Armee. Rekrutiere Charaktere und Einheiten in der Hauptstadt oder an einem Außenposten: Der Goldpreis entspricht den Punkten, und es dauert eine Runde unter 100 Gold plus eine Runde je weitere 100 Gold.",
    },
  },
  {
    id: "battles",
    order: 9,
    tags: ["military"],
    question: { en: "How are battles fought?", de: "Wie werden Schlachten ausgetragen?" },
    answer: {
      en: "When armies meet, the round pauses for battles. You play the battle on the table, then each side reports the result in the battle window. If the reports agree it is decided; otherwise the host decides. Injuries and fates are rolled afterwards.",
      de: "Treffen Armeen aufeinander, pausiert die Runde für Schlachten. Ihr spielt die Schlacht am Tisch, dann meldet jede Seite das Ergebnis im Schlachtfenster. Stimmen die Meldungen überein, ist sie entschieden; sonst entscheidet der Spielleiter. Verletzungen und Schicksale werden danach gewürfelt.",
    },
  },
  {
    id: "supply",
    order: 10,
    tags: ["military"],
    question: { en: "What is supply?", de: "Was ist Versorgung?" },
    answer: {
      en: "Armies can be supplied with goods such as arrows or armor every round. Supply costs resources; after several paid rounds in a row it grants bonuses in battle.",
      de: "Armeen können jede Runde mit Gütern wie Pfeilen oder Rüstungen versorgt werden. Versorgung kostet Ressourcen; nach mehreren bezahlten Runden in Folge gibt sie Boni in der Schlacht.",
    },
  },
  {
    id: "edicts",
    order: 11,
    tags: ["realm"],
    question: { en: "What are edicts?", de: "Was sind Edikte?" },
    answer: {
      en: "Interventions are one-off actions with a cooldown (propaganda, spies, quarantine), rituals belong to one faction, and decrees last until revoked and cost upkeep every round. Close Borders costs 1 AP and 1 prestige once: from the next round no new population joins your realm, and lifting it also takes a round.",
      de: "Eingriffe sind einmalige Aktionen mit Abklingzeit (Propaganda, Spione, Quarantäne), Rituale gehören zu einer Fraktion, und Erlasse gelten bis zur Aufhebung und kosten jede Runde Unterhalt. „Grenzen schließen“ kostet einmalig 1 AP und 1 Ansehen: Ab der nächsten Runde kommt keine neue Bevölkerung in dein Reich, und das Aufheben dauert ebenfalls eine Runde.",
    },
  },
  {
    id: "disease",
    order: 12,
    tags: ["realm"],
    question: { en: "How does disease spread?", de: "Wie breitet sich eine Seuche aus?" },
    answer: {
      en: "Infected fields produce less and can infect a neighbour each round; armies on them fall ill. Quarantine stops the spread but halts the infected fields, and medicine cures one field.",
      de: "Verseuchte Felder produzieren weniger und können jede Runde einen Nachbarn anstecken; Armeen darauf erkranken. Quarantäne stoppt die Ausbreitung, legt aber die verseuchten Felder still, und Arznei heilt ein Feld.",
    },
  },
  {
    id: "diplomacy",
    order: 13,
    tags: ["realm"],
    question: { en: "Why does my offer not arrive at once?", de: "Warum kommt mein Angebot nicht sofort an?" },
    answer: {
      en: "Diplomats travel: an offer arrives one round later. Treaties forbid attacks, allow passage, share vision or allow trade, depending on the kind. Some need research first.",
      de: "Diplomaten reisen: Ein Angebot kommt eine Runde später an. Verträge verbieten Angriffe, erlauben Durchzug, teilen Sicht oder erlauben Handel, je nach Art. Manche brauchen zuerst Forschung.",
    },
  },
  {
    id: "victory",
    order: 14,
    tags: ["basics"],
    question: { en: "How does a campaign end?", de: "Wie endet eine Kampagne?" },
    answer: {
      en: "The last realm (or blood-pact group) standing always wins. Depending on the campaign, a realm can also win by holding enough land, by the best score after the last round, or by the host's decision.",
      de: "Das letzte Reich (oder die letzte Blutpakt-Gruppe) gewinnt immer. Je nach Kampagne kann ein Reich auch durch genug Land, durch die beste Wertung nach der letzten Runde oder durch Entscheidung des Spielleiters gewinnen.",
    },
  },
  {
    id: "pass-and-play",
    order: 15,
    tags: ["offline"],
    question: { en: "Can we play on one device?", de: "Können wir auf einem Gerät spielen?" },
    answer: {
      en: "Yes. Choose Play locally and Pass & Play in the campaign wizard. After each player is ready, a hand-over screen hides the view until the next player confirms (with an optional PIN).",
      de: "Ja. Wähle Lokal spielen und im Kampagnen-Assistenten Pass & Play. Nachdem ein Spieler bereit ist, verdeckt ein Übergabebildschirm die Ansicht, bis der nächste Spieler bestätigt (mit optionaler PIN).",
    },
  },
  {
    id: "path",
    order: 16,
    tags: ["research"],
    question: { en: "Can I research Art of War, Economic Miracle and Union Power?", de: "Kann ich Kriegskunst, Wirtschaftswunder und Unionsmacht erforschen?" },
    answer: {
      en: "Only one of them. They are your realm's path: choosing one is final and closes the other two. The Foundations stay open to everyone.",
      de: "Nur eine davon. Sie sind der Weg deines Reiches: Die Wahl ist endgültig und schließt die anderen beiden. Die Grundlagenforschung bleibt für alle offen.",
    },
  },
  {
    id: "abilities",
    order: 17,
    tags: ["research"],
    question: { en: "How do abilities work?", de: "Wie funktionieren Fähigkeiten?" },
    answer: {
      en: "Research unlocks them. Passive abilities simply work. Active ones (Forced March, Spread Rumors, Ceasefire) cost prestige and need a few rounds before they can be used again; use them in Realm › Abilities.",
      de: "Die Forschung schaltet sie frei. Passive Fähigkeiten wirken einfach. Aktive (Gewaltmarsch, Gerüchte verbreiten, Waffenstillstand) kosten Ansehen und brauchen ein paar Runden, bis sie wieder bereit sind; du setzt sie unter Reich › Fähigkeiten ein.",
    },
  },
  {
    id: "missions",
    order: 18,
    tags: ["quests"],
    question: { en: "What are start missions?", de: "Was sind Startmissionen?" },
    answer: {
      en: "If the host switches them on, every realm picks one secret goal at the start. It works like a quest: the host decides whether you made it, then the reward or the penalty follows.",
      de: "Wenn der Spielleiter sie einschaltet, wählt jedes Reich zu Beginn ein geheimes Ziel. Es funktioniert wie ein Quest: Der Spielleiter entscheidet, ob du es geschafft hast, dann folgen Belohnung oder Strafe.",
    },
  },
  {
    id: "embassies",
    order: 19,
    tags: ["diplomacy"],
    question: { en: "How do embassies work?", de: "Wie funktionieren Botschaften?" },
    answer: {
      en: "Only with advanced diplomacy. Offer a realm to open negotiations; once it agrees, build an embassy on one of its fields you can see (Court › Diplomacy). In the finished embassy you add trade agreement, peace treaty, alliance or blood pact: only then can you offer that treaty to this realm. A spy network shows you the whole realm. The realm can expel your embassy; treaties already made stay.",
      de: "Nur mit erweiterter Diplomatie. Biete einem Reich Verhandlungen an; stimmt es zu, baust du eine Botschaft auf einem seiner Felder, das du siehst (Hof › Diplomatie). In der fertigen Botschaft baust du Handelsvertrag, Friedensvertrag, Bündnis oder Blutpakt aus: Erst dann kannst du diesem Reich den Vertrag anbieten. Ein Spionagenetz zeigt dir das ganze Reich. Das Reich kann deine Botschaft ausweisen; geschlossene Verträge bleiben.",
    },
  },
  {
    id: "research-info",
    order: 20,
    tags: ["research"],
    question: { en: "What do the small icons and the “i” in the research tree mean?", de: "Was bedeuten die kleinen Symbole und das „i“ im Forschungsbaum?" },
    answer: {
      en: "The icon shows what an entry unlocks: a building, an extension, a capital level, a treaty, an ability, a path or something of your faction. Tap the “i” to read what it is for, what it costs and what it does.",
      de: "Das Symbol zeigt, was ein Eintrag freischaltet: ein Gebäude, eine Erweiterung, eine Hauptstadt-Stufe, einen Vertrag, eine Fähigkeit, einen Weg oder etwas deiner Fraktion. Tippe auf das „i“, um zu lesen, wofür er gut ist, was er kostet und was er bewirkt.",
    },
  },
  {
    id: "building-cards",
    order: 21,
    tags: ["economy"],
    question: { en: "What do the cards under the map show?", de: "Was zeigen die Karten unter der Karte?" },
    answer: {
      en: "Tap a field: every building on it has a card with its sign in a hexagon. A red hexagon is inactive (switched off or without workers); a hammer with a number means it is still being built and how many rounds are left. The same hammer marks the field on the map. Tap a card to turn it: you see its extension slots, each with its sign, and what each extension does. Tapping another card turns the first one back.",
      de: "Tippe auf ein Feld: Jedes Gebäude darauf hat eine Karte mit seinem Zeichen in einem Hexagon. Ein rotes Hexagon ist inaktiv (abgeschaltet oder ohne Arbeiter); ein Hammer mit einer Zahl heißt, dass es noch gebaut wird und wie viele Runden es noch dauert. Derselbe Hammer markiert das Feld auf der Karte. Tippe auf eine Karte, um sie umzudrehen: Du siehst ihre Erweiterungsplätze, jeden mit seinem Zeichen, und was jede Erweiterung bewirkt. Tippst du auf eine andere Karte, dreht sich die erste zurück.",
    },
  },
  {
    id: "starfall",
    order: 22,
    tags: ["modes"],
    question: { en: "What is Starfall?", de: "Was ist Starfall?" },
    answer: {
      en: "A second game mode for far-future armies. The map is a galaxy: every planet is one field, routes join them, and armies jump along the routes. Arriving at a hostile planet starts a battle. Build agri and industry complexes, spaceports (cheaper jumps and food ships), research stations and relic shrines (morale); fortify planets, set up spy networks and recruit at garrisons. There are no roads: a spaceport makes every jump that starts on its planet 1 AP cheaper. Pick it when you create a campaign.",
      de: "Ein zweiter Spielmodus für Armeen der fernen Zukunft. Die Karte ist eine Galaxie: Jeder Planet ist ein Feld, Routen verbinden sie, und Armeen springen entlang der Routen. Wer einen feindlichen Planeten erreicht, löst eine Schlacht aus. Baue Agrar- und Industriekomplexe, Raumhäfen (günstigere Sprünge und Nahrungsschiffe), Forschungsstationen und Reliquienstätten (Moral); befestige Planeten, errichte Spionagenetze und rekrutiere in Garnisonen. Straßen gibt es nicht: Ein Raumhafen macht jeden Sprung, der auf seinem Planeten beginnt, 1 AP günstiger. Wähle ihn beim Erstellen einer Kampagne.",
    },
  },
  {
    id: "wagon-start",
    order: 23,
    tags: ["basics"],
    question: { en: "What is the wagon start?", de: "Was ist der Planwagen-Start?" },
    answer: {
      en: "A campaign can start without capitals: every realm gets a wagon (in Starfall a colony ship) and 50 % more gold. Move it and found your capital on free land you could claim, or it founds itself at the end of round 2. Wagons never fight and keep out of foreign land.",
      de: "Eine Kampagne kann ohne Hauptstädte beginnen: Jedes Reich bekommt einen Planwagen (in Starfall ein Kolonieschiff) und 50 % mehr Gold. Bewege ihn und gründe deine Hauptstadt auf freiem Land, das du beanspruchen könntest, oder er gründet sie am Ende von Runde 2 selbst. Planwagen kämpfen nie und bleiben fremdem Land fern.",
    },
  },
  {
    id: "food-ships",
    order: 24,
    tags: ["military"],
    question: { en: "How do food ships work?", de: "Wie funktionieren Nahrungsschiffe?" },
    answer: {
      en: "In Starfall your realm feeds armies on your own, neutral and friendly planets. In hostile realms they eat from the food ships they carry. Build ships at a spaceport; they launch at the end of the round and are refilled on supplied planets. Move ships between forces on the armies page. Food ships alone on a planet with enemy troops are lost; an army without food shrinks every round.",
      de: "In Starfall versorgt dein Reich Armeen auf eigenen, neutralen und befreundeten Planeten. In feindlichen Reichen essen sie aus den Nahrungsschiffen, die sie mitführen. Baue Schiffe an einem Raumhafen; sie starten am Ende der Runde und werden auf versorgten Planeten aufgefüllt. Verlege Schiffe auf der Armeen-Seite zwischen Truppen. Nahrungsschiffe allein auf einem Planeten mit feindlichen Truppen gehen verloren; eine Armee ohne Nahrung schrumpft jede Runde.",
    },
  },
  {
    id: "operations",
    order: 25,
    tags: ["economy"],
    question: { en: "What are operations?", de: "Was sind Einsätze?" },
    answer: {
      en: "Operations are missions on your own planets: tap a planet and pick one. Each costs AP and resources, takes a few rounds and pays out at the end of a round — resources, population, a building slot, morale, a cure or a look far along the routes. Some succeed only by chance, some work only on certain planet types or once per planet. One operation per planet at a time.",
      de: "Einsätze sind Missionen auf deinen eigenen Planeten: Tippe auf einen Planeten und wähle einen. Jeder kostet AP und Ressourcen, dauert ein paar Runden und zahlt sich am Ende einer Runde aus — Ressourcen, Bevölkerung, ein Bauplatz, Moral, eine Heilung oder ein weiter Blick entlang der Routen. Manche gelingen nur mit Glück, manche gehen nur auf bestimmten Planeten oder einmal pro Planet. Ein Einsatz pro Planet zur gleichen Zeit.",
    },
  },
  {
    id: "morale",
    order: 26,
    tags: ["military"],
    question: { en: "What is morale?", de: "Was ist Moral?" },
    answer: {
      en: "In Starfall every won battle raises your realm's morale by 2 and every lost one lowers it by 1; relic shrines add more. Every 5 morale give +1 tactical advantage in battle. The overview shows your morale and where it comes from.",
      de: "In Starfall hebt jede gewonnene Schlacht die Moral deines Reichs um 2, jede verlorene senkt sie um 1; Reliquienstätten geben mehr. Je 5 Moral geben +1 taktischen Vorteil in der Schlacht. Die Übersicht zeigt deine Moral und woher sie kommt.",
    },
  },
  {
    id: "burning-worlds",
    order: 27,
    tags: ["modes"],
    question: { en: "What is Burning Worlds?", de: "Was ist Burning Worlds?" },
    answer: {
      en: "A third game mode for gang campaigns in a burning industrial wasteland. The map is made of territories; your gang starts with its hideout and two territories next to it. Credits are the only resource: buildings, research, upgrades and fighters all cost Credits. Every territory holds exactly one building (the hideout fills its own) and buildings have no extensions; taking a territory builds nothing on it. Research is paid with Credits and unlocks more buildings and the next hideout levels, which earn more Credits each round. There is no diplomacy, no market and no merchants; random events, catastrophes, weather and start missions stay. Since 0.2.0 every faction has a faction type with its own abilities (see “What do the faction types do?”).",
      de: "Ein dritter Spielmodus für Bandenkampagnen in einer brennenden Industriewüste. Die Karte besteht aus Gebieten; deine Bande beginnt mit ihrem Unterschlupf und zwei Gebieten daneben. Credits sind die einzige Ressource: Gebäude, Forschung, Ausbau und Kämpfer kosten alle Credits. Jedes Gebiet trägt genau ein Gebäude (der Unterschlupf füllt sein eigenes), und Gebäude haben keine Erweiterungen; ein eingenommenes Gebiet bleibt leer. Forschung wird mit Credits bezahlt und schaltet weitere Gebäude und die nächsten Stufen des Unterschlupfs frei, die jede Runde mehr Credits bringen. Es gibt keine Diplomatie, keinen Markt und keine Händler; Zufallsereignisse, Katastrophen, Wetter und Startmissionen bleiben. Seit 0.2.0 hat jede Fraktion einen Fraktionstyp mit eigenen Fähigkeiten (siehe „Was können die Fraktionstypen?“).",
    },
  },
  {
    id: "mode-versions",
    order: 28,
    tags: ["modes"],
    question: { en: "Can I play an older version of a mode?", de: "Kann ich eine ältere Version eines Modus spielen?" },
    answer: {
      en: "Yes, from 0.12.0 on. When a mode gets a new version, the old one stays selectable: in the campaign wizard the mode appears once, and a Version list below it offers the newest and every kept older version (for example Burning Worlds v0.1.1 and v0.1.0). A campaign always keeps the version it was started with.",
      de: "Ja, ab 0.12.0. Bekommt ein Modus eine neue Version, bleibt die alte wählbar: Im Kampagnen-Assistenten erscheint der Modus einmal, und eine Versionsliste darunter bietet die neueste und jede aufbewahrte ältere Version an (zum Beispiel Burning Worlds v0.1.1 und v0.1.0). Eine Kampagne behält immer die Version, mit der sie begonnen wurde.",
    },
  },
  {
    id: "field-window",
    order: 29,
    tags: ["map", "economy"],
    question: { en: "How do I build from the map?", de: "Wie baue ich direkt auf der Karte?" },
    answer: {
      en: "Tap one of your fields: the window under the map offers everything you can do there — build a building where there is room, add extensions to a building, and upgrade your capital on its field. Buildings you cannot build yet hide behind “Show unavailable”. The “i” next to the terrain explains what the field does: building slots, movement, battle advantage, build time and income.",
      de: "Tippe auf eines deiner Felder: Das Fenster unter der Karte bietet alles, was dort möglich ist — ein Gebäude bauen, wo Platz ist, Erweiterungen an ein Gebäude setzen und deine Hauptstadt auf ihrem Feld ausbauen. Gebäude, die du noch nicht bauen kannst, stehen hinter „Nicht verfügbare zeigen“. Das „i“ neben dem Gelände erklärt, was das Feld bewirkt: Bauplätze, Bewegung, Kampfvorteil, Bauzeit und Ertrag.",
    },
  },
  {
    id: "purchase-approval",
    order: 30,
    tags: ["military"],
    question: { en: "Why does the host have to approve my purchase?", de: "Warum muss der Spielleiter meinen Kauf genehmigen?" },
    answer: {
      en: "When the campaign asks for approval, every recruit and every change to a soldier's points or equipment waits for the host (or the deputy the host chose) before you can press Ready. The host approves, rejects (your Credits or gold come back) or corrects the price (the difference is charged or refunded). The deputy's own purchases are decided by the host — or, without a host, by another player.",
      de: "Wenn die Kampagne Genehmigungen verlangt, wartet jede Rekrutierung und jede Änderung an Punkten oder Ausrüstung eines Soldaten auf den Spielleiter (oder den Vertreter, den er bestimmt hat), bevor du Bereit drücken kannst. Der Spielleiter genehmigt, lehnt ab (deine Credits oder dein Gold kommen zurück) oder korrigiert den Preis (die Differenz wird abgebucht oder erstattet). Über Käufe des Vertreters entscheidet der Spielleiter — oder, ohne Spielleiter, ein anderer Spieler.",
    },
  },
  {
    id: "price-list",
    order: 31,
    tags: ["military"],
    question: { en: "How does the price list work?", de: "Wie funktioniert die Preisliste?" },
    answer: {
      en: "The host can give a campaign a price list: in the wizard choose Standard or Custom columns, download the template, fill it in with any text editor or spreadsheet and upload it again. One item per line; the first row “Sword” is an example. The Fraction column holds “-” (everybody) or the faction allowed to buy the item, and a keyword section can explain the keywords. When you recruit or change a soldier you pick items from the list and the app adds their costs. If the host uploads a new list during the campaign, it takes effect at the next round change and everybody gets a message.",
      de: "Der Spielleiter kann einer Kampagne eine Preisliste geben: Im Assistenten wählt er Standard- oder eigene Spalten, lädt die Vorlage herunter, füllt sie mit einem Texteditor oder Tabellenprogramm aus und lädt sie wieder hoch. Ein Gegenstand pro Zeile; die erste Zeile „Sword“ ist ein Beispiel. Die Spalte Fraction enthält „-“ (alle) oder die Fraktion, die den Gegenstand kaufen darf, und ein Schlüsselwort-Abschnitt kann die Schlüsselwörter erklären. Beim Rekrutieren oder Ändern eines Soldaten wählst du Gegenstände aus der Liste, und die App rechnet ihre Kosten dazu. Lädt der Spielleiter während der Kampagne eine neue Liste hoch, gilt sie ab dem nächsten Rundenwechsel, und alle bekommen eine Nachricht.",
    },
  },
  {
    id: "neutrals",
    order: 32,
    tags: ["map", "military"],
    question: { en: "What are neutral armies and bases?", de: "Was sind neutrale Armeen und Basen?" },
    answer: {
      en: "A world setting in the wizard. Neutral bases stand away from every start and, with the chance the host set, send out an army at a round change. Armies roam one field a round and attack forces they walk into; you attack them — and the bases — by marching onto them. These battles are played at the table; a won battle removes the army or the base and pays plunder. No control builds up on a field with a base or an army, and an army standing in your land stops that field's income until you drive it out.",
      de: "Eine Welteinstellung im Assistenten. Neutrale Basen stehen fern aller Starts und schicken mit der Chance, die der Spielleiter festlegt, beim Rundenwechsel eine Armee aus. Armeen ziehen pro Runde ein Feld weiter und greifen Truppen an, auf die sie treffen; du greifst sie — und die Basen — an, indem du auf sie ziehst. Diese Schlachten werden am Tisch gespielt; eine gewonnene Schlacht entfernt die Armee oder die Basis und bringt Beute. Auf einem Feld mit Basis oder Armee baut sich keine Kontrolle auf, und eine Armee in deinem Land stoppt den Ertrag dieses Feldes, bis du sie vertreibst.",
    },
  },
  {
    id: "burned",
    order: 33,
    tags: ["modes"],
    question: { en: "What is a Burned map?", de: "Was ist eine Burned-Karte?" },
    answer: {
      en: "A map variant of Burning Worlds, asked first in the wizard. A Burned map has only Desert, Dunes, Cities and Ruins: desert is open land, dunes slow down anyone who does not own them, cities give +25 % Credits and ruins +1 to the defender. A slider sets the desert share — 100 % means only desert and dunes. Cities are round: a single territory or a territory with its ring(s), never long chains.",
      de: "Eine Kartenvariante von Burning Worlds, die der Assistent zuerst abfragt. Eine Burned-Karte hat nur Wüste, Dünen, Städte und Ruinen: Wüste ist offenes Land, Dünen bremsen jeden, dem sie nicht gehören, Städte geben +25 % Credits und Ruinen +1 für den Verteidiger. Ein Regler legt den Wüstenanteil fest — 100 % heißt nur Wüste und Dünen. Städte sind rund: ein einzelnes Gebiet oder ein Gebiet mit seinem Ring (oder seinen Ringen), nie lange Ketten.",
    },
  },
  {
    id: "faction-config",
    order: 34,
    tags: ["modes"],
    question: { en: "How do I create my own factions?", de: "Wie lege ich eigene Fraktionen an?" },
    answer: {
      en: "In Burning Worlds the wizard has a Faction configuration step after the map: start a new configuration or load one you saved. In the Faction creator you give each faction a name and a faction type; created factions replace the mode's 15 factions in that campaign (without any, those stay). A type brings a special resource, four research entries only that faction can research and four abilities (see “What do the faction types do?”). Save configuration, on the price list step, writes your factions and the price list into one file for later campaigns.",
      de: "In Burning Worlds hat der Assistent nach der Karte einen Schritt Fraktionskonfiguration: Beginne eine neue Konfiguration oder lade eine gespeicherte. Im Fraktionsersteller gibst du jeder Fraktion einen Namen und einen Fraktionstyp; angelegte Fraktionen ersetzen in dieser Kampagne die 15 Fraktionen des Modus (ohne angelegte bleiben diese). Ein Typ bringt eine Sonderressource, vier Forschungseinträge, die nur diese Fraktion erforschen kann, und vier Fähigkeiten (siehe „Was können die Fraktionstypen?“). Konfiguration speichern, im Schritt Preisliste, schreibt deine Fraktionen und die Preisliste in eine Datei für spätere Kampagnen.",
    },
  },
  {
    id: "faction-types",
    order: 35,
    tags: ["modes"],
    question: { en: "What do the faction types do?", de: "Was können die Fraktionstypen?" },
    answer: {
      en: "Burning Worlds 0.2.0 has 15 faction types, and one ready faction of each. Every type has a role, a special resource (Scrap, Writs, Water …) and four abilities that work from the start: some the app applies — taxes per territory, more Credits, faster building, an extra action point, faster control, a battle bonus or more plunder — and some are rules for the table. The special resource pays the type's four own research entries, which give further bonuses. Your faction's abilities are on the overview page. Building takes 6 rounds in Burning Worlds 0.2.0, so bonuses that build faster matter.",
      de: "Burning Worlds 0.2.0 hat 15 Fraktionstypen und von jedem eine fertige Fraktion. Jeder Typ hat eine Rolle, eine Sonderressource (Schrott, Haftbefehle, Wasser …) und vier Fähigkeiten, die vom Start an wirken: manche wendet die App an — Steuern pro Gebiet, mehr Credits, schnelleres Bauen, ein zusätzlicher Aktionspunkt, schnellere Kontrolle, ein Kampfvorteil oder mehr Beute — und manche sind Regeln für den Tisch. Mit der Sonderressource bezahlt der Typ seine vier eigenen Forschungen, die weitere Boni geben. Die Fähigkeiten deiner Fraktion stehen auf der Übersicht. Bauen dauert in Burning Worlds 0.2.0 sechs Runden, Boni für schnelleres Bauen zählen also.",
    },
  },
];

export const DEFAULT_ROADMAP: RoadmapItem[] = [
  { id: "foundation", order: 1, status: "done", target: "0.1", title: { en: "Foundation", de: "Fundament" }, text: { en: "Accounts, campaigns, hex map, movement, rounds, Test mode, installers.", de: "Konten, Kampagnen, Hexkarte, Bewegung, Runden, Testmodus, Installer." } },
  { id: "economy", order: 2, status: "done", target: "0.2", title: { en: "Economy", de: "Wirtschaft" }, text: { en: "Population, buildings, production, research and the market.", de: "Bevölkerung, Gebäude, Produktion, Forschung und der Markt." } },
  { id: "military", order: 3, status: "done", target: "0.3", title: { en: "Military", de: "Militär" }, text: { en: "Armies, recruitment, supply, battles and merchants.", de: "Armeen, Rekrutierung, Versorgung, Schlachten und Händler." } },
  { id: "realm", order: 4, status: "done", target: "0.4", title: { en: "Realm & host tools", de: "Reich & Spielleiter-Werkzeuge" }, text: { en: "Edicts, disease, diplomacy, quests, messages, calendar and victory.", de: "Edikte, Seuche, Diplomatie, Quests, Nachrichten, Kalender und Sieg." } },
  { id: "shell", order: 5, status: "done", target: "0.5", title: { en: "Shell & polish", de: "Rahmen & Feinschliff" }, text: { en: "Field Manual, Command, tutorials, friends, Pass & Play, sound and speed.", de: "Feldhandbuch, Oberkommando, Tutorials, Freunde, Pass & Play, Klang und Tempo." } },
  { id: "abilities", order: 6, status: "done", target: "0.6", title: { en: "Abilities", de: "Fähigkeiten" }, text: { en: "Forced march, rumors, ceasefire and the other research abilities as actions.", de: "Gewaltmarsch, Gerüchte, Waffenstillstand und die übrigen Forschungsfähigkeiten als Aktionen." } },
  { id: "missions", order: 7, status: "done", target: "0.6", title: { en: "Start missions", de: "Startmissionen" }, text: { en: "Secret goals for every realm at the start of a campaign.", de: "Geheime Ziele für jedes Reich zu Beginn einer Kampagne." } },
  { id: "embassies", order: 8, status: "done", target: "0.7", title: { en: "Embassies", de: "Botschaften" }, text: { en: "Negotiations, embassies in foreign realms, treaties through embassy extensions, the spy network and expulsion; Diplomatic Ambition builds them faster.", de: "Verhandlungen, Botschaften in fremden Reichen, Verträge über Botschafts-Erweiterungen, das Spionagenetz und Ausweisen; Diplomatisches Bestreben baut sie schneller." } },
  { id: "balance", order: 9, status: "planned", target: "next", title: { en: "Balance pass", de: "Balance-Durchgang" }, text: { en: "Food, upkeep and prices tuned after the first real campaigns.", de: "Nahrung, Unterhalt und Preise nach den ersten echten Kampagnen abstimmen." } },
  { id: "third-mode", order: 11, status: "done", target: "0.11", title: { en: "A lean gang mode", de: "Ein schlanker Bandenmodus" }, text: { en: "Burning Worlds: Credits only, one building per territory, a hideout with levels, research paid with Credits, no diplomacy.", de: "Burning Worlds: nur Credits, ein Gebäude pro Gebiet, ein Unterschlupf mit Stufen, Forschung mit Credits, keine Diplomatie." } },
  { id: "own-factions", order: 12, status: "done", target: "0.12", title: { en: "Own factions and price lists", de: "Eigene Fraktionen und Preislisten" }, text: { en: "Mode versions, a price list for equipment, purchase approval, neutral armies and bases, the Burned map and factions created in the wizard.", de: "Modusversionen, eine Preisliste für Ausrüstung, Kaufgenehmigung, neutrale Armeen und Basen, die Burned-Karte und im Assistenten angelegte Fraktionen." } },
  { id: "faction-types", order: 13, status: "done", target: "0.13", title: { en: "Faction types", de: "Fraktionstypen" }, text: { en: "15 faction types for Burning Worlds with their special resources, research and abilities.", de: "15 Fraktionstypen für Burning Worlds mit ihren Sonderressourcen, Forschungen und Fähigkeiten." } },
  { id: "hirelings", order: 14, status: "planned", target: "next", title: { en: "Hirelings", de: "Anheuerbare Spezialisten" }, text: { en: "Hangers-on, brutes and vehicles any faction can hire.", de: "Gefolge, Schläger und Fahrzeuge, die jede Fraktion anheuern kann." } },
  { id: "second-mode", order: 10, status: "done", target: "0.10", title: { en: "A second game mode", de: "Ein zweiter Spielmodus" }, text: { en: "Starfall: a galaxy of planets joined by routes, food ships, operations and morale, in its own YAML files.", de: "Starfall: eine Galaxie aus Planeten mit Routen, Nahrungsschiffe, Einsätze und Moral, in eigenen YAML-Dateien." } },
];

export const DEFAULT_NOTES: UpdateNote[] = [
  { id: "v0-13-0", version: "0.13.0", date: "2026-12-16", text: { en: "Burning Worlds 0.2.0: 15 faction types replace the placeholder, and the mode ships one ready faction of each. Every type has a role, a special resource it earns, four abilities — taxes per territory for the wardens, more Credits, faster building, extra action points, faster control, battle bonuses, more plunder, or rules for the table — and four research entries paid with its special resource. Buildings and hideout upgrades take 6 rounds. Plunder is paid as Credits. The overview shows your faction's abilities, the join screen the chosen faction's. Burning Worlds 0.1.1 is no longer offered; 0.1.0 stays.", de: "Burning Worlds 0.2.0: 15 Fraktionstypen ersetzen den Platzhalter, und der Modus bringt von jedem eine fertige Fraktion mit. Jeder Typ hat eine Rolle, eine Sonderressource, die er verdient, vier Fähigkeiten — Steuern pro Gebiet für die Wächter, mehr Credits, schnelleres Bauen, zusätzliche Aktionspunkte, schnellere Kontrolle, Kampfvorteile, mehr Beute oder Regeln für den Tisch — und vier Forschungen, bezahlt mit seiner Sonderressource. Gebäude und Ausbauten des Unterschlupfs brauchen 6 Runden. Beute wird als Credits ausgezahlt. Die Übersicht zeigt die Fähigkeiten deiner Fraktion, der Beitrittsbildschirm die der gewählten. Burning Worlds 0.1.1 wird nicht mehr angeboten; 0.1.0 bleibt." } },
  { id: "v0-12-0", version: "0.12.0", date: "2026-12-15", text: { en: "Mode versions: older versions of a mode stay selectable in the wizard (Burning Worlds v0.1.1 and v0.1.0). Build from the map: the field window offers buildings, extensions and the capital upgrade, and an “i” explains every terrain. Purchase approval: recruits and soldier changes wait for the host or a deputy before Ready. Price list: download a template, fill it in, upload it; equipment from the list is added to a soldier's cost, and a new list applies at the next round change. Neutral armies and bases roam the map and fight at the table. Burning Worlds 0.1.1: the Burned map (desert, dunes, round cities and ruins) and your own factions — a faction configuration with a placeholder type, saved together with the price list.", de: "Modusversionen: ältere Versionen eines Modus bleiben im Assistenten wählbar (Burning Worlds v0.1.1 und v0.1.0). Bauen auf der Karte: Das Feldfenster bietet Gebäude, Erweiterungen und den Ausbau der Hauptstadt, und ein „i“ erklärt jedes Gelände. Kaufgenehmigung: Rekrutierungen und Änderungen an Soldaten warten vor Bereit auf den Spielleiter oder einen Vertreter. Preisliste: Vorlage herunterladen, ausfüllen, hochladen; Ausrüstung aus der Liste wird zu den Kosten eines Soldaten gerechnet, und eine neue Liste gilt ab dem nächsten Rundenwechsel. Neutrale Armeen und Basen ziehen über die Karte und kämpfen am Tisch. Burning Worlds 0.1.1: die Burned-Karte (Wüste, Dünen, runde Städte und Ruinen) und eigene Fraktionen — eine Fraktionskonfiguration mit einem Platzhaltertyp, gespeichert zusammen mit der Preisliste." } },
  { id: "v0-11-0", version: "0.11.0", date: "2026-12-15", text: { en: "New game mode Burning Worlds for gang campaigns: Credits are the only resource, every territory holds one building, buildings have no extensions and taking a territory builds nothing. Your gang starts with its hideout and two territories; the hideout has three levels that earn more Credits each round. Research is paid with Credits. No diplomacy, market or merchants; random events, catastrophes, weather and start missions stay. The gang abilities are placeholders. Every mode now shows only the pages and resources it has, and no start on a hex map is boxed in by rivers or impassable land any more.", de: "Neuer Spielmodus Burning Worlds für Bandenkampagnen: Credits sind die einzige Ressource, jedes Gebiet trägt ein Gebäude, Gebäude haben keine Erweiterungen und ein eingenommenes Gebiet bleibt leer. Deine Bande beginnt mit ihrem Unterschlupf und zwei Gebieten; der Unterschlupf hat drei Stufen, die jede Runde mehr Credits bringen. Forschung wird mit Credits bezahlt. Keine Diplomatie, kein Markt, keine Händler; Zufallsereignisse, Katastrophen, Wetter und Startmissionen bleiben. Die Bandenfähigkeiten sind Platzhalter. Jeder Modus zeigt jetzt nur die Seiten und Ressourcen, die er hat, und kein Start auf einer Hexkarte ist mehr von Flüssen oder unpassierbarem Land eingeschlossen." } },
  { id: "v0-10-1", version: "0.10.1", date: "2026-12-15", text: { en: "Starfall: planets are drawn as small 3D worlds — lit from one side, with continents, ice caps, and bands and a ring on gas giants. Starfall has no roads any more: the planet sheet says nothing about roads and routes between spaceports are no longer fast lanes; instead every jump that starts on a planet with your spaceport costs 1 AP less (at least 1). Building cards explain food ships, morale, defence and the spaceport in words.", de: "Starfall: Planeten erscheinen als kleine 3D-Welten — von einer Seite beleuchtet, mit Kontinenten, Polkappen sowie Bändern und Ring bei Gasriesen. Starfall hat keine Straßen mehr: Die Planetenansicht sagt nichts mehr über Straßen, und Routen zwischen Raumhäfen sind keine schnellen Routen mehr; stattdessen kostet jeder Sprung, der auf einem Planeten mit deinem Raumhafen beginnt, 1 AP weniger (mindestens 1). Die Gebäudekarten erklären Nahrungsschiffe, Moral, Verteidigung und den Raumhafen in Worten." } },
  { id: "v0-10-0", version: "0.10.0", date: "2026-12-15", text: { en: "New game mode Starfall: a galaxy of planets joined by routes, with agri and industry complexes, spaceports, research stations, relic shrines, fortifications, spy networks and garrisons; operations on your own planets; food ships that feed armies in hostile realms; and morale from battles and shrines. New wagon start: no capital at the beginning, found it yourself (+50 % gold). Neutral fields: whoever stands there first defends. Ideas & bugs inside a campaign, a shorter recruit form, free steps shown as 0 AP, embassies listed for the host, safer server (limits, passwords never on the command line) and updates that refresh the service files.", de: "Neuer Spielmodus Starfall: eine Galaxie aus Planeten mit Routen, mit Agrar- und Industriekomplexen, Raumhäfen, Forschungsstationen, Reliquienstätten, Befestigungen, Spionagenetzen und Garnisonen; Einsätze auf eigenen Planeten; Nahrungsschiffe, die Armeen in feindlichen Reichen versorgen; und Moral aus Schlachten und Stätten. Neuer Planwagen-Start: keine Hauptstadt zu Beginn, gründe sie selbst (+50 % Gold). Neutrale Felder: Wer zuerst dort steht, verteidigt. Ideen & Fehler auch in der Kampagne, ein kürzeres Rekrutierungsformular, freie Schritte als 0 AP, Botschaften für den Spielleiter, ein sichererer Server (Grenzen, Passwörter nie in der Befehlszeile) und Updates, die die Dienstdateien erneuern." } },
  { id: "v0-9-0", version: "0.9.0", date: "2026-12-12", text: { en: "Building cards under the map: every building of a field with its sign, red when inactive, a hammer and the rounds left while it is built; tap a card to see its extensions and what they do. Fields being built on show the hammer on the map. The capital gives 25 food per round. New decree Close Borders: costs 1 AP and 1 prestige once, stops population growth from the next round, lifting it takes a round. Tax reform now really pays its extra gold.", de: "Gebäudekarten unter der Karte: jedes Gebäude eines Feldes mit seinem Zeichen, rot wenn inaktiv, mit Hammer und Restrunden während des Baus; tippe auf eine Karte, um ihre Erweiterungen und deren Wirkung zu sehen. Felder mit Bauarbeiten zeigen den Hammer auf der Karte. Die Hauptstadt gibt 25 Nahrung pro Runde. Neuer Erlass „Grenzen schließen“: kostet einmalig 1 AP und 1 Ansehen, stoppt das Bevölkerungswachstum ab der nächsten Runde, das Aufheben dauert eine Runde. Die Steuerreform zahlt ihr zusätzliches Gold jetzt wirklich aus." } },
  { id: "v0-8-0", version: "0.8.0", date: "2026-12-11", text: { en: "Fields next to your land gain control on their own (troops speed it up) and the field sheet explains it; 5 gold per head of population and +1 prestige from the capital every round; research entries with icons and an “i” that explains them; the Fantasy map group is called Atlas; a guide to editing the game files.", de: "Felder neben deinem Land gewinnen von selbst Kontrolle (Truppen beschleunigen das), und das Feldblatt erklärt es; 5 Gold pro Einwohner und +1 Ansehen von der Hauptstadt jede Runde; Forschungseinträge mit Symbolen und einem „i“, das sie erklärt; die Karten-Gruppe heißt in Fantasy Atlas; eine Anleitung zum Bearbeiten der Spieldateien." } },
  { id: "v0-7-0", version: "0.7.0", date: "2026-12-11", text: { en: "Embassies: open negotiations, build an embassy in another realm, add treaty extensions and a spy network; with advanced diplomacy, treaties need the matching embassy extension. Realms can expel embassies.", de: "Botschaften: Verhandlungen aufnehmen, eine Botschaft in einem anderen Reich bauen, Vertrags-Erweiterungen und ein Spionagenetz ausbauen; mit erweiterter Diplomatie brauchen Verträge die passende Erweiterung. Reiche können Botschaften ausweisen." } },
  { id: "v0-6-0", version: "0.6.0", date: "2026-12-11", text: { en: "Campaign menu in groups, research path as a decision, a parchment map in Fantasy, terrain icons on every field, abilities as real actions and effects, and secret start missions.", de: "Kampagnenmenü in Gruppen, der Forschungsweg als Entscheidung, eine Pergamentkarte in Fantasy, Gelände-Symbole auf jedem Feld, Fähigkeiten als echte Aktionen und Wirkungen und geheime Startmissionen." } },
  { id: "v0-5-0", version: "0.5.0", date: "2026-12-10", text: { en: "Field Manual, Command for admins, feedback, announcements, friends and invitations, tutorials, Pass & Play with PINs, sound, battle mode keeps the screen on, smoother animations and a faster first start on phones.", de: "Feldhandbuch, Oberkommando für Admins, Rückmeldungen, Ankündigungen, Freunde und Einladungen, Tutorials, Reihum spielen (Pass & Play) mit PIN, Klang, der Schlachtmodus hält den Bildschirm an, flüssigere Animationen und ein schnellerer erster Start auf Handys." } },
  { id: "v0-4-0", version: "0.4.0", date: "2026-12-10", text: { en: "Realms start without an army and with 400 research points. Edicts, disease, random events and catastrophes, diplomacy, quests, messages, calendar, chronicle, e-mail notifications, inactive host and victory.", de: "Reiche beginnen ohne Armee und mit 400 Forschungspunkten. Edikte, Seuche, Zufallsereignisse und Katastrophen, Diplomatie, Quests, Nachrichten, Kalender, Chronik, E-Mail-Benachrichtigungen, inaktiver Spielleiter und Sieg." } },
  { id: "v0-3-0", version: "0.3.0", date: "2026-12-10", text: { en: "Armies with characters and units, recruitment, supply, battles with an intermission, injuries, rewards, merchants and the battle window.", de: "Armeen mit Charakteren und Einheiten, Rekrutierung, Versorgung, Schlachten mit Unterbrechung, Verletzungen, Belohnungen, Händler und das Schlachtfenster." } },
  { id: "v0-2-0", version: "0.2.0", date: "2026-12-08", text: { en: "Population, food, buildings and extensions, production, harvests, capital upgrades, research tree and world market.", de: "Bevölkerung, Nahrung, Gebäude und Erweiterungen, Produktion, Ernten, Ausbau des Hauptgebäudes, Forschungsbaum und Weltmarkt." } },
  { id: "v0-1-0", version: "0.1.0", date: "2026-12-07", text: { en: "Accounts, campaigns with invite codes, hex map with fog of war, movement and claiming, rounds, seasons and weather, Test mode and installers.", de: "Konten, Kampagnen mit Einladungscodes, Hexkarte mit Nebel des Krieges, Bewegung und Beanspruchen, Runden, Jahreszeiten und Wetter, Testmodus und Installer." } },
];

const tut = (id: string, en: [string, string], de: [string, string]): Tutorial => ({ id, title: { en: en[0], de: de[0] }, text: { en: en[1], de: de[1] } });

export const DEFAULT_TUTORIALS: Tutorial[] = [
  tut("menu", ["Welcome to War-Forge", "Start a campaign as host, join one with an invite code, or read the Field Manual. The gear opens your settings."], ["Willkommen bei War-Forge", "Starte als Spielleiter eine Kampagne, tritt mit einem Einladungscode bei oder lies das Feldhandbuch. Das Zahnrad öffnet deine Einstellungen."]),
  tut("campaigns", ["Your campaigns", "Campaigns you host and those you joined. Archive finished ones to keep the list short."], ["Deine Kampagnen", "Kampagnen, die du leitest, und solche, denen du beigetreten bist. Archiviere beendete, damit die Liste kurz bleibt."]),
  tut("wizard", ["Setting up a campaign", "Step by step: name and mode, rules, map key, your own words for terms, the map and the price list (Burning Worlds also its factions). Empty fields keep the defaults."], ["Eine Kampagne einrichten", "Schritt für Schritt: Name und Modus, Regeln, Kartenschlüssel, eigene Begriffe, die Karte und die Preisliste (bei Burning Worlds auch die Fraktionen). Leere Felder behalten die Vorgaben."]),
  tut("join", ["Joining", "Enter the invite code from your host, then pick a faction and a color."], ["Beitreten", "Gib den Einladungscode deines Spielleiters ein und wähle dann Fraktion und Farbe."]),
  tut("manual", ["The Field Manual", "Search the handbook, see what is planned on the roadmap and read what changed in each version."], ["Das Feldhandbuch", "Durchsuche das Handbuch, sieh auf der Roadmap, was geplant ist, und lies, was sich in jeder Version geändert hat."]),
  tut("overview", ["Overview", "Your realm at a glance: resources, the latest events and who is ready."], ["Übersicht", "Dein Reich auf einen Blick: Ressourcen, die neuesten Ereignisse und wer bereit ist."]),
  tut("atlas", ["The Atlas", "Tap a field for details, building and claiming — fields next to your land gain control each round; tap one of your armies, then a neighbouring field to plan a move."], ["Der Atlas", "Tippe ein Feld für Details, Bauen und Beanspruchen an — Felder neben deinem Land gewinnen jede Runde Kontrolle; tippe eine deiner Armeen und dann ein Nachbarfeld, um einen Zug zu planen."]),
  tut("armies", ["Armies", "Recruit, split and merge forces, set their supply and look after the wounded."], ["Armeen", "Rekrutiere, teile und vereine Truppen, lege ihre Versorgung fest und kümmere dich um Verwundete."]),
  tut("economy", ["Economy", "Income and costs per round, workers per building and your population."], ["Wirtschaft", "Einnahmen und Kosten pro Runde, Arbeiter je Gebäude und deine Bevölkerung."]),
  tut("research", ["Research", "Spend research points on the tree; discoveries finish at the start of the next round."], ["Forschung", "Gib Forschungspunkte im Baum aus; Entdeckungen werden zu Beginn der nächsten Runde fertig."]),
  tut("abilities", ["Abilities", "What your research unlocked. Passive abilities simply work; active ones cost prestige and then need a few rounds to be ready again."], ["Fähigkeiten", "Was deine Forschung freigeschaltet hat. Passive Fähigkeiten wirken einfach; aktive kosten Ansehen und brauchen dann ein paar Runden, bis sie wieder bereit sind."]),
  tut("market", ["Market", "Buy and sell at world prices that move with every trade; merchants bring special offers."], ["Markt", "Kaufe und verkaufe zu Weltpreisen, die sich mit jedem Handel bewegen; Händler bringen Sonderangebote."]),
  tut("edicts", ["Edicts", "Interventions act once and then cool down; decrees last and cost upkeep every round."], ["Edikte", "Eingriffe wirken einmal und klingen dann ab; Erlasse bleiben bestehen und kosten jede Runde Unterhalt."]),
  tut("diplomacy", ["Diplomacy", "Offers need a round to arrive. Accept, decline or cancel treaties and trade with partners. With advanced diplomacy, open negotiations and build an embassy: its extensions let you offer treaties."], ["Diplomatie", "Angebote brauchen eine Runde. Nimm Verträge an, lehne ab oder kündige sie, und handle mit Partnern. Mit erweiterter Diplomatie nimmst du Verhandlungen auf und baust eine Botschaft: Ihre Erweiterungen erlauben Vertragsangebote."]),
  tut("messages", ["Messages", "Write directly to a realm, proclaim to everyone or pray to the host."], ["Nachrichten", "Schreibe direkt an ein Reich, verkünde allen etwas oder bete zum Spielleiter."]),
  tut("calendar", ["Calendar", "Agree on game nights. Invitees accept, decline or suggest another time."], ["Kalender", "Verabredet Spielabende. Eingeladene sagen zu, ab oder schlagen eine andere Zeit vor."]),
  tut("quests", ["Quests", "Goals the host sets, with rewards and penalties and sometimes a deadline."], ["Quests", "Ziele, die der Spielleiter stellt, mit Belohnungen und Strafen und manchmal einer Frist."]),
  tut("events", ["Events", "Everything that happened this round and that you may know about."], ["Ereignisse", "Alles, was in dieser Runde geschehen ist und was du wissen darfst."]),
  tut("logs", ["Chronicle", "The whole history of the campaign, filtered by kind, with your stores per round."], ["Chronik", "Die ganze Geschichte der Kampagne, nach Art gefiltert, mit deinen Vorräten pro Runde."]),
  tut("players", ["Players", "Who plays which realm. As host you change resources, announce news, trigger catastrophes and end the campaign here."], ["Spieler", "Wer welches Reich spielt. Als Spielleiter änderst du hier Ressourcen, machst Bekanntmachungen, löst Katastrophen aus und beendest die Kampagne."]),
  tut("settings", ["Campaign settings", "The rules of this campaign, its map key and, for the host, the settings that can change while it runs."], ["Kampagneneinstellungen", "Die Regeln dieser Kampagne, ihr Kartenschlüssel und für den Spielleiter die Einstellungen, die sich im Spiel ändern lassen."]),
];

/** Content a new server is seeded with; Test mode shows it as is. */
export const DEFAULT_CONTENT = { handbook: DEFAULT_HANDBOOK, roadmap: DEFAULT_ROADMAP, notes: DEFAULT_NOTES, tutorials: DEFAULT_TUTORIALS };
