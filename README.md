# Բրիջիի ֆերման — Bridgy's Farm

A browser game for learning JavaScript: students write code that drives a drone on a
farm, buy research to unlock new plants, functions and JavaScript features, and Bridgy
the robot teaches them with lessons, quizzes, quests and hints (never ready-made answers).
A new player gets an optional 2–3 minute tutorial: Bridgy lights up one part of the screen at a
time, and the student writes and runs their first two commands themselves.
The game speaks Armenian, English and Russian: the interface and the game commands follow the
player's language (`havaqel()` / `gather()` / `sobrat()`, `gnal(Aj)` / `go(Right)` /
`idti(Vpravo)`), and every language's names always work. JavaScript itself (`while`, `if`, `let`,
`function`…) stays as it is.

## Run it

The game must be opened through a small web server (browsers block reading the
`config/*.json` files from a plain file):

```bash
cd "Robot Farmer"
python3 -m http.server 8080      # or: npm start
```

Then open <http://localhost:8080> in Chrome, Edge, Firefox or Safari — on a computer, a
tablet or a phone (phones get a tabbed layout: Farm / Code / Storage, with a symbol bar and
a strip of command names above the keyboard).

To put it online (e.g. GitHub Pages), upload the whole folder as a static site — no build
step is needed.

## For teachers

