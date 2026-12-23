import * as THREE from 'three';
import { VenueConfig } from '../types/game';
import { TextureFactory } from './TextureFactory';

export interface StumpSet {
  group: THREE.Group;
  stumps: THREE.Mesh[];
  bails: THREE.Mesh[];
  knocked: boolean;
  velocities: THREE.Vector3[];
  rotVels: THREE.Vector3[];
}

export class ArenaBuilder {
  public group = new THREE.Group();
  public batterStumps!: StumpSet;
  public bowlerStumps!: StumpSet;
  public pitchMarker!: THREE.Mesh;
  public pitchMarkerRing!: THREE.Mesh;
  private backWallMesh!: THREE.Mesh;
  private keeperWallMesh!: THREE.Mesh;
  private keeperBoardMesh!: THREE.Mesh;
  private roofGroup = new THREE.Group();
  private impactRing!: THREE.Mesh;
  private impactTimer = 0;

  // 3D Ground Shot-Aim Arrow (anchored at batter crease)
  private aimGroup = new THREE.Group();
  private aimShaft!: THREE.Mesh;
  private aimHead!: THREE.Mesh;
  private aimRing!: THREE.Mesh;
  private aimPulse = 0;

  private brightenHex(hex: string, satBoost: number, lightBoost: number): string {
    const c = new THREE.Color(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(
      hsl.h,
      THREE.MathUtils.clamp(hsl.s + satBoost, 0, 1),
      THREE.MathUtils.clamp(hsl.l + lightBoost, 0, 0.85)
    );
    return `#${c.getHexString()}`;
  }

  public build(venue: VenueConfig, scene: THREE.Scene): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.roofGroup = new THREE.Group();
    this.aimGroup = new THREE.Group();

    const halfL = venue.length / 2;
    const halfW = venue.width / 2;
    const h = venue.height;
    const halfPitch = venue.pitchLength / 2;

    scene.background = new THREE.Color(venue.skyTop);
    scene.fog = new THREE.Fog(venue.skyBottom, 48, 115);

    // Overhead shadowless stadium floodlight fill so turf & players stay crisp and bright
    const arenaFill = new THREE.PointLight('#f8fafc', 36, 46, 1.35);
    arenaFill.position.set(0, h - 0.6, 0.5);
    this.group.add(arenaFill);

    // Vibrant floodlit emerald artificial turf
    const brightPrimary = this.brightenHex(venue.turfPrimary, 0.14, 0.12);
    const brightSecondary = this.brightenHex(venue.turfSecondary, 0.12, 0.10);
    const turfTex = TextureFactory.createTurfTexture(brightPrimary, brightSecondary);
    const turfMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.82,
      metalness: 0.02,
      emissive: new THREE.Color('#0c3b20'),
      emissiveIntensity: 0.32,
    });
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(venue.width + 8, venue.length + 8), turfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    this.group.add(turf);

    // High-contrast bright rolled clay pitch
    const pitchTex = TextureFactory.createPitchTexture();
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      color: '#fff6e5',
      roughness: 0.8,
      metalness: 0.02,
      emissive: new THREE.Color('#4a3822'),
      emissiveIntensity: 0.24,
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(2.8, venue.pitchLength + 2.8), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.015;
    pitch.receiveShadow = true;
    this.group.add(pitch);

    // Crisp white boundary perimeter floor trim
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.22,
      roughness: 0.5,
    });
    const makeBorder = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), trimMat);
      m.position.set(x, 0.03, z);
      this.group.add(m);
    };
    makeBorder(venue.width, 0.14, 0, -halfL);
    makeBorder(venue.width, 0.14, 0, halfL);
    makeBorder(0.14, venue.length, -halfW, 0);
    makeBorder(0.14, venue.length, halfW, 0);

    // Straight boundary wall behind bowler (z = -halfL) -> 6 FULL / 4 BOUNCE
    const straightTex = TextureFactory.createZoneBannerTexture(
      'STRAIGHT BOUNDARY',
      '6 RUNS FULL  •  4 RUNS BOUNCE',
      '#facc15'
    );
    const straightBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(venue.width - 0.6, 1.25),
      new THREE.MeshBasicMaterial({ map: straightTex, side: THREE.DoubleSide })
    );
    straightBoard.position.set(0, 0.68, -halfL + 0.05);
    this.group.add(straightBoard);

    // Behind-keeper wall (z = +halfL) -> auto-hidden when camera is behind batter
    const keeperTex = TextureFactory.createZoneBannerTexture(
      'WICKETKEEPER END',
      'LIVE BALL  •  BYES ONLY',
      '#38bdf8'
    );
    this.keeperBoardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(venue.width - 0.6, 1.1),
      new THREE.MeshBasicMaterial({ map: keeperTex, side: THREE.DoubleSide })
    );
    this.keeperBoardMesh.rotation.y = Math.PI;
    this.keeperBoardMesh.position.set(0, 0.6, halfL - 0.05);
    this.group.add(this.keeperBoardMesh);

    const sideTex = TextureFactory.createZoneBannerTexture(
      'SIDE NET ZONE',
      '2 RUNS FULL  •  1 RUN BOUNCE',
      '#34d399'
    );
    const sideMat = new THREE.MeshBasicMaterial({ map: sideTex, side: THREE.DoubleSide });
    const leftBoard = new THREE.Mesh(new THREE.PlaneGeometry(venue.length - 1.5, 1.0), sideMat);
    leftBoard.rotation.y = -Math.PI / 2;
    leftBoard.position.set(halfW - 0.05, 0.55, 0);
    this.group.add(leftBoard);

    const rightBoard = new THREE.Mesh(new THREE.PlaneGeometry(venue.length - 1.5, 1.0), sideMat);
    rightBoard.rotation.y = Math.PI / 2;
    rightBoard.position.set(-halfW + 0.05, 0.55, 0);
    this.group.add(rightBoard);

    const netTex = TextureFactory.createNetTexture();
    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const makeWallNet = (w: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 1.1), netMat.clone());
      m.position.set(x, 1.1 + (h - 1.1) / 2, z);
      m.rotation.y = ry;
      this.group.add(m);
      return m;
    };

    this.backWallMesh = makeWallNet(venue.width, 0, -halfL, 0);
    this.keeperWallMesh = makeWallNet(venue.width, 0, halfL, Math.PI);
    makeWallNet(venue.length, halfW, 0, -Math.PI / 2);
    makeWallNet(venue.length, -halfW, 0, Math.PI / 2);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.35 });
    const poles: [number, number][] = [
      [-halfW, -halfL], [halfW, -halfL],
      [-halfW, halfL], [halfW, halfL],
      [-halfW, 0], [halfW, 0],
    ];
    poles.forEach(([px, pz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, h, 10), poleMat);
      pole.position.set(px, h / 2, pz);
      this.group.add(pole);
    });

    const ledMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const ledHousingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.4 });
    [-halfW + 0.5, halfW - 0.5].forEach((lx) => {
      [-halfL * 0.55, 0, halfL * 0.55].forEach((lz) => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 2.8), ledHousingMat);
        housing.position.set(lx, h - 0.2, lz);
        this.roofGroup.add(housing);

        const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 2.6), ledMat);
        strip.rotation.x = Math.PI / 2;
        strip.position.set(lx, h - 0.3, lz);
        this.roofGroup.add(strip);
      });
    });

    if (venue.isIndoor) {
      const roofNet = new THREE.Mesh(
        new THREE.PlaneGeometry(venue.width, venue.length),
        new THREE.MeshBasicMaterial({
          map: netTex,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      roofNet.rotation.x = Math.PI / 2;
      roofNet.position.y = h;
      this.roofGroup.add(roofNet);
    }
    this.group.add(this.roofGroup);

    this.batterStumps = this.createStumps(halfPitch);
    this.bowlerStumps = this.createStumps(-halfPitch);
    this.group.add(this.batterStumps.group);
    this.group.add(this.bowlerStumps.group);

    this.pitchMarker = new THREE.Mesh(
      new THREE.CircleGeometry(0.26, 24),
      new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.78, depthWrite: false })
    );
    this.pitchMarker.rotation.x = -Math.PI / 2;
    this.pitchMarker.position.set(0, 0.032, 2.6);
    this.group.add(this.pitchMarker);

    this.pitchMarkerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.39, 28),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.pitchMarkerRing.rotation.x = -Math.PI / 2;
    this.pitchMarkerRing.position.set(0, 0.035, 2.6);
    this.group.add(this.pitchMarkerRing);

    this.buildShotAimArrow(halfPitch);
    this.group.add(this.aimGroup);

    this.impactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.55, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    this.group.add(this.impactRing);

    scene.add(this.group);
  }

  private buildShotAimArrow(halfPitch: number): void {
    this.aimGroup.position.set(0, 0.045, halfPitch - 0.5);
    this.aimGroup.visible = false;

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 32), ringMat);
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimGroup.add(this.aimRing);

    const shaftMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimShaft = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 3.0), shaftMat);
    this.aimShaft.rotation.x = -Math.PI / 2;
    this.aimShaft.position.set(0, 0, -2.05);
    this.aimGroup.add(this.aimShaft);

    const headShape = new THREE.Shape();
    headShape.moveTo(0, 0.58);
    headShape.lineTo(-0.42, -0.22);
    headShape.lineTo(0.42, -0.22);
    headShape.closePath();

    const headMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimHead = new THREE.Mesh(new THREE.ShapeGeometry(headShape), headMat);
    this.aimHead.rotation.x = -Math.PI / 2;
    this.aimHead.position.set(0, 0.002, -3.72);
    this.aimGroup.add(this.aimHead);
  }

  public setShotAim(
    aimX: number,
    aimY: number,
    visible: boolean,
    shotType: 'ground' | 'loft' | 'defend' = 'ground'
  ): void {
    this.aimGroup.visible = visible;
    if (!visible) return;

    let dirX = aimX;
    let dirZ = aimY;
    if (Math.hypot(dirX, dirZ) < 0.15) {
      dirX = 0;
      dirZ = -1;
    }

    // Local arrow points along -Z; rotate around Y so -Z maps onto (dirX, dirZ)
    this.aimGroup.rotation.y = Math.atan2(-dirX, -dirZ);

    const color =
      shotType === 'loft' ? '#facc15' :
      shotType === 'defend' ? '#94a3b8' : '#38bdf8';
    const lengthScale =
      shotType === 'loft' ? 1.18 :
      shotType === 'defend' ? 0.58 : 0.96;

    this.aimGroup.scale.set(1, 1, lengthScale);
    (this.aimRing.material as THREE.MeshBasicMaterial).color.set(color);
    (this.aimShaft.material as THREE.MeshBasicMaterial).color.set(color);
    (this.aimHead.material as THREE.MeshBasicMaterial).color.set(color);
  }

  private createStumps(zPos: number): StumpSet {
    const group = new THREE.Group();
    group.position.set(0, 0, zPos);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#f3c584', roughness: 0.42, metalness: 0.05 });
    const ledCapMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.45 });
    const stumps: THREE.Mesh[] = [];
    const bails: THREE.Mesh[] = [];

    [-0.115, 0, 0.115].forEach((sx) => {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.72, 10), woodMat);
      stump.position.set(sx, 0.36, 0);
      stump.castShadow = true;
      group.add(stump);
      stumps.push(stump);
    });

    [-0.058, 0.058].forEach((bx) => {
      const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.105, 8), ledCapMat);
      bail.rotation.z = Math.PI / 2;
      bail.position.set(bx, 0.73, 0);
      group.add(bail);
      bails.push(bail);
    });

    return {
      group,
      stumps,
      bails,
      knocked: false,
      velocities: stumps.map(() => new THREE.Vector3()),
      rotVels: stumps.map(() => new THREE.Vector3()),
    };
  }

  public resetStumps(): void {
    [this.batterStumps, this.bowlerStumps].forEach((set) => {
      set.knocked = false;
      set.stumps.forEach((s, i) => {
        s.position.set((i - 1) * 0.115, 0.36, 0);
        s.rotation.set(0, 0, 0);
      });
      set.bails.forEach((b, i) => {
        b.position.set(i === 0 ? -0.058 : 0.058, 0.73, 0);
        b.rotation.set(0, 0, Math.PI / 2);
      });
    });
  }

  public knockStumps(end: 'batter' | 'bowler', impactVel: THREE.Vector3): void {
    const set = end === 'batter' ? this.batterStumps : this.bowlerStumps;
    if (set.knocked) return;
    set.knocked = true;
    const dirZ = Math.sign(impactVel.z || 1);
    set.stumps.forEach((_, i) => {
      set.velocities[i].set((Math.random() - 0.5) * 2.4, 2.2 + Math.random() * 1.4, dirZ * (3.5 + Math.random() * 2.5));
      set.rotVels[i].set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10);
    });
  }

  public showImpact(pos: THREE.Vector3, normal: THREE.Vector3, colorHex: string): void {
    this.impactRing.position.copy(pos).addScaledVector(normal, 0.08);
    this.impactRing.lookAt(pos.clone().add(normal));
    (this.impactRing.material as THREE.MeshBasicMaterial).color.set(colorHex);
    (this.impactRing.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.impactRing.scale.setScalar(0.5);
    this.impactTimer = 0.6;
  }

  public setPitchMarker(x: number, z: number, visible: boolean, colorHex = '#22c55e'): void {
    this.pitchMarker.visible = visible;
    this.pitchMarkerRing.visible = visible;
    this.pitchMarker.position.set(x, 0.032, z);
    this.pitchMarkerRing.position.set(x, 0.035, z);
    (this.pitchMarker.material as THREE.MeshBasicMaterial).color.set(colorHex);
  }

  public updateCameraVisibility(cameraPos: THREE.Vector3, venue: VenueConfig): void {
    const halfL = venue.length / 2;
    this.backWallMesh.visible = cameraPos.z > -halfL + 1.5;
    const behindKeeper = cameraPos.z >= halfL - 2.2;
    this.keeperWallMesh.visible = !behindKeeper;
    this.keeperBoardMesh.visible = !behindKeeper;
    this.roofGroup.visible = cameraPos.y < venue.height - 2.0;
  }

  public update(dt: number): void {
    if (this.aimGroup.visible) {
      this.aimPulse += dt * 4.2;
      const alpha = 0.68 + Math.sin(this.aimPulse) * 0.18;
      (this.aimShaft.material as THREE.MeshBasicMaterial).opacity = alpha;
      (this.aimHead.material as THREE.MeshBasicMaterial).opacity = Math.min(0.95, alpha + 0.14);
    }

    if (this.impactTimer > 0) {
      this.impactTimer = Math.max(0, this.impactTimer - dt);
      const t = 1 - this.impactTimer / 0.6;
      this.impactRing.scale.setScalar(0.5 + t * 2.4);
      (this.impactRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }

    [this.batterStumps, this.bowlerStumps].forEach((set) => {
      if (!set.knocked) return;
      set.stumps.forEach((s, i) => {
        set.velocities[i].y -= 9.81 * dt;
        s.position.addScaledVector(set.velocities[i], dt);
        s.rotation.x += set.rotVels[i].x * dt;
        s.rotation.z += set.rotVels[i].z * dt;
        if (s.position.y < 0.05) {
          s.position.y = 0.05;
          set.velocities[i].multiplyScalar(0.4);
          set.velocities[i].y = Math.abs(set.velocities[i].y) * 0.2;
        }
      });
      set.bails.forEach((b) => {
        b.position.y = Math.max(0.03, b.position.y - 3.2 * dt);
        b.rotation.x += 5 * dt;
      });
    });
  }
}
