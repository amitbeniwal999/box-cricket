# BOX CRICKET – THE ARENA

A modular, Netlify-ready 3D Box Cricket game built with **Vite + React + TypeScript + Three.js**, architected for rigged `.glb` 3D character models (Blender/Mixamo), 60Hz fixed-step cricket ball physics, broadcast & all-field tactical cameras, and configurable box cricket arenas.

## Quick Start (Local)

```bash
npm install
npm run dev
```
Open the URL shown in your terminal (default `http://localhost:5173`).

## Deploy to Netlify

### Option A: GitHub Auto-Deploy (Recommended)
1. Push this folder to a GitHub repository.
2. In Netlify, choose **Add new site -> Import an existing project -> GitHub**.
3. `netlify.toml` automatically configures `npm run build` and publishes `dist/`.

### Option B: Manual Build + Netlify Drop
```bash
npm run build
```
Drag and drop the generated `dist/` folder onto [app.netlify.com/drop](https://app.netlify.com/drop).

## Upgrading to Realistic Human Models (`.glb`)
The game runs immediately out of the box with articulated athletic fallback rigs. To swap in realistic human cricketers with Mixamo/Blender animations, follow `docs/ASSETS_GUIDE.md` and drop your `.glb` files into `public/assets/models/`.

## Controls
- **Batting**: Aim with the bottom-left joystick (or `WASD` / Arrow keys), choose `GROUND`, `LOFT`, or `DEFEND`, and tap `SWING` (or `Space`) when the timing cursor enters the green zone.
- **Running**: While the ball is live, tap `RUN` (or `R`) to sprint between wickets, or `CANCEL` to stay safe.
- **Bowling**: Pick line & length on the pitch targeter, select delivery type (`FAST`, `INSWING`, `OUTSWING`, `YORKER`, `OFF-SPIN`), and tap `RELEASE` (or `Space`) in the green zone.
- **Camera**: Toggle `TV BROADCAST`, `ALL-FIELD`, or `BOWLER END` from the top bar (or press `C`).
