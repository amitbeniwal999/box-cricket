import * as THREE from 'three';
import { ArticulatedArm, LoadedRig } from './CharacterLoader';

const DOWN_VEC = new THREE.Vector3(0, -1, 0);

export class CricketerActor {
  public rig: LoadedRig;
  public homePos = new THREE.Vector3();
  public label: string;
  private animTime = 0;
  private swingProgress = -1;
  private swingStyle: 'ground' | 'loft' | 'defend' = 'ground';
  private activeAction: THREE.AnimationAction | null = null;

  // Reusable vectors for zero-GC 2-bone IK at 60Hz
  private vDiff = new THREE.Vector3();
  private vDir = new THREE.Vector3();
  private vBend = new THREE.Vector3();
  private vElbow = new THREE.Vector3();
  private vUpperDir = new THREE.Vector3();
  private vLowerDir = new THREE.Vector3();
  private vTopGrip = new THREE.Vector3();
  private vBotGrip = new THREE.Vector3();
  private qUpper = new THREE.Quaternion();
  private qUpperInv = new THREE.Quaternion();
  private qLower = new THREE.Quaternion();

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
    // Right-handed side-on batting stance: chest faces off-side (+X), left shoulder points down pitch (-Z)
    this.rig.root.rotation.set(0, 1.82, 0);

