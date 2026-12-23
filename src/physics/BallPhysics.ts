import * as THREE from 'three';
import { RulesConfig, VenueConfig } from '../types/game';

export type WallZone = 'straight' | 'side' | 'keeper' | 'roof';

export interface WallCollisionEvent {
  zone: WallZone;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  onTheFull: boolean;
}

export interface PhysicsCallbacks {
  onPitchBounce: (pos: THREE.Vector3, speed: number) => void;
  onWallHit: (ev: WallCollisionEvent) => void;
  onStumpHit: (end: 'batter' | 'bowler', vel: THREE.Vector3) => void;
}

export class BallPhysics {
  public pos = new THREE.Vector3(0, 1.9, -6.5);
  public vel = new THREE.Vector3();
  public spin = new THREE.Vector3();
  public active = false;
  public hasBouncedSinceHit = false;
  public bounceCount = 0;
  public hitByBat = false;
  public isThrow = false;

  public mesh: THREE.Group;
  private trailGroup = new THREE.Group();
  private trailNodes: THREE.Mesh[] = [];
  private trailPoints: THREE.Vector3[] = [];
  private readonly maxTrail = 20;
  private shadowDisc: THREE.Mesh;

  private readonly radius = 0.062;
  private readonly gravity = -9.81;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Group();

    // Classic fluorescent green Vicky / Cosco box-cricket tennis ball (matte felt finish)
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(this.radius, 22, 22),
      new THREE.MeshStandardMaterial({
        color: '#b7f527',
        emissive: '#84cc16',
        emissiveIntensity: 0.34,
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    core.castShadow = true;
    this.mesh.add(core);

    // Exact closed 3D curved white tennis-ball seam sitting flush on sphere
    const seamPts: THREE.Vector3[] = [];
    const segments = 64;
    const seamR = this.radius * 1.015;
    const a = 0.72;
    const b = 0.28;
    const c = 2 * Math.sqrt(a * b);
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const x = a * Math.cos(t) + b * Math.cos(3 * t);
      const y = a * Math.sin(t) - b * Math.sin(3 * t);
      const z = c * Math.sin(2 * t);
      seamPts.push(new THREE.Vector3(x * seamR, y * seamR, z * seamR));
    }
    const seamCurve = new THREE.CatmullRomCurve3(seamPts, true);
    const seam = new THREE.Mesh(
      new THREE.TubeGeometry(seamCurve, 64, 0.0048, 6, true),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    this.mesh.add(seam);
    scene.add(this.mesh);

    // Crisp ground shadow under ball to judge bounce height
    this.shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 16),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    scene.add(this.shadowDisc);

    // Pooled 3D mesh trail (works crisply on iOS Safari Retina where 1px WebGL lines disappear)
    const nodeGeo = new THREE.SphereGeometry(1, 10, 10);
    for (let i = 0; i < this.maxTrail; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#d9f99d',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const node = new THREE.Mesh(nodeGeo, mat);
      node.visible = false;
      this.trailGroup.add(node);
      this.trailNodes.push(node);
    }
    scene.add(this.trailGroup);
  }

  public reset(startPos: THREE.Vector3): void {
    this.pos.copy(startPos);
    this.vel.set(0, 0, 0);
    this.spin.set(0, 0, 0);
    this.active = false;
    this.hasBouncedSinceHit = false;
    this.bounceCount = 0;
    this.hitByBat = false;
    this.isThrow = false;
    this.trailPoints = [];
    this.syncVisuals();
  }

