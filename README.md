# UnderRune

**[Play the browser demo](https://kaanalper.github.io/UnderRune/play/) · [Project and development previews](https://kaanalper.github.io/UnderRune/)**

A DELTARUNE fan project with a theater intro, a boss card deck, party preparation and browser boss battles. The public demo includes all 48 encounters across Chapters 1–5 (plus individual attack practice patterns for every turn-based boss). The local development app also runs battles using the installed game's code and files. Built as a graduation project, with [shadowcrystal.dev](https://shadowcrystal.dev/) as the reference experience.

> Fan project, not affiliated with Toby Fox or DELTARUNE. The source branch excludes extracted art, audio and game packages. The browser implementation includes selected decoded GML events. The Pages demo includes selected sprites and music, credited to Toby Fox; full game packages and native bytecode are excluded. Playing the public demo requires no installation. Local development requires your own installed copy.

## Public demo

Press **PLAY**, choose the DELTARUNE remote, connect through the TV, and select any chapter (1–5). Browse the cards with left/right or swipe, or use Find a boss. All 48 catalog encounters are playable in the browser: all eight Chapter 1 encounters, all fifteen Chapter 2 encounters (including Tasque Manager, Werewerewire, Mauswheel, Spamton, Spamton NEO, Rouxls, Queen, Berdly, the Dojo rematches, Sweet Cap'n Cakes and GIGA Queen), all ten Chapter 3 encounters (Lanino & Elnina, Rouxls, Roaring Knight, Tenna, Board 4 Tenna, Shadowguy & Tenna, Zapper & Tenna, Lanino & Elnina rematch, ERAM and Susiezilla: Tenna), all six Chapter 4 encounters (Hammer of Justice, Jackenstein, Titan, Titan Spawn, Lanino & Elnina Dojo rematch and HolywaterCooler), and all nine Chapter 5 encounters (Netskie, Terakota, Aqua, Orange & Green, Blue & Yellow, Seth & Aqua, Pink, Flowery and Netskie's Foxhunt ambush). Choose Prepare party, equip weapons and armor, pack your bag, then choose START BATTLE. Characters appear on the left and the bottom menu offers FIGHT, ACT/MAGIC, ITEM, SPARE and DEFEND. Enemy turns return to the command menu. Prepared usable items can be consumed in battle. PRACTICE launches an individual attack pattern for every turn-based encounter (continuous action-room bosses ERAM and Susiezilla launch directly via START BATTLE).

`npm run build:pages` builds the public app under `dist-pages/play/` and the landing page at `dist-pages/index.html`, using an explicit asset allowlist. Deploy this output over the existing `gh-pages` branch while preserving its `clips/` directory. Local previews can enter public mode with `?demo=1`.

## What it does

- **Theater intro:** a big CRT on a stage split between UNDERTALE (red curtain, warm light, Frisk) and DELTARUNE (blue curtain, green-tinted light, Kris). Pressing a side's remote turns the TV on and sweeps that side's theme across the stage. UNDERTALE shows its logo with *coming soon*; DELTARUNE connects to the device.
- **Device room and boss select:** 48 source encounter records (main, secret and minibosses), grouped by chapter in a playing-card deck. The unused Clover/Hathy encounter 15 is excluded. A source record may be an alternate or unused encounter; inclusion does not establish normal story reachability.
- **Battle preparation:** after choosing a boss, a side panel lets you equip weapons and armor on each character and fill the 12-slot item bag. Every piece of equipment and every item, with its name, description and stats, is read from the game's own data.
- **Public battles:** TypeScript ports of the game's controller, party, writers and supported enemies run on a browser GameMaker runtime subset, including queued commands, per-character timing lanes and source enemy attacks. Native frame recordings verify selected gameplay traces.
- **Local original battles:** with native launchers installed, the battle runs the original bytecode from the game's `data.win` on the open-source [Butterscotch](https://github.com/ButterscotchRunner/Butterscotch) GameMaker runner (WebAssembly).
- **Outcome:** victory and defeat are detected; won battles are marked in the menu.
- **Source practice:** Jevil's separate practice mode (`PRACTICE [T]`) uses the source attack objects. Without a local native profile, supported encounters run on the source engine; unsupported encounters keep preparation previews with launch disabled. The former generic approximation engine has been removed.

## Requirements

- Windows 10/11, [Node.js](https://nodejs.org/) 24+, Git
- DELTARUNE installed through Steam (default path `C:/Program Files (x86)/Steam/steamapps/common/DELTARUNE`; set `DELTARUNE_DIR` if yours differs)
- Optional: UNDERTALE through Steam for the theater's Frisk, logo and font (`UNDERTALE_DIR`); without it the theater uses text
- About 3 GB of free disk space (extracted data, launchers and build tools all stay inside the project)

## Setup and running

```powershell
npm install
npm run prepare:game    # inventory, sprites and code from the game (read-only)
npm run prepare:source  # collision masks, equipment and supported browser source battles
npm run setup:native    # optional: original runtime build and chapter launchers for local verification
npm run dev             # http://127.0.0.1:5173
```

The first `setup:native` run downloads and builds Butterscotch with a project-local Emscripten. All generated files are covered by `.gitignore`.

On Linux, `npm install` followed by `npm run prepare:linux` does the extraction and asset builds (Steam's usual folder, or `DELTARUNE_DIR`); the native runtime and its recordings remain Windows-only.

Chapters 3, 4 and 5's compiled battles run on each chapter's own battle code: `tools/compile-chapter.mjs` compiles it from your installation into `public/generated/remake/ch<N>/battle.js`, which stays out of the repository like the sprites (Chapter 3's Lanino & Elnina and Roaring Knight, and Chapter 4's Hammer of Justice, keep their hand-ported engines).

## Controls

| Key | Action |
| --- | --- |
| Arrow keys | Move and navigate menus |
| Z / Enter | Confirm |
| X / Shift | Cancel / move slowly |
| C | Menu (in game) |
| P | Pause |

On touch screens, a d-pad and Z/X buttons appear.

## Verification

```powershell
npm test               # unit tests (engine, preparation, bridge)
npm run test:tools     # extraction, catalog and party tests
npm run test:e2e       # end-to-end in the browser, including original Jevil, Lancer and Clover battles
npm run audit:native   # opens the catalog encounters one by one; screenshots and runtime diagnostics in .tools/native-census/
```

## Known limitations

- Battles start from the game's test room instead of from inside the story, so the cutscenes before and after a battle do not play (except where the battle's own intro is the scene: Jevil, ERAM (the Shadow Mantle battle) and Susiezilla).
- Character stats are each chapter's starting values.
- Butterscotch is an independent re-implementation of GameMaker. A few platform-specific calls, such as fullscreen and display size, have no browser equivalent; they do not affect battles and can be inspected with `?debug`.
- The public version includes all Chapter 1 encounters, the available Chapter 2 battles listed above and the Roaring Knight. NEO runs archived enemy, attack, yellow-soul and coaster events, with Chapter 2 commands and items. It enters at the battle scene after the world introduction and ends before postbattle world dialogue. Normal attack variants, ACTs and both endings are exercised in the integration tests. Full visual, sound and equipment-ability parity remains under verification; these checks do not establish identical behavior across every original game scene. Side-B NEO is unavailable.

## Credits and licenses

- UNDERTALE and DELTARUNE © Toby Fox. Sprites and music in the public demo retain their original authorship; they are not covered by the project's code license.
- [Butterscotch](https://github.com/ButterscotchRunner/Butterscotch): AGPL-3.0. Our changes are published in `runtime/patches/browser-compat.patch`.
- [UndertaleModTool](https://github.com/UnderminersTeam/UndertaleModTool) / Underminers Team: data extraction and launcher builds.
- [GameMaker HTML5 runtime](https://github.com/YoYoGames/GameMaker-HTML5): Apache-2.0 (compatibility experiments).
- Interface reference: [shadowcrystal.dev](https://shadowcrystal.dev/) / RADI0.
