import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type PlayerRole = 'batter' | 'bowler' | 'fielder' | 'keeper' | 'umpire';

export interface LoadedRig {
  root: THREE.Group;
  isCustomGLB: boolean;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  parts?: {
    torso: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    batPivot?: THREE.Group;
  };
}

/**
 * Production GLB Character Loader with clean articulated fallback.
 * Drop batter.glb / bowler.glb / fielder.glb into public/assets/models/
 * and the engine automatically upgrades from fallback rigs to real rigged humans.
 */
export class CharacterLoader {
  private loader = new GLTFLoader();
  private cache = new Map<string, GLTF | null>();
  public anyCustomLoaded = false;

  public async preloadCustomModels(): Promise<void> {
    const names = ['batter', 'bowler', 'fielder'];
    await Promise.all(
      names.map(async (name) => {
        const url = `/assets/models/${name}.glb`;
        try {
          const head = await fetch(url, { method: 'HEAD' });
          if (!head.ok) {
            this.cache.set(name, null);
            return;
          }
          const gltf = await this.loader.loadAsync(url);
          this.cache.set(name, gltf);
          this.anyCustomLoaded = true;
        } catch {
          this.cache.set(name, null);
        }
      })
    );
  }

  public spawn(role: PlayerRole, jerseyColor: string, pantsColor: string, skinTone = '#d49a73'): LoadedRig {
    const key = role === 'keeper' ? 'fielder' : role;
    const cached = this.cache.get(key);

    if (cached) {
      const cloned = SkeletonUtils.clone(cached.scene) as THREE.Group;
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      const mixer = new THREE.AnimationMixer(cloned);
      const actions: Record<string, THREE.AnimationAction> = {};
      cached.animations.forEach((clip) => {
        actions[clip.name] = mixer.clipAction(clip);
      });
      return { root: cloned, isCustomGLB: true, mixer, actions };
    }

    return this.buildArticulatedRig(role, jerseyColor, pantsColor, skinTone);
  }

  private buildArticulatedRig(
    role: PlayerRole,
    jerseyColor: string,
    pantsColor: string,
    skinTone: string
  ): LoadedRig {
    const root = new THREE.Group();
    const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.58 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const padMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.85 });

    const makeLimb = (topR: number, botR: number, len: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, len, 12), mat);
      mesh.position.y = -len / 2;
      mesh.castShadow = true;
      return mesh;
    };

    // Legs (hip at y = 0.92)
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.92, 0);
    leftLeg.add(makeLimb(0.085, 0.062, 0.46, pantsMat));
    const lShin = makeLimb(0.064, 0.052, 0.42, role === 'batter' || role === 'keeper' ? padMat : pantsMat);
    lShin.position.y = -0.66;
    leftLeg.add(lShin);
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.24), shoeMat);
    lShoe.position.set(0, -0.88, 0.04);
    leftLeg.add(lShoe);
    root.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0.92, 0);
    rightLeg.add(makeLimb(0.085, 0.062, 0.46, pantsMat));
    const rShin = makeLimb(0.064, 0.052, 0.42, role === 'batter' || role === 'keeper' ? padMat : pantsMat);
    rShin.position.y = -0.66;
    rightLeg.add(rShin);
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.24), shoeMat);
    rShoe.position.set(0, -0.88, 0.04);
    rightLeg.add(rShoe);
    root.add(rightLeg);

    // Torso (waist at y = 0.92)
    const torso = new THREE.Group();
    torso.position.set(0, 0.92, 0);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.56, 14), jerseyMat);
    chest.position.y = 0.28;
    chest.scale.set(1.08, 1, 0.72);
    chest.castShadow = true;
    torso.add(chest);

    // Neck & Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 10), skinMat);
    neck.position.y = 0.6;
    torso.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 14), skinMat);
    head.position.y = 0.74;
    head.scale.set(0.92, 1.06, 0.96);
    head.castShadow = true;
    torso.add(head);

    if (role === 'batter') {
      // Helmet + peak + grille
      const helmetMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.35, metalness: 0.2 });
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        helmetMat
      );
      helmet.position.y = 0.76;
      torso.add(helmet);

      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.11), helmetMat);
      peak.position.set(0, 0.78, 0.11);
      torso.add(peak);
    } else if (role === 'umpire') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.02, 16), padMat);
      brim.position.y = 0.82;
      torso.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 14), padMat);
      crown.position.y = 0.87;
      torso.add(crown);
    } else {
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        hairMat
      );
      hair.position.y = 0.76;
      torso.add(hair);
    }

    // Arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.24, 0.5, 0);
    leftArm.add(makeLimb(0.056, 0.048, 0.26, jerseyMat));
    const lFore = makeLimb(0.046, 0.036, 0.26, skinMat);
    lFore.position.y = -0.38;
    leftArm.add(lFore);
    torso.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.24, 0.5, 0);
    rightArm.add(makeLimb(0.056, 0.048, 0.26, jerseyMat));
    const rFore = makeLimb(0.046, 0.036, 0.26, skinMat);
    rFore.position.y = -0.38;
    rightArm.add(rFore);
    torso.add(rightArm);

    let batPivot: THREE.Group | undefined;
    if (role === 'batter') {
      batPivot = new THREE.Group();
      batPivot.position.set(0.14, 0.15, 0.24);
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.017, 0.28, 10),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
      );
      handle.position.y = -0.14;
      batPivot.add(handle);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.58, 0.045),
        new THREE.MeshStandardMaterial({ color: '#e5c28d', roughness: 0.5 })
      );
      blade.position.y = -0.55;
      blade.castShadow = true;
      batPivot.add(blade);
      torso.add(batPivot);
    }

    root.add(torso);

    return {
      root,
      isCustomGLB: false,
      parts: { torso, leftArm, rightArm, leftLeg, rightLeg, batPivot },
    };
  }
}
