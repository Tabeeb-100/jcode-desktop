# APEX VELOCITY — 3D Car Racing Game

Built **simultaneously by a 10-agent swarm** (one agent per system) coordinated
via `SPEC.md`, integrated by root. Every module is procedural Three.js — no assets.

## Run it
```bash
cd racing-game
npx serve .        # or: python -m http.server 4173
# open http://localhost:4173/
```
(ES modules + importmap need http, `file://` won't work.)

## Controls
| Key | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Brake / reverse |
| A D / ← → | Steer |
| SPACE | Handbrake (drift) |
| SHIFT | Boost (drains, recharges) |
| R | Reset to track |
| C | Camera (chase far → chase close → hood) |
| M | Mute |
| ESC | Menu |

## The swarm (10 agents, one file each)
| Agent | File | System |
|---|---|---|
| duck | `src/track.js` | Closed-loop circuit: asphalt ribbon, kerbs, start line, barriers, grandstands, floodlights, hills, trees |
| frog | `src/car.js` | Detailed procedural sports car (wheels steer/spin) |
| goat | `src/traffic.js` | 14 AI traffic cars w/ avoidance + respawn |
| lion | `src/physics.js` | Arcade-realistic driving: drift, offroad, barriers, laps |
| wolf | `src/environment.js` | Gradient sky, sun shadows, grass, clouds, fog |
| koala | `src/effects.js` | Tire smoke, skid marks, crash sparks, boost flame |
| llama | `src/audio.js` | WebAudio engine/skid/crash/beeps (synth, no assets) |
| mouse | `src/hud.js` | Speedo, RPM, gear, lap/timing, boost bar |
| otter | `src/minimap.js` | Live track map w/ traffic + player pulse |
| panda | `src/menus.js` | Main menu, countdown, results |

Root-owned: `index.html`, `src/main.js` (game loop, chase cam, FOV kick,
boost economy, lap timing), `src/style.css`, `SPEC.md` (the contract).

3 laps, chase the traffic, beat your best time.
