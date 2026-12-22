import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type PlayerRole = 'batter' | 'bowler' | 'fielder' | 'keeper' | 'umpire';

export interface RigBones {
  head?: THREE.Object3D;
  spine?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  rightForeArm?: THREE.Object3D;
  rightHand?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  leftForeArm?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
}

export interface LoadedRig {
  root: THREE.Group;
  role: PlayerRole;
  isCustomGLB: boolean;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  bones?: RigBones;
  parts?: {
    torso: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    batPivot?: THREE.Group;
  };
}

const DEFAULT_RIG_URL =
  'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/Xbot.glb';

export class CharacterLoader {
  private loader = new GLTFLoader();
  private cache = new Map<string, GLTF | null>();
  private defaultRig: GLTF | null = null;
  public anyCustomLoaded = false;

  public async preloadCustomModels(): Promise<void> {
    const names = ['batter', 'bowler', 'fielder'];
    await Promise.all([
      ...names.map(async (name) => {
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
      }),
      (async () => {
        try {
          this.defaultRig = await this.loader.loadAsync(DEFAULT_RIG_URL);
          this.anyCustomLoaded = true;
        } catch {
          this.defaultRig = null;
        }
      })(),
    ]);
  }

  public spawn(
    role: PlayerRole,
    jerseyColor: string,
    pantsColor: string,
    skinTone = '#d49a73'
  ): LoadedRig {
    const key = role === 'keeper' ? 'fielder' : role;
    const localGLTF = this.cache.get(key) ?? null;
    const gltf = localGLTF ?? this.defaultRig;

    if (gltf) {
      return this.buildGLBRig(gltf, role, jerseyColor, pantsColor, localGLTF !== null);
    }
    return this.buildFallbackRig(role, jerseyColor, pantsColor, skinTone);
  }