* **Change the game** (prices, speeds, plants, texts, Bridgy's lessons and quests): see
  [`config/README.md`](config/README.md).
* **Translations** (English, Russian): `config/en/`, `config/ru/`; after changing an Armenian
  text run `npm run i18n` (see [`docs/TRANSLATION.md`](docs/TRANSLATION.md)).
* **Prepare a lesson quickly:** set `"unlockAll": true` in `config/settings.json → dev`.
* **The village** («Գյուղ», after the «Plant» research): students rebuild a ruined village
  building by building with the items they gather, villagers post 3 requests a day that pay
  ⭐ stars (once the whole village stands, stars buy short boosts on the requests board), and the repaired buildings unlock kitchen machines on the farm (mill, jam pot,
  tonir: flour, jam, lavash, gata, ghapama…), dishes that boost the drone, and greenhouse glass.
  Everything is in [`config/village.json`](config/README.md).
* **Festivals and the weekly challenge** (see [`config/README.md`](config/README.md) →
  `events.json`): Trndez, Easter, Vardavar, Navasard, Knowledge Day, Teacher's Day and the New
  Year come on their real dates with a bonus for everyone, and with the Festival square students
  hunt hidden objects with `hototel()` for festival hats. The School opens a weekly coding
  challenge on a test farm that is the same for everyone (fastest time wins, the top 3 get hats
  and 🏅 medals). Villagers also give secret code notes (`gtnel()` digs out their treasure), the
  Profile has a sticker album, and the Perfection star (%) shows how much of the game a student has done.
* **Bridgy's ranch** («Ռանչո», the big card at the top of the research tree; it only costs resources): a second
  world on its own screen (the farm waits meanwhile). Every area — the henhouse, the cowshed, the
  market — has its own drone and its own code tab; the big ▶ runs them all. Animals walk, get
  hungry, thirsty, dirty and sad, and give eggs or milk only when they are cared for, so the code
  carries feed and water to troughs, picks up eggs, milks the cows (they walk around:
  `kendaniner()` lists them) and unloads everything in the basket. The market's drone sells for ֏
  at prices that change every day (the same for everyone), buys feed, brings hay from the farm
  (10 000 → 1 bale) and delivers villagers' orders; ֏ buys new areas, animals, bigger pens, drone
  upgrades and the ranch commands in the shop. The workshop makes matsun, cheese, butter and omelets
  by hand; drones answer events with `erb()` (handlers run only when the drone is free, as in real
  JavaScript) and share a board (`grel()` / `kardal()`); eggs hatch and happy cows get calves that
  keep a parent's colour; dirt makes animals sick (medicine and `buzhel()`); goats butt the fence and
  run away through holes (`norogel()` with a plank, `kapel()` brings them back); manure and goods go
  to the farm with `tanel()`. Sheep keep away from the drone and the gampr and are sheared in their
  corner (`xuzel()`, the bell `zangel()`); wool becomes yarn on the wheel, plants dye it, and the 9×9
  loom weaves carpets with nested loops (`gorg()`, `hyusel(x, y, guyn)`, no knot can be changed): orders
  pay by how alike a carpet is to its sample, free carpets go to the gallery, the player card and a weekly
  contest with likes. Hives fill by the kinds of flowers around them (`tnkel()`, `caxkiTesakner()`) and sting
  until the first honey; buffalo need a pool; rabbits breed into a crowd unless the code sells them; the
  donkey carries loads from any area (`eshovBerel()`, `eshovTanel()`). The village fair (`tonavachar()`) ends the
  story, and New Game Plus starts the ranch over, harder, with the code kept. Festivals change ranch prices,
  hide objects in the pens and bring a special sample; the School has a weekly ranch challenge too.
  Everything is in [`config/ranch.json`](config/README.md).
* **Mushrooms** («Սունկեր», a research card after Math, paid with fish): a ripe mushroom hides on the
  left or on the right (`havaqel(Aj)` / `havaqel(Dzax)`) and learns the student's habits, so only choices made
  with `Math.random()` win. They give magic dust («Կախարդական փոշի»), for the mazes (`tnkel(Buyser.Labirint)`).
* **The player market** («Առևտուր», a card at the top of the research tree; it only costs resources): students trade farm goods with
  each other. An order is taken whole, one side may be worth at most 3× the other (no gifts), and only
  goods your own farm has made can be traded. Traded goods give no points. See `settings.json` → `market`.
* **Seasons, weather and the luck of the day** follow the real clock, the same for every
  student: with the default 15-minute seasons, each hour is spring (:00), summer (:15), autumn
  (:30) and winter (:45). Plants grow faster in their favourite season, rain waters the whole
  farm, lightning makes a plant give ×3, and every day has its own luck. The TV button above the
  farm shows it all; see [`config/README.md`](config/README.md) → `calendar`.
* **Accounts and the leaderboard:** students register with a username and a password.
  Their farm is saved in their account. The leaderboard's two dropdowns choose what (points for
  everything gathered, where rare items count more; working code words, where repeats count
  once; the weekly challenge and the ranch's; Perfection; ֏ earned on the ranch; perfect carpets; the
  running festival) and, for points, the ranch and carpets, when (today / this month / all time).
  To make this work online (school ↔ home ↔ phone), create a free Firebase project once —
  step by step in [`config/README.md`](config/README.md#accounts-and-the-leaderboard-firebase-free).
  Without it, accounts work only inside one browser.
  **Guests** («Խաղալ որպես հյուր») play right away without an account: the farm stays only in
  that browser, off the leaderboard, the market and the contests, until they keep it under a
  name from the profile («Պահպանել ֆերման»).
* In the browser console, `bridgysFarm.screen.game` gives access to the running game
  (e.g. `bridgysFarm.screen.game.inventory.add('Wood', 500)` for a demo).

## Project layout

```
index.html            page + libraries
css/                  styles (light theme)
js/main.js            start-up: load + check config, login, game screen
js/lang/              the JavaScript interpreter (parser front end, research gate, runtime)
js/engine/            game rules: world, plants, research, drones, quests, saves format
js/storage/           accounts: login, online saves (Firebase REST) and the leaderboard
js/ui/                farm view, editor, research tree, Bridgy, Bridgy's book, login/profile, panels
css/mobile.css        phone and portrait-tablet layout
config/               all teacher-editable data (JSON)
assets/               Bridgy, drone and crop pictures (see assets/CREDITS.md)
vendor/               Acorn + CodeMirror 5 (bundled so the game works offline)
tests/                automated tests:  npm test   (Node 18+)
                      browser play-through:  npm run play   (Node 22+, Chrome; also runs on GitHub on every push)
docs/ARCHITECTURE.md  how the code works inside (for developers)
tools/sprites.html    preview of every sprite (open via the web server)
```
