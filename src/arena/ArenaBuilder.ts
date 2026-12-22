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
  private roofGroup = new THREE.Group();
  private impactRing!: THREE.Mesh;
  private impactTimer = 0;

  public build(venue: VenueConfig, scene: THREE.Scene): void {
    // Clear previous arena if rebuilding
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.roofGroup = new THREE.Group();

    const halfL = venue.length / 2;
    const halfW = venue.width / 2;
    const h = venue.height;
    const halfPitch = venue.pitchLength / 2;

    // Sky / Atmosphere
    scene.background = new THREE.Color(venue.skyTop);
    scene.fog = new THREE.Fog(venue.skyBottom, 34, 82);

    // Turf floor
    const turfTex = TextureFactory.createTurfTexture(venue.turfPrimary, venue.turfSecondary);
    const turfMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(venue.width + 8, venue.length + 8), turfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    this.group.add(turf);

    // Rolled clay pitch
    const pitchTex = TextureFactory.createPitchTexture();
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(2.8, venue.pitchLength + 2.8), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.015;
    pitch.receiveShadow = true;
    this.group.add(pitch);

    // Boundary perimeter floor trim
    const trimMat = new THREE.MeshStandardMaterial({ color: '#e8eef5', roughness: 0.6 });
    const makeBorder = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), trimMat);
      m.position.set(x, 0.03, z);
      this.group.add(m);
    };
    makeBorder(venue.width, 0.14, 0, -halfL);
    makeBorder(venue.width, 0.14, 0, halfL);
    makeBorder(0.14, venue.length, -halfW, 0);
    makeBorder(0.14, venue.length, halfW, 0);

    // Advertising / Scoring zone skirts (low 1.15m height so never clutters view)
    // STRAIGHT BOUNDARY WALL (behind bowler at z = -halfL) -> 6 FULL / 4 BOUNCE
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

    // BEHIND KEEPER WALL (z = +halfL) -> LIVE BALL / BYES ONLY (NOT A 6!)
    const keeperTex = TextureFactory.createZoneBannerTexture(
      'WICKETKEEPER END',
      'LIVE BALL  •  BYES ONLY',
      '#38bdf8'
    );
    const keeperBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(venue.width - 0.6, 1.1),
      new THREE.MeshBasicMaterial({ map: keeperTex, side: THREE.DoubleSide })
    );
    keeperBoard.rotation.y = Math.PI;
    keeperBoard.position.set(0, 0.6, halfL - 0.05);
    this.group.add(keeperBoard);

    // SIDE BOARDS (x = ±halfW) -> 2 FULL / 1 BOUNCE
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

    // Semi-transparent Protective Nets
    const netTex = TextureFactory.createNetTexture();
    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.42,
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

    // Corner structural poles (clean steel, never blocking pitch view)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.35 });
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

    // Overhead lighting bars (placed high on sides so NEVER cuts across broadcast camera)
    const ledMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const ledHousingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.4 });
    [-halfW + 0.5, halfW - 0.5].forEach((lx) => {
      [-halfL * 0.55, 0, halfL * 0.55].forEach((lz) => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 2.8), ledHousingMat);
        housing.position.set(lx, h - 0.2, lz);
        this.roofGroup.add(housing);

        const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 2.6), ledMat);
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
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      roofNet.rotation.x = Math.PI / 2;
      roofNet.position.y = h;
      this.roofGroup.add(roofNet);
    }
    this.group.add(this.roofGroup);

    // Stumps (Batter end +halfPitch, Bowler end -halfPitch)
    this.batterStumps = this.createStumps(halfPitch);
    this.bowlerStumps = this.createStumps(-halfPitch);
    this.group.add(this.batterStumps.group);
    this.group.add(this.bowlerStumps.group);

    // Pitch bounce target marker
    this.pitchMarker = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 24),
      new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.72, depthWrite: false })
    );
    this.pitchMarker.rotation.x = -Math.PI / 2;
    this.pitchMarker.position.set(0, 0.03, 2.6);
    this.group.add(this.pitchMarker);

    this.pitchMarkerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 28),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.pitchMarkerRing.rotation.x = -Math.PI / 2;
    this.pitchMarkerRing.position.set(0, 0.032, 2.6);
    this.group.add(this.pitchMarkerRing);

    // Net impact ripple indicator
    this.impactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.55, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    this.group.add(this.impactRing);

    scene.add(this.group);
  }

  private createStumps(zPos: number): StumpSet {
    const group = new THREE.Group();
    group.position.set(0, 0, zPos);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#eab676', roughness: 0.45, metalness: 0.05 });
    const ledCapMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.35 });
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
    this.pitchMarker.position.set(x, 0.03, z);
    this.pitchMarkerRing.position.set(x, 0.032, z);
    (this.pitchMarker.material as THREE.MeshBasicMaterial).color.set(colorHex);
  }

  public updateCameraVisibility(cameraPos: THREE.Vector3, venue: VenueConfig): void {
    // Automatically hide camera-side net and high roof so camera view is 100% unobstructed
    this.backWallMesh.visible = cameraPos.z > -venue.length / 2 + 1.2;
    this.keeperWallMesh.visible = cameraPos.z < venue.length / 2 - 1.2;
    this.roofGroup.visible = cameraPos.y < venue.height - 1.2;
  }

  public update(dt: number): void {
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
