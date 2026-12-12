# Scary Villa

A first-person 3D horror game that runs in the browser. You're trapped in an old villa. Find 3 keys and escape through the front door, but **she hears every sound you make**.

## Run

```bash
python3 serve.py
```
Then open http://localhost:8770. `serve.py` is a tiny static server with caching turned off, so your edits show up when you reload. Three.js loads from a CDN, so there's nothing to install or build. Any static host works too, including GitHub Pages.

## How it plays
- **Story mode: "The Ashgrove Inheritance".** You return to the mansion where your little sister Lily vanished twenty years ago, during a game of hide-and-seek. The story is told in five chapters (*Arrival*, *The Nursery*, *What the Walls Remember*, *The Chapel*, *Her Room*):
  - Each chapter has objectives, letters and diary pages to find, and a journal (J) for re-reading them.
  - Locked rooms open as the story progresses, and scripted scares play out along the way, like a music box that plays itself and the family appearing at the dinner table.
  - The ghost escalates from only watching you to hunting you for real.
  - There are two endings, and the game saves your progress at the start of each chapter.
- **Endless mode:** the original game: find three keys and escape.
- **A two-floor mansion in a storm.** A grand three-lane staircase rises from the foyer to an upper gallery, and two narrow servant stairs connect the wings. Lightning flashes through the windows and thunder rolls a moment later.
- **The 3 keys** are hidden across both floors (at least one on each), in different places every game.
- **Noise = danger.** Walking makes a little noise, running makes a lot, and sneaking (C) is almost silent. The noise meter shows how loud you are. Sound carries between floors, but much more weakly.
- **Things that make noise:**
  - **Vases** smash (very loud).
  - **Creaky boards** creak. Look for broken planks. The stairs creak too.
  - **Bottles** get kicked and roll away unless you sneak.
  - **Broken glass** crunches on every step.
  - **Puddles** splash.
  - **Squeaky toys** squeak when you step near them.
  - **Suits of armour** come crashing down if you brush past them. Sneak by.
  - **Wind chimes** hang low enough that you have to duck (sneak) to pass under them silently.
  - The **piano** is deafening if you play it or run into it.
  - **Grandfather clocks** chime now and then.
  - **Telephones** ring out of nowhere, and she comes to answer. Get there first and pick it up.
