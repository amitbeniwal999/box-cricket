import * as THREE from 'three';
import { CameraMode, VenueConfig } from '../types/game';

/**
 * Mode 3 + 4 Behind-the-Batter Camera System:
 * - Before delivery (Mode 3): High Tactical Arena view behind the batter (~7m lift) showing batter, pitch, bowler run-up & fielders.
 * - After ball is hit (Mode 4): Dynamic Auto-Zoom Wide (~12m lift + wider FOV) framing all 6 fielders, both batters & ball path.
 */
export class BroadcastCamera {
  public camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'broadcast';
  private desiredPos = new THREE.Vector3(0, 7.2, 13.6);
  private desiredLook = new THREE.Vector3(0, 0.7, -1.6);
  private currentLook = new THREE.Vector3(0, 0.7, -1.6);
  private baseFov = 54;
  private targetFov = 54;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.1, 160);
    this.camera.position.copy(this.desiredPos);
    this.camera.lookAt(this.currentLook);
  }

  public resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.baseFov = aspect < 0.85 ? 58 : 44;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    venue: VenueConfig,
    ballPos: THREE.Vector3,
    ballInPlay: boolean
  ): void {
    const isPortrait = this.camera.aspect < 0.85;
    const halfL = venue.length / 2;

    if (this.mode === 'allField' || (this.mode === 'broadcast' && ballInPlay)) {
      // MODE 4: Dynamic Auto-Zoom Wide (all 6 fielders + full turf + running batters)
      const wideZ = halfL + (isPortrait ? 5.8 : 4.2);
      const wideY = isPortrait ? 12.6 : 10.6;
      const panX = THREE.MathUtils.clamp(ballPos.x * 0.24, -2.6, 2.6);
      const lookZ = THREE.MathUtils.clamp(ballPos.z * 0.22 - 1.2, -5.0, 2.5);

      this.desiredPos.set(panX, wideY, wideZ);
      this.desiredLook.set(panX * 0.75, 0.4, lookZ);
      this.targetFov = this.baseFov + (isPortrait ? 8 : 6);
    } else if (this.mode === 'bowler') {
      // Optional Pro Close Behind-Batter view (lower lift for tight ball reading)
      this.desiredPos.set(-0.35, isPortrait ? 3.8 : 3.4, halfL - 3.6);
      this.desiredLook.set(0, 0.95, -3.2);
      this.targetFov = this.baseFov - 6;
    } else {
      // MODE 3: High Tactical Arena (behind the batter before & during delivery)
      const tacZ = halfL + (isPortrait ? 0.6 : -0.4);
      const tacY = isPortrait ? 7.4 : 6.8;
      this.desiredPos.set(0, tacY, tacZ);
      this.desiredLook.set(0, 0.65, -1.8);
      this.targetFov = this.baseFov;
    }

    const posRate = 1 - Math.exp(-(ballInPlay ? 4.2 : 5.5) * dt);
    this.camera.position.lerp(this.desiredPos, posRate);
    this.currentLook.lerp(this.desiredLook, posRate);
    this.camera.lookAt(this.currentLook);

    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, posRate);
      this.camera.updateProjectionMatrix();
    }
  }
}