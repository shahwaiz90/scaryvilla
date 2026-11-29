# Scary Villa

A first-person 3D horror game that runs in the browser. You're trapped in an old villa. Find 3 keys and escape through the front door, but **she hears every sound you make**.

## Run

```bash
python3 serve.py
```
Then open http://localhost:8770. `serve.py` is a tiny static server with caching turned off, so your edits show up when you reload. Three.js loads from a CDN, so there's nothing to install or build. Any static host works too, including GitHub Pages.

## How it plays
- **Noise = danger.** Walking makes a little noise, running makes a lot, and sneaking (C) is almost silent. The noise meter shows how loud you are.
- **The villa** has 14 rooms: bedrooms, a music room, a study, a library, the main hall, a kitchen, a dining room, a bathroom, a nursery, a pantry and the foyer.
- **Things that make noise:**
  - **Vases** smash (very loud).
  - **Creaky boards** creak. Look for broken planks.
  - **Bottles** get kicked and roll away. Sneak past them.
  - **Broken glass** crunches on every step.
  - The **piano** is deafening if you play it or run into it.
  - **Grandfather clocks** chime now and then, which can draw her near.
- **Gramophones** are your weapon: wind one up and it plays for 12 seconds, luring her to it while you sneak somewhere else. Each one needs 45 seconds before it can play again.
- When she hears you, she whispers or hisses and walks toward the sound. If she **sees** you, she screams and chases you.
- Your **flashlight** helps you see, but she can spot it from much farther away, even when she's facing away from you.
- **Wardrobes** let you hide. If she watched you get in, she'll drag you out.
- Keys appear in different places each game, and she gets faster with every key you find.
- A **mini map** (top right, toggle with M) reveals rooms as you explore them. It shows keys you've spotted, noise hazards and the exit. She only shows up when she's close or chasing you, and a red ripple marks where you last heard her.
- All audio is generated with Web Audio (no audio files). It's 3D positional, so use headphones to tell where she is.

## Files
- `js/map.js`: the villa layout as an ASCII grid, with a legend. Edit it to redesign the house.
- `js/main.js`: world building, player, AI (hearing, sight, BFS pathfinding), noise makers, HUD and mini map.
- `js/lady.js`: the procedural fallback ghost.
- `js/audio.js`: all the procedural sound effects.
- `js/textures.js`: wallpaper, floor, wood and paintings, all drawn with canvas.
- `assets/ghosts-hooded-horror-woman.glb`: the ghost model (rigged, with a run animation).

## Credits
- Ghost model: [“Terrifying Hooded Horror Woman”](https://sketchfab.com/3d-models/terrifying-hooded-horror-woman-f59d17be392f4494a5b85d927df48ffd) by PurplePoint, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

To use a different model, replace the `.glb` in `assets/` and update `LADY_MODEL` in `js/main.js`. The game scales it to about 1.9 m and plays its first animation clip. Only use models whose licence allows it, and credit the author.