  private buildGLBRig(
    gltf: GLTF,
    role: PlayerRole,
    jerseyColor: string,
    pantsColor: string,
    isLocalCustom: boolean
  ): LoadedRig {
    const root = new THREE.Group();
    const model = SkeletonUtils.clone(gltf.scene) as THREE.Group;

    // Normalize height to ~1.78m and ground feet at y = 0
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 0.05 && (size.y < 1.45 || size.y > 2.05)) {
      const s = 1.78 / size.y;
      model.scale.multiplyScalar(s);
    }
    model.updateMatrixWorld(true);
    const groundedBox = new THREE.Box3().setFromObject(model);
    model.position.y -= groundedBox.min.y;

    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Tint default rigged humanoid into team kits (leave custom uploaded human textures untouched)
      if (!isLocalCustom && mesh.material) {
        const cloneMat = (m: THREE.Material) => {
          const mat = m.clone() as THREE.MeshStandardMaterial;
          if (mat.color) {
            const isJoint = mesh.name.toLowerCase().includes('joint');
            mat.color.set(isJoint ? pantsColor : jerseyColor);
            mat.roughness = isJoint ? 0.45 : 0.62;
            mat.metalness = isJoint ? 0.25 : 0.08;
          }
          return mat;
        };
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(cloneMat)
          : cloneMat(mesh.material);
      }
    });

    root.add(model);
    root.updateMatrixWorld(true);

    const bones: RigBones = {
      head: this.findBone(model, ['head']),
      spine: this.findBone(model, ['spine1', 'spine2', 'spine']),
      rightArm: this.findBone(model, ['rightarm', 'upperarm_r', 'upperarm.r']),
      rightForeArm: this.findBone(model, ['rightforearm', 'lowerarm_r', 'forearm.r']),
      rightHand: this.findBone(model, ['righthand', 'hand_r', 'hand.r']),
      leftArm: this.findBone(model, ['leftarm', 'upperarm_l', 'upperarm.l']),
      leftForeArm: this.findBone(model, ['leftforearm', 'lowerarm_l', 'forearm.l']),
      leftLeg: this.findBone(model, ['leftleg', 'lowerleg_l', 'shin.l']),
      rightLeg: this.findBone(model, ['rightleg', 'lowerleg_r', 'shin.r']),
    };

    this.attachCricketGear(bones, role, jerseyColor);

    const mixer = new THREE.AnimationMixer(model);
    const actions: Record<string, THREE.AnimationAction> = {};
    gltf.animations.forEach((clip) => {
      const action = mixer.clipAction(clip);
      actions[clip.name] = action;
      actions[clip.name.toLowerCase()] = action;
    });

    return { root, role, isCustomGLB: true, mixer, actions, bones };
  }

  private findBone(root: THREE.Object3D, patterns: string[]): THREE.Object3D | undefined {
    let found: THREE.Object3D | undefined;
    root.traverse((obj) => {
      if (found) return;
      const n = obj.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const p of patterns) {
        if (n.endsWith(p.replace(/[^a-z0-9]/g, ''))) {
          found = obj;
          return;
        }
      }
    });
    return found;
  }

  private attachProp(bone: THREE.Object3D | undefined, prop: THREE.Object3D): void {
    if (!bone) return;
    const ws = new THREE.Vector3(1, 1, 1);
    bone.getWorldScale(ws);
    prop.scale.set(
      ws.x > 0.0001 ? 1 / ws.x : 1,
      ws.y > 0.0001 ? 1 / ws.y : 1,
      ws.z > 0.0001 ? 1 / ws.z : 1
    );
    bone.add(prop);
  }

  private attachCricketGear(bones: RigBones, role: PlayerRole, jerseyColor: string): void {
    // Willow bat on batter's right hand
    if (role === 'batter' && bones.rightHand) {
      const bat = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.017, 0.28, 10),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
      );
      handle.position.y = 0.12;
      bat.add(handle);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.58, 0.042),
        new THREE.MeshStandardMaterial({ color: '#e5c28d', roughness: 0.45 })
      );
      blade.position.y = 0.54;
      blade.castShadow = true;
      bat.add(blade);

      bat.rotation.set(Math.PI * 0.5, 0, 0);
      this.attachProp(bones.rightHand, bat);
    }

    // Batting helmet on batter's head
    if (role === 'batter' && bones.head) {
      const helmetGrp = new THREE.Group();
      const hMat = new THREE.MeshStandardMaterial({
        color: jerseyColor,
        roughness: 0.32,
        metalness: 0.22,
      });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hMat
      );
      shell.position.y = 0.06;
      helmetGrp.add(shell);

      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.11), hMat);
      peak.position.set(0, 0.08, 0.11);
      helmetGrp.add(peak);

      const grille = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.009, 6, 14, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.3 })
      );
      grille.position.set(0, 0.01, 0.06);
      grille.rotation.x = Math.PI * 0.5;
      helmetGrp.add(grille);

      this.attachProp(bones.head, helmetGrp);
    }

    // Umpire hat
    if (role === 'umpire' && bones.head) {
      const hat = new THREE.Group();
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.02, 16), whiteMat);
      brim.position.y = 0.14;
      hat.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 14), whiteMat);
      crown.position.y = 0.19;
      hat.add(crown);
      this.attachProp(bones.head, hat);
    }

    // Batting / wicketkeeper leg pads
    if (role === 'batter' || role === 'keeper') {
      const padMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
      [bones.leftLeg, bones.rightLeg].forEach((leg) => {
        if (!leg) return;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.08), padMat);
        pad.position.set(0, 0.2, 0.06);
        pad.castShadow = true;
        this.attachProp(leg, pad);
      });
    }
  }

  private buildFallbackRig(
    role: PlayerRole,
    jerseyColor: string,
    pantsColor: string,
    skinTone: string
  ): LoadedRig {
    const root = new THREE.Group();
    const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.58 });

    const makeLimb = (topR: number, botR: number, len: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, len, 12), mat);
      mesh.position.y = -len / 2;
      mesh.castShadow = true;
      return mesh;
    };

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.92, 0);
    leftLeg.add(makeLimb(0.085, 0.055, 0.88, pantsMat));
    root.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0.92, 0);
    rightLeg.add(makeLimb(0.085, 0.055, 0.88, pantsMat));
    root.add(rightLeg);

    const torso = new THREE.Group();
    torso.position.set(0, 0.92, 0);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.56, 14), jerseyMat);
    chest.position.y = 0.28;
    chest.castShadow = true;
    torso.add(chest);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 14), skinMat);
    head.position.y = 0.74;
    torso.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.24, 0.5, 0);
    leftArm.add(makeLimb(0.052, 0.04, 0.52, jerseyMat));
    torso.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.24, 0.5, 0);
    rightArm.add(makeLimb(0.052, 0.04, 0.52, jerseyMat));
    torso.add(rightArm);

    let batPivot: THREE.Group | undefined;
    if (role === 'batter') {
      batPivot = new THREE.Group();
      batPivot.position.set(0.14, 0.15, 0.24);
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.58, 0.045),
        new THREE.MeshStandardMaterial({ color: '#e5c28d', roughness: 0.5 })
      );
      blade.position.y = -0.45;
      batPivot.add(blade);
      torso.add(batPivot);
    }

    root.add(torso);
    return {
      root,
      role,
      isCustomGLB: false,
      parts: { torso, leftArm, rightArm, leftLeg, rightLeg, batPivot },
    };
  }
}