  public launchDelivery(
    releasePos: THREE.Vector3,
    targetX: number,
    targetZ: number,
    flightToBounceSec: number,
    swingAccelX: number,
    spinTurnX: number
  ): void {
    this.pos.copy(releasePos);
    const t = Math.max(0.28, flightToBounceSec);
    const vx = (targetX - releasePos.x - 0.5 * swingAccelX * t * t) / t;
    const vz = (targetZ - releasePos.z) / t;
    const vy = (this.radius - releasePos.y - 0.5 * this.gravity * t * t) / t;

    this.vel.set(vx, vy, vz);
    this.spin.set(swingAccelX, 0, spinTurnX);
    this.active = true;
    this.hasBouncedSinceHit = false;
    this.bounceCount = 0;
    this.hitByBat = false;
    this.isThrow = false;
    this.trailPoints = [this.pos.clone()];
    this.syncVisuals();
  }

  public strikeBall(exitVel: THREE.Vector3): void {
    this.vel.copy(exitVel);
    this.spin.set(0, 0, 0);
    this.hitByBat = true;
    this.hasBouncedSinceHit = false;
    this.bounceCount = 0;
    this.isThrow = false;
    this.active = true;
    this.trailPoints = [this.pos.clone()];
  }

  public throwBall(from: THREE.Vector3, targetStump: THREE.Vector3, speed = 19): void {
    this.pos.copy(from);
    this.pos.y = 1.45;
    const dist = from.distanceTo(targetStump);
    const t = Math.max(0.22, dist / speed);
    this.vel.set(
      (targetStump.x - this.pos.x) / t,
      (0.55 - this.pos.y - 0.5 * this.gravity * t * t) / t,
      (targetStump.z - this.pos.z) / t
    );
    this.spin.set(0, 0, 0);
    this.isThrow = true;
    this.active = true;
    this.trailPoints = [this.pos.clone()];
  }

