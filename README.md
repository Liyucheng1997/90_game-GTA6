# GTA 3D — Liberty Clone (Three.js)

A browser-based, open-source **3D Grand Theft Auto–style** sandbox built from scratch with
[Three.js](https://threejs.org/). Third-person character, a fully procedural 3D city, enter/exit
driving, traffic, pedestrians, and a wanted/police system — all rendered with WebGL shadows and
**zero external art assets** (every mesh is generated procedurally).

> Status: **1.0** — playable sandbox. Just open `index.html`, no build step.

## ▶️ Play

1. Clone or download this repo.
2. Open **`index.html`** in a modern desktop browser (Chrome / Edge / Firefox).
3. Click **开始游戏 / Start**, then click the canvas to lock the mouse for camera control (`Esc` to release).

> Three.js (r128) is loaded from a CDN on first run. If you're offline, download
> [`three.min.js`](https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js) and place it
> next to `index.html` — the page falls back to the local copy automatically.

## 🎮 Controls

| On foot | | Driving | |
|---|---|---|---|
| `W A S D` | Move (camera-relative) | `W` / `S` | Throttle / brake & reverse |
| `Shift` | Run | `A` / `D` | Steer |
| `Space` | Jump | `Space` | Handbrake |
| `Mouse` | Look around | `F` | Exit car |
| `F` | Enter nearest car | | |

Running pedestrians over (or jacking cars) raises your **wanted level** ★ — police cars spawn and
chase you.

## ✨ Features (1.0)

- **Real 3D rendering** — WebGL renderer, PCF soft shadows, hemisphere + sun light that follows the
  player, sky color and fog.
- **Procedural city** — 9×9 blocks: grass, road grid with lane markings, sidewalks, randomized
  buildings with rooftops, parks with trees. Everything has collision.
- **Third-person character** — voxel-style figure with walk/arm-swing animation, running, gravity &
  jumping, building collision.
- **Driving** — 3D cars (body, cabin, windshield, spinning wheels), speed-dependent steering,
  handbrake, km/h speedometer, follow camera.
- **Living world** — wandering pedestrians, random traffic AI.
- **Wanted & police** — escalating star system, police cars that chase the player with flashing
  light bars.
- **HUD** — wanted stars, cash, HP, mode indicator, speedometer.

## 🗂 Project structure

```
index.html        # Entry point, HUD markup, loads Three.js + scripts
css/style.css     # HUD & start-screen styling
js/world.js       # Procedural city generation + collision
js/character.js   # Player character & animation
js/vehicle.js     # Car model & driving physics
js/game.js        # Scene, lights, camera, input, AI, main loop
```

## 🛣 Roadmap

- 3D minimap / radar
- Police shooting + player damage, death & respawn
- Sound (engine, gunfire, sirens)
- Mission system & earning cash
- Mobile / touch controls

## 📄 License

[MIT](LICENSE) © 2026 Liyucheng

This is a fan-made, original-code tribute. *Grand Theft Auto* is a trademark of Take-Two Interactive /
Rockstar Games; this project is not affiliated with or endorsed by them and contains none of their
assets.
