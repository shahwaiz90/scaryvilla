# Scary Villa

A first-person 3D horror game that runs in the browser. You're trapped in an old villa. Find 3 keys and escape through the front door, but **she hears every sound you make**.

## Run

```bash
python3 -m http.server 8770
```
Then open http://localhost:8770. Three.js loads from a CDN. There's nothing to install or build.

## How it plays
- **Noise = danger.** Walking makes small noises, running makes loud ones, and sneaking (C) is silent. Creaky boards (look for broken planks), opening doors and **vases** (they smash) carry far.
- When she hears you, she whispers or hisses and walks toward the sound. If she **sees** you, she screams and chases you.
- Your **flashlight** helps you see, but she can spot it from much farther away, even when she's facing away from you.
- **Wardrobes** let you hide. If she watched you get in, she'll drag you out.
- Keys spawn at random places each run, and she gets faster with every key you pick up.
- A **mini map** (top right, toggle with M) reveals rooms as you explore them. It shows keys you've spotted, vases, doors and the exit. She only shows up when she's close or chasing you, and a red ripple marks where you last heard her.
- All audio is generated with Web Audio (no audio files). It's 3D positional, so use headphones to tell where she is.

## Files
- `js/map.js`: the villa layout as an ASCII grid. Edit it to redesign the house.
- `js/main.js`: world building, player, AI (hearing, sight, BFS pathfinding), HUD.
- `js/lady.js`: the procedural ghost model.
- `js/audio.js`: the procedural sound effects.
- `js/textures.js`: wallpaper, floor, wood and paintings, all drawn with canvas.

## Using your own model (e.g. from Meshy)
Export a character as `.glb` and save it as `assets/lady.glb`. The game loads it automatically, scales it to about 1.9 m and uses it instead of the procedural lady. Only use models whose licence allows it.
