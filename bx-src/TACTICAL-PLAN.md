# BX — Tactical Combat Plan

Gold Box-style battles for BX: a third-person isometric battlefield, characters and monsters as figures on 5-foot squares, a command bar and an aiming cursor, areas of effect drawn on the grid, flasks and weapons thrown, and items dropped and picked up during a fight.

This plan extends [PLAN.md](PLAN.md). Its phases are numbered T0 to T7 and slot in as Phase 13.

## 1. What the engine gives us

bxapi 0.14.0 added tactical battles, and 0.15.0 (2026-12-10, osrlib 2.25.0) fixed their three known defects. BX vendors bxapi 0.13.0 and osrlib 2.22.0, so T0 is an upgrade. (Since 2026-12-13 BX runs 0.22.0 and 2.33.0: see PLAN.md §2.1.) Sources: the bxapi release notes, `docs/play-a-game.md` ("Fight a battle on a grid"), and osrlib's guide `docs/guides/tactical-combat.md`.

### The battle

- **Turning it on:** `ruleset.combat_mode: "tactical"`. Every battle in a dungeon is then fought in the session mode `tactical` instead of `battle`. A battle outside a dungeon is always abstract.
- **The battlefield:** a grid of 5-foot squares. A 10-foot cell is 2×2 squares, numbered on the level (cell `(x, y)` holds squares `(2x, 2y)` to `(2x+1, 2y+1)`), so the grid lines up with BX's maps without an offset.
- **What's on the field:**
  - blocked squares;
  - walls on edges, with keys like `"3,0:west"`;
  - exits;
  - doors, which open and close in battle;
  - effects: `web` and `burning_oil_pool`, each on a 10-foot cell;
  - bodies.
- **How the field is built:** from the map, flooding out from the party:
  - a keyed room is taken whole;
  - a corridor runs the encounter distance plus 30 feet;
  - the field is at most 64 cells (128 squares) each way.
- **Set pieces:** a referee's `set_battlefield` replaces the field with one of BX's own.
- **Combatants:** each stands on one square, whatever its size, and faces one of 8 directions.
  - A straight step costs 2 movement points and a diagonal 3. A 40-foot rate is 16 points.
  - A move ends beside an able enemy.
  - Leaving melee needs a declared fighting withdrawal (half speed) or retreat (full speed, no action, +2 to be hit).
  - There are no attacks of opportunity and no guard action.

### The round

- **Opening:** `declare_tactical_round` opens a round. Before initiative, a member can declare a spell, a scroll, a slow weapon, a withdrawal or retreat, and a gaze defence (avert eyes or mirror).
- **Each member's turn:** `move_combatant` with a path (a member may move several times within the budget), then `take_tactical_action`, or `end_tactical_turn`.
- **Monsters:** they take their turns inside the party's commands. The response's events tell what they did.
- **Side initiative**, decided by `tactical_side_turns`:
  - `"phases"` follows the SRD order (move, missiles, spells, melee) across the whole party;
  - `"combatants"` gives each member a whole turn, Gold Box style.
- **Individual initiative:** each combatant takes a whole turn, with a once-per-round `delay`.

### The actions

`take_tactical_action` takes one of these:

- `attack`: melee on the 8 squares around the member, or a missile within range and line of sight.
- `cast`: a declared spell, with `aim` and `toward` for areas.
- `use_item`:
  - a potion, drunk or given to the member beside;
  - a wand, staff or rod, aimed;
  - a flask of oil or holy water thrown at a creature or a body.
- `open_door` and `close_door`.
- `hide`.
- `turn_undead`.
- `give_item`, to the member beside.
- `wake`, for a member put to sleep.
- `hold`.
- `back_stab: true` on a melee attack: when surprising, from hiding, or from the target's rear arc while someone else is fighting it.

### Areas

