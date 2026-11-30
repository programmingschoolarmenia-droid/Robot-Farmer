# Bridgy's Farm — settings files (for teachers)

Everything you may want to change lives in this folder. Edit the files with any text
editor, save, and **reload the page**. If something is wrong (a missing comma, an unknown
name…), the game shows a red error screen that names the **file, the field and the
problem**; nothing breaks silently.

> JSON rules: text in `"double quotes"`, a comma between items but **not** after the last
> one, no comments. Keys that start with `_` (like `_readme`) are notes and are ignored.

| File | What it controls |
|---|---|
| `settings.json` | Game rules and numbers: speed, farm sizes, plants, yields, costs, water, power… and the online accounts (`online`) |
| `research.json` | The research tree: cards, prices per level, what each card unlocks |
| `texts.json` | Every Armenian text of the interface and the error messages |
| `bridgy.json` | Bridgy's words: the first-time tutorial, lessons (with quizzes), quests (with 3 hints each), reactions, credits |
| `aliases.json` | The Armenian names of the game commands students write (`havaqel()`, `tnkel()`, `gnal(Aj)`…) |
| `guide.json` | Bridgy's book («Բրիջի, օգնի՛ր»): every game command, the JavaScript topics and the plants |
| `village.json` | The village across the river: buildings and what they cost and unlock, Bridgy's story, the villagers' daily requests, the kitchen machines and recipes, the dishes' boosts, the greenhouse glass |
| `events.json` | Festivals on their real dates, the weekly challenge, the secret notes, the stickers and Perfection % |
| `ranch.json` | Bridgy's ranch: its map and areas, the animals and their needs, prices, the farm's cart, the villagers' orders, the shop, Bridgy's ranch story, lessons and quests |
| `en/`, `ru/` | The English and Russian game: their command names and the translation of every text (see **Languages** below) |

---

## settings.json

### `game`
| Field | Meaning | Default |
|---|---|---|
| `startItems` | Items a new player starts with, e.g. `{ "Hay": 100 }` | `{}` |
| `maxCallDepth` | How deep functions may call themselves before Bridgy says "too much recursion" | `400` |
| `autosaveSeconds` | Autosave interval | `10` |
| `speedOptions` | Speed buttons in the bottom bar. `[0.25, 0.5, 1]` lets students slow down; add `2, 5, 10` for a fast teacher demo | `[0.25, 0.5, 1]` |
| `defaultSpeed` | Speed when the game opens | `1` |
| `frameBudgetMs` | Max milliseconds per frame spent running code (lower = smoother on weak PCs) | `12` |
| `popularWords` | On phones, the word strip above the symbol keys shows these names first, in this order (then the rest, shortest first). Only unlocked names show. Write the names students see (`havaqel`) or JS words (`while`) | most used commands |

