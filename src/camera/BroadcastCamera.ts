import * as THREE from 'three';
import { CameraMode, VenueConfig } from '../types/game';

/**
 * Clean TV Broadcast & All-Field Tactical Camera System.
 * - Broadcast mode: Elevated behind-bowler TV lens focused cleanly on batter & pitch (no giant dark dead space).
 * - All-Field Tactical mode (auto-triggers on bat contact): Smoothly pulls up & back so ALL 6 fielders + both batters are clearly visible.
 */
export class BroadcastCamera {
  public camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'broadcast';
  private desiredPos = new THREE.Vector3(0, 4.6, -10.8);
  private desiredLook = new THREE.Vector3(0, 1.05, 4.6);
  private currentLook = new THREE.Vector3(0, 1.05, 4.6);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 140);
    this.camera.position.copy(this.desiredPos);
    this.camera.lookAt(this.currentLook);
  }

  public resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    // Slightly wider FOV on portrait phones so both off and leg sides stay framed
    this.camera.fov = aspect < 0.85 ? 50 : 38;
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    venue: VenueConfig,
    ballPos: THREE.Vector3,
    ballInPlay: boolean
  ): void {
    const isPortrait = this.camera.aspect < 0.85;
    const hp = venue.pitchLength / 2;

    if (this.mode === 'allField' || (this.mode === 'broadcast' && ballInPlay)) {
      // Wide Tactical All-Field View: shows all 6 fielders, both batters, and ball flight cleanly
      const pullZ = isPortrait ? -venue.length * 0.68 : -venue.length * 0.56;
      const pullY = isPortrait ? 13.8 : 11.2;
      this.desiredPos.set(ballPos.x * 0.18, pullY, pullZ);
      this.desiredLook.set(ballPos.x * 0.25, 0.6, ballPos.z * 0.28);
    } else if (this.mode === 'bowler') {
      this.desiredPos.set(-0.85, 2.35, -hp - 3.6);
      this.desiredLook.set(0, 1.0, hp);
    } else {
      // Classic TV Broadcast Framing: batter is big & sharp in upper-middle, pitch fills frame, zero dead ceiling space
      this.desiredPos.set(-0.95, isPortrait ? 4.3 : 3.9, isPortrait ? -hp - 4.4 : -hp - 4.9);
      this.desiredLook.set(0, 1.05, hp - 0.8);
    }

    const lerpRate = 1 - Math.exp(-5.2 * dt);
    this.camera.position.lerp(this.desiredPos, lerpRate);
    this.currentLook.lerp(this.desiredLook, lerpRate);
    this.camera.lookAt(this.currentLook);
  }
}
