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

export interface ArticulatedArm {
  upper: THREE.Group;
  lower: THREE.Group;
  shoulderLocal: THREE.Vector3;
  upperLen: number;
  lowerLen: number;
}

export interface ArticulatedLeg {
  thigh: THREE.Group;
  shin: THREE.Group;
}

export interface SculptedParts {
  pelvis: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  leftArm: ArticulatedArm;
  rightArm: ArticulatedArm;
  leftLeg: ArticulatedLeg;
  rightLeg: ArticulatedLeg;
  batRig?: THREE.Group;
  topGrip?: THREE.Object3D;
  bottomGrip?: THREE.Object3D;
}

export interface LoadedRig {
  root: THREE.Group;
  role: PlayerRole;
  isCustomGLB: boolean;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  bones?: RigBones;
  sculpted?: SculptedParts;
}

const SQUAD_SKIN_TONES = ['#c98f69', '#b87c56', '#d6a17c', '#a96e4b', '#cfa07e', '#bc825c'];
const SQUAD_NUMBERS = [18, 45, 7, 33, 93, 63, 1, 77, 19, 23];

/**
 * CharacterLoader:
 * 1) Automatically loads any custom human .glb placed in public/assets/models/
 *    (batter.glb, bowler.glb, fielder.glb, or a single shared player.glb).
 * 2) Otherwise spawns an anatomically sculpted athletic human cricketer with
 *    jersey textures, back numbers, facial details, cricket pads/gloves/helmet,
 *    and full 2-bone arm pivots for realistic two-handed bat grip (no robot placeholder).
 */
export class CharacterLoader {
  private loader = new GLTFLoader();
  private cache = new Map<string, GLTF | null>();
  private spawnCounter = 0;
  public anyCustomLoaded = false;

