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
  public spin = new THREE.Vector3(); // lateral Magnus / turn
  public active = false;
  public hasBouncedSinceHit = false;
  public bounceCount = 0;
  public hitByBat = false;
  public isThrow = false;

  public mesh: THREE.Group;
  private trailLine: THREE.Line;
  private trailPoints: THREE.Vector3[] = [];
  private maxTrail = 28;
  private shadowDisc: THREE.Mesh;

  private readonly radius = 0.052; // slightly readable radius for broadcast view
  private readonly gravity = -9.81;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Group();
    // High-visibility optic-red leather cricket ball with crisp white seam
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(this.radius, 20, 20),
      new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#7f1d1d',
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.08,
      })
    );
    core.castShadow = true;
    this.mesh.add(core);

    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(this.radius * 0.99, 0.008, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    this.mesh.add(seam);
    scene.add(this.mesh);

    // Crisp ground shadow under ball (essential for judging height!)
    this.shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    scene.add(this.shadowDisc);

    // Ball trajectory trail
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.72 });
    this.trailLine = new THREE.Line(geo, mat);
    scene.add(this.trailLine);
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

    // 2 substeps for zero tunneling
    const subDt = dt / 2;
    const halfL = venue.length / 2;
    const halfW = venue.width / 2;
    const halfPitch = venue.pitchLength / 2;

    for (let s = 0; s < 2; s++) {
      // Gravity & air drag
      this.vel.y += this.gravity * subDt;
      const speed = this.vel.length();
      const drag = 0.016 * speed;
      this.vel.multiplyScalar(Math.max(0, 1 - drag * subDt));

      // Swing in air before first bounce
      if (!this.hitByBat && this.bounceCount === 0) {
        this.vel.x += this.spin.x * subDt;
      }

      const prevZ = this.pos.z;
      this.pos.addScaledVector(this.vel, subDt);

      // Ground bounce
      if (this.pos.y <= this.radius) {
        this.pos.y = this.radius;
        const onPitch = Math.abs(this.pos.x) < 1.5 && Math.abs(this.pos.z) < halfPitch + 1.2;
        const restitution = onPitch ? 0.66 : 0.48;
        const friction = onPitch ? 0.93 : 0.82;

        if (Math.abs(this.vel.y) > 0.6) {
          this.vel.y = Math.abs(this.vel.y) * restitution;
          // Apply spin turn on first pitch bounce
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
      // Straight boundary behind bowler (z = -halfL) => 6 FULL / 4 BOUNCE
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

      // Behind keeper wall (z = +halfL) => Live / Byes only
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

      // Side nets (x = ±halfW) => 2 FULL / 1 BOUNCE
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

      // Roof net (y = venue.height)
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

    // Update trail
    this.trailPoints.push(this.pos.clone());
    if (this.trailPoints.length > this.maxTrail) this.trailPoints.shift();

    this.syncVisuals();
  }

  public syncVisuals(): void {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.x += 0.25;
    this.mesh.rotation.y += 0.12;
    this.shadowDisc.position.set(this.pos.x, 0.028, this.pos.z);
    const scale = Math.max(0.45, 1 - this.pos.y * 0.12);
    this.shadowDisc.scale.setScalar(scale);

    if (this.trailPoints.length >= 2) {
      this.trailLine.geometry.dispose();
      this.trailLine.geometry = new THREE.BufferGeometry().setFromPoints(this.trailPoints);
      this.trailLine.visible = this.active;
    } else {
      this.trailLine.visible = false;
    }
  }
}
