import * as THREE from 'three';
import { Difficulty, VenueConfig } from '../types/game';
import { CricketerActor } from './CricketerActor';
import { BallPhysics } from '../physics/BallPhysics';

export interface FieldActionResult {
  type: 'none' | 'catch' | 'stop';
  fielderName?: string;
  throwFrom?: THREE.Vector3;
}

/**
 * 6 realistic box cricket fielders with proper spacing (no bunching around pitch).
 * +X = Off Side (left on TV broadcast), -X = Leg Side (right on TV broadcast), -Z = Straight down ground.
 */
export class FieldingAI {
  public fielders: CricketerActor[] = [];
  private chaserIdx = -1;
  private ballCollected = false;

  public setFielders(fielders: CricketerActor[], venue: VenueConfig): void {
    this.fielders = fielders;
    this.applyPresetPositions(venue);
  }

  public applyPresetPositions(venue: VenueConfig): void {
    const hw = venue.width / 2;
    const hl = venue.length / 2;
    const hp = venue.pitchLength / 2;

    const slots: [string, number, number][] = [
      ['WK', 0.18, hp + 2.5],
      ['POINT', hw * 0.72, hp * 0.58],
      ['COVER', hw * 0.68, -hl * 0.18],
      ['LONG-OFF', hw * 0.36, -hl * 0.74],
      ['MID-WKT', -hw * 0.68, -hl * 0.15],
      ['SQ-LEG', -hw * 0.72, hp * 0.62],
    ];

    this.fielders.forEach((f, idx) => {
      const slot = slots[idx % slots.length];
      f.label = slot[0];
      f.homePos.set(slot[1], 0, slot[2]);
      f.pos.copy(f.homePos);
      f.rig.root.lookAt(0, 0, hp);
    });
    this.resetForBall();
  }

  public resetForBall(): void {
    this.chaserIdx = -1;
    this.ballCollected = false;
    this.fielders.forEach((f) => {
      f.pos.copy(f.homePos);
      f.rig.root.lookAt(0, 0, 6.5);
    });
  }

  public update(
    dt: number,
    ball: BallPhysics,
    ballLive: boolean,
    difficulty: Difficulty,
    oneBounceCatch: boolean
  ): FieldActionResult {
    if (!ballLive || this.ballCollected) {
      this.fielders.forEach((f) => f.updateIdle(dt));
      return { type: 'none' };
    }

    const speedCap = difficulty === 'beginner' ? 4.2 : difficulty === 'pro' ? 5.6 : 6.7;
    const catchReach = difficulty === 'beginner' ? 1.15 : difficulty === 'pro' ? 1.48 : 1.75;

    // Predict where ball will be in 0.35s for realistic interception
    const predicted = ball.pos.clone().addScaledVector(ball.vel, 0.35);
    predicted.y = 0;

    // Select closest fielder to predicted ball path
    let bestIdx = 0;
    let bestDist = Infinity;
    this.fielders.forEach((f, i) => {
      const d = f.pos.distanceTo(predicted);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    this.chaserIdx = bestIdx;

    for (let i = 0; i < this.fielders.length; i++) {
      const f = this.fielders[i];
      if (i !== this.chaserIdx) {
        f.rig.root.lookAt(ball.pos.x, 0, ball.pos.z);
        f.updateIdle(dt);
        continue;
      }

      const target = new THREE.Vector3(ball.pos.x, 0, ball.pos.z);
      const toBall = target.clone().sub(f.pos);
      const dist2D = toBall.length();

      if (dist2D > 0.15) {
        toBall.normalize();
        f.pos.addScaledVector(toBall, Math.min(dist2D, speedCap * dt));
        f.rig.root.lookAt(ball.pos.x, 0, ball.pos.z);
        f.updateRunAnimation(dt, speedCap);
      }

      // Check Catch (clean catch in air, or 1-bounce if house rule enabled)
      const catchEligible =
        ball.hitByBat &&
        ((!ball.hasBouncedSinceHit && ball.pos.y >= 0.25 && ball.pos.y <= 2.25) ||
          (oneBounceCatch && ball.bounceCount === 1 && ball.pos.y >= 0.2 && ball.pos.y <= 1.8));

      if (catchEligible && dist2D <= catchReach) {
        this.ballCollected = true;
        ball.active = false;
        return { type: 'catch', fielderName: f.label };
      }

      // Ground stop & collect
      if (ball.hitByBat && ball.hasBouncedSinceHit && ball.pos.y < 1.15 && dist2D <= 1.05) {
        this.ballCollected = true;
        ball.active = false;
        return { type: 'stop', fielderName: f.label, throwFrom: f.pos.clone() };
      }
    }

    return { type: 'none' };
  }
}
