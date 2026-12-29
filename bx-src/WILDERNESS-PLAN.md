# BX — Wilderness Plan

A hex map of land and sea for BX: the party marches from town to town, meets monsters in the open, fights them on battlefields that match the ground, and finds its way to dungeons, ruins, lairs, forts, keeps and temples. Settlements and sites get builders in the editor. The map is divided into zones for certain party levels, and rumours, stories and quests tell the players which is which.

This plan extends [PLAN.md](PLAN.md) and follows the form of [TACTICAL-PLAN.md](TACTICAL-PLAN.md). Its phases are numbered W0 to W8. It replaces PLAN §6 decision 4 ("Outdoors: `open_sky` levels") for travel between places; `open_sky` levels remain for outdoor places walked on foot.

**Status (2026-12-29):** W0 to W8 are done.

## 1. What the engine gives us

From osrlib 4.0.0's guides and source, and from tests run on it for this plan.

### The map
- A **setting** holds one region of up to 99 × 99 six-mile hexes, its terrain, roads, trails and rivers, named hexes, zones, up to many towns, and its own monsters. An adventure is **placed** on it: which town it starts in, and which hex holds each dungeon.
- Hexes are flat-topped, addressed "CCRR" from 0101; even columns sit half a hex lower. The six directions are north, northeast, southeast, south, southwest and northwest.
- Several dungeons can share a hex, and a dungeon can sit on a town's hex.
- A site can be off the players' chart (`charted: false`) or appear only once a condition is met (`shown_when`).

