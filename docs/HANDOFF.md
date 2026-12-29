# UnderRune handoff (2026-10-17)

This file explains how to continue the work: the rules that must hold, how the work is verified, what is done and
what is left, in order. Read it fully before changing code.

Current checkpoint: writer/controller chapter parts and the NEO attack controller, flying heads, support,
walls, wire heart, phone/Pipis, phone hands, face, lasers, finale and battle-scene families are hand-ported.
The release ledgers in sections 5.10–11 record verification and publication. Source-backed world-intro and Room End
bridges are retained; this is not an archive-free or whole-game implementation. Difficulty-specific variants,
mercy-ending acceptance and comprehensive sound traces still need additional recordings.

## 1. Project in one paragraph

UnderRune rewrites DELTARUNE boss battles in TypeScript. They must match the original game frame by frame and run
in the browser (https://kaanalper.github.io/UnderRune/play/). This is the owner's graduation project.

- Repository: https://github.com/KaanAlper/UnderRune (AGPL-3.0).
- Work on `feat/boss-battles`, then push with `git push origin feat/boss-battles:main`.
- The site is served from the `gh-pages` branch (deploy steps are in section 7).
- Done so far:
  - all 8 Chapter 1 bosses: Lancer, Lancer 2, Susie & Lancer, Lancer 3, King, Clover, K. Round, Jevil;
  - Chapter 2 Spamton NEO (encounter 61), partly hand-ported (section 5).

## 2. Hard rules (do not break)

### Data and licensing

- **Never commit** these, or anything derived from them:
  - `data.win`;
  - bytecode;
  - decompiled GML.
- `extracted/` and `.tools/` stay local and are git-ignored.
- Game text is never in the repo. Code refers to text **keys** only:
  - Chapter 1 keys: `src/remake/host/text-keys.json`;
  - Chapter 2 keys: `src/remake/deltarune/text-keys-ch2.json`.
- Text is built locally from the player's own game with `node tools/build-remake-assets.mjs 1|2`.
- The Spamton NEO folder still holds the old archived decompiled sources. They are being replaced (section 5) and
  must then be deleted.
- **Do not touch or run** `tools/patch-encounter15.ps1` or `tools/utmt/enable_encounter15.csx`. They are untracked and
  modify the user's game files.

### Language and commits

- Code, comments, README, commits and docs: **English**.
- Chat with the owner: **Turkish**.
- Do not add a `Co-Authored-By: Claude …` trailer to commit messages (the owner asked, 2026-10-17).

### Architecture (the owner's explicit request)

The goal: no special cases, one shared engine, a strategy only where something really differs, and bugs either
impossible or easy to locate.

**One shared engine.**
- Every enemy is `src/remake/deltarune/enemy.ts` (`defineEnemy`, Chapter 2's obj_baseenemy) plus a strategy of its
  own steps.
- The soul, bullets, battle controller, writer and FIGHT bar are shared engine objects
  (`src/remake/deltarune/*.ts`).

**Shared code never tests the chapter number and never names a boss.** When chapters differ:
- Use a **chapter part**: a `Record<number, …>` table placed next to the component and picked with
  `forChapter(rt, TABLE, 'what')` from `rules.ts`.
  - Examples: `GRAZE`, `DAMAGE`, `FIGHT_BAR`, `SPELLS`, `MERCY_ADD`, `NEXT_ACT`, `DMG_WRITER`, `SHAKE`.
- Or use a `ChapterRules` flag (`rules(rt).soulHasModes`, `phaseScript`, …).
- A missing chapter must throw a named error, never fall back silently.

**Boss-specific behaviour is a hook, not a branch.** The original often writes things like
`with (obj_spamton_neo_enemy) …` or `if (instance_exists(obj_queen_enemy))` inside shared code.
- That case becomes a hook in `BattleHooks` (`rules.ts`), declared on the boss's object definition.
- Shared code runs `withHook(rt, 'name')` at the same point.
- Existing hooks: `onHeroHit`, `defeatedByDamage`, `onTurnEnd`, `upgradedShot`, `superCharged`, `onBigShot`,
  `ringsShots`, `pullsShots`, `onFlash`, `flashSprite`, `hidesTensionBar`, `catchesKnockout`, `soulReturnsTo`,
  `takesFightBar`, `showsHeals`, `onUltimatHeal`.

**A small difference is a strategy or rule point; a big difference replaces that part of the component.**

**Scripts that write their caller's variables take the caller as a required parameter.** The required parameter
makes it impossible to forget. Examples:
- `scr_battletext` sets the caller's `xx`, `yy`, `battlewriter` and `myface`;
- `scr_heal` sets `abovemaxhp`, `belowzero`, `hltarget` and `_curhp`;
- `scr_damage_enemy` sets `dm`;
- `scr_afterimage` sets `afterimage`;
- `scr_mercyadd` (Chapter 2) sets `__mercydmgwriter`;
- `scr_bulletspawner` sets `__dc`;
- `scr_heartcolor` sets `__heartcolor`;
- `scr_nextact` sets `__minstance`;
- `scr_move_to_point_over_time` sets `_mmm`;
- `scr_isphase` (Chapter 2) sets `__isphase`.

**GML instance variables stay instance variables.** This includes loop counters like `i`, `j`, `n`, `xyz` when the
GML does not use `var`. Event 1 of `obj_attackpress` depends on sharing `i` with the Draw loop that calls it.

**Errors must be easy to locate.**
- The runtime wraps every event in `GmEventError`, which names the object, instance, event, frame and caller chain.
- `GmInstance.strict` is on in tests and in the dev build. Reading an unset instance variable throws
  `GmUnsetVariableError`.
- Use `gmArray(inst, name)` where GML creates an array by writing to it.
- A path that is not ported must throw a named "not ported" error.

**Before rewriting a large component, list everything it does (global CLAUDE.md audit rule).** That means its
variables, events, sounds and the hooks it reaches. Port line by line from the GML.

## 3. How the work is verified

### Reference recordings ("oracle")

- The recordings come from a patched Butterscotch build: the original game running in a headless browser. Sources
  are in `.tools/butterscotch-browser-source`; active builds are `.tools/butterscotch-browser-current-build`
  and `.tools/butterscotch-portable-build`. The reviewed patch and hash are in
  `runtime/patches/browser-compat.patch` and `tools-lock.json`.
- The recordings are local in `.tools/oracle/`.
- Record with:
  ```
  node tools/oracle-record.mjs ch2-61 --seed=11 --frames=4000 --god --dumps=40,60,...,3980 --script=z|menu
  ```
- The recorder needs the dev server running (`npm run dev` on 127.0.0.1:5173).
- Key scripts are in `tools/oracle-scripts.mjs`:
  - `z` taps Z;
  - `menu` cycles menus, ACTs, spells and a charged shot.
- Chapter 2 has no god switch. The native launcher's `ORACLE_HP` raises the party's HP instead. Rebuild it with
  `powershell -File tools/build-native-launchers.ps1 -Chapters 2`.
- Every line of the trace (`*.ndjson`) holds, after that frame's step:
  - the RNG state;
  - selected globals;
  - every instance's id, object, x, y, image_index, sprite and visible flag.
- `*-fN.json` files are full dumps of every instance's variables. The NEO runs have one every 20 frames.

### Tests

- `tests/remake-engine-parity.test.ts` checks the 8 Chapter 1 runs frame by frame.
- `tests/remake-neo-parity.test.ts` checks the two NEO runs: `ch2-61-s11-god` (4000 frames) and
  `ch2-61-s11-god-menu` (6000 frames).
- At every dump frame, `compareState` (`tests/parity/reference.ts`) also compares **every variable** of every
  non-archived object:
  - built-ins and alarms;
  - missing and extra instance variables.
- Debug environment variables:
  - `PARITY_SURVEY=1`: do not stop; list every differing object variable once, with the first frame it differs.
    This is the main tool for finding the next work.
  - `PARITY_STATE=all`: also compare archived objects.
  - `PARITY_DEBUG=obj_a,obj_b` with `PARITY_VARS=x,y,...` and `PARITY_END=N`: print per-frame values.
  - `PARITY_LIFE=obj_x`: log every creation and destruction with the calling code.
  - `PARITY_RNG=from,to`: log who calls the RNG.
- Known representation rules, already handled:
  - Older captures contain an automatic `creator` write from the reference VM. The current patch removes that
    write from all four creation builtins, preserving the game's Create-event fields. Both NEO recordings were
    regenerated with this fix; their previous 502 files are backed up locally in
    `.tools/oracle-legacy-creator-20261014`. Existing comparison handling for an absent `creator` is retained for
    legacy captures; no new exemption or reference normalization was added.
  - Script references are numbers in the FUNC chunk's order. Get them with
    `node tools/extract-script-index.mjs 1|2`, which writes `extracted/chapterN_windows/functions.json`.
  - Sound handles are 100000 plus 2 per sound played. They are listed in `SOUND_HANDLES` and not compared.
  - Sprites made from surfaces are named `__newsprite<N>`.
- `STATE_PENDING` in the NEO test is empty. The writer and controller are fully compared at every available dump
  in both NEO recordings (4000 and 6000 frames). Do not add exemptions to mask a mismatch. The test uses the original
  main font glyph advances, so controller name-width fields are compared as well.
- Run everything with `npx tsc --noEmit` and `npx vitest run`. The parity runs take about 1–2 minutes.

### GML semantics already learned (keep following them)

- Number comparisons use a 1e-5 tolerance: use `lt`, `le`, `gt`, `ge`, `eq` from `gm/math`.
- `round()` is banker's rounding.
- Call arguments are evaluated right to left. For example, `draw_text(wx + random(s), wy + random(s))` draws y's
  random number first.
- `merge_color` rounds each channel in 32-bit floats: `mergeColor` in `gm/graphics.ts`.
- Draw events also run logic and use the RNG (the writer draws 2–4 random numbers per character).
- `instance_destroy()` does **not** stop the event. The rest of the event still runs.
- `var` declarations apply to the whole event.
- Setting `sprite_index` resets `image_index` when it is past the new sprite's last frame.
- Among instances at the same depth, the most recent arrival draws first.
- `instance_create` gives the new instance the object's depth from `__global_object_depths`.
- The runtime's built-in fields are stored under `$` names (`$x`, `$sprite`, …) so GML variables like `_sprite`
  cannot clash with them.

## 4. Writer checkpoint and optional dependencies

- `writer.ts` dispatches Create, Alarm 0–2, Draw and text setup through `WRITER[1|2]` and `forChapter`.
- `writer-chapter2.ts` preserves instance working variables, input buffering, formatting, text codes, voices,
  page transitions and Draw effects. It contains no archived GML or game dialogue.
- Both NEO recordings match with writer state included: 3960 and 5960 frames after the frame-40 snapshot.
- Eleven new focused tests cover lifecycle, buffering, forced input, escape handling, RNG, missing chapter rules,
  portrait cleanup including descendants, camera offsets, ordinary audio hosts and the installed debug behavior.
- A fresh review found an ordinary-audio Queen pitch handle issue; a failing test confirmed it and the fix passed.
- Optional Japanese fonts/effects, controller-button sprite resolution and choice objects still throw explicit
  named errors. They are outside the accepted NEO recording paths and must be ported before enabling encounters
  that need them. The existing small-face host boundary is retained until its own object is ported.
- The controller acceptance checkpoint is in section 5.2. Keep the writer acceptance checks enabled.

The original audit below remains useful when extending the writer to its optional dependencies:

- The Chapter 1 part remains in `src/remake/deltarune/writer.ts`; the Chapter 2 part is in
  `src/remake/deltarune/writer-chapter2.ts`.
- The GML is about 1100 lines (Create, Alarm 0–2, Draw).
- The GML keeps its working values on the instance: `accept`, `charpos`, `remspace`, `remchar`, `linecount`, `i`,
  `j`, `n`, `mychar`, `thischar`, `nextchar`, `nextchar2`, `getchar`, `wx`, `wy`, `button1/2/3`, `skip`, `play`,
  `playcheck`, `playtextsound`, `sound_timer`, `sound_count`, …
- Use `extracted/chapter2_windows/code/gml_Object_obj_writer_*.gml`, `scr_texttype`, `scr_textsound` and `scr_nextmsg`
  as the local read-only reference when extending the remaining dependencies.
- Preserve the `WRITER[1|2]` chapter table and caller-required helpers.

Chapter 2 adds or changes:

**Input**
- `prevent_mash_buffer` (counts down every frame and blocks button1/button2 while > 0).
- `forcebutton1`.
- `miniface_drawn = -1` at the start of Draw.
- Automash: with `flag[10]` or debug, button3 alternates between button1 and button2 (`automash_timer`).

**Formatting pass**
- `` ` `` escapes the next character.
- `\n` counts like `&`.
- `\m` sets `drawaster = 0`.
- `\s0` is already applied while formatting.
- `autocenter` is used instead of Chapter 1's `\a`/`textalignment`.
- The continuation indent is the literal `"||"`. Chapter 1 takes it from a language string.

**Codes while drawing**
- `\E` maps digits, `A–Z` (code − 55) and `a–z` (code − 61). Chapter 1 has a fixed table from 0–9 and A–E.
- `\F` adds `s` → 6, `U` → 9, `b` → 19 and `Q` → 21.
- `\f`: small faces go through `global.sminstance[fam]` (Chapter 1 uses `faced`/`getrid`).
- `\*`: button sprite offsets.
- `\T` table differences:
  - Chapter 1: `0` → 4 while fighting.
  - Chapter 2: `N` → 56/59, `B` → 57/77; `K` checks the chapter; new codes `q`, `Q`, `s`, `U`, `p`.
- Colours `P`, `M`, `S` (#FF80FF) and `V` (#80FF80).
- `\C1`–`\C4` open choicers (`obj_choicer_old`, `obj_choicer_neo` with `choicetotal`) and set `halt = 5`.
- `\S` plays `global.writersnd[i]`; `\I` draws `global.writerimg[i]`; `\m` draws a mini face.
- `drawaster == 0` turns `*` into a space.
- `#` handling; the `jpspecial` branches (Japanese only).
- `special == 3`: this effect exists in both chapters; check it.
- The Comic Sans width tweak checks `myfont == 4` in Chapter 2 and `11` in Chapter 1.
  - Font ids → use names: `index.json` has `fonts`.

**Halting**
- Halting destroys every `obj_smallface`.
- Alarm 0 adds `sound_timer`, `reachedend` and the `` ` `` handling.
- Remember: after `scr_nextmsg` or `instance_destroy` inside the loop, the GML keeps going (`siner += 1` still
  happens). The Chapter 2 port now preserves this; do not reintroduce early returns there.

Check after each step with `PARITY_SURVEY=1`; the writer differences in the existing recordings have been resolved.
Keep the 8 Chapter 1 runs green.
They exercise the Chapter 1 writer heavily, including RNG per character.

## 5. Remaining work, in order

### 1. Writer milestone and optional dependencies (section 4)

The available English battle paths are accepted against both current NEO recordings. Japanese font/effect support,
button sprites and choice objects remain explicit unported dependency boundaries. Address these when an encounter
or new recording exercises them; do not silently ignore their control codes.

### 2. Chapter 2 controller acceptance checkpoint

- `controller.ts` retains one shared command row, turn progression, phase creation, enemy timer, input buffers,
  sounds, cleanup and victory lifecycle. It contains no direct chapter checks or encounter-number branches.
- `CONTROLLER_MENUS`, `CONTROLLER_DRAW`, `CONTROLLER_TAIL` and `CONTROLLER_SCRIPTS` dispatch with `forChapter`.
  Chapter 2 parts are `controller-menu2.ts`, `controller-chapter2.ts` and `controller-script-parts.ts`.
- HUD spacing, panel/shake offsets, selection fields, ACT actor portraits, MERCY/HP displays, merged spell tables,
  next/previous hero fields and the bag propagated to slot 3 follow the local source.
- `spellMenuSetupChapter2(rt, caller)` and `actSimulChapter2(rt, caller)` require the calling instance and preserve
  its working fields. The transitional host and NEO pass that instance explicitly.
- The controller's former pending-state exemption is removed. Both current NEO recordings match all 9920 frames
  after the frame-40 starting snapshots, including all recorded controller fields. This is not whole-game parity.
- Focused tests cover missing chapters, reordered parties, camera offsets, ACT cancellation, caller state, bag
  propagation, reward ordering and simultaneous left/down item input. A fresh review found the latter input-order
  regression; a failing test reproduced it, and the correction passed. The final delta review found no further
  blocking/high/medium issues in enabled paths.
- Japanese HUD, A-held ACT preview, hero 4/Noelle creation and victory level progression currently have named
  unported-dependency errors. Port them before enabling encounters needing them. Boxing/Queen-specific visuals
  and state gates have hook interfaces but require those future boss definitions. Additional recordings must
  exercise the first 40 creation frames, ambush/story portrait flags, conditional victory rewards and endings.
- Continue with the archived NEO attack objects in section 5.3. Do not remove the interpreter while they still
  depend on it, and do not assert 100% similarity from these two recordings.

### 3. NEO's archived objects

The battle families below now use TypeScript. Retained world and Room End bridges still use the interpreter
(`src/source-runtime/gml.ts`); audit their dependencies before deleting any archived source:
- the transitional host is `src/remake/host/neo.ts` (`NEO_PORTED`, `ENGINE_PORTED`, pending stubs in
  `bosses/spamton-neo/pending.ts`);
- archived objects are marked `archived` by `createNeoSourceObject`.

Port them in the order they first appear in the recordings:
1. **Done:** `obj_sneo_bulletcontroller` (`bullet-controller.ts`), normal types 0/1/1.5/6/8.5/9/12.
2. **Done:** the flying heads: `obj_sneo_guymaker`, `obj_sneo_lilguy`, `obj_sneo_lilguy_bullet`
   (`flying-heads.ts`). Create, Step, alarms, Draw, animation/path end and shot handling are ported. The head
   projectile now inherits the hand-ported `obj_basicbullet_sneo` events from `support.ts`. Cut effects and doom
   have also been ported since the original flying-head checkpoint.
   The canonical host aliases both old registry definitions and factory references so archived children find
   the migrated controller and preserve party targeting. Fourteen focused tests cover rare paths and aliasing;
   a fresh source review found no material issues. Developer difficulty 7 retains its named unported boundary.
3. **Done:** `obj_afterimage_cut`, `obj_lerpvar`, `obj_basicbullet_sneo`, `obj_doom` (`support.ts`).
4. **Done:** the walls (`walls.ts`): `obj_sneo_wall_controller_new`, `obj_sneo_wallbullet_new`, `obj_sneo_rotatingwall_bomb`,
   `obj_mettaton_bomb_hitbox`
5. **Done:** `obj_sneo_wireheart` and its pieces (`wireheart.ts`).
6. **Done:** the phone call and Pipis objects (`phonecall.ts`, 13 definitions). Difficulty 4 egg bursts are now
   explicitly ported and checked against the local original event (section 15); the hard phone stream is ported
   but still needs a dedicated acceptance recording.
7. **Done:** the phone hands and `obj_sneo_mmx_spreadshot` (`phonehands.ts`, four definitions). Explicit source
   Create/Step/Draw/Alarm/Destroy/hit handlers and the canonical basic/regular-bullet parents are preserved.
   The shared Chapter 2 `bulletInherit2` keeps -1 defaults and copies element, with GML-tolerant comparisons.
   Twelve focused tests cover mirrored joints, firing, caller loop fields, head push/HP and charged-shot
   consumption, hurtbox damage, Draw fades/flashes, and continuation after Destroy. Both NEO recordings match
   with the new objects' full state. The hurtbox is tested synthetically; it does not appear in these recordings.
8. **Done:** face, target, crescent and circle/square laser actors (`face.ts`, five definitions). The face owns `ringsShots`.
9. **Done:** large laser, friendly hitbox, arm telegraph and Spamton shot (`lasers.ts`, four definitions).
10. **Done:** finale and final form (`finale.ts`, fourteen definitions). The final form owns `pullsShots`.
11. **Done for battle:** six scene/coaster/smoke definitions and the documented battle snapshot (`battle-scene.ts`).
    World Create/Step and true Room End remain explicit source-backed bridges.

For each port:
- verify with both NEO runs (trace plus full state);
- remove any pending stub and register the definition through the canonical host's ordered factory list;
- `bosses/spamton-neo/shot.ts` (Codex's collision handlers) can go once the targets are ported.

### 4. More NEO recordings

Record runs that reach:
- additional finale paths (the long FIGHT recording now reaches the final form, last volley and HP-defeat sequence);
- the spared ending;
- Susie's Super Charge, Ralsei's fluff, the Kris throw;
- items.

New scripts go in `tools/oracle-scripts.mjs`.

### 5. Chapter 1 full-state checks

- Re-record the 8 Chapter 1 runs with dumps every 20 frames (`--dumps=`).
- Use `compareState` in `tests/remake-engine-parity.test.ts` too, with `loadResources(1)`.
- This will show Chapter 1 instance-variable gaps the same way.

### 6. Sound parity

- Sounds are not in the trace.
- Patch the oracle VM to log the sounds played each frame. Then compare names per frame. This also makes
  `SOUND_HANDLES` unnecessary.

### 7. Finish NEO

- After the retained world and Room End dependencies have been migrated and verified, delete the archived sources:
  - `bosses/spamton-neo/*source*`, `attack-*.ts`, `host-source.ts`, `player-source.ts`,
    `source-scene-data.ts`, `enemy-source-data.ts`, `coverage*.ts`, `body-source.ts`;
  - `tools/build-neo-host-source.mjs`, `tools/build-neo-player-source.mjs`.
- Check other users of `src/source-runtime/gml.ts` before removing it: `tools/build-equipment.mjs`,
  `tests/gml.test.ts` and the source-turn audit use it.
- Restore the README line saying decompiled code is excluded.
- Check that text keys and sounds are still referenced literally.
- Redeploy.
- Ask the owner whether to purge the old sources from git history. This needs their decision.

### 8. Review of Claude's continuation (2026-10-14)

- Claude accepted the writer, controller, bullet controller, flying heads and creator-VM correction. Commit
  `750843b` preserves Codex attribution. The main edits to existing ports replaced flying-head helper duplication
  with shared support scripts and registered factories sequentially so children receive migrated parents.
- `obj_script_delayed` now preserves Create's `script = -1` and `i`, plus the target's source fields `__scipt` and
  `__scipt_arg` before invocation. `gmlScript` supplies resource identity for full-state comparison; `gmField`
  resolves variable names such as `image_xscale`. These corrections match the local original script.
- The Queen tea special case moved from a boss-name check into `BattleHooks.teaHeals`, following the architecture.
- The new noone equivalence is grounded in Butterscotch's `clearDestroyedInstanceReferences`: only tagged direct
  instance references are cleared by that VM. Our numeric representation loses that tag. The original comparison
  accepted ANY missing number >= 100000, including never-allocated/fractional values. A failing regression test
  reproduced this; the rule now requires a safe integer within the runtime's allocated id range and absent from
  live instances. This narrows the artifact allowance; it does not establish typed-reference identity from
  untyped dumps. Future reference metadata should preserve the distinction rather than add broad exemptions.
- The 377-test count remained unchanged across Claude's four new families: the recordings provide strong coverage
  of exercised routes, but there are no new focused tests for their unrecorded variants. Add those before claiming
  full route coverage. Finale/spare endings and sound parity remain outstanding.
- The public-browser change waits for commands before sending keys, avoiding input during loading; it changes
  the test timing, not the game.
- Final review checks: all 379 tests pass (43 files, 76.13 seconds); typecheck and source whitespace checks pass.
  Only test comparison and handoff files changed in this review, so no new production build or Pages deployment
  was performed.

### 9. Phone-hand checkpoint (2026-10-15)

- This continues Claude's source-reading boundary recorded above. The four definitions now use TypeScript and
  retain migrated parents; no interpreter, source archive or engine component was removed.
- All 16 event files were re-extracted read-only from the installed Chapter 2 package into
  `.tools/phonehands-original-20261015`. Their bodies match the cache and archive. The installed package hash
  remained `047c5ab003e3e017a709c02757e119c81e0327760169512110fd276b19241e68`.
- An implementation error exposed by parity at frames 2815/2975 was corrected before acceptance: concatenated
  source reads made the preceding Destroy/End Step exit look like Collision/user5's first line. Head shots
  actually decrement HP, push the head and all hands, and consume charged shots too. Hurtbox contact actually
  invokes shared damage. Two failing regressions pinned these behaviours. Label file boundaries when reading
  event batches; the source cache was not stale.
- Acceptance: 391 tests / 44 files (73.01 seconds), typecheck, Pages build and both production-browser checks
  passed. A fresh review of all 16 source events found no material defect. Difficulty-99 burst coverage remains
  a nonblocking test gap; source translation matches. Details are in
  `docs/superpowers/plans/2026-10-15-neo-phonehands.md`.
- The face attack, large laser/shot, finale, scene objects and extra route/sound recordings remain outstanding.

### 10. Remaining battle families and release (2026-10-15)

- Fresh original events were exported read-only to `.tools/neo-release-original-20261015/code`; the installed
  Chapter 2 package was not modified. Audits and the release plan are under `docs/superpowers/plans/2026-10-15-neo-*`.
- Factory order preserves migrated parents. Face and final-form hooks moved to their owning definitions. Six
  presentation objects and battle snapshot initialization moved to `battle-scene.ts`; world callbacks remain in
  `scene.ts`. True warped-box Room End still uses the existing dispatcher; Other 5 is not Animation End.
- Shared additions: proportional/unmitigated damage, pitch tween and logical pitch reads, source fade-out,
  source-owned stream cleanup and caller-required dark-marker bookkeeping. Existing damage strategies retain
  their previous defense and knockout rules. Named/virtual browser stream handles resolve at the audio host.
- The long FIGHT recording exposed reversed object `with` ordering for three or more instances. `withInstances`
  preserves this snapshot rule without changing ordinary creation-order queries. It fixes finale damage-writer
  depth/RNG ordering. Defeat-event working fields and marker return fields now persist on their source callers.
- Acceptance: all 480 tests / 51 files pass (150.23 seconds, no skips), 18 tool tests pass, typecheck and Pages build
  pass, and both production-browser checks pass (36.4 seconds). Three NEO recordings match 3960 + 5960 + 17960
  frames, including migrated-object state at available dumps; the last covers frames 40–18000. Snapshots are
  sparse early in that long run, then every 40 frames; trace positions/entities/RNG/globals are checked each frame.
- Published source: `c8aeab6`; Pages deployment: `8c2d121` (successful build/deploy). The live site references
  `index-DCPnJU8s.js` and `neo-22KN4LRH.js`. The live NEO bundle SHA256 matches the accepted local artifact:
  `745bd6fd918f5cf257c5d71d530da73379c62dccdd481a11aa04d9209dff50ca`.
  Live-browser acceptance passed (23.4 seconds): preparation, NEO commands, complete yellow-soul turn, return to
  commands and Chapter 1/Lancer switching, with no page errors or native-runtime requests.
- Every-ending acceptance, Chapter 1 full-state re-recordings, global sound traces, other Chapter 2 bosses and
  Undertale remain separate work. Original package SHA256 is unchanged:
  `047c5ab003e3e017a709c02757e119c81e0327760169512110fd276b19241e68`.

### 11. Browser release edges and nine-slice boxes (2026-10-16)

- The owner reported stretched box borders, missing BIG SHOT and a suspected circling defensive effect problem.
  Two browser defects were reproduced: Input discarded confirm-key release events, and sprite extraction dropped
  V3NineSlice metadata. Direct-runtime shot tests had manually injected release events and could not detect the
  public input bridge defect.
- Input now reports one-shot logical confirm release across Z/Enter/Space aliases. The existing 60 Hz browser
  sampler buffers it until the 30 Hz battle step, clearing it on pause, scene exit and new battles. Press/hold and
  release responsibilities remain distinct. Real browser keydown/keyup now draws the BIG SHOT atlas frames.
- Original Chapter 2 has two enabled nine-slice sprites, `spr_battlebg_stretch` (2-pixel corners) and its hitbox
  (4-pixel corners). Extraction retains their metadata; the generic Canvas renderer handles stretch mode with
  fixed-size corners, atlas trimming, tint/alpha, transforms and source undersize clipping. Captured sprites remain
  ordinary sprites. Other tile modes throw a named unsupported error; current Chapter 2 has none enabled.
- Both possible circling effects were investigated. Susie's Supercharge Draw output matches the original at six
  charge levels; fast-shot release, sparks and final-shot cleanup work. Ralsei's guard follows the soul and
  intercepts full-size regular, wall and flying-head projectiles before exposed-soul damage. An unprotected control
  takes damage. Original generic `obj_basicbullet_sneo`, laser and Spamton-shot guard handlers do not destroy their
  projectile; these can continue through. The generic basic projectile was reproduced hitting guard HP30→20 and
  then soul HP120→110, matching the original handler. Guard mechanics were not changed speculatively. A reported
  failure on another projectile needs the exact attack/trajectory, not an assumption that all shots are blocked.
- Acceptance: 506 tests / 53 files, no skips (147.88 seconds), 18 tool tests, typecheck and Pages build pass. Four
  graphics-browser tests pass; both production-browser battle tests pass (37.2 seconds). The final production NEO
  test additionally checks the shipped nine-slice metadata and observes a real BIG SHOT after browser keyup
  (18.6 seconds). All three NEO reference comparisons remain green (27880 frames total).
- Tested artifact: `index-DwOLy-rD.js`, `neo-CI9oUwF6.js`, and the updated Chapter 2 sprite bundle. Original installed
  package hash is unchanged. Publish these accepted files together; changing only the JavaScript would leave the
  required nine-slice metadata absent. The guard uncertainty remains separate from the two reproduced browser bugs.

### 12. Preparation keyboard navigation (2026-10-16)

- Input/box source `f66d450` and Pages `ffede02` were published successfully before this change. Live-browser
  acceptance passed (23.7 seconds), including actual BIG SHOT key release and the shipped nine-slice metadata.
- Preparation arrows now connect character headers/gear, the responsive bag, Add, inventory search/list,
  Clear equipment, Start battle and Close. Bag row movement uses the actual CSS column count (6/4/3).
  Z/Enter selection, X/Esc return, typed search, native Tab, focus restoration and launch lifecycle are preserved.
- Nine preparation browser tests pass in development (31.7 seconds) and against the built Pages artifact
  (22.5 seconds). Typecheck and Pages build pass. The new tests failed at the old trapped boundaries before the fix.
- The owner also requested a shared leaderboard, damage-first/time tie-break ranking and equipment/item filters.
  Design and execution plan: `docs/superpowers/{specs/2026-10-16-leaderboard-design,plans/2026-10-16-leaderboard}.md`.
  The owner has no Supabase project yet and chose Supabase; activation needs real public project configuration.

### 13. Shared boss leaderboards and source presentation fixes (2026-10-16)

- The owner clarified the location: retain the chapter hub and open the selected boss's leaderboard from the
  card screen. The new modal has damage/time ordering and bounds, No item, No armor, weapon, armor, starting-bag
  and used-item filters. Queries combine filters on the server before ordering and 25-row pages. Gear details use
  the selected encounter's chapter catalog and preserve character slots and duplicate quantities.
- Join leaderboard saves one browser-wide name; other bosses and reloads reuse it. Change name is explicit.
  Only a completed full source battle offers Share score, with voluntary publication. Practice, native runs,
  defeat and aborted battles do not publish. Victory capture and run IDs are one-shot/idempotent.
- Passive scoring observes each HP write, including heal-and-hit in the same frame, with positive HP clamped to
  max HP. Overheal corrections, knockout overflow and absent characters are excluded; healing never erases earlier
  damage. Active 30 Hz frames determine time. Initial actual equipment, starting bag and executed item events are
  recorded; changed party/gear or replaced HP arrays invalidate the run. Chapter 1 setup now carries the already
  equipped armor IDs into the corresponding source globals, alongside unchanged numerical equipment stats.
- Normal NEO uses ch2-61; an actual original funnycheat event that crosses the threshold and raises attack moves
  the run to ch2-61-enraged. The filter cannot activate it. The owner chose Normal/Enraged, excluding Snowgrave.
  Z and Enter release checks must remain independent while another confirm key is held: the prior browser alias
  merge suppressed this original technique. Any released confirm now forwards a release edge while held confirm
  continues charging. A real browser test fires BIG SHOT via Enter release while Z stays held, then rapid taps.
- Defeated enemy Susie's original Draw reveals obj_susieandlancer_event.s before destroying the enemy. The source
  callback was missing. The standalone host now installs this scene's hidden presentation marker; the boss-owned
  Draw reveals its defeat sprite at depth100. Raw original-launcher recordings have no overworld scene owner, so
  they still match without inventing extra markers. The downed marker regression and ch1-31 reference replay pass.
- Rude Buster was checked against the installed Chapter 1/2 source: valid Z timing adds30 HP and the bonus sound,
  not double damage. Three canonical-host tests verify early/valid input, flash/eight impact fragments, and the
  original Jevil exception that suppresses the extra silhouette flash. No speculative damage multiplier was added.
- Supabase public config is public/leaderboard-config.json. The owner applied the frozen migration
  supabase/migrations/202610160001_leaderboard.sql and enabled anonymous sign-in; both were verified against the
  real service. Private immutable rows, a public view excluding owner IDs, authenticated owner-only RPC, bounded
  values, derived flags, throttling and idempotence are covered by seventeen PostgreSQL/PGlite assertions.
  Runs remain explicitly client-reported, not server-replayed/verified. See docs/leaderboard-setup.md.
- Fresh review found an availability bug: swallowing configuration fetch errors permanently disabled the board.
  Configuration now loads on demand through a shared retryable connect promise, with project-scoped session
  restoration; read/publication errors remain visible and retryable without blocking play. Fresh rereview passed.
- Acceptance: full 531 tests /56files passed, no skips (143.67 seconds). After configuration recovery, all13 API
  tests pass including its new regression. Eighteen tool tests, typecheck and sequential Pages build pass.
  Eleven isolated leaderboard browser tests pass; thirteen production-browser tests pass (1.6 minutes), including
  preparation, NEO key releases/complete turn, actual service reads, failed-config retry, persistent name and a real
  Lancer victory publication visible from an independent anonymous browser. The genuine automated record is named
  UnderRune QA, id c305497e-99a5-4050-a62d-5c2ca16ed050, damage109, active time46500ms. It is not a synthetic fixture.
- Accepted artifact: index-D2zzGoN-.js, index-C9mWa0rd.css, neo-CuKd9mor.js plus public leaderboard config. Original
  installed Chapter 2 package SHA256 remains 047c5ab003e3e017a709c02757e119c81e0327760169512110fd276b19241e68.
  Published source: 3fb5993; Pages: 6e03aac (successful build/deploy). The live entry and public config match the
  accepted artifact. Three live-browser checks passed (32.2 seconds): selected-boss board/remembered name/mode
  queries, failed-configuration retry, and actual NEO Z-plus-Enter BIG SHOT/complete turn/chapter switching.
  A combined real-service damage/time/no-item/no-armor/weapon/armor query returns the genuine QA run correctly.

### 14. Route policy and full keyboard flow (2026-10-16)

- `src/remake/host/routes.ts` owns browser route choices and input/rage policy. NEO opens a route dialog before
  preparation; single-route encounters still open preparation directly. Normal NEO remains the three-member party.
- At the owner's explicit request, public Normal NEO uses logical confirm release and suppresses the enemy's
  rapid-shot `user4` handler. Holding Z and tapping Enter cannot release a BIG SHOT or raise attack in this route.
  This is a deliberate product rule, different from the original team's available exploit. Releasing Z normally
  still fires the charged shot. Canonical source handlers, attack/animation logic and the default host policy
  remain intact for parity tests and future route work; per-runtime copies prevent cross-battle contamination.
- Weird / Snowgrave is visibly disabled. Its staged setup reserves independent confirm release and the original
  Rage / Hell Mode reaction for solo Kris. It is NOT a completed solo battle: route ACTs, attacks, ending and
  dedicated engine setup still require a proper port. Do not enable it by swapping the normal party to Kris.
- The team leaderboard no longer offers Enraged NEO. Future rage board selection is reserved for
  `ch2-61-weird-enraged`; previously published records remain in storage. The applied SQL migration is unchanged.
- Boss cards receive focus on entering the menu. Left/right changes cards; up/down visits enabled leaderboard,
  preparation, previous/next controls and the boss picker. Z activates controls; X returns controls to the card,
  then returns the card to chapter selection. Native picker up/down changes bosses; left/right leaves it.
- Chapter navigation now consumes directional press edges as well as held keys, preserving rapid taps. The selected
  chapter has `aria-current`. Route selection supports arrows, Z and X, skips unavailable routes and restores focus.
- Leaderboard selectors retain native up/down choices and use left/right to leave the field. Other controls support
  directional focus and Z activation, including filter summaries and checkboxes. Text inputs retain typed Z/X and
  horizontal cursor movement; vertical arrows leave them. X closes the board from a selector too.
- Regression acceptance includes a pointer-free and Tab-free journey from the theater through chapter/card/board/
  route selection, bag add/remove and Start Battle into NEO's real command phase. Other browser checks cover mobile,
  equipment, normal charged-shot release and a complete enemy turn.
- Verification: 536 unit tests /57files passed, no skips (172.18 seconds). Fourteen focused keyboard/leaderboard
  browser checks pass, including a queued-close regression: a late dialog close must not steal focus after the
  player already moved back to a card. The final Pages artifact passes eighteen production browser checks
  (57.1 seconds); only the deliberately opt-in real score publication test is skipped to avoid another public QA
  record. Typecheck, Pages build and whitespace checks pass. Mobile route selection was visually inspected.
- Accepted assets: `index-CE5z8YJe.js`, `index-BjpURJwl.css`, `neo-C8w1U-Kx.js`. Installed Chapter 2 data.win SHA256
  remains `047c5ab003e3e017a709c02757e119c81e0327760169512110fd276b19241e68`.
- Published source: `6664dd8`; Pages: `e958737` (GitHub build/deploy succeeded). The public HTML references the
  accepted entry. Five live-browser checks pass (40.1 seconds): the complete pointer-free keyboard journey,
  NEO charged shots and a complete enemy turn, route-before-equipment, single-route bypass, and mobile route
  sizing/cancel/confirm/focus restoration. Solo Weird remains disabled on the live site.

### 15. Pipis difficulty-four burst (2026-10-16)

- Replaced the named unsupported boundary in the egg's user event 0 with the original burst: fifteen radial
  diamond bullets with independent angular jitter, then three aimed at the soul and its vertical offsets.
  Each projectile uses the canonical heat-bullet definition, then repeats bullet initialization as the source
  does. This second initialization matters: it resets graze points from 2 to 1 before applying egg damage/target.
- Caller `i`, `radialshot`, final debris `fx`, Create/RNG ordering, depth insertion, three debris pieces and egg
  destruction are preserved. Existing ring/cone variants retain their source behavior. No shared-engine,
  input, route, leaderboard or public availability changes are required.
- Added forty-two focused checks: six portable burst/motion/wall-collision cases and thirty-six comparisons
  against the read-only local original event (three seeds, four egg types, three difficulty values). The latter
  compare all stored instance fields, including the destroyed egg, and RNG state. They intentionally skip when
  the maintainer's local extracted source is absent; no original GML or dialogue was added to the repository.
- The original-event comparisons use the same runtime and canonical child factories. They establish fidelity
  of this event port, not independent original-runner acceptance. A fresh read-only source/test review found no
  actionable issues. All sixty-four focused Pipis/phone-hand/Supercharge checks pass.
- This closes an internal attack-variant boundary. It does not enable the solo Weird route, change the Normal
  team's rage policy or add a new public boss. Route-specific ACTs/endings, remaining difficulty/developer paths,
  more complete sound/ending recordings and other Chapter 2 bosses are still separate work.
- Acceptance: all 578 tests /58files passed with no skips (152.21 seconds), typecheck and Pages build passed.
  Two production-browser checks passed (21.2 seconds): pointer-free launch and the real NEO charged-shot/enemy
  turn/chapter-switch flow. Accepted JavaScript: `index-BtYCAm34.js` and `neo-KkY7X_rK.js`; CSS is unchanged.
  The installed Chapter 2 package SHA256 remains `047c5ab003e3e017a709c02757e119c81e0327760169512110fd276b19241e68`.
- Publication: source `f31a135`, Pages `e77ded9`, successful GitHub build/deploy. The live entry matches the
  accepted artifact. Both live-browser regressions passed (28.7 seconds): full keyboard launch flow and NEO
  charged shots, enemy turn and chapter switching. No new public boss or solo route was enabled.

### 16. Battle endings, pause and menu music (2026-10-17)

- **Game over** (`src/remake/deltarune/battle-end.ts`). `scr_gameover` now leads to the original rooms instead
  of a banner. `room_gameover` runs `obj_gameover_init`: the last frame for a second, then the soul cracks and
  shatters. Four presses of Z while it breaks skip to the retry, as in the original. `PLACE_FAILURE` (320x240
  view, drawn at 2x) runs `DEVICE_FAILURE` and `DEVICE_CHOICE` (type 0).
  - Chapter differences are the `FAILURE` table. Chapter 1 has the voice asking whether to try again. Chapter 2
    has the GAME OVER title, Susie's or Ralsei's call and its own two choices.
  - `scr_tempload` and the game's end are the pseudo-rooms `RETRY_ROOM` and `GAME_END_ROOM`. `EngineBattle`
    turns them into `afterDefeat` (`retry` or `menu`), and the host relaunches or returns.
  - `global.tempflag[3]` (game overs) carries over a retry through the `gameOvers` option, so the second failure
    screen is the quick one.
  - Music: the host plays UNDERTALE's `mus_gameover` in place of `AUDIO_DRONE`/`AUDIO_DEFEAT` when it is
    installed (`GAME_OVER_THEME` in `main.ts`; the owner asked for it). `AUDIO_DARKNESS` follows GIVE UP.
- **Win**: `scr_endcombat` creates `obj_endbattle` again. The battle background fades and the music fades out;
  15 frames later the host shows the result screen (`src/game/battle-result.ts`). It shows YOU WON, the boss,
  time, turns, damage taken, items used and, when the shared board answers, the place this run would take.
  The place comes from `LeaderboardApi.rank`: two counted reads; nothing is published.
  - The heroes' running markers back to the overworld are not made: the remake's battles have no overworld.
- **Runtime**: `rt.spriteFromScreen()` (`application_surface` capture), `rt.newSprite`/`deleteSprite` (one
  `__newsprite` slot allocator, shared with source surfaces), `rt.stringWidth`, `rt.is(inst, def)`.
- **`scr_defeatrun` Chapter 2 part** (`DEFEAT_RUN` in `party.ts`): a recruitable enemy beaten becomes lost (the
  LOST message, flag -1). Frozen and fatal defeats are named unported errors.
- **Pause** (`main.ts`). Z, Enter, P, Esc or a click continue. Leaving a battle still on takes a second X or a
  second DEVICE_MENU click within three seconds; the status line says so. Closing the tab during a battle asks
  first.
  - Two shell bugs were found while doing this. Leaving inside a frame then read the closed battle. A boss card
    kept focus after its dialog closed, so Z reopened preparation over the battle; cards launch only from the
    menu now.
  - The stage, not the canvas, hears the pointer: `#interactions` lies over the canvas.
- **Menu music**: quiet UNDERTALE tracks (Ruins, Snowy, Snowdin Town, Home) loop from the theater through the
  device room to the encounter menu (`AudioManager.playMenu`); browsers start them at the first click or key.
  - `tools/build-assets.mjs` copies them, and `mus_gameover`, from the owner's UNDERTALE install. It also copies
    the three DELTARUNE game-over tracks.
- **Text keys**: `DEVICE_*` keys are now accepted by the text-key scanner and the localization parser.
  `tools/remake-text-keys.mjs` was never committed although the build imports it; it is now.
- **Development-only hook**: `window.__underrune.lose()/win()/choosing()` exists only in `vite dev`. The
  browser tests in `tests/e2e/battle-end.spec.ts` use it to reach a battle's end.
- **Tests**:
  - `tests/remake-battle-end.test.ts` (5) covers the win fade, both chapters' failure screens, YES, NO and the
    Z skip.
  - Existing browser tests now leave battles with two presses (a `leave` helper in `public.spec.ts`).
  - The Chapter 2 boss recordings (57, 81, 83) are still red: that work is in progress (section 17).

### 17. Chapter 2 bosses: Tasque Manager, Werewerewire, Mauswheel public (2026-10-17)

- All nine recordings match to the end (about 3960 frames each, full state every 20 frames):
  `.tools/oracle/ch2-{57,81,83}-s11-god{,-menu,-act}`. The `act` script (`tools/oracle-scripts.mjs`) opens ACT
  on the first enemy with a different ACT each cycle and tries MERCY every third.
- Fixes the recordings found:
  - Fractional comparisons need GML's tolerance.
  - Arrays are created on write: `bullet[]`; the FIGHT bar's bolts when no one attacks.
  - `obj_defeatanim`'s loop variable stays on the instance.
  - `obj_recruitanim` sets its depth in Create.
  - Werewerewire's ACTs call `scr_speaker`.
  - Chapter 2's victory level-up (`scr_levelup`, flag 63).
  - `obj_rouxls_power_up_orb` is now ported.
  - `median`: the reference runner returns the upper middle value for an even count.
  - `ds_*` ids are numbered per kind.
- The app loads `installChapter2BossHost` for Chapter 2 battles other than NEO. Browser test:
  `tests/e2e/chapter2-bosses.spec.ts` (each opens from its card and plays a full turn).
- The Dojo: its final round (94, two Werewerewires) matches all three recordings and is public. Its Tasque Manager
  rematch (89) is in development: the turn timer is now held at 99999 only while she waits and attacks, as the
  original does, but the recordings still part at frames 637-724, where the original ends the battle after the
  quiz and the remake does not. 89 is out of `BOSS_ENCOUNTERS` in the parity test until it matches.
- Cards: an optional `setting` in the catalog ("Dojo rematch", "Dojo final round") tells same-named cards apart.
  Encounter 65 (two Werewerewires) is never started by the game, like Chapter 1's 15, and is left out of the
  cards (`UNUSED` in `tools/catalog.mjs`).
- The owner moved the next work to Chapter 3's Roaring Knight (2026-10-17). Remaining Chapter 2 work, in the plan's
  order: Queen (59), the rivals (58, 62, 63, 82), GIGA Queen (84), Spamton (normal), Noelle's remaining parts, the
  Dojo's 89. Record each with `z`, `menu` and `act` before making it public.

### 18. Roaring Knight public (2026-10-18)

- Encounter 115 matches all six recordings (three of his first nine turns, three to the ending; the long ones run
  with `LONG_PARITY=1`) and is public. Details and what the long runs found: `docs/superpowers/plans/
  2026-10-17-roaring-knight.md`, "Result".
- Engine rules learned (they apply to every chapter): `with` over three or more instances runs newest first
  (`rt.withInstances`); GML `clamp` takes the low bound first (`gm/math.ts clamp`); `variable_instance_set` ignores a
  name that is not a string.
- Text keys: a complete key now brings only its own line into the bundle; only a prefix ending in `_gml_` brings
  the whole event (`tools/remake-text-keys.mjs`). Before this, naming one `scr_text` line would have pulled in all
  of `scr_text` (about 3,400 lines).
- Debugging aid: `PARITY_TRAP=object,frame,field` logs every write to that field during that frame, with the stack.
- Next: the remaining Chapter 2 bosses, in the order above.

### 19a. The Knight on the site; Spamton (60) (2026-10-18)

- The Knight was unplayable on the site: patched (Turkish) text, missing default sprites in the bundle, slow canvas
  drawing (fixed with Codex: English source text by default, `tools/remake-sprite-dependencies.mjs`, canvas
  batching) and a crash on Susie's S-Action (`actactorsus` row). Deployed and checked live
  (`UNDERRUNE_DEV_URL=https://kaanalper.github.io/UnderRune/play/ npx playwright test tests/e2e/knight-tour.spec.ts`).
  Standing still through his first Stars can down the party now that their fragments hit (`knight.spec.ts` accepts
  either ending). `tests/remake-battle-fuzz.test.ts` plays him with random keys.
- Spamton (60, `src/remake/bosses/spamton/`): his enemy, three attacks (Minitons, word bullets, the money vacuum
  with the warped box) and F1's helpers ("[Press F1 For] HELP": `obj_spamton_cherub`; F1 now reaches battles).
  All four recordings match to their ends, including the new `choicelong` one (16000 frames: the DEAL chain with right
  and wrong answers, the final deal and the win). `choice` in `tools/oracle-scripts.mjs` answers choice boxes left
  and right in turn. Public (his card plays a turn in `tests/e2e/chapter2-bosses.spec.ts`); `tests/remake-spamton.test.ts` takes the
  DEALs to the win, `tests/e2e/spamton-tour.spec.ts` is the visual tour (compared with `tools/native-frames.mjs`).
- Engine fixes the Spamton recordings found (every chapter):
  - `scr_monsterdefeat` after Chapter 1: frozen enemies (flag 6, flags 45/926), `fatal` (flag 44), the encounter's
    result flag (flag 54) and its counters as the enemy's variables; event 11 only for a live enemy.
  - `scr_wincombat`'s loop counter belongs to its caller (`winCombat(rt, caller)`); `scr_attackphase` runs in the
    battle controller. Chapter 2's following encounter (flag 60) is a named error.
  - `scr_endcombat` leaves a special battle 1 (a story scene's) standing for its scene, and the controller's step
    goes on after it. The app starts battles as special battle 0.
  - The victory loop over the party keeps its counter on the controller.
  - Turn timers can be fractional: compare them with GML's tolerance.
- The dev server must be restarted after `build-remake-assets` adds new files (Vite serves new public files as
  `index.html` until then: "Unable to decode audio data").
- Sweet, K_K and Cap'n (62): Cap'n, K_K, the dance ACTs, notes, dancers and boomboxes were already written; Sweet
  (`trio-sweet.ts`), `obj_musical_controller` and the ending (`obj_musical_battle_end`) are being written; the score
  (`obj_musicalbullet_controller`) was already ported. The
  solo's clock: the original reads the audio position (`audio_sound_get_track_position`), which drifts about a frame
  against the game; `rt.soundTrackPosition` is the host's hook, with frames since the solo started as the fallback.

### 19b. The band (62), the Dojo rematch (89) public, case-insensitive site paths (2026-10-18)

- Sweet, K_K and Cap'n (62): Sweet (`trio-sweet.ts`), `obj_musical_controller` (dance reports, the milk scene,
  Sweet's S-Action scene) and the ending's music video (`musical-ending.ts`) are written and registered. The three
  4000-frame recordings match. Development entry (`developmentEncounter`) until a recording covers the S-Action
  scene and the ending (`tests/remake-band.test.ts` plays them without errors).
- Sweet's solo clock: the original reads the audio position, which runs about 1% fast and in uneven steps (none, or
  three), so a beat can play a frame early, late, twice, or not at all. The parity test rebuilds the clock from the
  recording: exact at each snapshot, corrected where the recording's random draws show a beat played or not, and
  cached as `.tools/oracle/<run>.solo.json` (`SOLO_CALIBRATE=1` goes on from the cache; about a minute per run).
  The app uses frames since the solo started (`rt.soundTrackPosition` is the host's hook).
- Engine: `scr_monsterdefeat`'s Chapter 2 extras, `damage` floors at 1 HP while Sweet is there
  (`keepsEnemiesAtOneHp`), `obj_healanim`'s counters on the instance and K_K's flash shift (`healFlashShift`),
  `scr_endturn`'s single-actor case (`soleFirstActor`), `scr_mnendturn` wins on flag 39 (Chapter 2 on), ellipses,
  `button3_h`, and quoted sprite names (`s_kk*`) reach the bundle.
- The Dojo's Tasque Manager rematch (89) is public: flag 39 (her quiz's end) wins at the end of the turn.
- Site paths ignore case: `site/404.html` (written into `dist-pages` by `tools/build-pages.mjs` with the site's
  pages) sends `/UnderRune/PLAY` to `/UnderRune/play/`; the portfolio repository (KaanAlper.github.io) sends
  `/underrune/...` in any case here, and its own pages and routes ignore case too.
- Rouxls (63): `src/remake/bosses/rouxls/` (enemy, Thrash Machine, mini-game, laser head, stomping feet, falling
  blocks) is written but not registered yet. Other heads and feet are named errors (the recording and the app use
  the laser head and stomping feet).

### 19c. Rouxls (63) verified and public (2026-10-18)

- Continued Claude's pending Rouxls work after reviewing both the recent commits and the entire working-tree diff.
  Knight was already finished and was not changed.
- Registered the enemy, house board and Thrash Machine with the Chapter 2 host. The public encounter uses Kris
  and Ralsei, the laser head and stomping feet. Other machine-part combinations remain named errors and are not
  selectable. The music is included in the Pages build. Removed the older duplicate falling-block definition.
- The three short original recordings and the 10000-frame board recording match. The latter did not finish the
  mini-game, so `tests/remake-rouxls.test.ts` supplies legal direction/Z inputs to place houses and reach its result.
  Replayed those inputs independently in the original game: `ch2-63-s11-god-boardwinlong`, 5200 frames, matches
  frame by frame and at full-state snapshots through the ending. The recorded board result is a loss (flag 435=1);
  Rouxls still ends the encounter in victory, as in the source. Native win/tie endings are not yet recorded.
- That longer recording exposed a shared healing-animation bug: host aliases made object identity checks fail.
  `obj_healanim` now recognizes the exact native Kris/Susie/Ralsei object names, preserving custom hero bounds;
  Noelle retains the source's sprite bounds. Eight focused regression cases cover aliased and ordinary objects.
- Browser coverage opens the public card and plays Take House and all three attack types (blocks, laser, stomp).
  No missing sprites or page errors were observed. A fresh app battle also reaches victory through legal inputs.
- Test fixture for rival projectile comparisons now registers the canonical Rouxls objects (102 cases pass).
  `tools/oracle-record.mjs --inputs=FILE --label=NAME` can replay a saved input sequence without changing the
  installed game; a separate validated label is mandatory for custom inputs.
- Verification: 116 focused tests, 42 tool/graphics tests, TypeScript, the public-card browser test and the visual
  tour pass. `npm run build:pages` and the public-card full-turn test against that static build also pass.
  A broader all-boss suite was stopped before completion; its three stale falling-block fixture failures
  were corrected and the entire 102-case projectile file rerun successfully. Do not call that broad run green.
- Next pending boss task in Claude's list: GIGA Queen (84). Band (62) still needs its publication acceptance;
  Queen/Berdly publication and the chat/leaderboard UI tasks remain separate work.

### 19d. Public release checkpoint and quick Give Up (2026-10-23)

- Source commit e1e6d5e published 20 encounters: eight Chapter 1, eleven Chapter 2 (including ordinary Queen
  and both Berdly encounters), and Knight. Dojo Clover (71), Band (62), and GIGA Queen (84) remain gated until
  their separate native and browser acceptance completes. An existing port or passing opening replay is not
  sufficient evidence for a complete encounter.
- Practice contains 139 natural patterns for public encounters. Victory scoring stops at the source victory
  commitment; Z/Enter can skip the committed ending and a fresh press restarts. Leaderboards use battle-v2;
  the owner confirmed the Supabase migration ran. Historical v1 rows remain preserved.
- Source commit 6bf42ab is deployed as gh-pages 3d241c1. The host observes a committed NO/GO FORWARD after
  the source Step and returns to the device menu immediately. Original ending timing, choices and side effects
  stay intact. Regression coverage: 53 affected unit tests, five real browser ending tests, and independent review.
- A transparent-pixel shortcut avoids redundant RGB blending in separate-alpha surface modes without changing
  output size or filtering. All 24 graphics tests pass. Deterministic captures with browser farbling disabled
  are byte-identical to the previous rendering for star frame 390 and roar frame 14130. Both remain 640x480.
  Timing varies under concurrent recorder load; this is not evidence that every frame or device is lag-free.
- The committed hotfix was built from an isolated source archive, excluding the uncommitted boss work.
  Static public full-turn and keyboard tests passed; the live full-turn test passed and keyboard navigation
  passed on retry after Pages finished deploying. Preserve the 14 existing clips when replacing the deployment
  index: they are not generated by build:pages.

### 19e. Remaining Chapter 2 encounters and stale Knight tabs (2026-10-24)

- Public eligibility now covers all 14 encounters in the Chapter 2 catalog: Dojo Clover (71), the band (62),
  and GIGA Queen (84) join the previous eleven. Total: 23 encounters, with 157 natural practice selections.
  This does not add unlisted route variants or port the surrounding overworld.
- Clover has its Chapter 2 stats, timed Topic/Topic(Long), S/R-Actions, three attacks, tail lifecycle, mercy,
  and original Dojo disco/spotlight/clock presentation. Standard/menu/Topic-win native recordings pass.
  Native layer enumeration proved that two persistent manager objects share the battle's dynamic layer;
  the parity fixture restores only those scheduling slots. The four other depth-zero WORLD actors occupy
  a distinct compatibility layer. Fresh standalone scenes omit those WORLD managers, so Draw-created spare
  stars can have different presentation timing; the source event and final star count remain unchanged.
- Native Clover ending coverage found shared spare-animation state mistakes: the star array must be created
  lazily, and native loop variable i belongs to the instance. Both chapters use the same original events.
- Band acceptance uses a native state-aware driver that injects legal keys before obj_time caches input.
  Its trace records the exact source music clock; it is not a clock fitted to remake outcomes. The accepted
  4500-frame recording includes the ACT lesson, full music video, and victory at frame 3653. Source fixes
  preserve stream holders/caller fields, zero-filled sparse arrays, camera fields and Y-before-X random rolls.
- GIGA's native 40-11000 continuous replay passes all rounds, final baseball and rocket completion. Test-only
  HP survival is applied identically in both runtimes, without altering enemy state or damage. Actual punch,
  left/right dodge and duck controls, a fresh victory, and a full browser victory were independently checked.
  Fixed the torso return coordinate, stream ownership cleanup, and host-only completion marker.
- Dojo spotlights use a generic draw_sprite_pos renderer with cropped atlas UVs, source corner order,
  nearest sampling and pixel-center coverage. Dynamic expression portraits are now included from each
  chapter's sprite table; the Chapter 2 bundle contains 765 sprites and 128 original sound effects.
- Knight PLAY works in fresh tabs. The reported failure was reproduced with a cached e1e6d5e tab requesting
  deleted chapter3-bosses-V7ALSDGn.js (404). Pages builds retain only the active JS/CSS dependency graphs of
  the preceding two publications. Preparation also offers an explicit RELOAD GAME for module-load failures,
  preserves equipment and all existing keyboard actions, and never automatically reloads in a loop.
- Verification: 1799 non-parity tests pass with four workers (three optional tests skipped), 30 tool/graphics
  tests pass, and three new-boss practice smoke groups pass. The unbounded-worker run timed out one large
  practice matrix under concurrent browser load; the complete bounded-worker rerun is green. Separate native
  and browser acceptance remains recorded above; this is not a claim of comprehensive whole-game parity.

- Production-mode package verification: seven static browser tests pass, including all three new public cards,
  visible Topic clock/full turn, keyboard navigation, Jevil's continuous turn and equipment-fetch retry. Both
  fresh and actual cached-old-index Knight launches reach Stars without page errors or failed HTTP requests.
  The build retained 14 old JS/CSS assets. The explicit Knight reload/preparation regression suite passes ten tests.
- Final publication audit also caught omitted Chapter 2 music. Pages now includes cyber_battle, cyber_battle_end,
  queen_boss and berdly_battle_heartbeat_true. The ending track is extracted from the installed mus directory;
  a publication regression checks both catalog membership and actual files for released boss/ending music.

### 19f. Solo Kris NEO Weird route (2026-10-25)

- The route picker now offers the playable Weird / Snowgrave encounter before equipment. It has only Kris,
  source X-Slash (62 TP, two hits), FriedPipis (80 TP, delayed 120 heal), the low-HP defense transition,
  help calls and Noelle ending. The base catalog remains 23 cards; the variant is not a duplicate boss card.
- Normal NEO retains the requested three-person, logical-release, rage-disabled policy. Solo NEO uses
  independent confirm release; repeated BIG SHOTs trigger original rage behavior and its damage changes.
  Shared projectile families are reused. No overworld or route-progression save import is included.
- The separate weird.ts strategy owns route logic. weird-fireworks.ts owns the final Pipis controller,
  three eggs and 54 shootable bullets. Their source damage is fixed at 16, not controller.damage.
  fountainBoundary models only the battle/world completion boundary, not the surrounding cutscene.
- Existing chapter-start equipment/stat presets are retained. Native acceptance uses documented test-only
  survival HP; the ending recording also presets enemy HP to 400 once. These fixtures are not public defaults.
- Two continuous original-runner recordings pass: 40-4000 (first eight turns) and 40-3600 (defense, all calls,
  ending). All original RNG and event fields remain checked apart from existing audio backend handles.
  Three normal NEO recordings still pass. All 16 natural patterns pass both ordinary and enraged smoke runs.
- Native ending acceptance found missing source audio caller fields and stream ownership. Chapter 2 snd_init,
  mus_play and mus_loop now preserve them; normal regression and the full test suite pass.
- FIGHT damage scaling now also reaches Chapter 2's actual damage writer, HP and recoil. Solo defense hits
  are consistently clamped to the original 5-10 amount. The hook remains generic and strategy-owned.
- R, source game-over retry and BATTLE AGAIN preserve the active encounter ID, equipment and route input policy.
  Scores are separate: ch2-61, ch2-61-weird and ch2-61-weird-enraged. Existing battle-v2 SQL accepts these IDs;
  no new database migration is required. Browser checks never submit fixture scores to the public database.
- Fresh verification: 1853 non-parity tests pass (three optional skips); 54 tool/graphics tests pass;
  five NEO continuous native replays pass; 32 solo attack smoke scenarios pass; typecheck and Pages build pass.
  Browser acceptance includes route keyboard/touch layout, single-character preparation, first attack,
  route-preserving restart, normal full-turn regression and separate leaderboard filters. A private browser
  ending fixture uses legal ACT-menu keys after documented low HP and invulnerability setup; it visits calls
  0-6, reaches victory, produces a solo run record and restarts with party [1].
- Extracted original sources, native packages, recordings and browser fixture screenshots remain ignored.

### 19g. Lobby leaderboard access and score-sheet overlay (2026-10-26)

- The theater, device intro and chapter hub now expose Game leaderboards outside the canvas. Its Boss selector
  switches across playable DELTARUNE encounters. Boss-card Leaderboard buttons still open only their own battle.
- Theater Down/S and chapter-boundary Up/Down reach the lobby action; Z/Enter opens it, X/Escape closes it,
  arrows/WASD return to the canvas. Closing the modal restores its opener. Existing chapter and battle keyboard
  paths pass, including uppercase Z/X. The lobby control hides in boss menus and battles.
- UNDERTALE shows its own unavailable state, not DELTARUNE scores or phantom battles. Game context is stored
  in the panel and checked on every refresh, including a pending DELTARUNE submission resolving after the
  user has switched to UNDERTALE. An independent reviewer reproduced that race; its regression now passes.
- The centered score sheet retains visible scene margins and a translucent backdrop, with game context,
  podium rank styling, existing filters/profile/pagination and all three NEO route boards. No new dependencies,
  settings, SQL or auth flow. No motion was added to keyboard navigation.
- Existing app tests caught a real card-fan pointer blocker: rotated inactive cards covered deck action buttons.
  A stack context keeps cards below heading/picker/actions/navigation. The mobile stack also moves up and
  reserves room for all three actions; swipe, focus, reduced motion and prepare/card spacing regressions pass.
- Verification: 25 input/API/theater unit tests pass; 24 browser checks pass in the combined suite, plus the
  added chapter-keyboard regression passes in the five-test lobby group. The genuine-public-score write test
  remains explicitly skipped. Typecheck, production build and static browser acceptance pass.
- Remaining next work is General chat and the separately proposed shell scene-state refactor. The chat needs
  a new Supabase migration and weekly cleanup job, shared player identity, two game rooms and the owner's SQL
  setup. It is not implemented or advertised as available by this release.

### 19h. General chat and scene lifecycle (2026-10-26)

- The owner assigned these as two independent agent tasks. Chat/API/profile/SQL and the shell refactor were
  implemented separately, cross-reviewed, then integrated and tested together by the parent.
- Chat sits left of Leaderboards in the lobby and follows the selected game's theme. Two public rooms share
  the existing leaderboard display name and anonymous Auth identity. Name changes notify both panels and keep
  the existing storage key. Chat and leaderboard do not create competing auth sessions.
- Public reads are capped at 50 messages with sequence cursors. Only the newest visible page refreshes every
  eight seconds; hiding, older pages and reading above the bottom suspend polling. Per-room drafts and uncertain
  sends preserve the original UUID/name snapshot; only successful RPC confirmation clears a draft. Text uses
  textContent. Enter sends while IME composition and text-editing Z/X/arrows remain native.
- SQL migration: supabase/migrations/202610260001_general_chat.sql. The owner applied it and reported schedule
  result 1. Live public reads return 200 for both rooms; unauthenticated send is denied 401/42501; anonymous Auth
  plus an invalid no-write authenticated send reaches server validation 400/P0001. No public QA messages were
  posted. Monday 00:00 UTC cleanup job creation is confirmed by the owner's result; its first actual scheduled
  execution remains to be inspected. docs/chat-setup.md contains verification and owner maintenance SQL.
- The private SQL core was executed in isolated PGlite: revoked direct access, auth, ownership, idempotency,
  room isolation, validation, two-second/minute/day limits, bounded pagination and cleanup all pass. Public read
  validation also accepts SQL-valid Unicode whitespace rows; one sender cannot make an entire page fail. Local
  profiles and outgoing messages keep stricter blank-text checks. No follow-up SQL was needed for that fix.
- src/game/scene-machine.ts now owns typed scene dispatch and lifecycle adapters; SceneWork owns load cancellation.
  Every scene has explicit enter/exit/input/draw behavior. Main keeps the battle and UI integration functions,
  rather than moving gameplay rules. Audit/mapping: docs/superpowers/plans/2026-10-26-scene-lifecycle.md.
- Focus/input/clock invalidation is centralized. Cancellation wins simultaneous confirmation, held-key repeats
  cannot leak into a new scene, modal dialogs guard the practice shortcut, and menu audio resumes on focus.
  Resource-owned battle adapters never dispose a newly installed replacement. Delayed native result banners
  check both encounter and native-instance identity, including retrying the same catalog record.
- Verification: the full non-parity unit suite passed 1869 tests (three optional skips). The subsequent stored-text
  boundary fix passed the focused 35-test API/profile/scene/input group. Combined development browser acceptance
  passed 33 tests, including chat integration, route retry, game-over/restart/victory, canceled preloads, modal
  shortcuts and native delayed-result replacement. Production build/typecheck pass; static/live acceptance is
  checked separately at publication. Physical phone testing is still distinct from headless mobile emulation.

### 19i. First Lanino and Elnina battle (2026-10-26)

- Normal Chapter 3 encounter 113 is ported through the shared engine. Encounter 141 (the rematch), Rouxls,
  Tenna and the other Chapter 3 cards are still gated. The weather battle does not yet offer isolated practice.
- Enemy strategies retain both multipart actors, Check/ILoveTV/ILoveTVX, simultaneous Susie/Ralsei actions,
  hurt and dialogue poses. Elnina creates the external director in the original order. The director owns the
  introduction, forecast/choice state, weather boosts, TV counter, breakup dialogue, all seven turns and 99-TV ending.
- Type 130 owns the normal fight's five mascot attack variants. Forecast IDs 68-71 are planning values here,
  not additional spawned attacks. Merging/canceling projectile collisions, compatibility-mode inclusive bbox
  edges, source caller ownership of interpolation fields and continued events after destruction are retained.
- Tenna's ordinary weather presentation presets are ported; unrelated minigame modes remain named errors.
  Source sprite IDs written during dialogue and delayed arm/chest resets resolve through a chapter-local table.
  Static asset references include every mascot, portrait and ACT/final-attack text key, with an asset coverage test.
- Existing generic hooks suspend commands during the introduction and rename the mixed-party ACT entries.
  Shared additions preserve Chapter 3 choice remote fields/local Draw counters, real flag-array/music defaults,
  TV voice pitch initialization, hero victory fields and ordinary Chapter 3 victory text/rewards. Level-up paths
  outside the accepted weather ending remain explicitly unsupported. Knight-only entry adjustments stay gated.
- Native recordings are local: ch3-113-s11-god (1600), -menu (6000), and -ending (9000). Continuous replays compare
  RNG, instances and every available full-state dump from frame 40. Exemptions are only backend audio handles;
  Tenna motion is restored from his recorded v_hspeed/v_vspeed because snapshots omit built-in velocity.
  The ending replay includes the original victory. Fresh-start and packed-resource tests complete the whole fight
  through legal menu inputs with documented survival HP, and separate browser tests cover the public first turn.
- Verification: 1899 non-parity tests pass; three weather native replays and the existing Knight replay group pass.
  Browser checks cover the weather development/public first turn, streamed music, upper/lowercase keyboard flow
  and Knight's stale-chunk recovery. Typecheck and the static Pages build pass. No fake public scores were posted.
  Original installed packages, local sources, recordings,
  native launchers and test artifacts remain outside the commit and publication. No Supabase migration is needed.

### 19j. Berdly Weird route and lobby corrections (2026-10-27)

- The entrance title and loading message now say `SURVEY_PROGRAM`.
- Removed encounter `ch2-94` from the catalog, public engine and practice list at the owner's request.
  The source census and historical reference fixtures remain intact; encounter 81 is still available.
- Band encounter 62 now starts with source story flag 34 set to 1. The original dance lesson clears it,
  then exposes independent Susie/Ralsei ACTs. Fresh legal-key lesson and full ending tests pass.
- Berdly encounter 82 offers Normal / Weird-Snowgrave before equipment. Variant `ch2-82-weird` sets story
  flags 915/916/924, gives Noelle her fourth spell and defaults to the Thorn Ring. Explicit equipment choices
  override the default. Preparation displays the route's actual default weapon and equipment bonuses.
- `chapter2-rivals/snowgrave-spell.ts` ports the original Snowgrave effect, snowflakes, shake and frozen prop,
  plus the party transition. The existing enemy owns refusals and the ending dialogue. Ordinary IceShock can
  also abort the route through the original post-battle Noelle actor. Shared spells use named hooks, not boss checks.
- The score observer preserves starting-party equipment if a companion leaves during committed victory;
  active-battle party changes and equipment changes still invalidate a run. Berdly boards separate normal/Weird.
- Verification: 1905 non-parity tests passed; full Weird legal-key playback compares every 20 frames against
  the original GML Draw event in the test-only source interpreter, including all instance fields and RNG.
  A separate browser tour reaches the ending with no missing sprites; Snowgrave rendering p95 was 7.9 ms
  and the slowest observed frame was 19.2 ms on this machine. These measurements are local, not cross-device guarantees.
- This route has source-event comparisons and fresh menu/ending acceptance, not a new full native Weird
  recording. The host still uses its existing Chapter 2 base-stat policy rather than loading a story save.
- Regression verification also passed six native Berdly encounter-58/82 recording comparisons and 29 browser
  tests covering route selection, preparation and leaderboard. Typecheck and the Pages build pass.
- Published source `94f61ca`, Pages `57f2a04`; the Pages build completed and the live Berdly Weird launch passed.
- Next requested work: Chapter 4 Hammer of Justice. Do not resume old agents; the owner asked to avoid their
  context overhead. Keep the new battle gated until its chapter strategy, source events and acceptance are complete.

### 19k. Hammer of Justice starting point (2026-10-27)

- Active implementation plan: `docs/superpowers/plans/2026-10-27-hammer-of-justice.md`.
  Work inline; do not revive old agents. The boss has not been enabled in the public encounter registry.
- Source-backed initial modules: `bosses/hammer-of-justice/setup.ts` (type 105, encounter 160, solo Susie,
  test-room/church positions and the disabled Susie ACT) and `spear-pattern.ts` (reset/append scripts).
- Seventy tests compare both original spear scripts, all named aliases, numeric/unknown directions, five/six/seven
  argument calls, preserved array tails, original monster setup and both room-position branches. Typecheck passes.
- The asset builder scopes this folder to Chapter 4, avoiding accidental resources in existing chapter bundles.
- Next: audit shared Chapter 4 event differences and add an explicit development host/strategies. Do not alias
  Chapter 3 blindly. Continue with the source enemy Create/alarms, attack controller and projectile families.
  This was the initial checkpoint; see 19l for subsequent work.

### 19l. Hammer controller, shield and spear ports (2026-10-27)

- Continue inline. Chapter 4 encounter 160 remains unavailable in the public registry and main engine switch.
  The development registry accepts explicit Hammer script integrations; absent integrations fail by name.
  Do not replace these gates with idle placeholders or approximate damage/menu scripts.
- `host/chapter4-resources.json` contains object identity metadata only. Native PATH resource count is 14.
  `deltarune/chapter4.ts` supplies source starting stats. Shared rules, soul entry/directions, buffering,
  move-heart and graze tables have explicit Chapter 4 parts; old chapter behavior is covered by regressions.
- New boss modules: source Create/init; full queue builder `patterns-*`; full Step `scene-*` / `step.ts`;
  full Draw `draw-*`; End Step `box.ts`; CleanUp `cleanup.ts`; source shield/pieces/just particles;
  64 spear-dispatch branches and all six obj_spearshot events in `projectile-*`.
- The event ports are static TypeScript. Offline generators, parser ASTs, source audits, atlases and local
  recording material remain ignored under `.tools`, `extracted` and `public/generated`. No installed package changed.
- Keep the required `HammerSceneScripts`, `HammerDrawScripts` and `HammerProjectileScripts` boundaries.
  Existing source tests mock those child-script protocols explicitly; they do not establish real Chapter 4
  HP/armor accounting, writer behavior, menu control or a full playable victory/defeat path.
- Source details: Chapter 4 Draw does not advance hurt timing; Step does. CleanUp retains party slot zero,
  clears slots 1/2, then appends Susie and Ralsei without deduplication. Preserve that event behavior; inspect
  the full ending/room lifecycle before deciding whether party normalization belongs elsewhere.
- `sprite_set_offset` updates a runtime-local sprite table and Canvas metadata, preserving shared atlases.
  New contexts preserve deferred destroyed IDs without copying every instance for every projectile.
- The test-only original-event adapter now shares fog across nested script calls and compares native
  boolean/number values consistently. The browser combination test caught numeric 0 versus literal false
  in the shield-radius branch; unit projectile fixtures now use the real numeric source flags too.
- Private source edge cases: debug pattern 5.5 reads unset local `prev`; dialogue states 31/32 read absent
  `dialogue_string33/34`. Normal source turn selection skips these. Tests require the corresponding errors.
- Verification: the final focused run passed 860 comparisons; the broader non-parity run passed 2765 tests
  with 57 skipped. Typecheck and the production build pass. Nine headless browser tests pass, covering the
  three new components, lowercase/uppercase keyboard-only flow and existing Canvas rendering checks.
  Browser body/shield/spear components have no missing sprites. Correct-direction blocking and the opposite
  direction's damage callback both work. Those are component fixtures, not native full-battle acceptance.
- Next: remaining spear child actors (green switch/teleports/hammer/box/bell families), Rude Buster reflection
  actors, then full Chapter 4 core integrations. Controller/hero/writer differ substantially from Chapter 3;
  spell 11 is OKHeal, not Chapter 3 ULTRAHEAL. Damage has Hammer's gothitlastturn update; items 60-63 and
  game over also need their Chapter 4 source versions. Chapter 4 generated assets exist locally only.
- Public release remains source `94f61ca` / Pages `57f2a04`. Do not deploy this incomplete battle.

### 19m. Hammer full browser integration (2026-10-28)

- The new Chapter 4 host binds the static enemy/shield/projectile events to 55 child actor families,
  the type-250 sine stream, source party/controller/menu/writer/damage parts and real Canvas surfaces.
  Main now lazy-loads Chapter 4; encounter 160 has the solo Susie public entry. Other Chapter 4 bosses stay gated.
- Interaction acceptance covers all 21 source-selected turn queues, keyboard item selection/theft and command
  lockout, growing OKHeal/FULL, timed Rude Buster hit-back, both source endings, damage/game over, Retry/Give Up,
  and persistent justice dialogue history. The source ending freezes scoring before its presentation/party cleanup.
- Keep the native empty-character stats: HP 200, max HP 250, AT 10, DF 2, MAGIC 0. The return shot reads the
  corresponding unused battle slot. Numeric target resources 1281/1436 are object selectors, not instance IDs.
- Sound resource discovery includes motor_* as well as snd_*. The Chapter 4 atlas/text/sound bundle and
  gerson_theme_intro music are part of the Pages allowlist. Public builds exclude original packages/raw GML.
- Canvas implements alpha-only rectangle masks on opaque presentation targets and shd_linear_alpha's actual
  texture/vertex alpha formula. Pixel tests and source actor graph tests cover these operations.
- A fresh narrow review found no active-path P1/P2 issue; its FULL indicator finding was reproduced and fixed.
  Private debug patterns and Sound of Justice-only branches remain named unsupported operations. Do not enable
  those encounters by assuming their shared actors prove readiness.
- This is source-event/component and full browser-host acceptance, not a complete native frame replay of the fight.
  Do not claim 100% audiovisual/entire-equipment parity. Follow-up validation can add native recordings.
- Publication status is recorded after the final verification/deployment below; prior checkpoint 19l is historical.
- Final verification: 3345 non-parity tests passed, 57 skipped; a subsequent affected-contract run passed
  203 tests. Twelve headless browser checks and 55 tool tests passed. Typecheck and production build passed.
  Browser actor fixtures reported no missing sprites; sampled p95 Step+Draw times were 2.5/8/11.3 ms for
  source turns 5/10/20 on this machine (not a guarantee for all hardware).

### 19n. Public startup contracts and practice correction (2026-10-28)

- The first Hammer publication afbfc5e / Pages fdc774e had a setup binding defect: native Other 22 was
  exposed as user2 rather than user12. The common controller calls user12, so monster positions and stats
  remained at their reset values. MISS and enemy balloons appeared at the origin. Correct the event mapping
  (Other 21/22/23 -> user11/12/13); never compensate by moving the text renderer or special-casing its coordinates.
- Added actual public EngineBattle launch contracts across all 26 source routes: independently evaluated source
  monster HP/AT/DF/name, nonzero finite target positions, party/auto/status/menu values and idle drawing.
  Knight's concealed name and Weird Noelle's ThornRing idle drain are intentional source behavior.
- New real practice choices: Hammer's 19 distinct normal queues (excluding debug-only source patterns), and
  Weather's 14 source special/forecast/favored-side choices. Source box/heart/timers/reset own completion;
  practice adapters do not change HP or invincibility and never synthesize a scored victory.
- Preparation/keyboard UI tests now select and launch both new practice lists. Public Hammer browser tests
  inspect the actual MISS draw coordinates, rather than only checking that no exception was thrown.
- Scoring freeze, Rude hit-back, item theft, both endings and defeat/Retry/Give Up tests remain part of Hammer's
  real-host acceptance. Native full-frame replay parity is still a separate validation limit.

### 19. Remaining work

- The requested General chat and shell scene refactor are complete; see 19h.
- Further battle/chapter/UNDERTALE content is separate work. Existing public scores remain client-reported,
  and chat limits are per anonymous identity; neither system claims server-replayed gameplay or global moderation.

## 6. Where things are

| What | Where |
| --- | --- |
| Runtime (instances, events, draw order, strict reads) | `src/remake/gm/runtime.ts` |
| Maths, colours, sprites, collision | `src/remake/gm/math.ts`, `graphics.ts`, `sprites.ts`, `collision.ts` |
| Shared battle objects (soul, bullets, darkener, shake, damage writer, scr_damage) | `src/remake/deltarune/battle.ts` |
| Shared controller and tension bar | `src/remake/deltarune/controller.ts` |
| Chapter 2 controller menu, HUD and scripts | `controller-menu2.ts`, `controller-chapter2.ts`, `controller-script-parts.ts` |
| Heroes, FIGHT bar, spells, items | `src/remake/deltarune/party.ts` |
| Writer, faces, balloons, scr_battletext | `src/remake/deltarune/writer.ts` |
| Enemy template | `src/remake/deltarune/enemy.ts` |
| Chapter rules, hooks | `src/remake/deltarune/rules.ts` |
| Chapter 2 helpers and objects | `deltarune/chapter2*.ts`, `yellow-soul.ts` |
| NEO | `src/remake/bosses/spamton-neo/neo.ts` (enemy), `body.ts` (Draw), `chooser.ts`, `vines.ts` |
| NEO attack controller and flying heads | `src/remake/bosses/spamton-neo/bullet-controller.ts`, `flying-heads.ts` |
| NEO support and later attacks | `src/remake/bosses/spamton-neo/support.ts`, `walls.ts`, `wireheart.ts`, `phonecall.ts` |
| NEO phone hands and spread shot | `src/remake/bosses/spamton-neo/phonehands.ts` |
| NEO face, lasers, finale and battle presentation | `src/remake/bosses/spamton-neo/face.ts`, `lasers.ts`, `finale.ts`, `battle-scene.ts` |
| Hosts | `src/remake/host/engine.ts` (Chapter 1), `src/remake/host/neo.ts` (Chapter 2) |
| Parity helpers | `tests/parity/reference.ts` |

## 7. Deploy (only when asked)

1. In the source checkout, fetch origin/gh-pages **before** building. Asset retention reads that local ref.
2. Run npm run build:pages. If the current local game bundles have already been regenerated and verified,
   typecheck plus vite build --mode pages and node tools/build-pages.mjs uses those same verified bundles.
3. In .tools/gh-pages-deploy, fetch and fast-forward origin/gh-pages. Copy dist-pages into that worktree.
   Retain the existing clips directory (14 preview files); it is not generated by build:pages.
4. Stage an explicit dist-pages file allowlist plus clips. The release index should omit superseded files except
   the prior release chunks selected by pages-asset-retention.mjs. Do not recursively delete deployment folders.
5. Review the staged tree, commit, and push gh-pages. Check the Pages build status and resulting main script hash.
6. Verify both fresh public launches and an old-index lazy Knight launch. Keep private native packages,
   recordings, extracted sources and bytecode outside the publication.

## 8. Working with the owner

- When a lot of code changes, say what each change found or fixed. The owner asked once whether everything was
  being rewritten. It was not: the fixes were targeted, and the new full-state test is what found them.
- Do not steal window focus. The recorder runs headless.
- Restart the dev server after new files appear in `public/generated`. Otherwise Vite serves `index.html` for them.

### 19o. Hammer fixes, boss object audit and Chapter 3/4 box nine-slice (2026-11-01)

- Hammer's battle music is `ch4_extra_boss` (obj_dw_church_arena sets global.batmusic); `gerson_theme_intro` is the cutscene track.
- The reflected Rude Buster hit-back froze the battle: `obj_oflash_gerson_buster` was an unported stub whose create throws. Also ported
  `obj_shakedirectional`, `obj_gerson_animation`, `obj_arrow_long_particle`. `tests/boss-object-audit.test.ts` now fails if any object a
  boss port creates is still a stub; add new bosses to its `BOSSES` table.
- Susie's heal showed "Heal" at 255 TP because flag 850 was 0; the arena follows the piano puzzle (flag 850 = 7), set in the Hammer battle
  setup, which restores OKHeal at 212.5 TP.
- Chapter 3 and 4 `sprites.json` had been exported before nine-slice metadata was kept (Chapter 2 was fixed in section 11), so the Knight's
  non-square boxes had thick side borders. Re-exported both with `tools/utmt/export-sprites.csx` (LL_EXPORT_DIR per chapter, read-only on
  data.win) and rebuilt their remake bundles. Chapters 1 and 5 exports still lack it; redo them the same way before porting bosses that use
  non-square boxes. `tests/box-nine-slice-bundles.test.ts` guards the generated bundles when present.

### 19p. Pink, Flowery and compiled chapter code (2026-12-26)

- Encounters 224 and 225 do not use hand ports. `tools/compile-chapter.mjs 5` parses the extracted GML (`tools/gml-compiler/parser.mjs`),
  follows what the entry points in `tools/gml-compiler/chapter5.json` create and call, and writes plain JavaScript to
  `public/generated/remake/ch5/battle.js` (git-ignored). There is no interpreter at run time. `src/remake/source/` is its library:
  `language.ts` (GML semantics), `engine.ts`, `drawing.ts`, `sound.ts` (engine functions), `chapter.ts` (installation).
- `src/remake/host/source-battle.ts` runs the game's own `scr_gamestart`, equipment scripts, `scr_encountersetup` and controller, and
  `EngineBattle` hosts it. To add another encounter of a compiled chapter: a `SETUPS` row, an `encounters.ts` row, and its objects in the JSON.
  The Chapter 5 closure already contains Netskie, Terakota, Aqua, Orange, Green, Blue, Yellow and Seth; none of them has been played yet.
  Chapters 3 and 4 parse with the same tool but have no JSON configuration.
- The compiler fails on engine functions, object events or scripts without a counterpart. Assets the code names by number or in text are
  collected by the names they are assigned to; `tests/source-battles.test.ts` fails if a drawn sprite is missing from the bundle.
- `source-graphics.ts` adds the colour shaders, fogged regions and hole-cutting blend states; `tower-stage.ts` draws Flowery's tower in WebGL.
- Flowery goes on where the game does: `rooms` in `chapter5.json` compiles whole rooms, `chapter.enterRoom` performs the room change
  (persistent instances stay, Room End / Clean Up, Pre-Create, Create in placement order), and the battle continues up the tower
  (`room_dw_fcastle_flowerclimb`) and in the last dash (`room_dw_fcastle_flowerydash`). It is won at `room_dw_post_flowery_battle`; both
  answers to the final prompt lead there, as in the game. Walk-ins and the overworld return are not included.
- `tools/utmt/export-scene-data.csx` writes the dash room's tile maps, tile sets and the animation curves (`scene-data.json`);
  `source/layers.ts` gives rooms their layers; `host/shader-stage.ts` runs the screen-dependent shaders in WebGL. Run
  `node tools/prepare-linux.mjs --extract-only` again if `extracted/` predates these exports (room layout, object persistence, scene data).
- `bbox_right`/`bbox_bottom` read one less than the runtime's exclusive edges (collision compatibility mode). `source/language.ts` does this.
- Practice (`host/source-practice.ts`): the enemy is taken to the story point and picks the attack with its own turn event; the climb and
  the dash are practice entries too.
- There is no native recording for either battle, so nothing was compared frame by frame with the running game: verification is strict-mode
  play to victory over several seeds, random commands, defeat and retry, every practice entry, and inspected frames.
- Audio handles from the host start at 1 and collided with GameMaker sound numbers, so `snd_stop(handle)` stopped another sound and dash loops
  stacked. The game now sees them moved up by 1e6. Sound is attached before the first Create event in every engine battle.
- Restart the dev server after rebuilding a bundle with new sounds (Vite serves index.html for them: "Unable to decode audio data").

### 19q. Audit of the released bosses (2026-12-26)

- Fixed: missing `scr_anyface` lines (Berdly and Queen ACTs threw), Chapter 4's RottenTea softlock, music of encounters 57, 58, 62, 82 and 83,
  the Dojo backdrop, assets named in parts (`snd_boxing_round1-3`, `snd_queen_hoot_1-2`, `snd_tv_voice_short_2-9`, `spr_rotating_sprite2`,
  `spr_berdly_coaster_feather`, `spr_face_sB-sD`), Jevil's final rumble, the recruit counter's font, music pitch, and music restarting after a
  pause or mute while the game held it.
- Second pass: two auditors compiled Chapters 1-4's own GML with the Chapter 5 tool and ran it beside the ports with the same seed and keys
  (`.tools/audit-2026-12-26/orc.ts`, local only; findings F1-F23 in `SONUC.md`, E1-E4 in `eq/SONUC-EQ.md`). Fixed: crashes on Pacify against
  the coaster Berdly, on a frozen Werewire and on violent victories in Chapters 3 and 4, on Kris down in the weird Berdly battle; Elnina's mascots hitting the
  whole party; the Hammer's bag and its minimum damage; held C hurrying text; the weird Berdly ending; ACTs lost on a retry against the King;
  Clover's spare; texts, spell costs and sound levels. Regression tests: `tests/boss-audit-fixes.test.ts`.
- Follow-up fixes from the second pass and live browser testing:
  - F3 (King, bullet type 34): verified against the official GameMaker manual — on non-HTML5 runners, dot-assignment through an object id
    (`arg0.damage = ...` with `255`) writes to every active instance of `obj_skychain`. Updated `king/sky.ts` and `tests/remake-king.test.ts`.
  - E7 (NEO rage softening): added `BattleHooks.onGameOver`; `spamtonNeo` (inherited by `weird.ts`) increments `tempflag[37]` on defeat, and
    `session()` carries it across retries so rage attack scaling softens after 2/4/6/10 losses.
  - E8 (Hammer rematch): `hammerHooks.onGameOver` increments `flag[853]` on defeat and `ch4-160`'s `sessionFlags` carries it across retries
    so rematches skip turn 0's opening while keeping the intentional Game Over / Retry screen.
  - E9 & E10 (Dojo `ch2-71` and `ch2-89`): set `storyFlags: {35: 1, 37: 1, 38: 1, 61: 1}` matching `obj_fusionmenu_Step_0`; `gameOver`
    handles Chapter 2+ `flag[35] === 1` by ending the turn with `flag[36] = 1` and `flag[39] = 1` instead of entering `room_gameover`;
    `EngineBattle` treats `flag[36] === 1` as `'defeat'` with no leaderboard score (fixing both three quiz strikes in `ch2-89` and zero-HP
    defeats in `ch2-71`/`ch2-89`).
  - E11 (`flag[1045]` session scope): moved persisted flags from global `SESSION` to per-encounter `sessionFlags` on `ch3-115` and `ch4-160`
    so `ch3-113` (Lanino & Elnina) resets UltraHeal growth on normal `scr_tempload` retries.
  - Compiled-battle audio silence: `AudioManager.stop()` and an empty `playMenu([])` now clear `paused`, fixing silent music and SFX in
    Chapter 5 battles (`ch5-224` Pink, `ch5-225` Flowery) after window blur, pause/leave, or practice/defeat transitions.
  - Default equipment of Chapters 2-4: kept as-is (no starting armor, base weapons) at the owner's explicit request (2026-12-26).
  - Parity suites without local recordings: `remake-chapter2-bosses-parity`, `remake-clover-dojo-parity` and `remake-roaring-knight-parity`
    now skip cleanly when `.tools/oracle/` is absent instead of failing with "No test suite found".
  - Pages build (`tools/build-pages.mjs`): carries UNDERTALE theater sprites, `ut-font.png`, `menuMusic` and `mus_gameover.ogg` from
    `origin/gh-pages` when UNDERTALE is not extracted on the build machine.
- Verification: `tsc --noEmit`, `npm run test:tools` (55/55), `npm run build`, `vite build --mode pages` + `node tools/build-pages.mjs`
  (`index-CLKRZaDX.js`, 11 carried UNDERTALE assets, 18 retained previous chunks), full `vitest run` (150 passed / 17 skipped files; 3438
  passed / 105 skipped tests, 0 failed), 24 Playwright browser tests (battle-end, Chapter 2 bosses including Dojo `ch2-89` defeat, Clover Dojo,
  Hammer engine, practice flows, Pink and Flowery) and a Chromium smoke check on `dist-pages/play/` all passed.
- Left alone: F21 (`snd_bomb` at 0.7 instead of 0.49 in NEO). The comparison runs on this project's runtime, so a fault of the runtime itself
  would not show. Drawing was not compared. Frame-by-frame native recordings remain Windows-only.

### 19r. Remaining Chapter 5 encounters (2026-12-29)

- Unlocked all remaining seven Chapter 5 bosses on the compiled Chapter 5 pipeline (`src/remake/host/source-battle.ts`, `encounters.ts`,
  `source-practice.ts`, `tools/gml-compiler/chapter5.json`):
  - `ch5-206` Netskie (`room_dw_cliff_netskieclimb`, `rakuichi_buster_wip`, `flag[9]=1`, 4 practice patterns)
  - `ch5-207` Terakota (`room_dw_fcastle_terracotta_encounter`, `rakuichi_buster_wip`, `flag[9]=1`, 5 practice patterns)
  - `ch5-220` Aqua (`room_dw_garden_aqua`, solo Kris `[1]`, `special: 3`, `miniboss_new_section_idea_wip`, increments `tempflag[51]`, 4 practice patterns)
  - `ch5-221` Orange & Green (`room_dw_fcastle_green_orange_battle`, `special: 3`, `miniboss_new_section_idea_wip`, 4 practice patterns including both finales)
  - `ch5-222` Blue & Yellow (`room_dw_fcastle_yellowjail`, `special: 3`, `miniboss_new_section_idea_wip`, 4 courtroom trial cases playable to victory, 4 practice patterns)
  - `ch5-223` Seth & Aqua (`room_dw_cliff_sethaqua_battle`, `special: 3`, `miniboss_new_section_idea_wip`, 8 practice patterns)
  - `ch5-229` Netskie Foxhunt ambush (`room_dw_fcastle_foxhunt`, `rakuichi_buster_wip`, `flag[9]=1`, 5 practice patterns including Fox & Aqua knife fan)
- Fixed four real compiler/runtime/UI issues surfaced during strict-mode and browser testing:
  1. `startSourceBattle` set `global.encounterno` before `scr_gamestart`, which overwrote it to `1`; moved it after `scr_gamestart_chapter_override`
     so multi-encounter checks (`220`, `222`, `223`, `229`) activate their real variants (`obj_aqua_enemy` Seth mode, `obj_netskie_enemy` Foxhunt ambush, `obj_yellow_trial_manager` menus).
  2. `tools/compile-chapter.mjs` and `tools/build-remake-assets.mjs` missed non-`snd_`-prefixed sounds (`punch_ish_1`) and numeric sound IDs passed
     indirectly via `c_customfunc` / `scr_script_delayed` (`snd_flowery_voiceclip_with_your_powers_combined`, `snd_flowery_voiceclip_hoo`, `snd_whack_absurdlyloud`).
  3. Added `rakuichi_buster_wip` to `tools/build-assets.mjs` and `tools/build-pages.mjs`, and faded `g.batmusic[3] ?? g.batmusic[1]` in `obj_endbattle` (for `ch5-222`).
  4. `BossDeck` selection now calls `updateControls()` synchronously in `src/main.ts`, preventing a 1-frame stale practice dropdown when switching bosses.
- Verification: `tsc --noEmit`, `npm run test:tools` (55/55), `tests/remake-encounters.test.ts`, `tests/preparation-party.test.ts`,
  all 22 `tests/source-battles.test.ts` tests (strict-mode victory + zero missing sprites/sounds + all 9 practice suites + defeat/retry + music),
  and all 20 Playwright tests in `source-battles.spec.ts` & `new-boss-practice.spec.ts` (with all 7 new boss screenshots visually inspected).

### 19s. Remaining Chapter 4 encounters (2026-12-29)

- Unlocked all five remaining Chapter 4 bosses on the compiled Chapter 4 pipeline (`tools/gml-compiler/chapter4.json`,
  `src/remake/host/source-battle.ts`, `encounters.ts`, `source-practice.ts`) while keeping `ch4-160` Hammer of Justice untouched on its
  hand-ported `chapter4-bosses` + `CanvasGraphics` path (`src/main.ts` routes dynamically via `resolveSourceSetup(record.id)`):
  - `ch4-174` Jackenstein (`room_dw_church_jackenstein`, `special: 3`, `pumpkin_boss`, 11 practice patterns covering Ghost Houses I-IX, Unleash chase, and Final Ghost House)
  - `ch4-175` Titan (`room_battletest` so `obj_titan_enemy` spawns `obj_titan_platform`, `special: 1`, `titan_battle` + `mus_knightthought` + `oldman_helps_out`, `victoryRoom: 'room_dw_churchc_insidetitan'`, 11 practice patterns)
  - `ch4-177` Titan Spawn (`room_dw_churchc_titanclimb1_post`, `titan_spawn`, 3 practice patterns)
  - `ch4-178` Lanino & Elnina Dojo rematch (`room_dw_castle_dojo`, `special: 3`, `battle`, `flag[35/37/38/61] = 1`, 6 practice patterns)
  - `ch4-183` HolywaterCooler / Miss Mizzle (`room_dw_church_holywatercooler`, `ch4_battle`, 4 practice patterns)
- Compiler and runtime gaps fixed during strict-mode playtesting:
  1. `tools/compile-chapter.mjs`: expanded `spriteSources` to track variable names passed as `args[0]` to `draw_sprite*` / `sprite_get_*`
     (capturing Lanino & Elnina rematch's numeric body-part sprite IDs: `head`, `chest`, `hairtufts`, `leftarm`, `lefthand`, `legs`, `rightarm`, `shoulders`, `skirt`, `waist`).
  2. `tools/gml-compiler/constants.mjs`: added `audio_falloff_*` constants (`audio_falloff_linear_distance`, etc.).
  3. `src/remake/gm/runtime.ts` & `src/remake/source/chapter.ts`: initialized standard GameMaker built-in instance fields `persistent` and
     `path_index`/`path_speed`/`path_position`/`path_positionprevious`/`path_scale`/`path_orientation`/`path_endaction` (fixing `scr_doom` in `ch4-178` and `obj_gh_fireball_square` in `ch4-174`).
  4. `src/remake/gm/collision.ts`: implemented precise pixel-mask `lineMeets` (Liang-Barsky clip + 0.5px mask sampling), fixing `collision_line` against precise masks when `obj_ghosthouse_jackolantern` catches the heart.
  5. `src/remake/gm/paths.ts`, `src/remake/source/engine.ts`, `drawing.ts`, `layers.ts`, `sound.ts`: added `path_clear_points`, `path_get_point_x/y`, `logn`, `os_get_region`, `colour_get_red/green/blue`, `draw_triangle_color/colour`, `surface_get_target`, `draw_tilemap`, `audio_listener_position` tracking, `audio_listener_orientation`, `audio_falloff_set_model`, and distance-attenuated `audio_play_sound_at`.
  6. `src/remake/host/source-battle.ts`: expanded `global.tempflag` to 128 slots so Jackenstein's `tempflag[100]` (`ScaredyCat` unlock check) stays in bounds.
  7. `src/remake/host/engine.ts`: compiled `obj_endbattle` completion now uses `this.battleResult()` so `ch4-178` Dojo defeat (`flag[36] === 1`) reports `'defeat'` without entering `room_gameover`.
  8. `tools/build-assets.mjs` & `tools/build-pages.mjs`: included `pumpkin_boss`, `titan_battle`, `titan_spawn`, `ch4_battle`, `mus_knightthought`, `oldman_helps_out` and merged `compiled.music` from both Chapter 4 and Chapter 5.