  public async preloadCustomModels(): Promise<void> {
    const names = ['batter', 'bowler', 'fielder', 'player'];
    await Promise.all(
      names.map(async (name) => {
        const url = `/assets/models/${name}.glb`;
        try {
          const head = await fetch(url, { method: 'HEAD' });
          const contentType = head.headers.get('content-type') || '';
          // Ensure Vite/Netlify didn't return index.html for a missing file
          if (!head.ok || contentType.includes('text/html')) {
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

  public spawn(
    role: PlayerRole,
    jerseyColor: string,
    pantsColor: string,
    skinTone?: string
  ): LoadedRig {
    const idx = this.spawnCounter++;
    const key = role === 'keeper' ? 'fielder' : role;
    const customGLTF = this.cache.get(key) ?? (role !== 'umpire' ? this.cache.get('player') : null) ?? null;

    if (customGLTF) {
      return this.buildGLBRig(customGLTF, role, jerseyColor);
    }

    const pickedSkin = skinTone ?? SQUAD_SKIN_TONES[idx % SQUAD_SKIN_TONES.length];
    const jerseyNum = SQUAD_NUMBERS[idx % SQUAD_NUMBERS.length];
    return this.buildSculptedHumanRig(role, jerseyColor, pantsColor, pickedSkin, jerseyNum, idx % 2 === 0);
  }

  private createJerseyTexture(jerseyColor: string, accentColor: string, number: number, isUmpire: boolean): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = jerseyColor;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle breathable athletic mesh pattern
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < 512; y += 8) {
      for (let x = 0; x < 512; x += 8) {
        ctx.fillRect(x, y, 3, 3);
      }
    }

    // LatheGeometry UV: u=0/1 -> +Z (front chest), u=0.5 -> -Z (back), u=0.25/0.75 -> sides
    // Collar & waist hem trim
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 512, 34);
    // Athletic side panels along left (128) and right (384) ribs
    ctx.fillRect(112, 85, 32, 427);
    ctx.fillRect(368, 85, 32, 427);

    if (!isUmpire) {
      // Back jersey number dead-center at u = 0.5 (x = 256)
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.font = 'bold 136px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(number), 256, 255);

      // Front chest horizontal stripe wrapping cleanly across u = 0 / 1
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, 185, 68, 26);
      ctx.fillRect(444, 185, 68, 26);
    } else {
      // Umpire front placket
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 34, 12, 145);
      ctx.fillRect(500, 34, 12, 145);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createFaceTexture(skinColor: string, hasBeard: boolean): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle warm cheek shading
    ctx.fillStyle = 'rgba(120, 55, 35, 0.12)';
    ctx.fillRect(0, 145, 256, 111);

    // Sphere UV front (+Z) sits around u = 0.25 (x = 64) in Three.js SphereGeometry
    const cx = 64;
    // Eyebrows
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(cx - 22, 104, 16, 4);
    ctx.fillRect(cx + 6, 104, 16, 4);

    // Eyes
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx - 20, 113, 12, 6);
    ctx.fillRect(cx + 8, 113, 12, 6);
    ctx.fillStyle = '#171717';
    ctx.fillRect(cx - 16, 114, 5, 5);
    ctx.fillRect(cx + 11, 114, 5, 5);

    // Nose shadow
    ctx.fillStyle = 'rgba(80, 40, 20, 0.22)';
    ctx.fillRect(cx - 3, 118, 6, 18);

    // Beard / stubble + mouth
    if (hasBeard) {
      ctx.fillStyle = 'rgba(28, 25, 23, 0.52)';
      ctx.beginPath();
      ctx.arc(cx, 152, 24, 0, Math.PI, false);
      ctx.fill();
    }
    ctx.fillStyle = '#7c3f34';
    ctx.fillRect(cx - 9, 147, 18, 4);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeLatheLimb(radii: [number, number][], mat: THREE.Material, segs = 14): THREE.Mesh {
    const pts = radii.map(([r, y]) => new THREE.Vector2(r, y));
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, segs), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildSculptedHumanRig(
    role: PlayerRole,
    jerseyColor: string,
    pantsColor: string,
    skinTone: string,
    jerseyNum: number,
    hasBeard: boolean
  ): LoadedRig {
    const root = new THREE.Group();
    const isUmpire = role === 'umpire';
    const accent = isUmpire ? '#334155' : jerseyColor === '#2563eb' ? '#facc15' : '#f8fafc';

    const jerseyTex = this.createJerseyTexture(jerseyColor, accent, jerseyNum, isUmpire);
    const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.72, metalness: 0.02 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.72, metalness: 0.02 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.78, metalness: 0.02 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.62, metalness: 0.02 });
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.createFaceTexture(skinTone, hasBeard),
      roughness: 0.62,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1a1614', roughness: 0.88 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
    const padMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.48 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 });

    // Pelvis pivot at hip height (y = 0.94m)
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.94, 0);
    root.add(pelvis);

    const shorts = this.makeLatheLimb(
      [
        [0.145, -0.09],
        [0.168, -0.02],
        [0.162, 0.06],
      ],
      pantsMat,
      16
    );
    shorts.scale.set(1.06, 1, 0.76);
    pelvis.add(shorts);

    // Sculpted Athletic Legs (+X = Character LEFT, -X = Character RIGHT)
    const buildLeg = (sideSign: 1 | -1): ArticulatedLeg => {
      const thigh = new THREE.Group();
      thigh.position.set(sideSign * 0.112, -0.02, 0);

      const thighMesh = this.makeLatheLimb(
        [
          [0.062, -0.44],
          [0.075, -0.26],
          [0.092, -0.06],
          [0.088, 0.0],
        ],
        pantsMat,
        14
      );
      thigh.add(thighMesh);

      const shin = new THREE.Group();
      shin.position.set(0, -0.44, 0);
      thigh.add(shin);

      const calfMesh = this.makeLatheLimb(
        [
          [0.044, -0.42],
          [0.063, -0.22],
          [0.066, -0.08],
          [0.058, 0.0],
        ],
        pantsMat,
        14
      );
      shin.add(calfMesh);

      // Ribbed white cricket leg pads for batter & wicketkeeper
      if (role === 'batter' || role === 'keeper') {
        const padGroup = new THREE.Group();
        [-0.042, 0, 0.042].forEach((rx) => {
          const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.44, 10), padMat);
          rib.position.set(rx, -0.2, 0.056);
          rib.castShadow = true;
          padGroup.add(rib);
        });
        const kneeRoll = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.065), padMat);
        kneeRoll.position.set(0, 0.02, 0.064);
        padGroup.add(kneeRoll);
        shin.add(padGroup);
      }

      // Athletic cricket shoe
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.072, 0.24), shoeMat);
      shoe.position.set(0, -0.445, 0.045);
      shoe.castShadow = true;
      shin.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.25), soleMat);
      sole.position.set(0, -0.48, 0.045);
      shin.add(sole);

      pelvis.add(thigh);
      return { thigh, shin };
    };

    const leftLeg = buildLeg(1);
    const rightLeg = buildLeg(-1);

    // Sculpted Athletic Torso (attached at waist of pelvis)
    const torso = new THREE.Group();
    torso.position.set(0, 0.04, 0);
    pelvis.add(torso);

    const chestMesh = this.makeLatheLimb(
      [
        [0.152, 0.0],
        [0.168, 0.16],
        [0.205, 0.34],
        [0.215, 0.46],
        [0.145, 0.53],
        [0.078, 0.55],
      ],
      jerseyMat,
      18
    );
    chestMesh.scale.set(1.08, 1, 0.72);
    torso.add(chestMesh);

    // Rounded shoulders
    [-0.21, 0.21].forEach((sx) => {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.074, 12, 10), sleeveMat);
      deltoid.position.set(sx, 0.46, 0);
      deltoid.castShadow = true;
      torso.add(deltoid);
    });

    // Neck + Sculpted Head Pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.55, 0.01);
    torso.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.095, 12), skinMat);
    neck.position.y = 0.04;
    headPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.116, 18, 16), faceMat);
    head.position.y = 0.165;
    head.scale.set(0.92, 1.07, 0.96);
    head.castShadow = true;
    headPivot.add(head);

    // Ears
    [-0.105, 0.105].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
      ear.position.set(ex, 0.16, -0.005);
      ear.scale.set(0.55, 1.1, 0.8);
      headPivot.add(ear);
    });

    if (role === 'batter') {
      // Vented cricket helmet + visor + steel face grille
      const hMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.34, metalness: 0.18 });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
        hMat
      );
      shell.position.y = 0.182;
      shell.castShadow = true;
      headPivot.add(shell);

      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.115), hMat);
      peak.position.set(0, 0.195, 0.115);
      peak.rotation.x = 0.12;
      headPivot.add(peak);

      const grilleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.3 });
      [0.115, 0.145].forEach((gy) => {
        const bar = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.0065, 6, 16, Math.PI), grilleMat);
        bar.position.set(0, gy, 0.045);
        bar.rotation.x = Math.PI * 0.5;
        headPivot.add(bar);
      });
    } else if (role === 'umpire') {
      const hatMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.018, 18), hatMat);
      brim.position.y = 0.235;
      headPivot.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.128, 0.095, 16), hatMat);
      crown.position.y = 0.285;
      headPivot.add(crown);
    } else {
      // Sculpted dark athletic hair
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        hairMat
      );
      hair.position.set(0, 0.18, -0.012);
      hair.rotation.x = -0.18;
      headPivot.add(hair);
    }

    // Sculpted 2-Bone Arms (extending along -Y in local arm space for clean IK orientation)
    const upperLen = 0.27;
    const lowerLen = 0.27;
    const buildArm = (sideSign: 1 | -1): ArticulatedArm => {
      const shoulderLocal = new THREE.Vector3(sideSign * 0.215, 0.46, 0.0);
      const upper = new THREE.Group();
      upper.position.copy(shoulderLocal);

      // Short sleeve + athletic bicep
      const sleeve = this.makeLatheLimb(
        [
          [0.056, -0.15],
          [0.064, -0.05],
          [0.062, 0.0],
        ],
        sleeveMat,
        12
      );
      upper.add(sleeve);

      const bicep = this.makeLatheLimb(
        [
          [0.045, -upperLen],
          [0.051, -0.19],
          [0.053, -0.14],
        ],
        skinMat,
        12
      );
      upper.add(bicep);

      const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
      elbowCap.position.y = -upperLen;
      upper.add(elbowCap);

      const lower = new THREE.Group();
      lower.position.set(0, -upperLen, 0);
      upper.add(lower);

      const fore = this.makeLatheLimb(
        [
          [0.032, -lowerLen + 0.05],
          [0.044, -0.09],
          [0.043, 0.0],
        ],
        skinMat,
        12
      );
      lower.add(fore);

      const isGloved = role === 'batter' || role === 'keeper';
      const hand = new THREE.Mesh(
        new THREE.BoxGeometry(isGloved ? 0.062 : 0.048, 0.075, isGloved ? 0.075 : 0.055),
        isGloved ? gloveMat : skinMat
      );
      hand.position.y = -lowerLen;
      hand.castShadow = true;
      lower.add(hand);

      torso.add(upper);
      return { upper, lower, shoulderLocal, upperLen, lowerLen };
    };

    const leftArm = buildArm(1);
    const rightArm = buildArm(-1);

    // Sculpted English Willow Cricket Bat with exact top/bottom hand grip anchors
    let batRig: THREE.Group | undefined;
    let topGrip: THREE.Object3D | undefined;
    let bottomGrip: THREE.Object3D | undefined;

    if (role === 'batter') {
      batRig = new THREE.Group();
      // Origin of batRig is the center of the two-handed grip on the handle
      const gripMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.88 });
      const willowMat = new THREE.MeshStandardMaterial({ color: '#ecc892', roughness: 0.44, metalness: 0.04 });
      const stickerMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 });

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.28, 12), gripMat);
      handle.position.y = 0.0;
      batRig.add(handle);

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.56, 0.042), willowMat);
      blade.position.y = -0.41;
      blade.castShadow = true;
      batRig.add(blade);

      // Thick spine ridge on back of bat blade + sticker chevron
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.48, 0.022), willowMat);
      spine.position.set(0, -0.4, -0.024);
      batRig.add(spine);

      const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.14, 0.045), stickerMat);
      sticker.position.set(0, -0.32, 0);
      batRig.add(sticker);

      topGrip = new THREE.Object3D();
      topGrip.position.set(0, 0.065, 0); // Left (top) hand anchor
      batRig.add(topGrip);

      bottomGrip = new THREE.Object3D();
      bottomGrip.position.set(0, -0.045, 0); // Right (bottom) hand anchor
      batRig.add(bottomGrip);

      batRig.position.set(-0.24, 0.06, 0.22);
      batRig.rotation.set(0.35, 0, -0.15);
      torso.add(batRig);
    }

    return {
      root,
      role,
      isCustomGLB: false,
      sculpted: {
        pelvis,
        torso,
        headPivot,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        batRig,
        topGrip,
        bottomGrip,
      },
    };
  }

  private buildGLBRig(gltf: GLTF, role: PlayerRole, jerseyColor: string): LoadedRig {
    const root = new THREE.Group();
    const model = SkeletonUtils.clone(gltf.scene) as THREE.Group;

    // Normalize height to ~1.78m and ground feet at y = 0
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 0.05 && (size.y < 1.45 || size.y > 2.05)) {
      model.scale.multiplyScalar(1.78 / size.y);
    }
    model.updateMatrixWorld(true);
    const groundedBox = new THREE.Box3().setFromObject(model);
    model.position.y -= groundedBox.min.y;

    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });

    root.add(model);
    root.updateMatrixWorld(true);

    const bones: RigBones = {
      head: this.findBone(model, ['head']),
      spine: this.findBone(model, ['spine1', 'spine2', 'spine']),
      rightArm: this.findBone(model, ['rightarm', 'upperarm_r', 'upperarm.r', 'arm_r']),
      rightForeArm: this.findBone(model, ['rightforearm', 'lowerarm_r', 'forearm.r', 'forearm_r']),
      rightHand: this.findBone(model, ['righthand', 'hand_r', 'hand.r']),
      leftArm: this.findBone(model, ['leftarm', 'upperarm_l', 'upperarm.l', 'arm_l']),
      leftForeArm: this.findBone(model, ['leftforearm', 'lowerarm_l', 'forearm.l', 'forearm_l']),
      leftLeg: this.findBone(model, ['leftleg', 'lowerleg_l', 'shin.l', 'calf_l']),
      rightLeg: this.findBone(model, ['rightleg', 'lowerleg_r', 'shin.r', 'calf_r']),
    };

    this.attachGLBGear(bones, role, jerseyColor);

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

  private attachGLBGear(bones: RigBones, role: PlayerRole, jerseyColor: string): void {
    if (role === 'batter' && bones.rightHand) {
      const bat = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.017, 0.28, 10),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 })
      );
      handle.position.y = 0.12;
      bat.add(handle);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.108, 0.56, 0.042),
        new THREE.MeshStandardMaterial({ color: '#ecc892', roughness: 0.45 })
      );
      blade.position.y = 0.53;
      blade.castShadow = true;
      bat.add(blade);
      bat.rotation.set(Math.PI * 0.45, 0, 0);
      this.attachProp(bones.rightHand, bat);
    }

    if (role === 'batter' && bones.head) {
      const helmetGrp = new THREE.Group();
      const hMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.32, metalness: 0.2 });
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hMat
      );
      shell.position.y = 0.06;
      helmetGrp.add(shell);
      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.11), hMat);
      peak.position.set(0, 0.08, 0.11);
      helmetGrp.add(peak);
      this.attachProp(bones.head, helmetGrp);
    }
  }
}