### `time`
| Field | Meaning |
|---|---|
| `ticksPerSecond` | How many "ticks" the drone does per game second (400 = an action of 200 ticks takes 0.5 s) |
| `speedResearch` | Research id that makes the drone faster (`"Speed"`) |
| `speedPerTier` | Speed multiplier per level of that research (`1.33592`: 7 levels end at ×7.59; the ranch's shop has its own in `ranch.json`) |
| `doAFlipSeconds` | How long `salto()` takes |
| `noteBeatSeconds` | Default beat length for `nvagel()` (0.5: `nvagel(Notaner.Do, 2)` lasts 1 s). An optional third argument sets BPM for that call, from 30 to 300. Notes can be enum values, pitches such as `"C#4"` (A0–C8), or a chord of up to 8 notes; durations range from 0.125 to 8 beats. |

### `costs`
`actionSuccess` (200) — ticks for a successful drone action; `actionTicks` — the actions with
their own time: `move` (150), `harvest` (200), `plant` (200), `till` (300), every other action costs
`actionSuccess`; `actionFail` (1) — ticks when an action fails; `getter` (1) — ticks for questions like
`hasunE()`. `language` — ticks for JS operations (`loop`, `if`, `binary`, `index`,
`define`, `callValue`, `collection`, `template`, `method`).

### `world`
`sizeResearch` — research that grows the farm (`"Expand"`). `sizes` — farm size for each
level of it: `[[1,1], [2,2], [3,3], …, [16,16]]` (level 0 = first item). A farm saved before these
sizes never shrinks (old 22×22 and 32×32 farms keep their size).

### `entities` (plants)
The plant ids are the old English ones and never change, because saves and scores use them.
Players see Armenian plants instead: Grass = wheat (Ցորեն), Bush = rosehip (Մասուր), Tree = apricot
tree (Ծիրանենի), Carrot = eggplant (Բադրիջան), Pumpkin = watermelon (Ձմերուկ), Sunflower = pomegranate
(Նուռ, `petals` are its seeds), Cactus = grape vine (Խաղող), Mulberry (Թթենի), YellowMelon (Դեղին ձմերուկ),
SquareMelon (Քառակուսի ձմերուկ), Apple = the mouse the snake hunts (Մուկ). Items: Hay = wheat, Power = pomegranate
juice (Նռան հյութ), Weird_Substance = magic dust (Կախարդական փոշի), Seeds (Սերմեր). Names live in `texts.json` and `aliases.json`.

Each plant has:
| Field | Meaning | Example |
|---|---|---|
| `grounds` | Where it can be planted | `["Soil"]` or `["Grassland", "Soil"]` |
| `growTime` | Random grow time between min and max seconds | `[4.8, 7.2]` |
| `yield` | What one harvest gives | `{ "Carrot": 1 }` |
| `yieldResearch` | Research whose levels multiply the yield | `"Carrots"` |
| `yieldBaseLevel` | Level at which the multiplier is ×1 | `1` |
| `yieldFactor` | Multiplier per extra level (default 2) | `2` |
| `plantCost` | Items paid to plant it | `{ "Seeds": 1 }` |
| `plantCostScales` | If `true`, the cost grows together with the yield | `true` |
| `seedChance` | (Grass) chance that a harvest drops one seed, once the eggplant card is owned | `0.05` |
| `seeds` | (Carrot) seeds one harvest gives back, min and max (not multiplied by levels) | `[1, 3]` |
| `fruits`, `regrow` | (Tree) how many times one tree fruits, and how far grown it starts again after a harvest (0.5 = half way). `chapel()` = fruits left | `3`, `0.5` |
| `beeMultiplier` | (Mulberry) harvest × this when a ripe rosehip stands right next to it | `2` |
| `ripeFrom`, `ripeWindow`, `rotSeconds` | (Pumpkin) a grown watermelon's sweetness (`chapel()`) goes 0 → 100 in `ripeWindow` seconds; harvested from `ripeFrom` it gives its yield, earlier nothing; `rotSeconds` after 100 it rots | `80`, `6`, `12` |
| `spreadSeconds` | (YellowMelon) every N seconds of game time each ripe one sends a vine into the empty soil next to it. One harvest takes the joined ripe ones: n give n² | `4` |
| `giant` | (SquareMelon) giant yield: n³ up to `cubeUntil`, then n²×`bigMultiplier` | |
| `petals` | (Sunflower) range of a pomegranate's seeds. Even ones in rising order pay a growing combo (1, 2, 3 …), another even one starts it again at 1, an odd one spills one juice | `[1, 30]` |
| `sizes` | (Cactus) range of a grape's sweetness. A run of ripe grapes in one row that never gets smaller from left to right is harvested whole: n give n² | `[0, 9]` |
| `seasons` | The plant's favourite seasons (`Spring`, `Summer`, `Autumn`, `Winter`): it grows `calendar.inSeason` times faster in them and `calendar.outOfSeason` times as fast in the others. No `seasons` = the same speed all year | `["Spring", "Autumn"]` |

### `water`, `fertilizer`, `power`, `megafarm`, `maze`, `dinosaur`, `fishing`
| Section | Fields |
|---|---|
| `water` | `research`, `secondsPerItem` (one tank every N s, halves per level), `tankAmount` (0.25), `evaporationPerSecond`, `maxGrowthMultiplier` (5) |
| `fertilizer` | `research`, `secondsPerItem`, `secondsSaved` (growth per use). Tired soil, only after this card is bought: the same crop twice in a row on a soil square lowers its harvest by `tiredStep` (0.1) down to `tiredMin` (0.5); another crop rests it one step, humus mends it at once |
| `power` | `xmel()` drinks one juice: the drone is `speedMultiplier` (2) times faster for its next `actions` (50) actions. Nothing happens by itself |
| `megafarm` | `research`, `dronesPerLevel` (`[1, 2, 4, 8, 16, 32]`) |
| `maze` | `research`, `maxReuses` (how many times the treasure can be moved) |
| `dinosaur` | `research`, `mouseEvery` (the mouse runs one square every N snake moves), `moveTicks`, `speedupPerApple` (the snake gets faster with every mouse). Skins = mice × length |
| `fishing` | `research`, `castSeconds` (one cast at the base speed; speed upgrades make it faster), `restSeconds` (how long a pond rests after a catch, so more fish take more ponds; `0` = no rest), `fish` (`Carp`, `Barbel`, `Trout`, `Golden_Fish`, `Whitefish`, `Catfish`, each `{ "chance": 70, "amount": 1 }`: chance weight and how many fish it gives, doubled by every research level after the first; optional `"seasons": ["Winter"]` / `"weather": ["Rain", "Storm"]` = the fish bites only then), `hat` (unlocked by the first golden fish) |

**Fishing:** `porel()` digs a pond under the drone (plants can't grow there; `herkel()` fills it
in again). `ogtagorcel(Irer.Jur)` fills it with water (a pond does not dry out); when
`jriQanak()` is 1 the pond is full and `dzukBrnel()` catches a random fish: Karas, Koxak, Ishxan
or the golden fish, in winter also Sig (whitefish) and in the rain Loqo (catfish). The fish
(`Irer.Dzuk`) go to the storage, count for the leaderboard and pay for the next fishing levels.

### `calendar` (seasons, weather, luck of the day)
Seasons, weather and the luck of the day follow the **real clock**, so every student has the
same season, weather and luck at the same moment (the whole class sees the snow together, and the
Today list stays fair). Delete the whole section to turn seasons off.

| Field | Meaning | Default |
|---|---|---|
| `seasonMinutes` | Length of one season. With 15 every hour is a year: spring from :00, summer from :15, autumn from :30, winter from :45 | `15` |
| `weatherMinutes` | How often the weather changes | `5` |
| `inSeason`, `outOfSeason` | Growth speed of a plant in its favourite seasons (`entities.X.seasons`) and in the others | `2`, `0.5` |
| `weather` | Weather weights for each season, e.g. `"Winter": { "Sunny": 4, "Snow": 6 }`. Weathers: `Sunny` (☀️), `Rain` (🌧️ every square and pond is full of water), `Storm` (⛈️ rain + lightning), `Heat` (🔥 water dries faster), `Snow` (🌨️) | see the file |
| `heatEvaporation` | Water dries this many times faster in the heat | `3` |
| `lightningSeconds`, `lightningMultiplier` | In a storm, lightning strikes a random square every N seconds of game time; a plant there gets ⚡ and its harvest is × this | `15`, `3` |
| `luck` | Luck of the day: one per day (the date in `leaderboard.timeZone`), each once in every run of N days, never the same two days in a row. Each: `text` and any of `yield` (`{ "Carrot": 2 }`: everything gathered of that item, i.e. harvests, fish, maze gold or bones, × a whole number), `fish` (`{ "Golden_Fish": 3 }`: catch chance ×), `growth` (all plants grow × this), `pumpkinDeath` (`0` = pumpkins don't rot) | 12 lucks |

In winter the water on the ground is ice: watering still works, but it doesn't speed plants up
(ponds still have fish). Students see the season and the weather on the **📺** button above the
farm; it opens Bridgy's TV with today's luck, what grows fast now and when the next season and
weather come. Bridgy also says a word at every new season. In code (research «Օրացույց»):
`sezon()` → `Sezonner.Garun / Amar / Ashun / Dzmer`, `exanak()` and `hajordExanak()` (the next
weather) → `Exanakner.Arev / Andzrev / Amprop / Shog / Dzyun`. If you change `seasonMinutes`,
also change «15 րոպե» in the Calendar lesson (`bridgy.json → lessons.Calendar`).

### `hats`
Hat colours: `{ "Red_Hat": { "color": "#ef4444", "band": "#7f1d1d" } }`. To add a hat, add it
here, give it a name in `texts.json → hats`, and unlock it from a research card
(`grants.hats`).

### `online` (accounts, online saves and the leaderboard)
| Field | Meaning | Default |
|---|---|---|
| `apiKey`, `projectId` | Your Firebase project's keys (see **Accounts and the leaderboard** below). Empty = accounts and the leaderboard live only in this browser | `""` |
| `emailDomain` | Hidden e-mail domain for usernames (`aram` → `aram@bridgys-farm.app`). If you change it, change it in the Firestore rules too | `bridgys-farm.app` |
| `cloudSaveSeconds` | How often a changed farm is saved online (it is also saved right after a research, when the page is hidden or closed, and on log out) | `60` |
| `leaderboardSize` | How many players each leaderboard list shows (a player outside it still sees their own row and place) | `50` |
| `admins` | Teacher usernames that get a **Delete** button on every player card (see *Delete a student* below; also list them in the Firestore rules) | `["admin"]` |

### `leaderboard` (points, tiers)
| Field | Meaning | Default |
|---|---|---|
| `points` | Points for each gathered item, e.g. `{ "Hay": 1, "Gold": 20 }`. A student's **score** is everything they ever gathered (what they have + what they spent) × these weights. Water and fertilizer are `0` because they come by themselves. Changing a weight also changes old points (all-time points are recomputed) | see the file |
| `tiers` | Rank tiers by all-time points, in growing order: `{ "name": "Հասկ", "icon": "🌾", "points": 1000 }`. Reaching a new tier gives confetti and a word from Bridgy. (Avoid 🥇🥈🥉 here: they already mark the first three places.) | 🌱 0 … 🌟 100 000 000 |
| `timeZone` | The day and month lists restart at midnight in this time zone | `Asia/Yerevan` |

The leaderboard has two dropdowns. **What:** ⭐ points, 💻 code words, 🎓 this week's challenge
(the fastest time first), 🌟 Perfection, 🐄 ֏ earned on the ranch (sales and orders), and the
running festival (objects found) while one is on. **When** (for points and the ranch):
**Այսօր** (today), **Այս ամիս** (this month) or **Բոլոր ժամանակները** (all time). The ranch's
goods count for points like farm items (`points.Egg`, `points.Milk`: one ranch good is worth
about 10 000 farm items, as the farm's cart counts them). Next to each name: the drone hat, the tier icon, 🔥 days played in a row, 👑
yesterday's champion, 🏆 last month's champion and 🎓 last week's challenge winner. Clicking a
name opens the player's card. In the Profile, students also see where their points come from, how
far the next tier is, their Perfection and sticker album, and «🎯 Հաջորդը…», the player just above
them. The challenge's 🏅 medals count for points like items (`points.Medal`).

**Code words** (the 💻 tab) count working code a student wrote: only code that ran without an
error, and only statements that really ran. Each piece of code counts **once per student,
ever**: repeating it (`tpel(); tpel(); tpel();`), changing its numbers or texts, or renaming
variables gives nothing new, and long repeated chains (`1 + 1 + 1 + …`, `[1, 2, 3, …]`) count as
one step. Words are names, keywords, values and operators (brackets and `;` do not count). After
each run the console shows the new words, e.g. «💻 +7 նոր կոդի բառ».

### `display` (defaults for new players; each student can change them in ⚙)
`animations`, `lowGraphics`, `fontSize` (`small` / `normal` / `large`), `sfxVolume`,
`musicVolume`, `blips`, `showGrid`.

### `dev` (teacher testing)
`"unlockAll": true` — every research card is bought (great for preparing a lesson).
`"extraItems": { "Wood": 5000 }` — items added to **new** players.
Remember to switch these back before class!

---

## research.json
Each card in `nodes`:
```json
{
  "id": "Carrots",               // internal name (Latin letters); in code students write its
                                 //   Armenian name from aliases.json: Hetazotutyunner.Gazar
  "icon": "carrot",              // picture  (or "label": "while" to show code text)
  "name": "Բադրիջան",               // Armenian name
  "description": "…",            // Armenian description
  "parents": ["Plant"],          // cards that must be bought first (draws the tree)
  "tiers": [{ "Wood": 50 }, { "Wood": 250 }],   // price of each level
  "grants": {                    // what level 1 unlocks
    "functions": ["till"],       // game functions (internal name; students see herkel())
    "syntax": ["loops"],         // JS features: loops, if, operators, variables,
                                 //   functions, lists, objects, import
    "entities": ["Carrot"],      // plants
    "hats": ["Red_Hat"],         // hats
    "panels": ["debugger"]       // the Variables window
  },
  "available": false,            // optional: shows the card as "Coming soon"
  "secret": true,                // optional: shows "?" until it can be bought
  "minLevels": 70,               // optional: also needs this many research levels in all
  "top": true,                   // optional: stands in the top row beside the first card, away from the branches (no lines)
  "big": true                    // optional: a big golden card, for a card that opens a whole new world
}
```
`"panels": ["ranch"]` (on the «Ranch» card) shows the 🐄 ranch button.
Icons available: `mushroom, hat, goldhat, speed, grass, expand, carrot, water, tree, fertilizer,
sunflower, maze, drones, pumpkin, yellowMelon, squareMelon, mulberry, cactus, dinosaur, secret, debugger,
trophy, fishing, calendar, ranch`.

**Prices.** `npm run balance` plays the tree with programs an average student writes and reports how
many real minutes each card takes (`test-reports/balance-now.md`); `npm run balance -- --suggest`
proposes prices for an even curve. The prices themselves stay hand-written here.
A function that is not listed in any card is available from the start (e.g. `harvest` = `havaqel()`).
A `label` with code (`tnkel()`, `while`…) should use the Armenian command names.

## bridgy.json
* `starterCode` — what a new farm's code window contains. Empty (`""`): the tutorial asks for the first line.
  Never a command (students write the first command themselves).
* `tutorial` — the first-time tutorial's texts (`js/ui/tutorial.js`). The order of its steps is in the code;
  every text here can be edited, none removed (the validator names a missing one):
  * `ask` — the window after sign-up: `title`, Bridgy's line with the switch on (`on`) and off (`off`), the
    switch's label (`switch`), its time chip (`time`), the button with the switch on (`start`) and off (`farm`).
  * `skip`, `back` — the small «Բաց թողնել» link and the ◀ button's tooltip.
  * `loop` — the 4 labels of step 1's picture (code → drone → harvest → new commands); keep them short.
  * `steps` — one text per step (`about` + `later`, `farm`, `task`, `code`, `flip` + its 3 `parts`, `run`,
    `harvest`, `storage`, `research`, `help`, `end`). `phone` / `computer` are the same step on each.
  * `tips` — the gold line while the student types (`semi`: no `;`, `parens`: no `()`, `shift`: 9/0 for ( ),
    `case`, `latin`, `latinPhone`, `other`, `look`, `unknown`, `syntax`, `word`, `noHarvest`).
  * `tree` — the 2 steps the first time the research tree opens after the tutorial (`card`, `buy`, `cost`).
  * `skipped`, `offer` / `offerYes` / `offerNo`, `book` / `bookButton` — Bridgy after a skip, his one-time offer to a
    student who is stuck, and the «Ինչպես խաղալ» tab of his book.

  In texts, `{flip}` and `{harvest}` become the command names (salto, havaqel), `{name}` the command being
  written, `{bad}` an unknown name, `{cost}` a price, `{tab}` (in `skipped`) the book's tutorial tab as it reads
  there («Ուսուցում» on phones, «Ինչպես խաղալ» on computers). **Never write the whole harvest line**
  (`havaqel();`): the student writes it.
* A page of Bridgy's (lessons, stories): `{ "emotion": "happy", "text": "…", "code": "…" }`.
  `emotion` is `happy`, `thinking`, `worried` or `celebrating`. `code` shows a code box —
  a small **example, never the answer to a quest** (students must write their code themselves).
* `lessons` — pages shown when a research card is bought, keyed by card id. A page can end
  with a quiz:
  ```json
  { "emotion": "thinking", "text": "Ի՞նչ կանի այս կոդը։", "code": "while (true) {\n  salto();\n}",
    "quiz": { "answers": ["…", "…", "…"], "correct": 1, "right": "Ճիշտ է…", "wrong": "Ոչ այնքան…" } }
  ```
  `correct` counts from 0. A wrong answer shows `wrong` and the student tries again; the
  "Next" button appears after the right answer.
* `quests` — the quest chain, in order. Each quest:
  `id`, `title`, `text`, `goals`, `hints` (3 hints: a nudge, which commands to use, then the
  steps **in words** — no code; a line break starts a new line), `done` (Bridgy's line when finished).
  Goal types:

  | type | fields | done when… |
  |---|---|---|
  | `gain` | `item`, `amount` | the player **collects** that many since the quest started |
  | `have` | `item`, `amount` | the player **has** that many |
  | `research` | `id`, `level` (opt.) | the research card has that level |
  | `harvest` | `entity`, `amount` | that many plants were harvested |
  | `plant` | `entity`, `amount` | that many were planted |
  | `use` | `item`, `amount` | `useItem()` used that many times |
  | `code` | `feature` or `fn` | the player runs code that uses e.g. `"loops"` or `"move"` |
  | `visitAll` | — | the drone visits every tile in one run |
  | `giant` | `size` | a giant square melon of that size is harvested |
  | `chain` | `size` | a sorted row of that many grapes is harvested at once |
  | `pond` | — | a full pond is on the farm |
  | `fish` | `fish`, `amount` | that many fish of a kind (`Carp`, `Barbel`, `Trout`, `Golden_Fish`) are caught |

  The game remembers each player's current quest by its `id`, so quests can be added anywhere in
  the chain without moving anybody.
* `reactions` — random short lines (`questDone`, `errorIntro`, `research`, …).
* `credits` — pages shown after the final research.
* `portraits` — Bridgy images per emotion (replace with your own pictures if you like).
* `friends` (optional, none since 2026-11-28) — a friend who answers in the «Բրիջի, օգնի՛ր» menu instead of Bridgy: `nshan` answers «Ի՞նչ անեմ հիմա», `erik` gives the hints from «Հուշում տուր». Each has a `name`, a `portrait` (`assets/…png`) and short `lines`, one of which is said first. Without it Bridgy speaks. Don't use photos of real children (Google Play's Families policy).

## aliases.json
The Armenian names of the game commands. Left = the internal (English) name, right = a list
of Armenian names. **The first name is the one shown everywhere** (lessons, hints, the book,
autocomplete, error messages); the other names also work. The English name always works too
(old code keeps running) but is never shown.
```json
"functions":  { "harvest": ["havaqel", "հավաքել"] },
"constants":  { "East": ["Aj", "Աջ", "Arevelq", "Արևելք"] },
"namespaces": { "Entities": ["Buyser", "Բույսեր"] },
"members":    { "Entities": { "Carrot": ["Badrjan", "Բադրիջան", "Gazar"] } }
```
If you rename a command here, also update the texts that mention it (`bridgy.json`,
`guide.json`, `texts.json`). JavaScript itself (`while`, `if`, `let`, `Math.floor`…) is not
renamed — it is the real language the students learn.
The `ranch` section has the ranch's own names in the same format (`datarkel()`, `kendaniner()`,
`Tesakner.Hav`, `Sarqer.Keraman`…); the farm's names (`gnal`, `tpel`, `havaqel`…) work there too.

## Languages (`en/`, `ru/`)
The game speaks Armenian, English and Russian. The Armenian files above are the source; a
language folder only holds words, never numbers or rules, so a price or a quest goal is changed
once, in the Armenian file, for every language.

- **Which language a player sees:** the one they chose (ՀԱՅ / ENG / РУС on the start screen and
  in ⚙ Settings; their account remembers it on every computer). Before any choice: Armenian on a
  computer set to Armenia's time zone (every school computer), else the browser's language
  (Russian for Russian, Belarusian, Kazakh, Kyrgyz and Tajik browsers), else English.
  `?lang=en` in the address shows a language for that visit only.
- `en/aliases.json`, `ru/aliases.json`: that language's command names, same format as
  `aliases.json`. The first name is shown; **every language's names work in every language**, so
  a student's code keeps running after switching. A name may not mean two different things in two
  languages (the red error screen says «անունն արդեն զբաղված է»).
- `en/<file>.json`, `ru/<file>.json`: `"key": "text"` for each Armenian text of `<file>.json`.
  The key is the text's place: `quests.use_while.hints.2` (a list item by its `id`, else its
  number). A missing translation shows the Armenian text.
- Code examples without Armenian letters (`example`, `code`, `sig`…) are not translated: the
  game renames their commands to the language's names by itself.
- **After changing an Armenian text**, run `npm run i18n`: it lists, per language, the missing
  translations and the ones whose Armenian changed since. `npm run i18n -- ru bridgy --todo`
  prints them; after translating, `npm run i18n -- ru bridgy --stamp`. `npm test` checks that
  nothing is missing, the `{placeholders}` match and the code uses the right language's names.
- How to write the translations (Bridgy's voice, the glossary of every game word):
  [`docs/TRANSLATION.md`](../docs/TRANSLATION.md). The `translator` and `native-reviewer`
  agents (`.claude/agents/`) do this work.

## guide.json (Bridgy's book)
Opened from «Բրիջի, օգնի՛ր» → 📖 Խաղի հրամաններ / 🟨 JavaScript / 🌱 Բույսեր. Students see
**only what they have unlocked**, plus a line saying how many parts are still locked.
* `commands` — keyed by the internal name: `{ "sig": "tnkel(բույս)", "doc": "…", "example": "…", "notes": "…" }`.
  `sig` must start with the Armenian name from `aliases.json`. The `doc` is also shown in
  the editor's autocomplete.
* `js` — JavaScript topics, in order: `{ "id", "title", "needs": ["loops"], "about", "syntax", "example", "mistakes": [] }`.
  `needs` lists what must be unlocked: `loops`, `if`, `operators`, `variables`,
  `functions`, `lists`, `objects`, `import`, or a function name such as `"Math"`.
* `plants` — plant cards: `{ "entity": "Carrot", "icon": "carrot3", "about": "…", "tips": "…" }`
  (the numbers — where it grows, cost, growth time, harvest — are read live from
  `settings.json`), or a card for a research: `{ "research": "Watering", "title": "Ջուր", "icon": "item:Water", … }`.
* `ranch` — the ranch's commands, like `commands`; on the ranch the book shows these (a command
  that means something else there, like `havaqel()` = pick up an egg, has its own text here).

## Accounts and the leaderboard (Firebase, free)
Students register with a **username and a password** only (no e-mail, no verification).
Their farm is saved in their account, so they can play at school and continue on a phone at
home, and the leaderboard ranks everybody by points and code words (see `leaderboard` above).

Until you add Firebase keys, accounts and the leaderboard work **only inside one browser**
(the login screen says so). To put them online (~10 minutes, once):

1. Open <https://console.firebase.google.com>, sign in with your Google account and create a
   project (any name, e.g. `bridgys-farm`; Google Analytics is not needed).
2. **Authentication** (in the newer console under *Security*, in the older one under *Build*)
   **→ Get started → Sign-in method → Email/Password → Enable** (only the first switch) → Save.
3. **Firestore Database** (under *Databases & Storage*, or *Build*) **→ Create database** →
   pick a location (e.g. `europe-west`) → *production mode* → Create. Open the **Rules** tab,
   replace everything with the rules below and press **Publish**:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       function isAdmin() {
         return request.auth != null
           && request.auth.token.email
              in ['admin@bridgys-farm.app'];
       }
       function isOwner(name) {
         return request.auth != null
           && request.auth.token.email
              == name + '@bridgys-farm.app'
           && !exists(/databases/$(database)/documents/deleted/$(name));
       }
       match /players/{name} {
         allow read: if true;
         allow write: if isOwner(name) || isAdmin();
       }
       match /saves/{name} {
         allow read, delete: if isOwner(name) || isAdmin();
         allow create, update: if isAdmin()
           || (isOwner(name)
             && (resource == null
               || !('rev' in resource.data)
               || request.resource.data.get('rev', 0)
                  >= resource.data.rev));
       }
       match /orders/{id} {
         allow read: if true;
         allow create: if isOwner(request.resource.data.owner)
           && request.resource.data.status == 'open';
         allow update: if isAdmin()
           || (resource.data.status == 'open'
             && request.resource.data.status == 'taken'
             && isOwner(request.resource.data.taker)
             && request.resource.data.taker
                != resource.data.owner
             && request.resource.data.diff(resource.data)
                .affectedKeys().hasOnly(['status', 'taker']));
         allow delete: if isOwner(resource.data.owner)
           || isAdmin();
       }
       match /deleted/{name} {
         allow read: if true;
         allow write: if isAdmin();
       }
       match /carpets/{docId} {
         allow read: if true;
         allow create, update: if isOwner(request.resource.data.owner)
           && docId.matches(request.resource.data.week + '.'
              + request.resource.data.owner)
           && request.resource.data.cells.size() == 81;
         allow delete: if isOwner(resource.data.owner)
           || isAdmin();
       }
       match /likes/{docId} {
         allow read: if true;
         allow create, update: if isOwner(request.resource.data.voter)
           && request.resource.data.voter
              != request.resource.data.owner
           && docId.matches(request.resource.data.week + '.'
              + request.resource.data.owner + '.'
              + request.resource.data.voter);
         allow delete: if isOwner(resource.data.voter)
           || isOwner(resource.data.owner)
           || isAdmin();
       }
       match /reports/{docId} {
         allow create, update: if isOwner(request.resource.data.reporter)
           && request.resource.data.target
              != request.resource.data.reporter
           && docId.matches(request.resource.data.reporter + '.'
              + request.resource.data.key);
         allow read, delete: if isOwner(resource.data.reporter)
           || isAdmin();
       }
     }
   }
   ```
4. **Project settings** (⚙ next to *Project Overview*) → **Your apps** → the web icon
   `</>` → register an app (any nickname, no hosting) → copy `apiKey` and `projectId` from
   the code shown into `config/settings.json → online`. (The API key is not a secret; the
   rules above protect the data: everyone can read the leaderboard, but each student can
   change only their own farm.)
5. Reload the game.

**A student forgot the password:** Firebase → Authentication → Users → find
`username@bridgys-farm.app` → ⋮ → *Delete account*. The student registers again with the
**same username** and a new password, and gets the same farm back (it is stored under the
username). To remove a student completely, also delete `saves/username` and
`players/username` in Firestore.

**Delete a student (teacher account):** the usernames in `settings.json → online.admins`
(default `["admin"]`, the same names as in `isAdmin()` of the rules above) are teachers.
**Register the `admin` account in the game before publishing the rules**, so no student can take
that name. Logged in as admin, open the leaderboard → click a player → **Ջնջել խաղացողին**.
The farm and the row are deleted and `deleted/username` is written: the student's open game is
logged out at its next save (within `cloudSaveSeconds`), and that username cannot play again.
To allow the name again, delete `deleted/username` in Firestore. (The Auth account stays; delete
it in Authentication → Users only if you want the name to be free for a new registration.)
Another teacher: add the username to `admins` and to the list in `isAdmin()`.

**Reports (teacher account):** a «Բողոքել» button on a player's card and under each contest carpet
sends a report to `reports/{reporter}~{player}` (or `~{week}~{player}` for a carpet); the student
then no longer sees that player or carpet. Logged in as admin, **Profile → Բողոքներ (n)** lists them:
open the player's card (Delete is there), take a reported carpet out of the contest, or close the
report. Only the teachers read reports.

**A student deletes their own account:** Profile → «Ջնջել հաշիվը» → the password. The farm, the
row, their market orders, contest carpets, likes given and received and the reports they wrote are
deleted, then the login; the name is free again. (Google Play requires this.) A student who
can't log in asks by e-mail (see `privacy.html`): delete them with **Ջնջել խաղացողին**, then the
login in Authentication → Users. The rules above (carpets, likes and reports parts) are needed
for both; without them the game says the online settings are wrong.

**A forgotten password (teacher account):** there is no reset, so the farm moves to a new name.
The student registers a new username and logs out. Logged in as admin, open the leaderboard →
click the old name → **Տեղափոխել ֆերման** → type the new username. The farm, the points and the
leaderboard row go to the new account; the old name is blocked like a delete (its online farm
stays in `saves/oldname` as a backup) and its open market orders are removed. No rules change is
needed. A player with 0 points is not on the leaderboard: use the "all time" list.

You can also delete in the Firebase console: Authentication → Users → ⋮ → *Delete account*
(or *Disable account*), then `players/username` and `saves/username` in Firestore. The game
asks Firebase before every load and save whether the account still exists, so nothing comes back.

The free plan (50 000 reads and 20 000 writes per day) is plenty for a school. The leaderboard
needs no extra setup: every list is one query, a list is reused for a minute when students
switch tabs, and «you moved up» costs one small count per online save.

## village.json (the village)
The «🏘 Գյուղ» button appears after the research in `research` (default `Plant`). It opens a map
of the village across the river. Every building starts as a ruin; students bring the items it
needs **little by little** («Տալ» gives what they have), and when everything is there it is
repaired, Bridgy tells a chapter of the story and it unlocks new things.

| Field | Meaning |
|---|---|
| `buildings` | `id`, `name`, `icon` (the picture `assets/village/<icon>.png` and its ruin `assets/village/<icon>-ruin.png`: `bridge, mill, jamhouse, bakery, greenhouse, school, square`; a new building needs both pictures), `x`/`y` (the picture's centre on the map, % from the left/top), `w` (its width, % of the map; default 17), `after` (buildings that must be repaired first), `description`, `cost` (`{ "Wood": 300, "Star": 3 }`), `grants` (like research: `functions`, `machines`, `hats`), `story` (Bridgy's pages after the repair, like lessons: `text`, `code`, `quiz`), `available: false` (shows «Շուտով») |
| `intro`, `finale` | Bridgy's pages the first time the village opens, and when every building is repaired |
| `requests` | The requests board, opened by `building`: every day `perDay` villagers ask for items the student has already gathered, at least the number in `items` or `share` (6%) of everything they ever gathered of it. Each done request gives `stars` ⭐, all of them `bonus` ⭐ more. `starShop`: what stars buy once the whole village is repaired, `{ "kind": "speed" | "growth" | "goldenFish", "multiplier", "seconds", "stars" }`. `villagers`: `name`, `face` (an emoji) or `portrait` (a picture), `lines` with `{amount}` and `{item}`. `x`/`y`/`w`: the board (`assets/village/board.png`) on the map |
| `machines` | `Mill`, `JamPot`, `Tonir`: `cost` to build one on the farm, `recipes` (`"Flour": { "in": { "Hay": 20 }, "seconds": 5 }`) |
| `boosts` | Dishes that can be eaten: `kind` (`speed` = the drone, `growth` = the plants, `goldenFish`), `multiplier`, `seconds` (game time; eating again adds more) |
| `greenhouse` | `cost` of one glass square |

In code (unlocked by the buildings): `karucel(Sarqer.Jraxac / Katsa / Tonir)` builds a machine on
the drone's square, `patrastel(Irer.Alyur)` starts a recipe (the ingredients come from the
storage), `hasunE()` says when it is ready and `havaqel()` takes it (an unfinished machine is
never destroyed, `herkel()` removes it), `utel(Irer.Gata)` eats a dish, and `apakepatel()` puts
a glass roof on the square: under glass it is always the plant's favourite season, and rain,
heat, ice and lightning stay outside. The new items (flour, jam, lavash, gata, ghapama, grilled
fish, ⭐ stars) count for the leaderboard like the others (`settings.json → leaderboard.points`).

## events.json (festivals, the weekly challenge, notes, stickers, Perfection)
**Festivals** come on their real dates (Yerevan time) for everyone. On a festival day its bonus
replaces the luck of the day, the farm's fence gets flags and the 📺 shows it. With the
**🎪 Festival square** repaired, objects hide in the farm: `hototel()` tells how many steps away
the nearest one is (left/right + up/down), `porel()` on its square takes it, and `porel()` on a
wrong square makes the nearest one run away. 60 objects give the festival's hat; the 3 players
who found the most get its gold hat after the festival (on their next login). A missed hat comes
back next year.

| Field | Meaning |
|---|---|
| `today` | A festival's `id` (e.g. `"Vardavar"`) runs that festival for everyone today, until you set it back to `""` |
| `festival` | `building` (opens the hidden objects), `count` (objects for the hat, `60`), `hidden` (how many hide at once, `3`) |
| `festivals` | `id`, `name`, `icon`, the days: `from`/`to` (`"MM-DD"`, may go into the next year) or `easter: [-1, 1]` (days around Easter, computed for each year; Vardavar is `[97, 99]`), `luck` (like `calendar` luck, plus `freeWater: true`), `hat` and `goldHat` (in `settings.json → hats`), `colors` (the flags), `object` (`firewood, egg, drop, basket, book, flower, gift`) and `objectName`, `greeting` (Bridgy's words), `splash` (Vardavar: chance that watering hides a new drop), `snow: true` |

**The weekly challenge** opens with the **🏫 School**. Every Monday the next task of `challenges`
starts, the same for everyone. Students open it from the School's panel («🎓 Սկսել մրցույթը»): a
clear page with a test farm, an empty editor (their code is kept for the week), a console and
the storage; the main farm waits meanwhile. Every ▶ starts the same fresh farm (the task's size,
research, items and seed; no seasons, luck or dishes), and the time is the game time when the goal
was reached, so speeds up to ×8 only show it faster. The best time counts (unlimited tries), the
first solution gives ⭐, and the School shows the top 10, the student's place and last week's
winner's code. Last week's 1st, 2nd and 3rd get a challenge hat and 🏅 medals on their next login.

| Field | Meaning |
|---|---|
| `challenge` | `building`, `limit` (game seconds per try, `600`), `speeds`, `stars` (first solution), `hats` and `medals` (for places 1–3), `levels` (research every test farm has; a task's `levels` add to it) |
| `challenges` | `id`, `name`, `about`, `goal` (one of: `items: { "Hay": 500 }` gathered, `harvest: { "Trout": 1 }` harvested or caught, also `Treasure`, `giant: 4` giant square melon size, `chain: 6` grapes in one sorted row, `dino: 12` snake length), `levels` (`Expand` sets the farm size), `items` (the storage at the start), `seed` (the farm's luck: the same for everyone) |

**The ranch's weekly challenge** is in the same School, once the ranch is open: `ranchChallenges` goes round
every Monday like `challenges`, on a fresh test ranch with its own list. `ranchChallenge`: `limit`, `stars`,
`levels` (farm research on top of `challenge.levels`). Each task: `id`, `name`, `about`, `owned` (places and
commands), `animals` (added to the ones the ranch starts with), `items` (its storage), `seed` and `goal`
(`items: { "Egg": 15 }` gathered, `count: { "sheared": 8 }` one of the ranch's counters: `born`, `healed`,
`returned`, `events`, `carpets`, `perfect`, `sheared`, `honey`, `yarn`, `dyed`, `fairs`, `plus`; or `earn: 300` ֏).
Prices and orders are those of one fixed day, so every day of the week is the same. Hats and medals come
from `challenge`.

**The carpet contest:** a student enters one free carpet a week and likes each carpet once, not their own
(the window of the ranch's loom). On their next login the top 3 of last week with at least one like get
`contest.hat` and `contest.medals`. A teacher (`online.admins`) has a Remove button on every entry. It needs
the `carpets` and `likes` parts of the Firestore rules; without them the contest shows a message and
everything else keeps working.

**On the ranch:** each festival can have `ranch` (`sell`: `{ "Egg": 2 }` × the price of goods; `wool`, `heat`, …:
like `ranch.json → seasons`) and `sample` (a carpet sample with `"festival": true`, an extra order during the
festival). `hototel()` and `porel()` work in the pens too and count for the same festival. `ranchHats`: the hats for
the first `carpet`, the first `honey` and the `fair`.

**Secret notes:** after a request a villager sometimes gives the next note (one at a time). Each
is a riddle whose answer is a square; `gtnel()` there digs out the treasure (⭐), `gtnel()` on a
wrong square loses it (the note can come again later). Erik gives hints in «Բրիջի, օգնի՛ր», the
notes are in Bridgy's book («Գրառումներ»), and solving all of them gives the treasure hunter's hat.
`notes`: `chance` (per request, `0.25`), `stars`, `hat`, `list` (`id`, `kind`: `math`, `code`,
`cipher` or `fact`, `text`, `hint`, the answer `x`/`y`, or `fact`: `sunflower`, `cactus`, `giant`,
`ponds`, `gold` with `dx`/`dy` from it and `needs`: the research the fact needs). A note waits
until the farm is big enough for its square.

**Stickers** (`stickers`) are only for the album in the Profile: `id`, `group` (`code`, `farm`,
`village`, `ranch`, `secret`), `icon`, `name`, `about`, `secret: true` (shown «?» until earned) and `when`,
one condition: `feature` (`loops`, `if`, `variables`, `functions`, `lists`, `objects`, `import`),
`params`, `recursion`, `drones`, `codeWords`, `giant`, `chain`, `sunflowerBonus`, `dino`,
`fishAll`, `fish`, `goldenFish`, `total` (`{ "Hay": 1000000 }`, also ranch goods: `{ "Egg": 500 }`),
`researchAll`, `village` (`"all"`), `requests`, `notes`, `festivalHats` (a number or `"all"`),
`challengeTop`, `perfection`, `flips`, `hats`, `eaten`, `ranchEarned` (֏ earned on the ranch),
`ranchOrders` (villagers' orders delivered), `ranchCount` (`{ "carpets": 10 }`, the ranch's counters above).

**Perfection** (`perfection`): how much of the game is done, shown as «🌟 37%» next to the
player's name, in the Profile (with what is missing), on the player card and in the leaderboard.
`research`, `village` and `ranch` are the weights of the research levels, the repaired buildings
and what was bought to keep in the ranch's shop (areas, bigger pens, upgrades and commands, level
by level; animals, troughs and machines don't count) plus the fair. New Game Plus doesn't take back
what was reached. «Soon» things don't count; `hat` comes at 100%.

## ranch.json (Bridgy's ranch)
The ranch opens with the research named in `research` («Ռանչո», the big card at the top of the tree; it only costs resources). It is a
second world on its own screen: only the open world runs, so the farm waits while the ranch is open
and the ranch waits while the farm is. Its areas lie on one map, each with **its own drone and its
own code tab** (pen coordinates start at (0, 0) in the area's bottom-left corner; the fences stop
the drones). Animals get hungry, thirsty and dirty, walk to a trough that has what they need,
and give their goods only while they are happy enough: a sad, starving or very thirsty animal gives
nothing (nothing ever dies). Drones carry a few things in their hands: eggs (`havaqel()`), milk
(`kitel()`), feed from the basket and water from the well (`vercnel()`), poured into troughs
(`lcnel()`) and unloaded into the storage at the basket (`datarkel()`). ֏ is earned by the market's
drone (`vacharel()`, villagers' orders) and spent in the 🛒 shop.

| Field | Meaning |
|---|---|
| `research` | The research that opens the ranch |
| `map` | `layout`: the areas in rows, the first row on top; on the map they are equal squares divided by fences, and a bigger pen gets more (smaller) tiles in the same square |
| `start` | `areas` (open from the start), `animals` (`{ "Hen": 2 }`), `items` (the storage: `{ "Dram": 50, "Grain": 6 }`) |
| `areas` | Each area: `icon`, `name`, `script` (its code tab's name), `animal` (who lives there), `sizes` (its side now and after each «bigger» upgrade, up to 12), `objects` (where its things start: `Basket`, `Well`, `FeedTrough`, `WaterTrough`, the market's `Stall`; a market is the area with the stall), `code` (the tab's first text), `available: false` = «soon» (drawn as a ruin) |
| `animals` | `feed` (what it eats: an item with `"feed": true`), `product` and `lays` (`true`: a hen lays it on its square; `false`: a cow's milk gets ready on the animal), `every` (seconds per product when happy), `space` (squares per animal: more animals make everyone sad), `step` (seconds per step), `needs` (how fast `hunger`, `thirst` and the `dirt` of its square grow per second, 0–100), `colors` and `rare` (a baby has a parent's colour, now and then the rare one), `hatch` (seconds until an egg left on the ground hatches), `breed` (seconds of two happy adults for a baby), `grow` (seconds a baby stays young), `price` (what a villager pays for it, `vacharelKendani()`), `butt` (a goat's chance to butt the fence on each step) |
| `needs` | `seek` (from this hunger/thirst it walks to a trough), `fill` (how much one portion takes off), `unhappy` (from this it gets sad), `dirty` (a dirt this high makes it sad), `sad` (below this mood it gives nothing), `petBoost` and `petSeconds` (`shoyel()`), `moodSpeed`, `happy` (mood for babies), `rareChance` and `rarePrice` (× the price), `sickDirt` and `sickSeconds` (that much dirt for that long makes it sick), `runaway` (below this mood it leaves through a hole), `fenceHit` (strength a butt takes off, of 100), `ropeSeconds` (`kapel()`) |
| `seasons` | How a season or weather changes the animals: `{ "Summer": { "thirst": 1.5 }, "Rain": { "dirt": 1.5 }, "Spring": { "breed": 2 } }` |
| `machines` | The workshop's machines and their recipes: `{ "Dairy": { "Cheese": { "in": { "Milk": 3 }, "seconds": 60 } } }` (`lcnel()` puts the goods in, `patrastel()` starts, `havaqel()` takes the product) |
| `ship` | What the market's cart takes to the farm (`tanel()`): `{ "Manure": { "Fertilizer": 3 }, "Egg": { "Egg": 1 } }` (a move, not a harvest: no points twice) |
| `troughs` | `capacity` (portions in one trough) |
| `items` | The ranch's goods in storage order: `sell` (base price in ֏), `buy` (base price for `gnel()`: feed, medicine, planks), `feed: true` |
| `prices` | `spread`: every day each price moves up to this share from its base (`0.3` = ±30%), the same for everyone |
| `cart` | Farm items for one ranch good: `{ "Bale": { "Hay": 10000 }, "Plank": { "Wood": 10000 } }` (`berel()`) |
| `orders` | `perDay`, `pay` (× the base price), `base` (amounts asked, grown with the animals), `lines` (`{list}` and `{pay}`), `animals` (the chance that an order also asks for a live animal of a colour); the names and faces come from `village.json → requests.villagers` |
| `hands` | What a drone holds at each «big hands» level: `[3, 5, 10, 20]` |
| `rescue` | With starving animals and no feed, goods or ֏ for feed the ranch could never go on, so a villager brings this once a day: `{ "item": "Grain", "amount": 5 }` |
| `shop` | `id`, `kind` and `cost` (or `costs`, one per level), `icon`, `name`, `about`, `needs` (buy that first), `available: false`. Kinds: `area` (its id is the area's; `animals` come with it, `grants` its commands), `animal` (`animal`), `size` (`area`; one cost per bigger size), `trough` (`FeedTrough` / `WaterTrough`: built with `karucel()`), `machine` (`Stove`: built in the workshop), `upgrade` (`Speed`: drones ×1.5 per level; `Hands`; `Drones`: one more drone in every area, with `grants`), `command` (`grants`: the commands it opens), `boost` (`{ "kind": "speed", "multiplier": 1.5, "seconds": 600 }`: a boost for the farm, bought again and again) |
| `flowers`, `hive` | The flowers that can be planted; `hive`: `every` (seconds to fill with one kind of flower around it), `radius` (how many squares away a flower counts), `sting` (the drone's speed by a hive before the first honey), `stingRadius` |
| `dishes` | What `utel()` eats: `{ "HoneyCake": { "multiplier": 2, "seconds": 60 } }`, the ranch's drones are faster for those seconds |
| `donkey` | `seconds` (one trip), `load` (the most it carries) |
| `carpets` | `size`, `knotSeconds`, `free` (a free carpet's price), `softBonus` (a carpet all of soft yarn pays this much more), `gallery` (carpets kept), `perDay` and `buckets` (the day's orders by sample level), `palette` (each colour: `letter`, `yarn`, `hex`, `like` for soft yarn) and `samples`: `id`, `name`, `level` (also its points in the perfect carpets list), `pay` (at 100% alike), `rows` (9 rows of 9 palette letters, the top row first), `festival: true` (only with its festival, see `events.json → festivals[].sample`) |
| `fair` | `goods`, `carpet` (how alike the carpet must be) and `pay` |
| `plus` | New Game Plus, for each level: `needs`, `shop` and `goods` (× per level) |
| `story` | Bridgy's pages: `intro` (the first visit), `areas` (when an area is bought), `firstCarpet`, `fairOpen` (the last place was bought) and `fair` (the ranch won) |
| `lessons` | Bridgy's pages when a shop item (by its `id`) is bought |
| `quests` | The ranch's quests, like `bridgy.json`; goals: `gain`/`have` (ranch goods), `code` (`fn`, `feature`), `research` (a shop item's `id` bought), `earn` (֏ earned), `order` (orders delivered) |

## texts.json
All interface text. Words in `{curly}` braces are filled in by the game — keep them.
`{n|form|forms}` picks a plural form for the number `n` (Russian: `{n|день|дня|дней}`).
`ui.quote` is how a language quotes a button's name («…» or "…"): Bridgy's button glows when a
text names it in those quotes. `ui.amount` writes "5 Wheat" (`{n} {item}`; Russian `{item} ×{n}`).