- **Shapes:**
  - a sphere or block centred on `aim`;
  - a line from `aim` toward `toward`, which stops at the first wall (*lightning bolt* doesn't bounce);
  - a cone from the user toward `aim`;
  - an area centred on the caster.
- **Walls** shield what's behind them.
- **Friendly fire:** `aoe_friendly_fire` (on by default) catches members too.
- **Choosing creatures:** *sleep* takes the aimed group weakest first; *confusion* and *haste* take the creatures nearest the centre.
- **Monster abilities:** breath weapons choose a cone, line or cloud to catch the most members. A gaze hits each member on a square beside the gazer.

### Previews

These are what make a good UI possible. Every choice the player is offered comes from them, so the UI never offers anything the engine would refuse.

- `GET tactical-round/preview`: what each member may declare.
- `GET tactical-turns/{id}/preview`, for one member:
  - every square they can end a move on, with its cost, the `via` square for building the path, `ends_move`, and `hazards`;
  - squares they can pass through;
  - exits;
  - attacks, and attacks on bodies;
  - doors;
  - magic options, with their aim rules;
  - whether they can hide;
  - why they can't move.
- `POST tactical-area/preview`: the squares an aim covers and the creatures it takes, for drawing the area under the cursor.
- `POST commands/preview`: the rejections any command would get, such as a path drawn by hand. It costs as much as the command itself, so it's called once, not on every mouse move.

### The view, saves and speed

- **The view:** `encounter.tactical` gives:
  - `seen`, `blocked`, `walls`, `exits`, `doors`, `effects` and `bodies`;
  - `combatants`, each with square, facing, side, `able` and `turn_over`;
  - the round's state: `round_open`, `round`, `phase`, `acting`, `movement_left`, `declarations`, `casting`, `disrupted`, `order`, `side_acting`, `waiting`, `left` and `delayed`.

  It shows only what the party knows. Unseen ground and unseen monsters are left out of the view, the previews and the players' copies of events.
- **Events:** `battlefield_set`, `combatant_placed`, `tactical_round`, `tactical_turn`, `combatant_moved` (with its path), `combatant_blocked`, `combatant_faced`, plus the abstract battle's attack, damage, spell, morale and death events.
- **Saves:** a save can fall mid-round, and the view alone is enough to redraw the round.
- **Speed:** since osrlib 2.25 a monster's move searches only as far as its target. 20 goblins on a 128×128 field take 0.09 s per command natively. In Pyodide, expect a few times that.

### What the engine doesn't do (as of osrlib 2.25.0)

| Wanted | Engine today |
|---|---|
| Items lying on the battlefield | No floor items in a battle. There's no drop or pick-up action, and `DropItems` is refused in `tactical` mode. |
| A thrown weapon landing on a square | A thrown dagger, hand axe, spear or javelin "fires nothing": it stays in the thrower's pack. |
| Recovering fired arrows and bolts | Fired ammunition is gone. |
| A flask thrown at a square | A flask names a creature or a body. Burning-oil pools come from oil poured while exploring, which then lies on the cell. |
| Big monsters on several squares | One square each. |
| Battles outdoors | Always abstract. |

Section 2, decision 1 covers how BX handles the first four rows.

## 2. Decisions

1. **BX doesn't fake rules** (PLAN §2.4 still holds), and items on the floor are a rule: who holds an item matters for encumbrance, saves, treasure XP and replay.
   - **Recommended:** ask osrlib upstream for battlefield items:
     - drop and pick-up actions;
     - items in the view;
     - thrown weapons that land on squares;
     - recoverable ammunition;
     - a flask thrown at a square.

     Requested in [mmacy/osrlib-python#770](https://github.com/mmacy/osrlib-python/issues/770) (2026-12-10). BX builds the UI for it against a small adapter, and ships the feature when the engine has it.
   - **Fallback, only if upstream declines:** emulate it in BX with referee `remove_item` and `grant_item` plus a BX-side ledger of floor items, with each drop or pick-up spending the member's action as a `hold`. It works, but the ledger lives outside the engine. Saves need it stored beside them, and replay and the referee view won't know about it. T6 describes both paths.
2. **Which battles are tactical:**
   - Each module sets a default in its ruleset (`combat_mode`, `tactical_side_turns`, `back_stab_engaged_foe`) in the editor's Rules options.
   - The player can override it when starting a game ("Battles: on the grid / quick"). The ruleset is fixed for the session.
   - Outdoor battles keep today's board.
   - **Superseded (2026-12-11):** BX now fights every battle on the grid. The player's override and the module's choice are gone, the board is removed, and old games are moved onto the grid when opened (PLAN.md §2.4).
3. **Default turn style:** `tactical_side_turns: "combatants"`, which is the Gold Box feel: finish one character, then pick the next. `"phases"` stays available as the SRD-strict option.
4. **Projection:** isometric 2:1 SVG, using the same pure-SVG approach that won Spike 2.
   - It reuses the wallsets' palettes, stone patterns and wall looks as isometric faces.
   - The camera can rotate in 90° steps.
   - Near walls are cut away to half height, so nothing is hidden behind them.
5. **Figures:** front and back views, each mirrored, give four looks. An 8-way facing wedge at the figure's feet shows the exact facing, which matters for back-stabs and the rear arc.
6. **No AI for the party in the engine:** a Gold Box "Quick" button is a BX policy that picks commands from the previews, like the guide's example program. It plays the rules, it doesn't fake them.

## 3. The screen (Gold Box layout, BX look)

```
┌──────────────────────────────────────────────┬─────────────────┐
│                                              │ ▣ Brenna        │
│            isometric battlefield             │ Fighter 3  AC 4 │
│   (pan: drag / WASD, rotate: Q E, zoom)      │ HP ████░ 14/18  │
│                                              │ Sword · Shield  │
│     ▲ facing wedge   ◌ reach   ▒ area        │ Move 10/16      │
│                                              │ Phase: melee    │
│                                              ├─────────────────┤
│                                              │ party roster,   │
│                                              │ turn order      │
├──────────────────────────────────────────────┴─────────────────┤
│ Brenna hits the goblin for 6. The goblin is slain.              │  ← message line
├────────────────────────────────────────────────────────────────┤
│ Move  Attack  Cast  Use  Turn  Hide  Door  Give  Wake           │
│ Delay  Quick  Done  End round                     Speed ▸▸     │  ← command bar
└────────────────────────────────────────────────────────────────┘
```

- **Between rounds, declarations:** a panel lists each member who can declare. It offers what the round preview allows: a spell, a scroll, a slow weapon, a withdrawal or retreat, a gaze defence. "Fight!" sends `declare_tactical_round`.
- **Choosing who acts:** the members in `acting` glow. Click one, or use Tab or the number keys. Under `"combatants"`, the first command for a member starts their turn.
- **Move:**
  - Reachable squares are tinted by cost from the turn preview.
  - Hovering a square draws the path, built by following `via` back to the member, with its cost.
  - Squares that end the move (beside an enemy) are marked.
  - Hazards (webs, burning oil) are flagged.
  - Exits show as arrows on edges, with a "Leave the battle" confirmation.
  - A path drawn by hand, square by square, is checked once with `commands/preview` before it's sent.
- **Attack (aim):** a cursor cycles the attack options, Gold Box style: Next, Prev, Target.
  - Range bands shade the ground.
  - The target's rear arc is outlined when the preview offers a back-stab.
  - Bodies are targetable where `body_attacks` lists them.
- **Cast, and Use for devices and flasks:** choose the spell or item from the magic options. Then:
  - **Single targets:** pick them.
  - **Areas:** move the area cursor. Each new aim square calls `tactical-area/preview` (debounced and cached per square), then the covered squares are shaded and the affected creatures ringed. Members inside are ringed in red, with a friendly-fire warning before the cast.
  - **Lines:** the cursor sets `aim`, then `toward`.
  - **Cones:** they start at the caster and point at the cursor.
- **Turn, Hide, Door, Give, Wake:** offered only when the turn preview lists them. Door shows the door sides; Give and Wake show the members beside.
- **Delay:** under individual initiative only.
- **Done:** `end_tactical_turn` for the selected member. **End round:** `end_tactical_turn` with no member.
- **Quick:** the BX policy plays the member's turn from the previews: close in, prefer a back-stab, attack the weakest. Shift+Quick plays the whole party's part of the round.
- **Monsters' turns:** their events play back as animation, at the chosen speed:
  - walking along their paths (only the squares the party saw);
  - attacks and missiles;
  - breath shapes and gazes;
  - morale breaks, and running for exits.

  Clicking skips to the end.
- **Fog:** squares outside `seen` are black. The view gives no "visible now", so seen ground stays lit and only monsters come and go.
- **Keyboard:**
  - the arrows and the numpad move the cursor (Home, PgUp, End and PgDn for the diagonals); in a mode that cycles targets or exits, the arrows choose;
  - Enter confirms and Esc cancels;
  - M (move), A (attack), C (magic and items), L (leave) and H (hide);
  - K plays Quick for the member, R a Quick round;
  - Tab or 1–6 picks a member, and [ ] turn the view;
  - Space ends the turn.

  (QWEADZXC was dropped: its letters clash with the mode keys.)

  Every action is reachable without the mouse, and the message log doubles as screen-reader text.
- **Touch:** tap a square to show its path or target, tap again to confirm. Press and hold a combatant for its details.
- **Start and end:** the first-person view zooms and tilts into the battlefield, and back out when the fight ends. The existing after-battle summary of XP, levels and what the fallen left is reused.

## 4. Art

All art is drawn by code, registered in the art manifest, and shown in new art-kit tabs (iso walls, iso features, combat figures, grid FX), with the art test kept in step.

- **Iso tiles for each of the 12 wallsets:**
  - floor tiles at two levels of wear;
  - wall faces for north/west (full height) and south/east (cut away to half height);
  - wall tops;
  - blocked squares as solid blocks;
  - corners and column caps.
- **The 96 wall looks** reproject onto iso faces: banners, niches, cracks, moss and the rest.
- **Doors** in each look, shown closed, open, locked (padlock badge), secret-found and portcullis.
- **Fixtures:** levers in their switch state, wall torches (with lit floor glow), chains, buttons.
- **Dungeon features:**
  - stairs up and down;
  - trapdoors and chutes, pits;
  - water and pools;
  - altars and statues;
  - chests and caches;
  - rubble;
  - exits as glowing edge arrows;
  - webs (strands over 4 squares);
  - burning-oil pools (animated flames);
  - bodies (the monster figure lying down, desaturated).
- **Floor items** for T6: the 84 item icons drawn as small tilted objects with a drop shadow. A pile icon shows 3 or more items on one square.
- **PC figures:** full-body figures for the 7 classes, built from each character's PcLook (skin, hair, palette, extras). They show their equipped weapon, shield and armour silhouette, in front and back views.
- **Monster figures:** the existing figures for all 106 families gain a back view and a ground shadow. Size class sets the scale: one square, but big things overhang.
- **Overlays:**
  - selection and acting rings, and the facing wedge;
  - HP bars;
  - `turn_over` dimming;
  - hidden (translucent) and invisible (shimmer);
  - fleeing;
  - the existing condition marks: asleep, held, webbed, charmed, blessed, shielded.
- **Grid effects (FX):**
  - area templates for sphere, block, line and cone;
  - spell effects from `fx.ts`, re-staged: a projectile from square to square, and bursts that fill the covered squares;
  - breath cones and lines;
  - a flask's arc, splash and the douse's second burn;
  - a thrown weapon's arc and the item landing (T6);
  - floating damage numbers.

## 5. Phases

Each phase ends with a demo checkpoint, as in PLAN §3.

### T0: Upgrade the engine to bxapi 0.15.0 and osrlib 2.25.0 ✅
- Vendor the new wheels (`tools/vendor-engine.mjs`), regenerate the TypeScript types (`npm run types`), and rerun the conformance replay against 0.15's recorded exchanges.
- **Client changes:**
  - `not_in_battle` becomes `wrong_mode`, with `required_mode`;
  - `distance_feet` can be `null`;
  - `range_track` is gone (BX doesn't use it).
- **Old data:**
  - Documents move to `schema_version` 5. Check that 4 still loads: the bundled Sunstone, users' installed modules and editor projects. Migrate on import or export if it doesn't.
  - Check that saves and sessions from 2.22 still load after the upgrade. Players keep games in the browser, so a game that won't load needs a clear message, not a crash.
- **Checkpoint:** all tests pass, abstract battles play exactly as before, and a tactical battle can be fought through the debug console.
- ✅ **Done (2026-12-10):** no new dependencies, and the 223 recorded examples replay exactly. Games, saves and modules made on 2.22 load and play on 2.25; schema 4 documents need no migration. A Sunstone battle with `combat_mode: "tactical"` was fought to the end from the console in 0.18 s. The app can't show a tactical battle yet (T1), and no bundled module turns one on.

### T1: Tactical core with a flat grid ✅
- **Game layer:**
  - the store learns `tactical` mode;
  - typed wrappers for the four previews;
  - a turn-loop state machine: between rounds, declaring, acting, the monsters' turn, ended;
  - an event model for the tactical events.
- **Ruleset:**
  - the editor's Rules options gain `combat_mode`, `tactical_side_turns` and `back_stab_engaged_foe`;
  - the title screen gains the player's battle-style override;
  - the Sunstone defaults to tactical.
- **A plain top-down SVG grid:** squares, walls, doors and tokens. Move, Attack and Done work from the previews.
- **Tests:** a scripted tactical playthrough in Vitest, like `barrow.test.ts`, that wins a fight. Path-from-`via` building gets unit tests.
- **Checkpoint:** the Sunstone's watch-post goblins can be beaten on the flat grid.
- ✅ **Done (2026-12-10):** `src/game/tactical.ts` (paths from `via`, Quick, the battle style) and `src/game/grid.ts` (the flat grid: click a square to move, a ringed foe to attack; Quick, Done, End turn, Quick round). The Sunstone now fights on the grid, and the title screen's "Battles in dungeons" overrides a module's choice. A party of six beat the watch-post goblins in four rounds. **Found:** the turn preview offers only squares the party has mapped, so in a dark room the party can't advance into unmapped ground and waits for the foe; T4 should offer "walk until blocked" moves over unseen ground, which osrlib 2.25 allows.

### T2: The isometric renderer ✅
- **Rendering:**
  - projection and inverse picking (screen to square);
  - depth sorting (walls, features, figures and FX by row);
  - pan, zoom and rotation in 90° steps;
  - near-wall cutaway;
  - fog;
  - culling for 128×128 fields.
- **Art:** iso floors, walls and blocked squares for all 12 wallsets; doors and exits.
- **A lab page,** `bx/lab/iso.html`, renders any level of any installed module in iso, with a frame-time readout.
- **Checkpoint:** all three Sunstone levels draw in iso in their own wallsets, panning at 60 fps on the 128×128 worst case.
- ✅ **Done (2026-12-10):** `src/iso/iso.ts` (projection, picking, painter's order, cutaway, quarter turns, culling), `src/iso/fields.ts` (ground from a level, a battle's view, and the worst case), and `bx/lab/iso.html`. Every wallset's own floor and wall layouts are drawn once per light level as `<defs>` and placed with one affine `<use>` per wall or 10-foot floor cell. Battles draw in iso by default, lit by the party's torches in the dark, with ⟲ ⟳ ([ and ]), Fit, and a Map toggle back to the T1 grid. Measured: the 128 × 128 worst case pans at 113 fps (p95 frame 9.4 ms), with about 700 elements in the DOM and redraws under 5 ms; the Sunstone's levels draw as castle, cave and temple. Not yet: an iso tab in the art kit, and dungeon features (stairs, fixtures, caches) on the ground. ✅ Both done since: see "Leftovers from T1–T5".

### T3: Figures and animation ✅
- **Figures:** PC and monster figures as described in §4, with overlays.
- **Animation:**
  - walking along a path square by square, turning to face;
  - the attack lunge and hit flash;
  - missile flight;
  - death into a body, and a troll getting back up;
  - a combatant waiting off the field and entering.
- **The art kit** gets its combat-figure tab.
- **Checkpoint:** a recorded battle's events replay with no gaps in the animation.
- ✅ **Done (2026-12-10):**
  - **Figures (`src/art/figures.ts`):** each character is a full-body figure built from their look and what they actually wear and wield (armour, shield, weapon), drawn by the same parametric builder as the monsters. Monster figures (all 106 families) gained a back view: the back of the head, with what they hold behind them. A figure faces the camera or away from it, and turns left or right, by its facing and the view's turn. Size class sets the height.
  - **On the field:** a floor ring for the acting, selected and targeted, the facing wedge, HP bars, `turn_over` dimming, translucent when hidden, a shimmer when invisible, fleeing, and the condition marks (asleep, held, webbed, charmed, blessed, shielded). Bodies lie where they fell, greyed.
  - **Playback (`src/game/playback.ts`):** each command's events become beats on puppets that start from the view before it: walking square by square, turning, the lunge and hit flash, a missile's flight, numbers for damage and healing and "miss", a fall (a monster into a body; a member who dies falls and fades), a troll getting back up, and arrivals and departures. The battle's last blows play out before the scene comes back. A click or Enter skips to the end, and Quick round waits for each command's playback. The iso view keeps each figure's element between frames and redraws the ground only when a figure's place among the walls changes.
  - **Checkpoint:** a test plays back every command of two recorded Sunstone battles and finds no figure out of place at the end of any of them.
  - The art kit has a combat-figures tab (120 figures, front and back).

### T4: The Gold Box UI ✅
- **Controls:** the command bar, combatant card, message line, declaration panel, Move and Attack modes with the cursor and target cycling, keyboard and touch input.
- **Rules support:**
  - delay;
  - exits and flight;
  - doors in battle;
  - Hide and the rear-arc back-stab hints;
  - Give and Wake;
  - bodies;
  - Quick.
- **Playback:** the monsters' turns play back at a chosen speed.
- **Saves:** saving mid-round and restoring redraws the round from the view.
- **Checkpoint:** the whole Sunstone dungeon can be fought tactically, Gorrash included. A save made mid-round loads and plays on.
- ✅ **Done (2026-12-10):**
  - **Side panel:** in a battle the side panel's status list gives way to the battle's: the declaration form between rounds (move, slow weapon, spell or scroll, gaze guard, from `tactical-round/preview`), the magic list, the combatant card (the member's HP, gear, moves left, declaration and conditions, or the monster under the cursor), and the order (individual initiative) or the side acting. The message line is the log; the command bar is the menu bar.
  - **Modes:** Move (the default: reach, exits and targets tinted, the path and its cost), Attack (cycles foes and bodies; the rear arc is shaded when a back-stab is offered, and the panel says which kind), Magic (cast a declared spell, read a scroll, use an item, turn undead, give, wake; a target is cycled, an area is aimed with the cursor and shaded from `tactical-area/preview`, a line aimed twice, and catching a member asks for a second Enter), and Leave (exits cycled, confirmed).
  - **Buttons:** Hide, a button for each door the member can open or close, Delay under individual initiative, Quick, Done, End round, Quick round, and Speed (1×, 2×, 4×, Skip; kept in `bx.game.battlespeed`).
  - **Touch:** a first tap shows the path or target, a second on the same square acts.
  - **Casting moved here from T5:** the area cursor is T4's; T5 keeps flasks, breath, and drawing spells and effects.
  - **No "turn to face" command:** the engine turns combatants itself, so there's none in the bar.
  - **Checkpoint:** a test steps a fourth-level party with a torch into each of the Sunstone's 20 keyed encounters and fights each with Quick to its end; Gorrash's battle is saved mid-round, restored, and fought on in the restored game. The party won 17 of the 20 on the seed used. In the browser, a save made mid-round reopened with the acting member and played on.
  - **Found (for upstream):**
    - in the dark, monsters the party can't see attack it but aren't on the field, so the party can't strike back even at an adjacent attacker ([mmacy/osrlib-python#772](https://github.com/mmacy/osrlib-python/issues/772));
    - a carcass crawler can paralyse the whole party, and the battle then never ends: the crawler does no damage and the engine neither ends the battle nor lets anyone act. The test counts a helpless party as an ending ([mmacy/osrlib-python#773](https://github.com/mmacy/osrlib-python/issues/773));
    - each paralysing hit adds another `paralysed` to the member's conditions ([mmacy/osrlib-python#774](https://github.com/mmacy/osrlib-python/issues/774)).
  - **Left:** "walk until blocked" over unseen ground (T1's finding). ✅ Done since: see "Leftovers from T1–T5".

### T5: Areas, magic and flasks on the grid ✅
- **Areas:** the area cursor with `tactical-area/preview`, for all four shapes; friendly-fire warnings; disrupted spells shown.
- **Magic:**
  - wands, staffs and rods;
  - *sleep*, *confusion* and *haste* creature choice shown before casting.
- **Effects:**
  - webs and burning-oil pools drawn, and their hazards shown in the Move mode;
  - flasks thrown at creatures and bodies, with the douse's second die;
  - monster breath and gazes shown.
- **A test module, "The Proving Grounds",** has set-piece rooms for fire ball, lightning bolt, sleep, web, oil and a troll.
- **Checkpoint:** every area spell in osrlib's levels 1–6 list can be cast and is drawn correctly, checked against the area preview.
- ✅ **Done (2026-12-10):**
  - **Playback of magic:** a spell, a wand or a thrown flask plays as a flare at the caster, what flies (a bolt, a flask spinning on an arc, a breath cone), and a burst. The burst fills the squares the party's area preview showed, or the squares of those caught when there was no aim (the engine's events don't carry an area). A casting member has a flare on the field, a disrupted one shows "✕ spell lost", and conditions gained float over the figure.
  - **Order of taking:** for *sleep*, *confusion*, *haste* and other spells that take some creatures and not others, the preview's choice is listed ("Takes, in order: …") and numbered on the figures before casting. It isn't shown for spells that take everyone in their area.
  - **Magic list:** items are named for what's done with them: Throw (oil, holy water), Read (a scroll, named "scroll of Fire Ball" once identified), Drink, Use (wands, staffs, rods). An aimed option's hint says to point or use the arrows; a line asks for its start before showing anything.
  - **Effects:** webs (strands and rings) and burning-oil pools (three animated flames per pool, drawn above every pool square) lie on the field. Move mode's label names the hazard ("web: stuck", "burning oil"). In the iso lab's worst case, 64 webs and 64 burning pools pan at 107 fps (116 without).
  - **Monsters:** a dragon's breath plays as a cone from the dragon to those who saved against it; a gaze (a basilisk's) as a look from the monster to those who saved. Both are found from the run of saves in the monster's turn, since neither has an attack or a spell event.
  - **Conditions per monster:** the view gives a group's conditions with counts, so the grid tracks which creature gained what from the events. After a reload (or a restore), the grid reads them back from the session's event log, from the battle's start ([mmacy/osrlib-python#776](https://github.com/mmacy/osrlib-python/issues/776)).
  - **The Proving Grounds** (`src/game/adventures/proving-source.ts`, not installed in the game): six set pieces off one passage. Goblins in the fire hall, kobolds and a hobgoblin in the dorm for *sleep*, gnolls in the web pit, zombies in the oil crypt, a worn-down troll (12 hp) with kobold keepers, and orcs in a row for lightning bolts.
  - **Checkpoint:** `test/magic.test.ts` casts each of bless, confusion, death spell, dispel magic, fire ball, haste, invisibility 10' radius, lightning bolt, resist cold, sleep and web from a scroll in its set piece. Everything taken was in the preview, and the burst drawn is exactly the preview's squares. Flasks of oil and holy water are thrown at zombies, oil at the troll's body, and wands of fire balls, lightning bolts and cold are aimed the same way. A white dragon's breath and a basilisk's gaze play from the monster. In the browser, a fire-ball scroll (catching two members, so a second Enter) and a wand of lightning bolts were aimed, cast and played over the previewed squares.
  - **Also:** T4's files had been formatted at 80 columns; they're back to the project's 200-column style.
  - **Found:**
    - a thrown flask is an `attack_rolled` (missile, "Oil (1 flask)"), not an `item_used`, and can't be thrown at an adjacent creature or body;
    - the battle ends as soon as every monster is down, even a troll that would get up, so the troll's set piece has keepers;
    - *web* entangles the creatures in its area and leaves no web on the field; field webs come from elsewhere;
    - `spell_cast` and `item_used` don't carry the area's squares, so the drawing relies on the preview made before casting ([mmacy/osrlib-python#775](https://github.com/mmacy/osrlib-python/issues/775));
    - the tests rolled their parties afresh each run. (Character creation does take a `seed`, referee only; the tests now import fixed premades instead.)
  - **Left:** the douse's second die. ✅ Done since: see "Leftovers from T1–T5".

### Leftovers from T1–T5 ✅
- ✅ **Done (2026-12-10):**
  - **Into the dark (T1):** the turn preview offers only squares the party has seen, but the engine lets a member walk on into unseen ground until a wall (`combatant_blocked`, with the terrain's problem) or an unseen creature (`occupied`) stops them. Move mode now offers that: pointing at an unseen square shows a path through seen ground to the cheapest jumping-off square, then a king's-move line into the dark, within the movement left, labelled "into the dark" (`darkPath` in `src/game/tactical.ts`). Playback floats "blocked" or "someone's there!" when the walk is stopped. `test/dark.test.ts` walks a member into the dark in an unlit battle.
  - **Art kit (T2):** an "iso ground" tab draws a small room in each of the 12 wallsets with the real iso renderer: walls, a shut and an open door, an exit, rubble, a web, burning oil, stairs, a cache and four fixtures. It's drawn in the browser only; the Node art test lists it but doesn't draw it.
  - **Features on the ground (T2):** stairs (up and down), trapdoors, chutes, passages and caches not yet emptied are drawn flat on their cell, from the explored level the player's view gives, so hidden ones stay hidden. The module's fixtures (alcove, sconce, lever, button, plaque, chains, grate) are drawn on far walls with the first-person view's own art; a switch shows its state.
  - **Burning oil (T5):** the flames' second die comes at the round's end as `damage_dealt` with no attacker and the `fire` key; it now plays as flames on the creature and "−n burning".
  - **Conditions after a reload (T5):** read back from the event log (above).
  - **Fixed test parties:** the tests that rolled characters (the Barrow, the Sunstone, the grid battles, the editor and module tests, the Proving Grounds) now import premades from the sample party's pool (`test/premade-party.ts`), so they play the same way every run.
  - **The sample party's picks** are kept in `bx.game.samplepicks`.
  - **Also fixed:** opening another game's battle straight from a battle kept the old camera (a black view until Fit); the fit is now keyed to the game.

### T6: Items on the battlefield
- **Path A, upstream (chosen; [mmacy/osrlib-python#770](https://github.com/mmacy/osrlib-python/issues/770)):** once osrlib has battlefield items, BX adds:
  - **Drop**, on the item menu: one item, or the whole pack to run faster.
  - **Pick up**, offered when standing on, or beside, a square with items.
  - **Thrown weapons landing:** at the target's square on a hit, and where the engine says on a miss.
  - **Recovering ammunition,** if the engine allows it.
  - **A flask thrown at a square,** with its splash and pool.

  Floor items show in iso, and after the battle they're left on the cell, where exploring's Look and Take finds them.
- **Path B, emulated (✅ built, opt-in, off by default; `src/game/floor-items.ts`):** built now, so players can try it before #770 lands. The battle screen's corner has a "Floor items (emulated)" switch, and an Items button (I) for the member whose turn it is.
  - A BX ledger of floor items per session, keyed by square, saved beside BX's own session data.
  - **Drop:** a referee `remove_item`, then a `hold` action to spend the turn.
  - **Pick up:** a referee `grant_item`, then `hold`, checked against the member's square in the view.
  - **Thrown weapons:** a thrown dagger is removed from the pack after an accepted `attack`, and appears at the target's square.
  - **After the battle:** what's left is granted back to the party, as "gathered after the fight", because osrlib has no referee command for putting goods on a cell.
  - **Its limits:** it isn't in the engine's replay or the referee view, it can't be phase-correct, and encumbrance changes only when the commands land. The UI says it's an option, and it's off by default.
- **Checkpoint:** a member throws a dagger, the goblin falls, someone walks over and picks the dagger up, and another member drops a heavy chest to flee faster.
  - ✅ **Path B:** `test/floor-items.test.ts`, in the Proving Grounds' fire hall:
    - a wielded dagger thrown at a goblin leaves the pack and lands on its square;
    - iron spikes dropped (the turn spent) are picked up by a member beside them;
    - after the victory, the dagger still on the floor is gathered back into a pack;
    - with the switch off, nothing changes.

    In the browser, in Gorrash's battle, a javelin was dropped (drawn on the square) and the dwarf beside it picked it up.
  - **What path B doesn't do:**
    - recover fired ammunition (osrlib spends it, and that would be a ruling);
    - drop magic items, whose charges a grant would lose;
    - drop worn armour.

    Items left after a retreat are lost.

### T7: The editor, set pieces and polish
- **Editor:**
  - ✅ the iso preview of the whole level (`src/editor/level-iso.ts`), switched with the 2D map by **Map** / **Iso preview** buttons, beside the first-person 3D view. A click on a square selects its cell;
  - ✅ an optional **set-piece battlefield** per keyed encounter, stored in the sidecar and sent with `set_battlefield` when that encounter opens. It's for arenas and boss rooms. The sidecar validator checks it against osrlib's size limits (65,536 bytes per command).
    - **Format:** `src/module/setpiece.ts`, a field drawn as text, one character per 5-foot square:
      - floor and rock;
      - pillars, altars, braziers and statues, which block;
      - rubble, chains and bones, which are only dressing;
      - `@` and `M` for the party's and the monsters' places;
      - `>` for ways out on the edge.
    - **Checks:** the validator checks the rows, the anchors, that the two sides can reach each other, the size limits, and that the area has a keyed encounter.
    - **Surprise:** a surprised party loses its first round inside the move that opens the encounter, before BX can send the field, and osrlib takes a field only before the first round. So a set piece's encounter should be one the party can't be surprised by ("Party aware of them"), and the validator warns when it isn't. Gorrash's and Gharak's are.
    - **In play** (`src/game/setpieces.ts`): the referee view says which area the encounter is keyed to. The field is sent once per encounter, even when the monsters attack on sight, as long as it's before the first round. The iso view draws the props in place of rock.
    - **Editor:** an encounter's area gets a Set piece section. "Draw a set piece from this room" starts it from the room's cells; it has a text box with the legend, the problems in words, and a small preview.
    - ✅ **Iso preview** (`src/editor/setpiece-iso.ts`): under the flat preview, the set piece drawn by the battle screen's own renderer, in the level's wallset. It shows the props, the ways out marked green, four of a party at the party's place, and the encounter's monsters at theirs (fixed counts as they are, dice as two, eight at most). It turns and fits like the battle view, and keeps its turn while the author edits.
- **Polish:**
  - sound hooks (step, hit, miss, cast, death);
  - the speed setting;
  - reduced motion;
  - high-contrast grid colours;
  - performance work on large fields.
- **Docs:** the player guide's battle chapter and the module guide's battle settings.
- **Checkpoint:** the Sunstone's Gorrash fight uses a hand-made set piece, and the docs are published.
  - ✅ **Gorrash's set piece:** a 20 × 14-square sanctum:
    - the caged altar in its apse between two braziers;
    - the ogre's torn chains before it;
    - three pairs of pillars, and two statues of the Hollow King;
    - the way back out to the south.

    `test/setpiece.test.ts` walks a party into the sanctum and checks the battle is on it: the size, the blocked squares, the party at the door and the monsters by the altar. In the browser it drew as designed. The docs are still to do.

## 6. Upstream request: items on the battlefield

Filed as [mmacy/osrlib-python#770](https://github.com/mmacy/osrlib-python/issues/770) on 2026-12-10. The summary below is what was asked for; the issue has the full text, including which points need a ruling from osrlib.

> **Feature request: items on the tactical battlefield.** In a tactical battle, let a member drop an item onto their square, and pick up an item from their square or a square beside them, as `TakeTacticalAction` actions (`"drop_item"` and `"pick_up_item"` with `item_id` and `square`), in the movement phase like a door. `TacticalView` would list the items on seen squares. A thrown weapon would leave the thrower's pack and land on the target's square on a hit (a ruling is needed for a miss). Fired ammunition could be recoverable by a ruling, such as half of what missed. A flask could be thrown at a square, with its splash and the burning-oil pool that pouring leaves while exploring. When the battle ends, the items on the field stay on their cells as dropped goods, so exploring finds them.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Saves and modules from osrlib 2.22 don't load on 2.25 | T0 tests old documents and saves. Clear messages for anything that can't be migrated. |
| Iso SVG slows down on big fields (128×128 squares, hundreds of walls) | Culling and grouping per row, static layers cached as `<use>` symbols. The T2 checkpoint has a frame-time budget. |
| The area preview is called too often while aiming | Debounce, cache per aim square, preview only squares the aim rule allows. |
| Pyodide is slower than native for monsters' turns | 0.15 fixed the search cost. Show a "monsters act…" state, and keep playback separate from the command's wait. |
| Floor items never land upstream | Path B, emulated, off by default and labelled as such. |
| The art volume (12 wallsets × iso, 106 back views, 7 classes of PC figures) | The parametric builders already used for walls and monsters. Priority by wallsets in the Sunstone, then by monster tier. |
| Players don't know the SRD phases | Default to `"combatants"`. Show the phase on the combatant card under `"phases"`. |