- **Lures:** wind up a **gramophone** or a **music box** and it plays for a while, drawing her to it while you sneak somewhere else.
- **Throw things:** pick up bottles, tin cans and books (E) and throw them (G or right-click, THROW on phones). She goes to where they land: bottles shatter loudly, cans clatter and bounce, books thud. Cans and books can be picked up again.
- **Listen at doors:** hold E (or hold USE) at a closed door to press your ear against it. The world goes muffled, her sounds get louder, and a line of text tells you how close she is, and which side of the door she's on.
- **Peek:** hold Q or R to lean around corners. Only your head shows, so she has to be closer to spot you.
- **Hints:** press H (HINT on phones) to see where she is for 6 seconds: which room she's in, an arrow, how far away she is, which floor she's on, and her position on the mini map. The label under the mini map shows which room you're in. You get 1 free hint every game.
- **Coins and the store:** gold coins are scattered around both floors (16 per floor). You also earn 5 per key and a bonus for escaping, with more for faster escapes. Coins are saved in your browser between games, even ones where you get caught. Spend them in the store on the start, game-over and win screens:
  - **One-use items:** extra hints, a firecracker to start the game with (it bangs for 4 seconds, a lure she can't resist), an old floor plan that reveals the whole map, and a protective charm that saves you from being caught once.
  - **Permanent upgrades:** soft slippers (quieter footsteps), iron lungs (run longer), a long-life battery and a wide flashlight lens.
- **Flashlight battery:** your light drains over about three minutes, then dims, flickers and dies. Batteries (glowing green dots on the mini map) top it up.
- **Other horrors roam the house.** They rarely hurt you, but they give you away to *her*:
  - **The Physician** patrols with his lantern and rings his bell if he sees you.
  - **The Girl** appears at the edge of your light, giggles and runs. Get too close and she screams.
  - **The Crawler** drags itself through the dark. If it reaches you, it holds you in place and wails.
  - **The Faceless** only moves when you aren't looking at it.
- When she hears you, she whispers or hisses and comes to check, taking the stairs if she has to. If she **sees** you, she screams and chases you.
- Your **flashlight** helps you see, but she can spot it from much farther away.
- **The chapel** (upstairs, through the sewing room) is a **safe room**: close its door from the inside and it bolts. She can't get in. She'll pound on the door for a while, then give up.
- **Wardrobes and built-in closets** let you hide. If she watched you get in, she'll drag you out.
- The **mini map** (M) shows the floor you're on and reveals rooms as you explore them. When she's close, a solid dot means she's on your floor and a dashed ring means she's above or below you.
- **Graphics: Low / Medium / High** (start screen; phones default to Low). Low renders at 0.75× resolution with no shadows, fewer lights, simpler textures, shorter view distance and only the key props, about 5× fewer draw calls than High. If the game runs slowly, it suggests switching to Low.
- **Sound on/off:** use the speaker button on the start screen, the pause screen or the in-game HUD, or press N. Your choice is remembered.
- **Voices of the house:** the dead of Ashgrove talk to each other in nearby rooms ("Did you hear that?" "Someone is in the house."), react when you're loud, hide or get chased, and replay memories in story mode. They come from the right direction in 3D, with subtitles. Press V to turn them on or off.
- All audio is generated with Web Audio (no audio files). It's 3D positional, so use headphones.

## Files
- `js/map.js`: one ASCII grid per floor, with a legend explaining the symbols and the stair rules. Edit it to redesign the mansion.
- `js/main.js`: world building, floors and stairs, player, AI (hearing, sight, pathfinding across floors), noise makers, storm, HUD and mini map.
- `js/lady.js`: the procedural fallback ghost.
- `js/audio.js`: all the procedural sound effects.
- `js/textures.js`: wallpaper, floor, wood and paintings, all drawn with canvas.
- `assets/ghosts-hooded-horror-woman.glb`: the ghost model (rigged, with a run animation).
- `assets/textures/`: 1K photo textures (colour, surface detail and roughness maps).
- `assets/models/`: furniture and hidden-horror props; `js/props.js` says where each one goes.

## Credits
- Voices recorded with [ElevenLabs](https://elevenlabs.io). To re-record or add lines: put `ELEVENLABS_API_KEY=...` in a `.env` file (git-ignored) and run `npm run voices`. Lines live in `js/voices.js`.
- Furniture and props from Sketchfab, all licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (textures shrunk to 1024 px and meshes compressed for the web):
  - [Victorian Couch](https://sketchfab.com/3d-models/6446946d72e34074bf188c78e57ccadd) by kbangart
  - [Baroque Chair](https://sketchfab.com/3d-models/dc55c0b49a8c4951b7abc804978b06ab) by tiiatuulia
  - [Vintage Wooden Armchair](https://sketchfab.com/3d-models/2b7ae6f828844ee4a64c7417a7b78486) by RenendStudio
  - [Candelabra](https://sketchfab.com/3d-models/89f71a03a338491c92ada680e6f51749) by bitgem
  - [Grandfather Clock](https://sketchfab.com/3d-models/5dfff9d9c87f44cba61fb83179b0e3e2) by Wevensson
  - [CREEPY DOLL](https://sketchfab.com/3d-models/665be40799b84701be77542c9cde1e58) by rukh3d
  - [Rocking Chair](https://sketchfab.com/3d-models/aebc93f3a0c443bd94a08f934323982d) by Lightningx
  - [Chandelier lowpoly](https://sketchfab.com/3d-models/e7a99b9024904ce3ac60c8831acd0418) by Vyacheslav_SD
  - [Fireplace Low-poly](https://sketchfab.com/3d-models/d1473f5f384a411f979b99214de9f2a9) by MaX3Dd
  - [Old Bed](https://sketchfab.com/3d-models/6251708b41514ee6b4fec0e3955c4b69) by asin10009
  - [Sitting Skeleton Anim](https://sketchfab.com/3d-models/c4c99c66686c4c5889e4e5bc83b08c6c) by aamoreland87
  - [Low Poly Dead Body Covered](https://sketchfab.com/3d-models/1e6ae13f6c2e46429eaca4d22d8bdbaa) by .arthur
  - [Corpse](https://sketchfab.com/3d-models/be9b034525c246cebab3620acb5a8027) by tamaldequezo
  - [Coffin](https://sketchfab.com/3d-models/40f961bc1b6b423fadb406e3eff9f006) by bloodtea
  - [Fancy Mirror](https://sketchfab.com/3d-models/b7f6cfd235f742e986d6f7c3e592a90e) by smaugthedeceiver
  - [Rocking Horse](https://sketchfab.com/3d-models/cef5f4c0aece4e8f8d670c0f27114d69) by mervemacit
  - [Laughing Deer Trophy](https://sketchfab.com/3d-models/f4e2f8ce26c3422b8f36b562511fc443) by zekaarts
  - [Lady Bust - Benlliure](https://sketchfab.com/3d-models/a668103a96874b80a8421f22fbb5c74f) by mookan
  - [Vintage Dress Form](https://sketchfab.com/3d-models/a84e3425e3d74d56b10aa71750ca7d77) by RenendStudio
  - [Vintage Wheelchair](https://sketchfab.com/3d-models/adab1b8afe8244d8a3796487160fec2e) by IZaRTaX
  - [Globe](https://sketchfab.com/3d-models/2d40c8805443463283c1b1547e50e650) by padmadev20051
  - [Bloody Bathtub - Game Ready](https://sketchfab.com/3d-models/d6c2486aa8344552830fbb0fb3abfc9d) by AllanJayBranscombe
  - [Haunted Mansion - Sofa](https://sketchfab.com/3d-models/eaafa7c607914adc9de621391027e4b3) by emmashanks
  - [Haunted Mansion - Fireplace](https://sketchfab.com/3d-models/ef34f6e6943c4d658f5629cb9cda55a8) by emmashanks
  - [Ornate Ouija Board and Planchette](https://sketchfab.com/3d-models/4ae668353c3647ceb18e6ccc0f793af8) by glowbox3d
  - [Skull Candle](https://sketchfab.com/3d-models/05b7d3d9b9584858a425bc2716fb726b) by Rickerson.Martines.Aparecido
  - [Cauldron](https://sketchfab.com/3d-models/969634fbc14f40feb263409aa3c3ed5d) by DarrenMcnerney3D
  - [Old Fantasy Potions](https://sketchfab.com/3d-models/0b0ffbbb5c454bb7879c6f476d3c009b) by Muko_Art
  - [Halloween Pumpkin - low poly](https://sketchfab.com/3d-models/b0aef49e4b7e400c91cac3aa252c2dc4) by KarolinaRenkiewicz
  - [Ghost Raven](https://sketchfab.com/3d-models/0a5014dc066548f7b746ccfdbb4f2d9a) by ASanches
  - [Old Fountain](https://sketchfab.com/3d-models/445636df8145409bb60a0077a5c628d3) by lpfeffer
  - [Stone Fountain](https://sketchfab.com/3d-models/4b2c7079d1e849c6b0821293b1cf6121) by Ro_mulus
  - [Scarecrow](https://sketchfab.com/3d-models/38b41b2deeb24b1d877c2551526d5654) by ahmagh2e
  - [Dead Tree](https://sketchfab.com/3d-models/33ccce6111604656a4b5709483670ec3) by MaX3Dd
  - [Old Boat](https://sketchfab.com/3d-models/a9ce4ca0cac14f448c72bb94ad193437) by donnichols
  - [Gothic Mausoleum](https://sketchfab.com/3d-models/39a3f62b9aba475db6d78c51983f2f72) by oneironauticus
  - [gravestone pack](https://sketchfab.com/3d-models/915174119a454fa7b2573a9e3bddac8b) by Tardis121
  - [Gravestone — Halloween Pack](https://sketchfab.com/3d-models/aced037f29774a74b4fd2280fb988eb2) by lonnieh
  - [free Angels Statues - Retopoed (kinda)](https://sketchfab.com/3d-models/4797a1710dd84e1cbe7a25585e4d3f20) by JJORIS
  - [Tropical Plants Pack M02P](https://sketchfab.com/3d-models/2f093afb792742438f0f7ba7eaab90f0) by mozzarellaARC
  - [Jungle Tree](https://sketchfab.com/3d-models/a9fabfb1742848aa802d7b3df3f34eb3) by kirsula228
  - [Spider](https://sketchfab.com/3d-models/7dd188c614044bcab9a64c25a0f186b3) by iamlookingforthebathroom
  - [Creepy Girl](https://sketchfab.com/3d-models/a53c3a6398a34a5186bce4803ee8eef0) by malgorzatariot
  - [Plague Doctor](https://sketchfab.com/3d-models/41f7a1dfd6984135b876f334908e3ca4) by BeardenInc
  - [Animated Injured Zombie Crawling Loop](https://sketchfab.com/3d-models/92e32f2303fa4a339590c243fd6c505a) by LasquetiSpice
  - [Faceless_horror](https://sketchfab.com/3d-models/d0c3c5338db44c07918667863c3cf86c) by THEKICK34
- Paintings (public domain, via Wikimedia Commons): Francisco Goya, *Saturn Devouring His Son* and *Witches' Sabbath*; Henry Fuseli, *The Nightmare*; Arnold Böcklin, *Isle of the Dead*.
- Photo textures (wallpaper, herringbone parquet, ceiling, dark wood, wood panelling, and outside: grass, gravel, asphalt, brick and roof slates) from [Poly Haven](https://polyhaven.com), licensed CC0. Artists: Rob Tuytel, Jenelle van Heerden, Sergej Majboroda, Dimitrios Savva, Dario Barresi, Rico Cilliers and others (including the beach sand and the jetty planks).
- Ghost model: [“Terrifying Hooded Horror Woman”](https://sketchfab.com/3d-models/terrifying-hooded-horror-woman-f59d17be392f4494a5b85d927df48ffd) by PurplePoint, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

To use a different model, replace the `.glb` in `assets/` and update `LADY_MODEL` in `js/main.js`. The game scales it to about 1.9 m and plays its first animation clip. Only use models whose licence allows it, and credit the author.

## Daily challenge and leaderboard

- **Daily challenge**: today's UTC date seeds where the three keys are, so everyone plays the same house that day. Store items are switched off for it.
- **Leaderboard** (Supabase): one table and two checked functions, all prefixed `haunted_mansion_`, so it can share a project with other apps.
  1. Run [`supabase/leaderboard.sql`](supabase/leaderboard.sql) once in the Supabase SQL Editor.
  2. Put the project URL and the public **anon** key in [`js/config.js`](js/config.js). The anon key is public by design; never put the `service_role` key there.
  The board stays hidden until both are filled in. Scores under a minute, odd names and more than one score a minute per device are refused by the database.