  public step(
    dt: number,
    venue: VenueConfig,
    _rules: RulesConfig,
    callbacks: PhysicsCallbacks
  ): void {
    if (!this.active) return;

    const subDt = dt / 2;
    const halfL = venue.length / 2;
    const halfW = venue.width / 2;
    const halfPitch = venue.pitchLength / 2;

    for (let s = 0; s < 2; s++) {
      this.vel.y += this.gravity * subDt;
      const speed = this.vel.length();
      const drag = 0.016 * speed;
      this.vel.multiplyScalar(Math.max(0, 1 - drag * subDt));

      if (!this.hitByBat && this.bounceCount === 0) {
        this.vel.x += this.spin.x * subDt;
      }

      const prevZ = this.pos.z;
      this.pos.addScaledVector(this.vel, subDt);

      // Ground bounce (livelier tennis-ball bounce on pitch & turf)
      if (this.pos.y <= this.radius) {
        this.pos.y = this.radius;
        const onPitch = Math.abs(this.pos.x) < 1.5 && Math.abs(this.pos.z) < halfPitch + 1.2;
        const restitution = onPitch ? 0.69 : 0.52;
        const friction = onPitch ? 0.93 : 0.83;

        if (Math.abs(this.vel.y) > 0.6) {
          this.vel.y = Math.abs(this.vel.y) * restitution;
          if (!this.hitByBat && this.bounceCount === 0) {
            this.vel.x += this.spin.z;
          }
          callbacks.onPitchBounce(this.pos.clone(), this.vel.length());
        } else {
          this.vel.y = 0;
          this.vel.x *= Math.pow(0.45, subDt);
          this.vel.z *= Math.pow(0.45, subDt);
        }

        this.vel.x *= friction;
        this.vel.z *= friction;
        this.bounceCount++;
        if (this.hitByBat) this.hasBouncedSinceHit = true;
      }

      // Stump collision check (Batter end at +halfPitch)
      if (!this.hitByBat && !this.isThrow && prevZ < halfPitch && this.pos.z >= halfPitch) {
        if (Math.abs(this.pos.x) <= 0.16 && this.pos.y <= 0.74) {
          callbacks.onStumpHit('batter', this.vel.clone());
          this.vel.multiplyScalar(0.35);
          this.vel.z *= -0.3;
        }
      }

      // Throw stump collision check
      if (this.isThrow) {
        if (Math.abs(this.pos.z - halfPitch) < 0.25 && Math.abs(this.pos.x) < 0.28 && this.pos.y < 0.85) {
          callbacks.onStumpHit('batter', this.vel.clone());
          this.active = false;
          break;
        }
        if (Math.abs(this.pos.z + halfPitch) < 0.25 && Math.abs(this.pos.x) < 0.28 && this.pos.y < 0.85) {
          callbacks.onStumpHit('bowler', this.vel.clone());
          this.active = false;
          break;
        }
      }

      // Arena boundary net collisions
      const netDamping = 0.26;
      if (this.pos.z <= -halfL + this.radius) {
        this.pos.z = -halfL + this.radius;
        this.vel.z = Math.abs(this.vel.z) * netDamping;
        this.vel.x *= 0.45;
        this.vel.y *= 0.4;
        callbacks.onWallHit({
          zone: 'straight',
          position: this.pos.clone(),
          normal: new THREE.Vector3(0, 0, 1),
          onTheFull: !this.hasBouncedSinceHit,
        });
      }

      if (this.pos.z >= halfL - this.radius) {
        this.pos.z = halfL - this.radius;
        this.vel.z = -Math.abs(this.vel.z) * netDamping;
        this.vel.x *= 0.45;
        callbacks.onWallHit({
          zone: 'keeper',
          position: this.pos.clone(),
          normal: new THREE.Vector3(0, 0, -1),
          onTheFull: !this.hasBouncedSinceHit,
        });
      }

      if (this.pos.x >= halfW - this.radius) {
        this.pos.x = halfW - this.radius;
        this.vel.x = -Math.abs(this.vel.x) * netDamping;
        this.vel.z *= 0.55;
        callbacks.onWallHit({
          zone: 'side',
          position: this.pos.clone(),
          normal: new THREE.Vector3(-1, 0, 0),
          onTheFull: !this.hasBouncedSinceHit,
        });
      } else if (this.pos.x <= -halfW + this.radius) {
        this.pos.x = -halfW + this.radius;
        this.vel.x = Math.abs(this.vel.x) * netDamping;
        this.vel.z *= 0.55;
        callbacks.onWallHit({
          zone: 'side',
          position: this.pos.clone(),
          normal: new THREE.Vector3(1, 0, 0),
          onTheFull: !this.hasBouncedSinceHit,
        });
      }

      if (this.pos.y >= venue.height - this.radius) {
        this.pos.y = venue.height - this.radius;
        this.vel.y = -Math.abs(this.vel.y) * 0.35;
        this.vel.x *= 0.7;
        this.vel.z *= 0.7;
        callbacks.onWallHit({
          zone: 'roof',
          position: this.pos.clone(),
          normal: new THREE.Vector3(0, -1, 0),
          onTheFull: !this.hasBouncedSinceHit,
        });
      }
    }

    this.trailPoints.push(this.pos.clone());
    if (this.trailPoints.length > this.maxTrail) {
      this.trailPoints.shift();
    }

    this.syncVisuals();
  }

  public syncVisuals(): void {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.x += 0.28;
    this.mesh.rotation.y += 0.14;
    this.shadowDisc.position.set(this.pos.x, 0.028, this.pos.z);
    const shadowScale = Math.max(0.45, 1 - this.pos.y * 0.1);
    this.shadowDisc.scale.setScalar(shadowScale);

    const count = this.trailPoints.length;
    const trailColor = this.hitByBat ? '#facc15' : this.isThrow ? '#fb7185' : '#d9f99d';

    for (let i = 0; i < this.maxTrail; i++) {
      const node = this.trailNodes[i];
      if (!this.active || i >= count) {
        node.visible = false;
        continue;
      }
      const frac = (i + 1) / count;
      node.visible = true;
      node.position.copy(this.trailPoints[i]);
      node.scale.setScalar(0.014 + frac * 0.036);
      const mat = node.material as THREE.MeshBasicMaterial;
      mat.color.set(trailColor);
      mat.opacity = frac * 0.72;
    }
  }
}