### The march
| Terrain | Hours to leave a hex (party moving 120') | Lose the way | Encounter |
|---|---|---|---|
| Road, over any terrain | 1 h 20 m | never while following it | as the terrain |
| Clear, grassland | 2 | 1 in 6 | 1 in 6 |
| Settled, city | 2 | never | 1 in 6 |
| Forest, hills, barren | 3 | 2 in 6 | 2 in 6 |
| Desert | 3 | 3 in 6 | 2 in 6 |
| Mountains | 4 | 2 in 6 | 3 in 6 |
| Swamp, jungle | 4 | 3 in 6 | 3 in 6 |
| Water | can't be entered | | |

- A day's march is 8 hours, or 12 forced. The slowest member sets the pace, so a party at 60' covers half as much. Forced marching, or six days without a day's rest, brings −1 to attack and damage until the party rests a day.
- **Getting lost** is rolled once a marching day and veers the party 60° to the same side all day. Following a road, trail or river, having a guide, or walking toward a landmark in view prevents it. The player's view shows where the party *believes* it is.
- **Foraging** is automatic: 1 in 6 a day, feeding 1d6.

### Encounters
- **At most one random check a day**, at a random hour, using the terrain or zone the party stands in. Random encounters alone therefore make a quiet map: about one in six days on grassland, one in two in swamp. Most of what happens has to be placed by hand on hexes (`hex_entered` triggers, which can spawn monsters).
- They begin 120 to 720 feet away (30 to 120 if either side is surprised).
- Friendly or indifferent groups can be left (`part_ways`). An uncertain group can be evaded free. A hostile one may give chase; each failed evasion is a day's flight in a random direction.
- **Fights start abstract** (`battle`), with outdoor ranges and movement tripled. When a willing group comes within 120 feet of a living member, the fight moves to the grid (`tactical`): an open field of 37 × 25 squares unless BX supplies one.
- A supplied field can be up to 128 squares wide and high, with blocked squares, walls and exits. It can be set during the encounter or the abstract stage.

### What the engine doesn't do
- **No sea travel.** Water can't be entered, and there are no ships, wind or sea encounters.
- **No level scaling.** The standard wilderness tables ignore the party's level. In 1,500 rolls for each terrain, the median group had 15 to 20 Hit Dice in all. Only 10–20% had 6 or fewer, which is what a party of six first-level characters adds up to.
- **No terrain effects in battle.** A blocked square stops movement and sight. There is no cover, slow ground, height, or water that can be seen across but not walked on.
- **One adventure's sites at a time.** In a campaign, only the open adventure's dungeons have entrances, and the map can't change once the campaign starts.

## 2. Decisions proposed

1. **One world is one adventure document.** Every zone's dungeons are then open from the first day, so players can wander into danger and back. The cost is a bigger save, written after each command; W1 measured it. Falling back to a campaign of regional adventures stays possible.
   - **Settled (2026-12-28):** the bundled adventures' dungeons and the test map's, 15 in all, went into one 446 KB document. A command took 48 ms (median) under Node, against 13 ms for the small test map. The game's saved row grew from about 80 KB to 540 KB. Writing 6 MB, the size of the whole database, to IndexedDB took about 9 ms in the desktop browser. One document stands; phones weren't measured.
2. **BX still decides no rule on land.** Travel, getting lost, encounters and chases come from osrlib. BX draws them and supplies tables, places and battlefields.
3. **The sea is the one exception.** BX makes the SRD's rolls itself, in one file, and moves the party with referee commands. It is built last and marked in the interface as BX's own. If osrlib gains ships, that file goes.
4. **Danger is signposted, not locked.** Nothing stops a first-level party entering a sixth-level zone. A few story sites stay hidden until a quest reveals them.
5. **BX's own data stays in the sidecar**, keyed by hex, town, zone and site id. The osrlib document stays clean.
6. **Old modules play as they are.** A module without a setting keeps its town menu and list of dungeons.
7. **Players never see the referee's position.** When the party is lost, nothing on screen may give it away, art and battlefields included.

## 3. Level zones

### The budget
Compare the total Hit Dice of a group with the total levels of the party (six characters of level 3 = 18). The bands below were measured in W7, over some thousand fights on Quick; the plan started with 0.5, 1 and 1.5, which was too kind to brutes:

| Rating | Group's Hit Dice ÷ party's levels | Share of a zone's table |
|---|---|---|
| Easy | up to 0.4 | 35% |
| Fair | 0.4 to 0.75 | 45% |
| Hard | 0.75 to 1 | 15% |
| Deadly | over 1 | 5%, always one that can be avoided: slow, talkative, or seen far off |

Hit Dice miss special attacks. Poison, paralysis, petrification, level drain, breath and immunity to normal weapons each count one rating higher, and don't appear in zones 1 and 2 except as signposted set encounters.

### The showcase world
The bundled dungeons already run from level 1 to 6, so the first world gives them a shared map. Names marked * are new.

| Zone | Levels | Terrain | Settlements | Sites |
|---|---|---|---|---|
| 1. The Hearthlands* | 1–2 | settled, grassland | Brackenford (town), Ferrow's Crossing (village) | The Undercroft, Blackspur, a goblin lair* |
| 2. The Thornwood | 2–3 | forest, river | Siltwick (town) | The Thornwood, the Ferry, a ruined watchtower* |
| 3. The Barrow Downs* | 3–4 | hills, moor | Pippin End (village) | Barrow of Aldermere, the Orchard, a hill fort* |
| 4. The Rimefang | 4–5 | mountains, barren | Vesper Cross (town) | Rimefang Caves, One Last Bow, a giants' steading* |
| 5. The Varnholt Marches* | 5–6 | swamp, desert edge | Drymere (city) | Castle Varnholt, Rent for the Rain, a drowned temple* |
| 6. Mount Cinder | 6–7 | volcanic mountains | Lastlight (village) | The Ember Deep, the Thirteenth Midnight |
| Coast and Gulf* | 2–3 near shore, 5+ in open sea | water, islands | Two ports* | Sea cave*, wreck*, pirate hold* |

- About 24 × 18 hexes. Each zone is 4 to 8 hexes across: one or two days by road, two to four off it.
- Two easy routes leave each zone, so no single road is compulsory. Roads through hard zones follow their safer edge.

### How players learn what's dangerous
Each zone uses all of these, in this order:

1. **Rumours far off.** Taverns one zone away name the place and hint at its danger: "Six went up the Rimefang last spring. All veterans. One came down." Some rumours are false or out of date, but never about how deadly a place is.
2. **People who ask.** A guard captain or guide states it plainly in the nearest settlement: "Come back when you've a few more scars."
3. **Signs at the border.** The first hex of a zone has a one-time scene: a burnt caravan, a giant's footprint, a row of helmets on stakes.
4. **The map.** Once the party has heard of a zone, its name appears with a word: quiet, uneasy, perilous, deadly. The word compares the zone with the party's level now, so it softens as they grow. It never shows for a zone they haven't heard of.
5. **Quests in steps.** Each settlement's main quest ends with a reason to go to the next zone, and sets the flag that reveals its site.

| Party's level | What opens |
|---|---|
| 1 | Zone 1 quests. Vague tales of Mount Cinder, and a warning about the Thornwood after dark |
| 2 | Zone 2 quests, and the first ship's passage along the coast |
| 3 | The Downs' barrow is revealed. First named rumours of the Rimefang |
| 4 | Rimefang guides will take the party. Bounties on giants |
| 5 | Varnholt's story turns: the earlier villains answered to someone there. Open sea and islands |
| 6 | The road to Mount Cinder, and the world's last quest |

Zones also change with the story: clearing a lair sets a flag that swaps rows in the zone's table, so roads grow safer and new threats move in. Tests confirmed that conditions on table rows work this way. A row or rumour can also wait for a level, but `min_level` is met as soon as *any* living member reaches it, a hireling included, so flags are better for story steps.

## 4. Phases

Sizes compare the phases with each other: S, M, L. Each phase ends in something playable.

### W0: Upgrade to bxapi 0.27.0 and osrlib 4.0.0 ✅
- Engine, types and bundled modules updated. A browser's saved games are converted on the first visit, and the old file is kept beside the new one.
- ✅ **Done (2026-12-28):** all 393 recorded exchanges match, and the full suite passes. A game begun in the browser on 0.24 carried on after the upgrade. Tests march a party across hexes to a dungeon, and take an outdoor fight from long range to the grid.

### W1: The map and the march (L)
- **Format:** the module holds a setting and a placement. The sidecar gains `world`: art by hex, and data by town, zone and site. `guard.ts` limits map size and checks that every reference exists. `runtime.ts` learns the modes `traveling` and `returning`, and a `hex` event trigger.
- **Drawing** (`src/hex/`): terrain, blended shores, roads and rivers, fog, and the party's marker, with pan, zoom, touch and keyboard. Drawn only from the player's view.
- **Icons:** terrain textures, and symbols for village, town, city, port, dungeon, ruin, lair, fort, keep, temple, tower, cave, barrow, mine, shrine, camp, bridge, ford, wreck, standing stones and unknown.
- **Play:** click a neighbouring hex, or press one of six keys, to march. Each hex shows its time before the party commits. Rest, forced march, food, and hours left today. A multi-hex route stops at anything new. When bearings are found again, the whole chart is redrawn.
- `play.ts` leaves town through `set_out`, since `enter_dungeon` from town is refused on a map.
- **Checkpoint:** a small test map with two towns and one dungeon can be walked in the browser, lost and found again. Save time is measured with all bundled dungeons in one document, to settle decision 1.
- ✅ **Done (2026-12-28):** `src/hex/` (arithmetic, drawing, the map on the page), `src/game/travel.ts` (the panel, marching, planned routes) and `src/art/map-marks.ts` (22 marks). The test world, the Vale of Fernhallow, opens at `/bx/?test=hexvale`; its source is `src/game/adventures/hexvale-source.ts`. It was walked in the browser from town to town, and into the fen, lost and found again. A test walks it to the ruin and back out.
- **Changed from the plan:** art is keyed by town, site and place *name*, never by hex, because a hex number would give a lost party away. Zone data waits for W5. A `hex` event fires on the true hex, since the party sees what is really there, so such a scene can tell a lost party where it is.
- **Left for later:** both towns of the test map tell the same rumours. Since W5 a town can have its own, but the test map was left as it is.

### W2: Encounters in the open (M)
- **Meeting screen:** who is seen, how far off and in what mood, with Talk, Wait, Evade, Leave and Fight. Only choices the engine allows are offered.
- **Approach screen** for the abstract stage. BX removed its old battle board, so a fight beyond 120 feet has no screen today. It is a side-on strip showing distance and closing groups, with Shoot, Cast, Advance, Hold and Withdraw, and a Quick button. It hands over to the grid by itself.
- **Chases:** days of flight told as a short sequence on the map, ending at the believed position.
- **Checkpoint:** each outcome is played in the browser: parted, evaded, chased and caught, won at range, won on the grid.
- ✅ **Done (2026-12-28):** `src/game/meeting.ts` (the meeting and chase panel), `src/game/long-range.ts` (plans, orders and Quick, with no DOM), `src/game/field-view.ts` with `src/hex/field.ts` (the country from the side), and the chase in `src/game/travel.ts`. Creatures now wander the test map, and **Look for trouble** on Fernhallow's hex brings on each kind of meeting. Every outcome above was played in the browser, and `test/meetings.test.ts` plays them through the engine.
- **Changed from the plan:** the party follows one plan a round (Shoot, Advance, Hold, Withdraw, Run), and any member can be given other orders, which is where spells are cast. A first round of Shoot takes bows and slings out of packs. During a chase the map shows instead of the strip. What lies on a hex after a fight can be picked up there.
- **Left for later:** the days of a chase are remembered only while the page is open: after a reload it says how it stands now, not how it went.

### W3: Wilderness battlefields (M)
- **By terrain:** a generator makes fields from a seed for grassland, forest, hills, mountain pass, swamp, desert, road, river ford, coast, camp, farmland and ruins. By day or night, in the weather the scene gives.
- **By hand:** a field drawn for a hex, a site's approach or a named encounter, in today's set-piece format and editor, now also keyed by hex.
- The two sides start 12 to 24 squares apart. Exits line the edges, a clear path always exists, and all nine party members and the largest group fit.
- Water and cliffs block sight as well as movement, because the engine has nothing finer. Fields use them at the edges.
- **While lost,** the field uses the terrain on the party's chart, or a neutral one, so it can't reveal the true hex.
- **Art:** isometric ground, trees, boulders, reeds, dunes, tents, carts, fences, bridges.
- **Checkpoint:** hundreds of generated fields for every terrain pass the validator, and Quick finishes a fight on each kind.
- ✅ **Done (2026-12-28):** `src/module/battleground.ts` (the generator: 17 kinds of place), `src/iso/outdoors.ts` (the ground by day and night, and what stands on it), `src/game/setpieces.ts` (which field a meeting gets) and `src/editor/battlefields.ts` (**Battlefields in the open**, under the world map since W4). Fields drawn by hand are kept in the sidecar's `world.battlefields`, and a new event step, **Battlefield**, calls for one by name. In the test world, **Try a battlefield** on Fernhallow's hex starts a fight on any kind; Mill Bridge and the Drovers' Camp have fields of their own. `test/battlefields.test.ts` checks 150 seeds of each kind and has Quick finish a fight on each.
- **Changed from the plan:** the two sides stand as far apart as the engine has them, from 1 to 24 squares, so a party caught at close quarters starts close. A field drawn by hand keeps the distance it was drawn with. A field keyed by hex isn't used while the party is lost, so a place that matters should be keyed by its name. Jungle, barren land, streets, a bridge and standing stones were added.
- **Left for later:** weather, which the scenes don't have yet. If the party is surprised and the engine fights a round first, it refuses a new field, and that battle is on bare ground.

### W4: The world editor (L)
- **Map page:** paint terrain, lay roads and rivers, place settlements and sites, paint zones, name hexes, set landmarks and how far they're seen. Undo, resize, and a coastline and terrain generator to start from.
- **Hex panel:** description, referee's notes, art, a scene on entering (once or each time), monsters, a battlefield.
- **Zone panel:** level range, chance, encounter table with each row's rating against the budget, and a "try 500 days" button.
- **Checks:** unreachable sites, settlements without a road, zones without a rumour, tables over budget.
- **Test play** from any hex.
- **Checkpoint:** the W1 test map is rebuilt from nothing in the editor and played.
- ✅ **Done (2026-12-28):** the editor's **World map** page, in `src/editor/`: `world-model.ts` (every change to a map, with no page), `world-generator.ts` (coasts, land and rivers from a seed), `world-balance.ts` (ratings, budget, 500 days), `world-map.ts` and `world.ts` (the map, tools and panels). The travel map and the editor's share `src/hex/board.ts`, which pans, zooms and finds the hex under the pointer. In the browser, a map of the Vale's land, towns, dungeons, road, trail and river was drawn from nothing with one zone and two of its places, and played: from a hex picked in the editor, over a march astray, to a scene, its goblins and the battlefield drawn for them. `test/world-editor.test.ts` rebuilds the whole W1 map with the same functions and compares it with the original, and checks the generator, resizing and the ratings.
- **How the budget is judged:** by the lowest level a zone is meant for, against six characters. A Hit Die counts as an eight-sided die, so a kobold is half of one. A deadly row is over budget on a d6, since it comes up one time in six; use a d20 for a rare one.
- **Changed from the plan:** art on a hex is its map mark and the picture in its scene. A zone's name and levels are kept in its table, so a zone on osrlib's own tables has neither. A rumour can now name the zone it warns of (`zone` in the sidecar), which is how the check finds zones nobody talks about. The map grows on the west two columns at a time, because even columns sit lower.
- **Left for later:** a test game from a hex starts without food, since the party hasn't shopped, and a scene on that hex plays only when the party marches in.

### W5: The settlement builder (M)
Pick a size, then change anything.

| | Village | Town | City |
|---|---|---|---|
| Services | inn, general store, shrine | adds temple, smith, tavern, hiring hall | everything, with magic shop and docks |
| Goods | basic gear, some missing | most gear | all gear, some magic |
| Healing | minor | up to cure disease | up to raise dead |
| Hirelings | porters, a fighter or two | all trades, low level | all trades, higher level |
| Rumours at once | 2 | 4 | 6 |
| Quest givers | 1 | 2–3 | 4 or more, by district |
| Places to visit | 3–4 | 5–8 | districts, each with its own places |

- Shops, hiring and rumours are now kept for each town. Rumours gain a condition, a zone, a danger word and true or false.
- Settlement art is composed from the existing town scenes by size, terrain, and features such as walls, harbour, mill, castle or temple.
- A generator fills in names, keepers, places and rumours drawn from nearby zones and sites.
- **Optional:** a walkable `open_sky` town on the same hex, for a chase or a siege.
- **Checkpoint:** a village, a town and a city are each made in minutes, and their stock, hiring and rumours differ in play.
- ✅ **Done (2026-12-28):** `src/module/settlement.ts` (what each town keeps for itself, in the sidecar's `settlements`, and its checks), `src/editor/settlement-generator.ts` (the builder: names, keepers, stock, healing, hiring, visits, errands, rumours and a city's four districts, all from a size and a seed), `src/art/settlement.ts` (the picture, from a size, a land and ten features) and the editor's rewritten **Town** page. In play each town has its own shops, smith, temple, hiring, rumours, people and districts, and the view from its windows is its own picture. Tests build all three sizes, put them through the engine's checks, run an errand to a hex and one to a dungeon, and buy a magic item until it's gone.
- **Changed from the plan:** towns are a *service list with changes*, so a town without an entry plays as it did. Magic goods are paid for by BX and handed over by the referee, because osrlib's shop sells only equipment. An errand (go and see a place, come back, be paid) is a BX event, not an osrlib quest. A tall tale never carries a danger word, so a false rumour can be wrong about what's there but not about the danger. The rumours going round change every week.
- **Left out:** the optional walkable town. A harbour is a picture and a visit on the quay until W8a sells passage.

### W6: The site builder (L)
Pick a kind. It sets the icon, entrance scene, wallset, layout, monsters, treasure and the battlefield outside. All of it can be edited.

| Kind | Layout | Typical holders |
|---|---|---|
| Dungeon | rooms and corridors, 1–3 levels | mixed |
| Ruin | broken rooms, open sky above, cellar below | undead, squatters, beasts |
| Lair | 3–8 caves | one kind of monster and its young |
| Fort | palisade, yard, huts, watchtowers | bandits, orcs, soldiers |
| Keep | curtain wall, gatehouse, great hall, dungeon | a lord and garrison |
| Temple | nave, side chapels, crypt | cult, clergy, guardians |
| Tower | 3–6 small floors | magic-user, gargoyles |
| Cave or mine | natural passages, or shafts and galleries | vermin, kobolds, dwarves |
| Barrow or shrine | few rooms, one secret | undead, a guardian |

- Built on the editor's existing level generator, with new layouts for fort, keep, temple and tower.
- Monsters and treasure follow the zone's level range and budget.
- **Entrances:** a front gate and, where it suits, a hidden second way in, found by a clue or a quest. If the engine can't choose between two entrances to one dungeon, a second small dungeon on the hex leads in.
- **Checkpoint:** one site of each kind is generated for each zone it suits. Every one passes the module checks, can be finished, and wins or loses on Quick within its rating.
- ✅ **Done (2026-12-28):** **Build this site** on a dungeon's own page, and **+ A new site here** on a hex of the world map. In `src/editor/`: `site-layouts.ts` (the floors of each kind), `site-kinds.ts` (names, rooms, 20 sets of holders, walls and grounds), `site-generator.ts` (the builder: rooms, monsters, traps, treasure, events, the mark, the battlefield outside and the second way in) and `site.ts` (the panel). `src/module/site.ts` is what the sidecar remembers of a built site, and `src/art/site-scenes.ts` the ten new scenes at the door. Tests lay out every kind over many seeds and walk each to its last room, put them through the engine's checks, and take a party in by the drain and by the gate. In each of the test map's three zones, one site of each kind that suits it is built and all its rooms are fought on Quick by six characters of the zone's lowest level.
- **Changed from the plan:** kobolds, dwarves and the like are chosen as *holders*, from those that suit the kind, the level and the land. Fights and treasure are set by the zone's lowest level. An engine dungeon has one entrance, so the second way in is a small dungeon of its own on the same hex. It's hidden until the party hears of it in the nearest town or comes out by it, and from inside it has to be searched for. Statues and golems count as half as many Hit Dice again, since sleep does nothing to them; the first try had them beat level 3 parties every time. A site counts as done when the party stands in its last room.
- **Left out:** the clue to the second way in is a rumour, not a quest. The premade characters stop at level 6, so sites for level 7 and up are checked for their numbers but not fought.

### W7: The showcase world (L)
- The zones, settlements and sites of §3, with the bundled dungeons in place, about 40 scenes on hexes, 60 rumours, and a main quest through all six zones with side quests in each.
- **Balance tests:** Quick plays each zone's table and sites with parties at the zone's levels, one level under and one over, over many seeds. Targets at the right level: a fair fight won at least 95% of the time, a hard one 80%; deadly ones escapable at least 75%.
- **Reveal tests:** nobody can enter a zone by road without passing at least one warning, and every hidden site has a reachable way to reveal it.
- The separate modules stay available.
- **Checkpoint:** a party goes from level 1 to 7 across the map without leaving the module.
- ✅ **Done (2026-12-29):** *The Road to Mount Cinder*, first on the title screen: 24 × 18 hexes, seven lands, nine towns and 18 dungeon entrances, with the seven bundled adventures in place and six new sites from the site builder. It's written in `src/game/adventures/cinder/`: `map.ts` (land, roads, zones, tables), `places.ts` (scenes on hexes), `tales.ts` (rumours, quests, guards) and `merge.ts`, which copies a module into the world and keeps its ids and flags apart. `source.ts` puts it together, and `test/cinder.test.ts` builds `cinder.bxmod.json` from it. Players see a land's name on the map once they've heard of it, with a word for how dangerous it is to them now; the world editor has a checkbox for it on each zone.
- **Checkpoint met** in `test/cinder-story.test.ts`: one company takes every quest in every land and seals the mountain on day 47, going from level 1 to about 8. The test marches every road and plays every conversation and quest through the engine. It hands over each dungeon's treasure, experience and beaten leaders instead of fighting through it, and it turns wandering monsters off.
- **Balance**, six characters of the land's lowest level on Quick, 12 fights a row (`test/cinder-balance.ts`; the suite repeats it with two):

  | Land | Level | Fair won | Hard won | Deadly escaped | One level under: Fair, Hard | One level over: Fair, Hard |
  |---|---|---|---|---|---|---|
  | The Hearthlands | 1 | 100% | 92% | 100% | (none) | 100%, 100% |
  | The Thornwood | 2 | 98% | 86% | 100% | 76%, 33% | 100%, 100% |
  | The Gull Coast | 2 | 95% | 89% | 100% | 96%, 44% | 100%, 100% |
  | The Barrow Downs | 3 | 100% | 97% | 100% | 81%, 33% | 100%, 100% |
  | The Rimefang | 4 | 98% | 94% | 100% | 91%, 61% | 100%, 94% |
  | The Varnholt Marches | 5 | 100% | 92% | 100% | 87%, 56% | 100%, 100% |
  | Mount Cinder | 6 | 96% | 89% | 100% | 67%, 22% | (not measured) |

  Levels under and over are from 6 fights a row, so read them as a slope and not to the last percent. Every guarded room of the six new sites is won too.

- **Changed from the plan:** seven lands, not six, since the Gull Coast has its own. The rating bands moved (§3), for the world editor too, which now also warns when a row's dice can turn a fair meeting into a massacre. By the same bands, the leader's room in a built site is Hard, not Fair. A wardstone goes home from a waystone in any town, so nobody has to walk back to Brackenford six times. Guards say plainly how bad each land is, and rumours give their danger word for the party's own level.
- **Left out:** the islands, the wreck, the pirates' hold and everything reached by ship waited for W8, which added them. The premade characters stop at level 6, so Mount Cinder one level over wasn't measured. Doing every side quest leaves the party about a level ahead of the last lands.

### W8: The sea (L, in three steps)
- **W8a, passage (S):** pay for a ship between ports. Time passes, a story or encounter may happen, and the party arrives. This needs only `advance_time` and `place_party`, both tested across water. It could be moved up to follow W5.
- **W8b, sailing (M):** own or charter a ship and steer it by hex. BX rolls the SRD's wind (2d6 a day: calm, normal, gale), getting lost, encounters (2 in 6) and wrecks. Speeds, crews and prices come from the SRD: 90 miles a day for a small sailing ship, 72 for a large one, 18 for a canoe. Land is seen at 24 miles.
- **W8c, sea fights (M):** boarding actions on ship-deck battlefields, with pirates, merfolk, sea serpents and dragon turtles. The engine still holds the party on land at the last port, so evading is worked out by BX and the engine's own evade is not offered. Ship-to-ship damage waits for engine support.
- Voyage state is saved in the game's own flags, so it survives save and load.
- **Checkpoint:** a party sails to an island, fights off boarders, clears the sea cave and sails home, with a save and reload mid-voyage.

- ✅ **Done (2026-12-29):** the numbers and rolls are in one file, `src/module/sea.ts`, and the interface says on every sea screen that sailing is BX's own. `seaworld.ts` knows the water, ports and coasts; `voyage.ts` is the voyage itself, kept in the game flag `bx.sea`; `ship-deck.ts` lays out the decks; `src/game/sailing.ts` is the screens.
  - **W8a:** a coastal settlement can have a harbour (**Town → Harbour** in the editor; the settlement builder adds one by itself). It sells passage to every port a ship can reach, at 5 gp a day each. A port can open on a condition, and say why it's shut until then.
  - **W8b:** harbours sell and charter ships, with crews and an optional navigator. A sailed ship has its own marker, the day's wind, and the same six keys as a march. Out of sight of land she can go astray, and she finds her place again when land is sighted. A gale runs her before it, and can wreck her.
  - **W8c:** a meeting at sea has its own picture. **Outrun them** replaces the engine's evade, with the odds shown. A fight is on the ship's deck, beside the other ship if they came in one. Nobody can be moved into the water.
- **In the showcase world:** eight more rows of sea to the south, three new zones (the Gulf and the Gull Isles, levels 3 to 4; the Long Deep, levels 5 to 6), the Pirates' Hold (a 19th dungeon) with its quest at Gullhaven, four places on the islands and two scenes on the water. Nothing sails until the wreckers in the Singing Cave are beaten.
- **Checkpoint met** in `test/cinder-sea.test.ts`: from Gullhaven to the pirates' island and back, with boarders fought off on deck and a save and restore in open water. As in W7's story test, the dungeon is entered but its clearing is granted; `test/cinder-sea-balance.test.ts` fights its rooms. The sea's own dice are scripted there. The browser was tried with real ones, for part of a voyage and a whole deck fight.
- **Balance**, six characters of the zone's lowest level on Quick, 8 fights a row, on deck for the two seas:

  | Zone | Level | Fair won | Hard won |
  |---|---|---|---|
  | The Gull Isles | 3 | 100% | 100% |
  | The Gulf | 3 | 97% | 96% |
  | The Long Deep | 5 | 100% | 100% |

  Deadly meetings at sea are judged by the odds of outrunning them, at least 75%. The bands of §3 are too kind to giant octopuses, giant squid and sea dragons: rated Fair or Hard, they beat the party in anything from three to eight fights of eight, so those rows were replaced. The world editor would still rate them so.
- **BX's own readings**, where the SRD gives no number: fares, charters, resale at half price, lying at anchor for the night, and small boats keeping to the coast.
- **Left out:** damage from ship to ship, which waits for the engine, and the SRD's −2 to hit and to AC in the round of boarding. Levels under and over weren't measured at sea.

## 5. Order

W1 → W2 → W3 make travel playable. W4 comes next, because W5, W6 and W7 all need it. W5 and W6 can be built side by side. W7 needs both. W8a can go in any time after W5; W8b and W8c come last.

The shortest path to something worth showing players is **W1 + W2 + a few W3 fields**, on a hand-written map of zone 1.

## 6. Risks

| Risk | Answer |
|---|---|
| One large document makes every command slow to save | Measure in W1. Fall back to regional adventures in a campaign |
| Travel is dull: one random check a day | Scenes on about a third of off-road hexes, landmarks, and marching along a route in one click |
| Low-level parties die to standard tables | Every zone has its own table. The editor warns about any land outside a zone |
| Being lost confuses players | Landmarks and charted terrain. In osrlib's own playtest table, trips delayed five days or more fell from 93 in 200 on a blank map to 7 with three landmarks |
| BX's sea rules drift from osrlib's | One file, SRD numbers only, last to be built. Ask upstream for vessels first |
| osrlib keeps changing fast | 0.28.0 came out on 2026-12-28 with the same storage layout. Take it before W1 starts |

## 7. To ask upstream

Not sent. Each needs the user's go-ahead.
- Vessels and water travel on the hex map.
- Squares that block movement but not sight, slow ground, and cover.
- Entrances for more than one adventure of a campaign at a time.