    if (this.rig.mixer) {
      if (!this.playGLBClip('Stance', true)) this.playGLBClip('idle', true);
      return;
    }
    this.applySculptedBattingPose(0, 0);
  }

  public updateRunAnimation(dt: number, speed: number): void {
    this.animTime += dt * Math.max(4.5, speed * 2.0);
    if (this.rig.mixer) {
      this.playGLBClip('run', true, Math.max(0.85, speed / 5.0));
      this.rig.mixer.update(dt);
      return;
    }

    const s = this.rig.sculpted;
    if (!s) return;

    const phase = Math.sin(this.animTime);
    const cosP = Math.cos(this.animTime);

    s.pelvis.position.y = 0.92 + Math.abs(cosP) * 0.045;
    s.torso.rotation.set(0.24, -phase * 0.14, 0);
    s.headPivot.rotation.set(-0.18, 0, 0);

    s.leftLeg.thigh.rotation.set(phase * 0.78, 0, 0);
    s.leftLeg.shin.rotation.set(Math.max(0.08, -phase * 0.85 + 0.35), 0, 0);
    s.rightLeg.thigh.rotation.set(-phase * 0.78, 0, 0);
    s.rightLeg.shin.rotation.set(Math.max(0.08, phase * 0.85 + 0.35), 0, 0);

    s.leftArm.upper.rotation.set(-phase * 0.72, 0, 0.1);
    s.leftArm.lower.rotation.set(-0.95, 0, 0);
    s.rightArm.upper.rotation.set(phase * 0.72, 0, -0.1);
    s.rightArm.lower.rotation.set(-0.95, 0, 0);

    if (s.batRig) {
      // Carry bat safely beside right hip while running between wickets
      s.batRig.position.set(-0.24, 0.08, 0.24);
      s.batRig.rotation.set(1.15, 0, 0.18);
    }
  }

  public updateBowlerAction(
    dt: number,
    phase: 'idle' | 'runup' | 'deliver',
    releaseProgress: number
  ): void {
    if (this.rig.mixer) {
      if (phase === 'runup') {
        if (!this.playGLBClip('BowlRunup', true)) this.playGLBClip('run', true, 1.15);
      } else if (phase === 'deliver') {
        if (!this.playGLBClip('BowlRelease', false)) this.playGLBClip('run', true, 0.85);
      } else {
        this.playGLBClip('idle', true);
      }
      this.rig.mixer.update(dt);
      return;
    }

    const s = this.rig.sculpted;
    if (!s) return;

    if (phase === 'runup') {
      this.updateRunAnimation(dt, 5.4);
    } else if (phase === 'deliver') {
      // Overarm fast-bowling gather, wheel, and follow-through
      const t = THREE.MathUtils.clamp(releaseProgress, 0, 1);
      s.pelvis.position.y = 0.94 + Math.sin(t * Math.PI) * 0.09;
      s.torso.rotation.set(0.1 + t * 0.34, -0.45 + t * 0.85, 0.08);
      s.headPivot.rotation.set(-0.12, 0.35 - t * 0.45, 0);

      // Right bowling arm sweeps cleanly over the top
      s.rightArm.upper.rotation.set(-Math.PI * 0.45 - t * Math.PI * 1.45, 0, -0.14);
      s.rightArm.lower.rotation.set(-0.08, 0, 0);

      // Left non-bowling arm pulls down for momentum
      s.leftArm.upper.rotation.set(-1.35 + t * 2.1, 0, 0.24);
      s.leftArm.lower.rotation.set(-0.45 - t * 0.65, 0, 0);

      // Braced front-leg stride
      s.leftLeg.thigh.rotation.set(-0.52, 0, 0);
      s.leftLeg.shin.rotation.set(0.18, 0, 0);
      s.rightLeg.thigh.rotation.set(0.42, 0, 0);
      s.rightLeg.shin.rotation.set(0.55, 0, 0);
    } else {
      this.updateIdle(dt);
    }
  }

  public updateBatter(dt: number): void {
    this.animTime += dt * 2.4;
    if (this.rig.mixer) {
      if (!this.activeAction) this.playGLBClip('idle', true);
      this.rig.mixer.update(dt);
      return;
    }

    if (this.swingProgress >= 0) {
      this.swingProgress += dt * 3.2;
      const t = Math.min(1, this.swingProgress);
      this.applySculptedBattingPose(t, 0);
      if (this.swingProgress >= 1.3) {
        this.swingProgress = -1;
      }
    } else {
      // Natural ready breathing + gentle bat tap
      this.applySculptedBattingPose(0, Math.sin(this.animTime) * 0.025);
    }
  }

  public updateIdle(dt: number): void {
    this.animTime += dt * 2.2;
    if (this.rig.mixer) {
      this.playGLBClip('idle', true);
      this.rig.mixer.update(dt);
      return;
    }

    const s = this.rig.sculpted;
    if (!s) return;

    if (this.rig.role === 'batter') {
      this.applySculptedBattingPose(0, Math.sin(this.animTime) * 0.025);
      return;
    }

    const breathe = Math.sin(this.animTime) * 0.02;

    if (this.rig.role === 'keeper') {
      // Crouched wicketkeeper ready stance
      s.pelvis.position.y = 0.72 + breathe * 0.5;
      s.torso.rotation.set(0.48 + breathe, 0, 0);
      s.headPivot.rotation.set(-0.36, 0, 0);
      s.leftLeg.thigh.rotation.set(-0.85, 0, 0.2);
      s.leftLeg.shin.rotation.set(1.35, 0, 0);
      s.rightLeg.thigh.rotation.set(-0.85, 0, -0.2);
      s.rightLeg.shin.rotation.set(1.35, 0, 0);
      s.leftArm.upper.rotation.set(-0.55, 0, -0.18);
      s.leftArm.lower.rotation.set(-0.65, 0, 0);
      s.rightArm.upper.rotation.set(-0.55, 0, 0.18);
      s.rightArm.lower.rotation.set(-0.65, 0, 0);
    } else if (this.rig.role === 'umpire') {
      // Upright poised umpire stance
      s.pelvis.position.y = 0.94;
      s.torso.rotation.set(0.02 + breathe * 0.4, 0, 0);
      s.headPivot.rotation.set(0, 0, 0);
      s.leftLeg.thigh.rotation.set(0, 0, 0.04);
      s.leftLeg.shin.rotation.set(0, 0, 0);
      s.rightLeg.thigh.rotation.set(0, 0, -0.04);
      s.rightLeg.shin.rotation.set(0, 0, 0);
      s.leftArm.upper.rotation.set(0.14, 0, 0.1);
      s.leftArm.lower.rotation.set(-0.45, 0, 0);
      s.rightArm.upper.rotation.set(0.14, 0, -0.1);
      s.rightArm.lower.rotation.set(-0.45, 0, 0);
    } else {
      // Athletic ready fielding stance (slight knee bend, hands alert in front)
      s.pelvis.position.y = 0.87 + breathe * 0.4;
      s.torso.rotation.set(0.24 + breathe, 0, 0);
      s.headPivot.rotation.set(-0.18, 0, 0);
      s.leftLeg.thigh.rotation.set(-0.34, 0, 0.14);
      s.leftLeg.shin.rotation.set(0.54, 0, 0);
      s.rightLeg.thigh.rotation.set(-0.34, 0, -0.14);
      s.rightLeg.shin.rotation.set(0.54, 0, 0);
      s.leftArm.upper.rotation.set(-0.32, 0, 0.12);
      s.leftArm.lower.rotation.set(-0.55, 0, 0);
      s.rightArm.upper.rotation.set(-0.32, 0, -0.12);
      s.rightArm.lower.rotation.set(-0.55, 0, 0);
    }
  }

  /**
   * Side-on realistic cricket batting stance & swing with analytical 2-bone arm IK.
   * Guarantees BOTH hands stay locked onto the cricket bat handle through every frame.
   */
  private applySculptedBattingPose(swingT: number, breathe: number): void {
    const s = this.rig.sculpted;
    if (!s || !s.batRig || !s.topGrip || !s.bottomGrip) return;

    // Smooth ease curve: quick backlift (0..0.22), explosive downswing & follow-through (0.22..1.0)
    const isSwinging = swingT > 0;
    const backlift = isSwinging ? Math.sin(Math.min(1, swingT / 0.25) * Math.PI * 0.5) * (1 - Math.max(0, (swingT - 0.2) / 0.25)) : 0;
    const follow = isSwinging ? THREE.MathUtils.smoothstep(swingT, 0.18, 0.78) : 0;

    // Slight athletic knee crouch + front-foot stride during drive/loft
    const stride = isSwinging ? follow * (this.swingStyle === 'defend' ? 0.18 : 0.32) : 0;
    s.pelvis.position.y = 0.88 - stride * 0.12 + breathe * 0.3;

    s.leftLeg.thigh.rotation.set(-0.22 - stride * 0.55, 0, 0.18 + stride * 0.15);
    s.leftLeg.shin.rotation.set(0.36 + stride * 0.32, 0, 0);
    s.rightLeg.thigh.rotation.set(-0.26 + stride * 0.22, 0, -0.16);
    s.rightLeg.shin.rotation.set(0.42 + stride * 0.1, 0, 0);

    // Torso leans slightly over the crease and opens through the shot
    const torsoTurn = isSwinging
      ? -backlift * 0.28 + follow * (this.swingStyle === 'loft' ? 0.95 : this.swingStyle === 'defend' ? 0.25 : 0.68)
      : 0;
    s.torso.rotation.set(0.24 - follow * (this.swingStyle === 'loft' ? 0.18 : 0.04) + breathe, torsoTurn, 0);

    // Head stays locked onto the bowler down the pitch (+X in torso space = toward bowler)
    s.headPivot.rotation.set(-0.16, 1.05 - torsoTurn * 0.75, 0);

    // Position and rotate the bat handle in torso space
    if (!isSwinging) {
      // Stance: handle in front of right hip/thigh, blade angled down near crease
      s.batRig.position.set(-0.06, 0.08 + breathe * 0.6, 0.29);
      s.batRig.rotation.set(-0.22, 0.18, -0.32);
    } else if (this.swingStyle === 'loft') {
      // Lofted 6 swing: high backlift -> sweeping upward high over left shoulder
      const gx = THREE.MathUtils.lerp(-0.12, 0.24, follow) - backlift * 0.1;
      const gy = THREE.MathUtils.lerp(0.12, 0.42, follow) + backlift * 0.16;
      const gz = THREE.MathUtils.lerp(0.28, 0.34, Math.sin(follow * Math.PI));
      s.batRig.position.set(gx, gy, gz);
      s.batRig.rotation.set(
        -0.45 + backlift * 0.9 - follow * 1.45,
        0.2 + follow * 0.65,
        -0.55 - backlift * 0.8 + follow * 2.45
      );
    } else if (this.swingStyle === 'defend') {
      // Compact forward defensive dead-bat press
      s.batRig.position.set(0.06 * follow - 0.04, 0.08, 0.31 + follow * 0.08);
      s.batRig.rotation.set(0.18 * follow - 0.1, 0.15, -0.18 + follow * 0.25);
    } else {
      // Crisp ground cover/straight drive
      const gx = THREE.MathUtils.lerp(-0.10, 0.22, follow) - backlift * 0.08;
      const gy = THREE.MathUtils.lerp(0.10, 0.26, follow) + backlift * 0.12;
      const gz = THREE.MathUtils.lerp(0.29, 0.37, Math.sin(follow * Math.PI));
      s.batRig.position.set(gx, gy, gz);
      s.batRig.rotation.set(
        -0.25 + backlift * 0.65 - follow * 0.72,
        0.2 + follow * 0.45,
        -0.38 - backlift * 0.65 + follow * 1.95
      );
    }

    // Update batRig local matrix so topGrip & bottomGrip positions in torso space are exact
    s.batRig.updateMatrix();
    this.vTopGrip.copy(s.topGrip.position).applyMatrix4(s.batRig.matrix);
    this.vBotGrip.copy(s.bottomGrip.position).applyMatrix4(s.batRig.matrix);

    // Solve analytical 2-bone IK so BOTH hands stay glued to the bat handle
    this.solveArmIK(s.leftArm, this.vTopGrip, 0.85, 0.15, 0.45);
    this.solveArmIK(s.rightArm, this.vBotGrip, -0.85, -0.15, -0.15);
  }

  private solveArmIK(
    arm: ArticulatedArm,
    targetTorso: THREE.Vector3,
    poleX: number,
    poleY: number,
    poleZ: number
  ): void {
    const L1 = arm.upperLen;
    const L2 = arm.lowerLen;

    this.vDiff.subVectors(targetTorso, arm.shoulderLocal);
    const rawDist = this.vDiff.length();
    const dist = THREE.MathUtils.clamp(rawDist, 0.06, L1 + L2 - 0.004);
    this.vDir.copy(this.vDiff).divideScalar(rawDist > 0.0001 ? rawDist : 1);

    const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    this.vBend.set(poleX, poleY, poleZ);
    const dot = this.vBend.dot(this.vDir);
    this.vBend.addScaledVector(this.vDir, -dot);
    if (this.vBend.lengthSq() < 0.0001) {
      this.vBend.set(0, -1, 0);
    } else {
      this.vBend.normalize();
    }

    this.vElbow
      .copy(arm.shoulderLocal)
      .addScaledVector(this.vDir, L1 * cosA)
      .addScaledVector(this.vBend, L1 * sinA);

    // Orient upper arm (-Y local axis -> shoulder-to-elbow direction)
    this.vUpperDir.subVectors(this.vElbow, arm.shoulderLocal).normalize();
    this.qUpper.setFromUnitVectors(DOWN_VEC, this.vUpperDir);
    arm.upper.quaternion.copy(this.qUpper);

    // Orient forearm in upper arm's local space (-Y local axis -> elbow-to-target direction)
    this.vLowerDir.subVectors(targetTorso, this.vElbow).normalize();
    this.qUpperInv.copy(this.qUpper).invert();
    this.vLowerDir.applyQuaternion(this.qUpperInv).normalize();
    this.qLower.setFromUnitVectors(DOWN_VEC, this.vLowerDir);
    arm.lower.quaternion.copy(this.qLower);
  }
}
