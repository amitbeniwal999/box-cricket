# Technical Architecture & Milestone Roadmap

## 1. Coordinate System (Verified Right-Handed Three.js)
- `+Y`: Up (arena roof at `venue.height`).
- Pitch runs along `Z`:
  - **Bowler End**: `z = -6.5m` (run-up starts at `z = -11.2m`).
  - **Striker (Batter) End**: `z = +6.5m` (facing `-Z` toward the bowler).
  - **Wicketkeeper**: `z = +9.2m`.
- **Scoring Walls**:
  - **Straight / Back Net (`z = -halfLength`)**: Behind the bowler — **6 runs on the full**, **4 runs after bounce** (dead ball).
  - **Side Nets (`x = ±halfWidth`)**: **2 runs on the full**, **1 run after bounce** (live ball, configurable).
  - **Behind-Keeper Net (`z = +halfLength`)**: **0 runs** (live ball / byes if batters run).
- **Screen-to-World Mapping (TV Broadcast behind bowler looking along `+Z`)**:
  - Screen LEFT = `+X` (**Off Side** for right-handed batter).
  - Screen RIGHT = `-X` (**Leg Side** for right-handed batter).
  - Screen UP = `-Z` (**Straight down the ground** toward the 6-run wall).

## 2. Module Boundaries
| Module | Responsibility |
| :--- | :--- |
| `src/config/` | Pure data configs for venues, box cricket rules, and 4-tier graphics budgets. |
| `src/physics/BallPhysics.ts` | Fixed-step 60Hz kinematics: gravity, drag, Magnus swing/spin, pitch vs. turf bounce, net/wall/stump collision. |
| `src/arena/` | Procedural PBR textures and dynamic venue builder (Indoor, Outdoor Turf, Commercial Box). |
| `src/players/CharacterLoader.ts` | `GLTFLoader` + `SkeletonUtils` + `AnimationMixer` pipeline with zero-crash fallback rig. |
| `src/players/FieldingAI.ts` | 6-fielder spacing, intercept prediction, diving catches, ground stops, and run-out throws. |
| `src/camera/BroadcastCamera.ts` | Aspect-aware TV Broadcast camera + smooth pull-back to Wide All-Field Tactical camera on contact. |
| `src/match/MatchController.ts` | Innings flow, overs, wides, no-balls, free hits, AI batting/bowling, scorecards. |
| `src/engine/GameEngine.ts` | Orchestrates loop, connects physics/actors/camera, emits throttled UI snapshots to React. |

## 3. Graphics & Performance Budget
| Tier | Pixel Ratio Cap | Shadow Map | Target FPS |
| :--- | :--- | :--- | :--- |
| Low | 1.0 | Off | 60 FPS (mobile) |
| Medium | 1.5 | 1024px PCF | 60 FPS (mobile/laptop) |
| High | 2.0 | 2048px PCFSoft | 60 FPS (1440p desktop) |
| Ultra | Native (max 2.5) | 4096px PCFSoft | 60 FPS (4K desktop) |

- Character triangle budget (when using custom `.glb`): 18K–45K tris (LOD0), 8K–12K (LOD1), Draco compressed, KTX2/WebP textures (2K max for mobile compatibility).

## 4. Milestones & Realistic Solo/AI-Assisted Estimates
- **M1 (Done in this repo)**: Modular Vite/TS/Three.js foundation, verified physics, fixed scoring walls, 3 venues, TV + All-Field cameras, full match loop, GLB loader pipeline.
- **M2 (1–2 weeks)**: Custom rigged Blender/Mixamo `.glb` characters (batter, bowler, fielder, umpire) with blended skeletal animations + bat attachment socket.
- **M3 (1–2 weeks)**: Shot library expansion (pull, hook, sweep, cut, straight/cover drive) + motion-captured bowling variations & replays.
- **M4 (2–3 weeks)**: Tournament mode, custom squads, recorded foley audio packs, Playwright automated test suite.
- **M5 (3–4 weeks)**: Server-authoritative multiplayer via Colyseus (Node.js) + PostgreSQL leaderboards.

## 5. Key Risks & Mitigations
- **Mobile VRAM crashes with 4K textures**: Cap mobile textures at 1024–2048px and use `DRACOLoader` + `KTX2Loader`.
- **Ball tunneling through thin nets/stumps**: Sub-stepped swept collision check inside `BallPhysics.step()`.
- **Procedural characters looking cartoonish**: Solved by the `CharacterLoader` `.glb` swap pipeline in `docs/ASSETS_GUIDE.md`.
