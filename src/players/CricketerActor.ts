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

  public playGLBClip(name: string, loop = true): void {
    if (!this.rig.actions) return;
    const next = this.rig.actions[name];
    if (!next || next === this.activeAction) return;
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.fadeIn(0.15).play();
    if (this.activeAction) this.activeAction.fadeOut(0.15);
    this.activeAction = next;
  }

  public triggerBatSwing(style: 'ground' | 'loft' | 'defend'): void {
    this.swingStyle = style;
    this.swingProgress = 0;
    this.playGLBClip(style === 'loft' ? 'SwingLoft' : 'SwingDrive', false);
  }

  public setStance(): void {
    this.swingProgress = -1;
    this.rig.root.rotation.set(0, Math.PI, 0); // Face bowler (-Z)
    if (this.rig.parts) {
      const p = this.rig.parts;
      p.torso.rotation.set(0.14, -0.45, 0);
      p.leftArm.rotation.set(-0.55, 0, -0.15);
      p.rightArm.rotation.set(-0.62, 0, 0.2);
      p.leftLeg.rotation.set(-0.14, 0, 0.12);
      p.rightLeg.rotation.set(0.14, 0, -0.12);
      if (p.batPivot) {
        p.batPivot.rotation.set(-0.3, 0, 0.15);
      }
    }
    this.playGLBClip('Stance', true);
  }

  public updateRunAnimation(dt: number, speed: number): void {
    this.animTime += dt * Math.max(4, speed * 1.9);
    if (this.rig.mixer) {
      this.playGLBClip('Run', true);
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
    p.torso.rotation.x = 0.22;
    p.torso.rotation.y = 0;
  }

  public updateBowlerAction(dt: number, phase: 'idle' | 'runup' | 'deliver', releaseProgress: number): void {
    if (this.rig.mixer) {
      this.playGLBClip(phase === 'deliver' ? 'BowlRelease' : phase === 'runup' ? 'BowlRunup' : 'Idle', phase !== 'deliver');
      this.rig.mixer.update(dt);
      return;
    }
    if (!this.rig.parts) return;
    const p = this.rig.parts;
    if (phase === 'runup') {
      this.updateRunAnimation(dt, 5.2);
    } else if (phase === 'deliver') {
      // Smooth overarm bowling wheel
      const armAngle = -Math.PI * 0.6 - releaseProgress * Math.PI * 1.55;
      p.rightArm.rotation.x = armAngle;
      p.leftArm.rotation.x = -0.6 + releaseProgress * 1.2;
      p.torso.rotation.x = 0.12 + releaseProgress * 0.3;
      p.leftLeg.rotation.x = -0.4;
      p.rightLeg.rotation.x = 0.35;
    } else {
      this.updateIdle(dt);
    }
  }

  public updateBatter(dt: number): void {
    if (this.rig.mixer) {
      this.rig.mixer.update(dt);
      return;
    }
    if (this.swingProgress >= 0 && this.rig.parts) {
      this.swingProgress += dt * 3.4;
      const t = Math.min(1, this.swingProgress);
      const p = this.rig.parts;
      if (this.swingStyle === 'loft') {
        p.torso.rotation.y = -0.5 + t * 1.35;
        p.torso.rotation.x = 0.18 - t * 0.25;
        if (p.batPivot) {
          p.batPivot.rotation.x = -0.4 - Math.sin(t * Math.PI) * 1.95;
          p.batPivot.rotation.z = 0.2 + t * 0.8;
        }
      } else if (this.swingStyle === 'defend') {
        p.torso.rotation.x = 0.28;
        if (p.batPivot) {
          p.batPivot.rotation.x = -0.15 - Math.sin(t * Math.PI) * 0.45;
        }
      } else {
        p.torso.rotation.y = -0.45 + t * 1.05;
        if (p.batPivot) {
          p.batPivot.rotation.x = -0.35 - Math.sin(t * Math.PI) * 1.45;
        }
      }
      if (this.swingProgress >= 1.25) {
        this.swingProgress = -1;
      }
    }
  }

  public updateIdle(dt: number): void {
    this.animTime += dt * 2.1;
    if (this.rig.mixer) {
      this.playGLBClip('Idle', true);
      this.rig.mixer.update(dt);
      return;
    }
    if (!this.rig.parts) return;
    const p = this.rig.parts;
    p.torso.rotation.x = 0.08 + Math.sin(this.animTime) * 0.03;
    p.torso.rotation.y = 0;
    p.leftLeg.rotation.set(0, 0, 0.05);
    p.rightLeg.rotation.set(0, 0, -0.05);
    p.leftArm.rotation.set(-0.18, 0, -0.12);
    p.rightArm.rotation.set(-0.18, 0, 0.12);
  }
}
