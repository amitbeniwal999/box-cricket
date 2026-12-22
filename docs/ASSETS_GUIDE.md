# Upgrading to Realistic 3D Cricketers (`.glb` Pipeline)

Code alone cannot sculpt photorealistic faces and cloth physics — that comes from real rigged `.glb` meshes exported from Blender / Mixamo / Ready Player Me / Sketchfab.

This project is pre-wired in `src/players/CharacterLoader.ts` to automatically load your `.glb` models as soon as you place them in `public/assets/models/`.

## Expected File Paths
Drop any (or all) of these into `public/assets/models/`:
- `public/assets/models/batter.glb`
- `public/assets/models/bowler.glb`
- `public/assets/models/fielder.glb`

## Required Animation Clip Names inside the `.glb`
When exporting from Blender (`File -> Export -> glTF 2.0 (.glb)` with **Draco compression** or standard binary glTF), name your NLA animation tracks:
- `Idle`
- `Stance`
- `SwingDrive`
- `SwingLoft`
- `Run`
- `BowlRunup`
- `BowlRelease`
- `FieldDive`

## Fast Free Workflow (Mixamo + Blender — ~15 minutes)
1. Get a realistic athletic male/female humanoid mesh (e.g., Ready Player Me, MakeHuman, or a licensed Sketchfab cricket model).
2. Upload to [Mixamo.com](https://www.mixamo.com) to auto-rig in 30 seconds.
3. Download animations (`Baseball Idle` / `Bat Swing` / `Running` / `Baseball Pitching` / `Goalkeeper Dive`) as `.fbx` (**Without Skin**, 30/60 FPS), plus one T-pose **With Skin**.
4. Import into Blender, push each action to the NLA Editor using the clip names above, attach a cricket bat mesh to the `mixamorig:RightHand` bone, and export as `public/assets/models/batter.glb`.
5. Restart `npm run dev` — `CharacterLoader` will automatically detect the `.glb`, clone its skeleton with `SkeletonUtils`, and bind it to the game engine!
