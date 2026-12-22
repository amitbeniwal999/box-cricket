import * as THREE from 'three';
import { LoadedRig } from './CharacterLoader';

export class CricketerActor {
  public rig: LoadedRig;
  public homePos = new THREE.Vector3();
  public label: string;
  private animTime = 0;
  private swingProgress = -1;
  private swingStyle: 'ground' | 'loft' | 'defend' = 'ground';
  private activeAction: THREE.AnimationAction | null = null;

  constructor(rig: LoadedRig, label: string, homePos: THREE.Vector3) {
    this.rig = rig;
    this.label = label;
    this.homePos.copy(homePos);
    this.rig.root.position.copy(homePos);
  }

  public get pos(): THREE.Vector3 {
    return this.rig.root.position;
  }

  public playGLBClip(name: string, loop = true, timeScale = 1): boolean {
    if (!this.rig.actions) return false;
    const next = this.rig.actions[name] ?? this.rig.actions[name.toLowerCase()];
    if (!next) return false;
    next.timeScale = timeScale;
    if (next === this.activeAction) return true;
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.fadeIn(0.16).play();
    if (this.activeAction) this.activeAction.fadeOut(0.16);
    this.activeAction = next;
    return true;
  }

  public triggerBatSwing(style: 'ground' | 'loft' | 'defend'): void {
    this.swingStyle = style;
    this.swingProgress = 0;
    this.playGLBClip(style === 'loft' ? 'SwingLoft' : 'SwingDrive', false);
  }

  public setStance(): void {
    this.swingProgress = -1;
    this.rig.root.rotation.set(0, Math.PI, 0);
    if (this.rig.mixer) {
      if (!this.playGLBClip('Stance', true)) this.playGLBClip('idle', true);
      this.applyGLBBattingPose(0);
      return;
    }
    if (this.rig.parts) {
      const p = this.rig.parts;
      p.torso.rotation.set(0.14, -0.45, 0);
      p.leftArm.rotation.set(-0.55, 0, -0.15);
      p.rightArm.rotation.set(-0.62, 0, 0.2);
      if (p.batPivot) p.batPivot.rotation.set(-0.3, 0, 0.15);
    }
  }

  public updateRunAnimation(dt: number, speed: number): void {
    this.animTime += dt * Math.max(4, speed * 1.9);
    if (this.rig.mixer) {
      this.playGLBClip('run', true, Math.max(0.85, speed / 5.0));
      this.rig.mixer.update(dt);
      return;
    }
    if (!this.rig.parts) return;
    const p = this.rig.parts;
    const s = Math.sin(this.animTime);
    p.leftLeg.rotation.x = s * 0.72;
    p.rightLeg.rotation.x = -s * 0.72;
    p.leftArm.rotation.x = -s * 0.65;
    p.rightArm.rotation.x = s * 0.65;
  }

  public updateBowlerAction(
    dt: number,
    phase: 'idle' | 'runup' | 'deliver',
    releaseProgress: number
  ): void {
    if (this.rig.mixer) {
      if (phase === 'runup') {
        if (!this.playGLBClip('BowlRunup', true)) this.playGLBClip('run', true, 1.15);
        this.rig.mixer.update(dt);
      } else if (phase === 'deliver') {
        const hasCustom = this.playGLBClip('BowlRelease', false);
        if (!hasCustom) this.playGLBClip('run', true, 0.8);
        this.rig.mixer.update(dt);
        if (!hasCustom) this.applyGLBBowlingRelease(releaseProgress);
      } else {
        this.playGLBClip('idle', true);
        this.rig.mixer.update(dt);
      }
      return;
    }
    if (!this.rig.parts) return;
    if (phase === 'runup') {
      this.updateRunAnimation(dt, 5.2);
    } else if (phase === 'deliver') {
      this.rig.parts.rightArm.rotation.x = -Math.PI * 0.6 - releaseProgress * Math.PI * 1.55;
    } else {
      this.updateIdle(dt);
    }
  }

  public updateBatter(dt: number): void {
    if (this.rig.mixer) {
      if (!this.activeAction) this.playGLBClip('idle', true);
      this.rig.mixer.update(dt);
      if (this.swingProgress >= 0) {
        this.swingProgress += dt * 3.4;
        this.applyGLBBattingPose(Math.min(1, this.swingProgress));
        if (this.swingProgress >= 1.25) {
          this.swingProgress = -1;
          this.playGLBClip('idle', true);
        }
      } else {
        this.applyGLBBattingPose(0);
      }
      return;
    }
    if (this.swingProgress >= 0 && this.rig.parts) {
      this.swingProgress += dt * 3.4;
      const t = Math.min(1, this.swingProgress);
      this.rig.parts.torso.rotation.y = -0.45 + t * 1.2;
      if (this.rig.parts.batPivot) {
        this.rig.parts.batPivot.rotation.x = -0.35 - Math.sin(t * Math.PI) * 1.65;
      }
      if (this.swingProgress >= 1.25) this.swingProgress = -1;
    }
  }

  public updateIdle(dt: number): void {
    this.animTime += dt * 2.1;
    if (this.rig.mixer) {
      this.playGLBClip('idle', true);
      this.rig.mixer.update(dt);
      if (this.rig.role === 'batter') this.applyGLBBattingPose(0);
      return;
    }
    if (!this.rig.parts) return;
    this.rig.parts.torso.rotation.x = 0.08 + Math.sin(this.animTime) * 0.03;
  }

  private applyGLBBattingPose(swingT: number): void {
    const b = this.rig.bones;
    if (!b) return;
    const arc = Math.sin(swingT * Math.PI);
    const power = this.swingStyle === 'loft' ? 1.35 : this.swingStyle === 'defend' ? 0.45 : 1.0;

    if (b.spine) {
      b.spine.rotation.x += 0.22 - arc * 0.18 * power;
      b.spine.rotation.y += -0.42 + swingT * 1.05 * power;
    }
    if (b.rightArm) {
      b.rightArm.rotation.x += 0.55 - arc * 1.45 * power;
      b.rightArm.rotation.z += -0.35 + swingT * 0.75 * power;
    }
    if (b.rightForeArm) {
      b.rightForeArm.rotation.x += 0.65 - arc * 0.4;
    }
    if (b.leftArm) {
      b.leftArm.rotation.x += 0.45 - arc * 1.15 * power;
      b.leftArm.rotation.z += 0.45 - swingT * 0.55 * power;
    }
    if (b.leftForeArm) {
      b.leftForeArm.rotation.x += 0.55;
    }
  }

  private applyGLBBowlingRelease(t: number): void {
    const b = this.rig.bones;
    if (!b) return;
    if (b.spine) {
      b.spine.rotation.x += 0.18 + t * 0.32;
    }
    if (b.rightArm) {
      b.rightArm.rotation.x = -Math.PI * 0.55 - t * Math.PI * 1.5;
      b.rightArm.rotation.z = -0.18;
    }
    if (b.leftArm) {
      b.leftArm.rotation.x = -0.7 + t * 1.4;
    }
  }
}