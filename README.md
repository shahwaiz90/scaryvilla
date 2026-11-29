# Scary Villa

A first-person 3D horror game that runs in the browser. You're trapped in an old villa. Find 3 keys and escape through the front door, but **she hears every sound you make**.

## Run

```bash
python3 serve.py
```
Then open http://localhost:8770. `serve.py` is a tiny static server with caching turned off, so your edits show up when you reload. Three.js loads from a CDN, so there's nothing to install or build. Any static host works too, including GitHub Pages.

## How it plays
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
- **Hints:** press H (HINT on phones) to see where she is for 6 seconds: an arrow, how far away she is, which floor she's on, and her position on the mini map. You get 1 free hint every game.
- **Coins and the store:** gold coins are scattered around both floors (16 per floor). You also earn 5 per key and a bonus for escaping, with more for faster escapes. Coins are saved in your browser between games, even ones where you get caught. Spend them in the store on the start, game-over and win screens:
  - **One-use items:** extra hints, a firecracker to start the game with (it bangs for 4 seconds, a lure she can't resist), an old floor plan that reveals the whole map, and a protective charm that saves you from being caught once.
  - **Permanent upgrades:** soft slippers (quieter footsteps), iron lungs (run longer), a long-life battery and a wide flashlight lens.
- **Flashlight battery:** your light drains over about three minutes, then dims, flickers and dies. Batteries (glowing green dots on the mini map) top it up.
- When she hears you, she whispers or hisses and comes to check, taking the stairs if she has to. If she **sees** you, she screams and chases you.
- Your **flashlight** helps you see, but she can spot it from much farther away.
- **Wardrobes** let you hide. If she watched you get in, she'll drag you out.
- The **mini map** (M) shows the floor you're on and reveals rooms as you explore them. When she's close, a solid dot means she's on your floor and a dashed ring means she's above or below you.
- All audio is generated with Web Audio (no audio files). It's 3D positional, so use headphones.

## Files
- `js/map.js`: one ASCII grid per floor, with a legend explaining the symbols and the stair rules. Edit it to redesign the mansion.
- `js/main.js`: world building, floors and stairs, player, AI (hearing, sight, pathfinding across floors), noise makers, storm, HUD and mini map.
- `js/lady.js`: the procedural fallback ghost.
- `js/audio.js`: all the procedural sound effects.
- `js/textures.js`: wallpaper, floor, wood and paintings, all drawn with canvas.
- `assets/ghosts-hooded-horror-woman.glb`: the ghost model (rigged, with a run animation).
- `assets/textures/`: 1K photo textures (colour, surface detail and roughness maps).

## Credits
- Photo textures (wallpaper, herringbone parquet, ceiling, dark wood, wood panelling) from [Poly Haven](https://polyhaven.com), licensed CC0. Artists: Rob Tuytel, Jenelle van Heerden, Sergej Majboroda, Dimitrios Savva, Dario Barresi and Rico Cilliers.
- Ghost model: [“Terrifying Hooded Horror Woman”](https://sketchfab.com/3d-models/terrifying-hooded-horror-woman-f59d17be392f4494a5b85d927df48ffd) by PurplePoint, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

To use a different model, replace the `.glb` in `assets/` and update `LADY_MODEL` in `js/main.js`. The game scales it to about 1.9 m and plays its first animation clip. Only use models whose licence allows it, and credit the author.
