# Crestline 3D

A third-person 3D bicycle racing game built with **Three.js (WebGL2)** — completely self-contained with zero external runtime dependencies or CDN calls.

## Play Locally
Run a quick static server from this folder (required for ES modules):

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Then open **`http://127.0.0.1:8765/`** in Chrome, Edge, Firefox, or Safari.

## Controls
- **`W` / `↑`** — Pedal & Tuck
- **`S` / `↓`** — Brake
- **`A` / `D`** or **`←` / `→`** — Steer & Lean (mid-air balance)
- **`Space`** — Hop / Pop (clear wet roots & launch dunes)
- **`P` / `Esc`** — Pause · **`R`** — Instant Restart
- **Mobile / Tablet:** On-screen touch buttons appear automatically
- **Controller:** Bluetooth Xbox/PlayStation gamepads work via the Web Gamepad API (left stick steer, RT pedal, LT brake, A/X hop)

## Modes & Route
1. **Snowy Cliff Ascent** — steep climb where speed naturally drops and stamina matters
2. **Deep Rainy Forest** — melting snow into glossy mud puddles, wet roots, lens droplets, glowing red bike tail-lights
3. **Open Plains** — high-speed tailwind curves, wind turbines, slipstream drafting behind rivals
4. **Desert Sand Dunes** — soft sand pumping & **Golden Flow Boost** clean landings
5. **Autumn Canyon Forest** — elevated wooden plank bridges over streams, lower ravine alternate line, wooden jump ramps

- **Normal Race:** Beat 3 AI rivals across all 5 biomes and cross the Finish Arch without crashing.
- **Infinite Loop:** Cross the glowing cyan `LAP 2+` arch to climb back into the snowy cliffs with a reshuffled Autumn Canyon map every lap.

## Share via Link (including WhatsApp)
Upload this entire folder to **GitHub Pages**, **Netlify Drop**, or **Vercel** to get a free HTTPS link anyone can open directly on PC, Android, or iPhone.
