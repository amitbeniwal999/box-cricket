import * as THREE from 'three';
import {
  CameraMode,
  DeliveryType,
  Difficulty,
  EventBanner,
  GameSpeed,
  GraphicsTier,
  MatchPhase,
  MatchSnapshot,
  ShotType,
  VenueId,
} from '../types/game';
import { VENUES } from '../config/venues';
import { DEFAULT_RULES } from '../config/rules';
import { detectDefaultGraphics, GRAPHICS_PRESETS } from '../config/graphics';
import { ArenaBuilder } from '../arena/ArenaBuilder';
import { BallPhysics } from '../physics/BallPhysics';
import { CharacterLoader } from '../players/CharacterLoader';
import { CricketerActor } from '../players/CricketerActor';
import { FieldingAI } from '../players/FieldingAI';
import { BroadcastCamera } from '../camera/BroadcastCamera';
import { MatchController } from '../match/MatchController';
import { AudioEngine } from './AudioEngine';

const SWEET_SPOT = 0.71;

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam: BroadcastCamera;
  private arena = new ArenaBuilder();
  private ball: BallPhysics;
  private charLoader = new CharacterLoader();
  private fieldingAI = new FieldingAI();
  private audio = new AudioEngine();
  private match: MatchController;

  private ambientLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private batter!: CricketerActor;
  private nonStriker!: CricketerActor;
  private bowler!: CricketerActor;
  private umpire!: CricketerActor;

  private venueId: VenueId = 'indoor';
  private graphics: GraphicsTier = detectDefaultGraphics();
  private speed: GameSpeed = 1.0;
  private difficulty: Difficulty = 'pro';
  private rules = { ...DEFAULT_RULES };

  private phase: MatchPhase = 'menu';
  private rafId = 0;
  private lastTime = 0;
  private physicsAccum = 0;
  private readonly fixedDt = 1 / 60;
  private fps = 60;
  private fpsAccum = 0;
  private fpsFrames = 0;

  private phaseTimer = 0;
  private currentBounceX = 0;
  private currentBounceZ = 2.4;
  private currentBallSpeedKph = 118;
  private chosenDelivery: DeliveryType = 'fast';
  private aimX = 0;
  private aimY = -1;
  private chosenShot: ShotType = 'ground';
  private swungThisBall = false;
  private timingProgress = 0;
  private timingActive = false;
  private timingFreezeTimer = 0;

  private runsThisBall = 0;
  private boundaryRuns = 0;
  private wicketThisBall: string | null = null;
  private isRunning = false;
  private runProgress = 0;
  private runEndFlip = false;
  private deadBallPending = false;
  private bannerCounter = 0;
  private eventBanner: EventBanner | null = null;
  private bannerTimer = 0;

  private onSnapshot: (snap: MatchSnapshot) => void;
  private uiAccum = 0;

  constructor(container: HTMLElement, onSnapshot: (snap: MatchSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.match = new MatchController(this.rules);

    this.renderer = new THREE.WebGLRenderer({
      antialias: GRAPHICS_PRESETS[this.graphics].antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    this.container.appendChild(this.renderer.domElement);

    this.cam = new BroadcastCamera(container.clientWidth / Math.max(1, container.clientHeight));
    this.ball = new BallPhysics(this.scene);

    this.setupLights();
    this.applyGraphics(this.graphics);
    this.handleResize();
    window.addEventListener('resize', this.handleResize);

    this.initSceneAsync();
  }

  private async initSceneAsync(): Promise<void> {
    await this.charLoader.preloadCustomModels();
    this.rebuildVenueAndActors();
    this.lastTime = performance.now();
    this.emitSnapshot();
    this.loop(this.lastTime);
  }

  private setupLights(): void {
    this.ambientLight = new THREE.HemisphereLight('#f0f9ff', '#27593b', 1.35);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight('#fffdf5', 2.0);
    this.sunLight.position.set(9, 18, 9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 18;
    this.sunLight.shadow.camera.bottom = -18;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Subtle cool floodlight counter-fill from bowler end so faces & jerseys stay bright
    this.rimLight = new THREE.DirectionalLight('#dbeafe', 0.85);
    this.rimLight.position.set(-8, 12, -14);
    this.scene.add(this.rimLight);
  }

  private rebuildVenueAndActors(): void {
    const venue = VENUES[this.venueId];
    this.arena.build(venue, this.scene);
    this.ambientLight.intensity = venue.ambientIntensity * 1.35;
    this.sunLight.intensity = venue.sunIntensity * 1.28;

    [this.batter, this.nonStriker, this.bowler, this.umpire, ...this.fieldingAI.fielders].forEach((a) => {
      if (a) this.scene.remove(a.rig.root);
    });

    const hp = venue.pitchLength / 2;
    const batColor = this.match.innings.battingTeam === 'player' ? '#2563eb' : '#dc2626';
    const bowlColor = this.match.innings.battingTeam === 'player' ? '#dc2626' : '#2563eb';

    // Right-handed batter stands slightly on leg side (-X) facing off side (+X)
    this.batter = new CricketerActor(
      this.charLoader.spawn('batter', batColor, '#f8fafc'),
      'BATTER',
      new THREE.Vector3(-0.34, 0, hp - 0.45)
    );
    this.batter.setStance();
    this.scene.add(this.batter.rig.root);

    this.nonStriker = new CricketerActor(
      this.charLoader.spawn('batter', batColor, '#f8fafc'),
      'NON-STRIKER',
      new THREE.Vector3(0.95, 0, -hp + 0.35)
    );
    this.scene.add(this.nonStriker.rig.root);

    this.bowler = new CricketerActor(
      this.charLoader.spawn('bowler', bowlColor, '#0f172a'),
      'BOWLER',
      new THREE.Vector3(-0.55, 0, -hp - 4.4)
    );
    this.scene.add(this.bowler.rig.root);

    this.umpire = new CricketerActor(
      this.charLoader.spawn('umpire', '#f8fafc', '#1e293b'),
      'UMPIRE',
      new THREE.Vector3(0.15, 0, -hp - 1.2)
    );
    this.scene.add(this.umpire.rig.root);

    const fielders: CricketerActor[] = [];
    for (let i = 0; i < 6; i++) {
      const role = i === 0 ? 'keeper' : 'fielder';
      const actor = new CricketerActor(
        this.charLoader.spawn(role, bowlColor, '#0f172a'),
        `F${i}`,
        new THREE.Vector3(0, 0, 0)
      );
      this.scene.add(actor.rig.root);
      fielders.push(actor);
    }
    this.fieldingAI.setFielders(fielders, venue);
    this.ball.reset(new THREE.Vector3(-0.55, 1.9, -hp - 4.4));
    this.syncShotAimArrow();
  }

  private syncShotAimArrow(): void {
    const showAim =
      this.match.innings.battingTeam === 'player' &&
      !this.swungThisBall &&
      (this.phase === 'ready' || this.phase === 'runup' || this.phase === 'delivery');
    this.arena.setShotAim(this.aimX, this.aimY, showAim, this.chosenShot);
  }

  public applyGraphics(tier: GraphicsTier): void {
    this.graphics = tier;
    const p = GRAPHICS_PRESETS[tier];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, p.maxPixelRatio));
    this.renderer.shadowMap.enabled = p.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sunLight.castShadow = p.shadows;
    this.sunLight.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
    this.emitSnapshot();
  }

  public setVenue(id: VenueId): void {
    this.venueId = id;
    this.rebuildVenueAndActors();
    this.emitSnapshot();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cam.mode = mode;
    this.emitSnapshot();
  }

  public setSpeed(speed: GameSpeed): void {
    this.speed = speed;
    this.emitSnapshot();
  }

  public setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    this.emitSnapshot();
  }

  public setOvers(overs: number): void {
    this.rules.oversPerInnings = overs;
    this.emitSnapshot();
  }

  public setAim(x: number, y: number): void {
    this.aimX = Math.max(-1, Math.min(1, x));
    this.aimY = Math.max(-1, Math.min(1, y));
    this.syncShotAimArrow();
  }

  public setShotType(shot: ShotType): void {
    this.chosenShot = shot;
    this.syncShotAimArrow();
  }

  public setBowlingDelivery(type: DeliveryType): void {
    this.chosenDelivery = type;
  }

  public setBowlingTarget(x: number, zNorm: number): void {
    const hp = VENUES[this.venueId].pitchLength / 2;
    this.currentBounceX = THREE.MathUtils.clamp(x, -0.95, 0.95);
    this.currentBounceZ = THREE.MathUtils.lerp(-0.4, hp - 1.0, THREE.MathUtils.clamp(zNorm, 0, 1));
    const color = zNorm > 0.72 ? '#ef4444' : zNorm > 0.35 ? '#22c55e' : '#f59e0b';
    this.arena.setPitchMarker(this.currentBounceX, this.currentBounceZ, true, color);
  }

  public startMatch(playerBatsFirst = true): void {
    this.audio.unlock();
    this.match.startNewMatch(this.rules, playerBatsFirst);
    this.rebuildVenueAndActors();
    this.prepareNextBall();
  }

  public continueSecondInnings(): void {
    this.match.startSecondInnings();
    this.rebuildVenueAndActors();
    this.prepareNextBall();
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.arena.setPitchMarker(0, 0, false);
    this.syncShotAimArrow();
    this.emitSnapshot();
  }

  private prepareNextBall(): void {
    const venue = VENUES[this.venueId];
    const hp = venue.pitchLength / 2;
    this.arena.resetStumps();
    this.fieldingAI.resetForBall();

    this.batter.pos.set(-0.34, 0, hp - 0.45);
    this.batter.setStance();
    this.nonStriker.pos.set(0.95, 0, -hp + 0.35);
    this.bowler.pos.set(-0.55, 0, -hp - 4.4);
    this.bowler.rig.root.rotation.set(0, 0, 0);

    this.swungThisBall = false;
    this.runsThisBall = 0;
    this.boundaryRuns = 0;
    this.wicketThisBall = null;
    this.isRunning = false;
    this.runProgress = 0;
    this.runEndFlip = false;
    this.deadBallPending = false;
    this.timingProgress = 0;
    this.timingActive = false;
    this.timingFreezeTimer = 0;
    this.ball.reset(new THREE.Vector3(-0.55, 1.85, -hp - 4.4));

    if (this.match.innings.battingTeam === 'player') {
      this.pickAIDelivery();
      this.phase = 'ready';
      this.phaseTimer = 0.85;
    } else {
      this.setBowlingTarget(0.05, 0.58);
      this.phase = 'bowlerAim';
      this.timingActive = true;
      this.timingProgress = 0;
    }
    this.syncShotAimArrow();
    this.emitSnapshot();
  }

  private pickAIDelivery(): void {
    const hp = VENUES[this.venueId].pitchLength / 2;
    const types: DeliveryType[] = ['fast', 'inswing', 'outswing', 'yorker', 'offspin'];
    this.chosenDelivery = types[Math.floor(Math.random() * types.length)];
    const zNorm = this.chosenDelivery === 'yorker' ? 0.88 : 0.32 + Math.random() * 0.45;
    const isWide = Math.random() < 0.08;
    const x = isWide ? (Math.random() > 0.5 ? 1.18 : -1.18) : (Math.random() - 0.5) * 0.72;
    this.currentBounceX = x;
    this.currentBounceZ = THREE.MathUtils.lerp(-0.4, hp - 0.9, zNorm);
    const color = zNorm > 0.72 ? '#ef4444' : zNorm > 0.35 ? '#22c55e' : '#f59e0b';
    this.arena.setPitchMarker(this.currentBounceX, this.currentBounceZ, true, color);
  }

  public triggerBowlingRelease(): void {
    if (this.phase !== 'bowlerAim') return;
    this.audio.unlock();
    const err = Math.abs(this.timingProgress - SWEET_SPOT);
    if (err > 0.12) {
      this.currentBounceX += (Math.random() - 0.5) * 0.85;
    }
    this.timingActive = false;
    this.phase = 'runup';
    this.phaseTimer = 0;
    this.emitSnapshot();
  }

  public triggerBatSwing(): void {
    if (this.phase !== 'delivery' || this.swungThisBall || this.match.innings.battingTeam !== 'player') return;
    this.audio.unlock();
    this.swungThisBall = true;
    this.syncShotAimArrow();
    this.batter.triggerBatSwing(this.chosenShot);
    this.evaluateShot(this.timingProgress);
  }

  public toggleRun(): void {
    if (!this.isRunEligible()) return;
    this.isRunning = !this.isRunning;
    this.emitSnapshot();
  }

  private isRunEligible(): boolean {
    if (this.phase !== 'ballInPlay' || this.deadBallPending || this.match.innings.battingTeam !== 'player') {
      return false;
    }
    // Wait a beat after contact and hide RUN while ball is clearly sailing toward the straight 6 net
    if (this.phaseTimer < 0.28) return false;
    const obviousSixFlight = !this.ball.hasBouncedSinceHit && this.ball.vel.z < -12.5 && this.ball.pos.y > 2.0;
    return !obviousSixFlight;
  }

  private evaluateShot(timing: number): void {
    const diff = Math.abs(timing - SWEET_SPOT);
    const hp = VENUES[this.venueId].pitchLength / 2;
    const distFromStumpX = Math.abs(this.ball.pos.x);

    this.timingFreezeTimer = 0.85;

    if (distFromStumpX > 1.25 || diff > 0.27) {
      return;
    }

    // Behind-the-batter camera mapping:
    // Joystick RIGHT (+aimX) -> +X (Off Side)
    // Joystick LEFT (-aimX)  -> -X (Leg Side)
    // Joystick UP (-aimY)    -> -Z (Straight toward 6-run back net)
    let dirX = this.aimX;
    let dirZ = this.aimY;
    if (Math.hypot(dirX, dirZ) < 0.15) {
      dirX = 0;
      dirZ = -1;
    } else {
      const len = Math.hypot(dirX, dirZ);
      dirX /= len;
      dirZ /= len;
    }

    const behindSquarePenalty = dirZ > 0.25 ? 0.52 : 1.0;

    let speed = 10;
    let launchVy = 1.8;

    if (diff <= 0.09) {
      // PERFECT TIMING (inside the green sweet spot)
      if (this.chosenShot === 'loft') {
        speed = 23.0 * behindSquarePenalty;
        launchVy = 9.0;
        this.showBanner('PERFECT TIMING!', 'SWEET SPOT LOFT', 'gold');
      } else if (this.chosenShot === 'defend') {
        speed = 4.6;
        launchVy = 0.5;
        this.showBanner('SOLID DEFENSE', 'DEAD BAT', 'blue');
      } else {
        speed = 18.8 * behindSquarePenalty;
        launchVy = 1.9;
        this.showBanner('CRISP STROKE!', 'SWEET SPOT DRIVE', 'green');
      }
      this.audio.playBatCrack(1.0);
    } else if (diff <= 0.155) {
      // GOOD TIMING (clean contact, reachable by boundary fielders)
      if (this.chosenShot === 'loft') {
        speed = 15.2 * behindSquarePenalty;
        launchVy = 7.4;
      } else if (this.chosenShot === 'defend') {
        speed = 3.6;
        launchVy = 0.4;
      } else {
        speed = 13.4 * behindSquarePenalty;
        launchVy = 1.4;
      }
      this.audio.playBatCrack(0.65);
    } else {
      // EARLY / LATE MISTIME: genuinely weak off-the-toe chop or catchable skyer (never rolls for 4)
      const isEarly = timing < SWEET_SPOT;
      if (this.chosenShot === 'loft') {
        speed = 5.4;
        launchVy = 7.8;
      } else if (this.chosenShot === 'defend') {
        speed = 3.1;
        launchVy = 2.2;
      } else {
        speed = 6.0;
        launchVy = 1.5;
      }
      // Early swings pull toward leg (-X); late edges slice toward off (+X)
      dirX += isEarly ? -0.45 : 0.48;
      const mLen = Math.hypot(dirX, dirZ) || 1;
      dirX /= mLen;
      dirZ /= mLen;

      this.audio.playBatCrack(0.28);
      this.showBanner(isEarly ? 'EARLY MISTIME!' : 'LATE EDGE!', 'WATCH THE FIELDERS', 'neutral');
    }

    const exitVel = new THREE.Vector3(dirX * speed, launchVy, dirZ * speed);
    this.ball.pos.z = Math.min(this.ball.pos.z, hp - 0.45);
    this.ball.strikeBall(exitVel);
    this.phase = 'ballInPlay';
    this.phaseTimer = 0;
    this.arena.setPitchMarker(0, 0, false);
    this.syncShotAimArrow();
    this.emitSnapshot();
  }

  private launchCurrentDelivery(): void {
    const venue = VENUES[this.venueId];
    const hp = venue.pitchLength / 2;
    const isSpin = this.chosenDelivery === 'offspin';
    const flightToBounce = isSpin ? 0.68 : 0.50;
    this.currentBallSpeedKph = isSpin ? 76 : this.chosenDelivery === 'yorker' ? 131 : 122;

    const swingX =
      this.chosenDelivery === 'inswing' ? -1.45 :
      this.chosenDelivery === 'outswing' ? 1.45 : 0;
    const spinTurnX = isSpin ? -2.2 : 0;

    this.ball.launchDelivery(
      new THREE.Vector3(-0.45, 1.98, -hp + 0.1),
      this.currentBounceX,
      this.currentBounceZ,
      flightToBounce,
      swingX,
      spinTurnX
    );

    this.phase = 'delivery';
    this.timingActive = this.match.innings.battingTeam === 'player';
    this.timingProgress = 0;
    this.timingFreezeTimer = 0;
    this.syncShotAimArrow();
    this.emitSnapshot();
  }

  private showBanner(title: string, subtitle: string, tone: EventBanner['tone']): void {
    this.bannerCounter++;
    this.eventBanner = { id: this.bannerCounter, title, subtitle, tone };
    this.bannerTimer = 2.0;
    this.emitSnapshot();
  }

  private finishBall(isWide = false): void {
    if (this.phase === 'deadBall' || this.phase === 'inningsBreak' || this.phase === 'matchOver') return;
    this.phase = 'deadBall';
    this.phaseTimer = 1.8;
    this.timingActive = false;
    this.timingFreezeTimer = 0;
    this.isRunning = false;
    this.arena.setPitchMarker(0, 0, false);
    this.syncShotAimArrow();

    const totalRuns = this.boundaryRuns > 0 ? this.boundaryRuns : this.runsThisBall;
    const status = isWide
      ? this.match.recordWide()
      : this.match.recordLegalDelivery(totalRuns, this.boundaryRuns >= 4, this.wicketThisBall);

    if (status === 'inningsOver') {
      this.phase = 'inningsBreak';
    } else if (status === 'matchOver') {
      this.phase = 'matchOver';
    }
    this.emitSnapshot();
  }

  private stepSimulation(dt: number): void {
    const sDt = dt * this.speed;
    const venue = VENUES[this.venueId];
    const hp = venue.pitchLength / 2;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.eventBanner = null;
      }
    }

    if (this.timingFreezeTimer > 0) {
      this.timingFreezeTimer -= dt;
      if (this.timingFreezeTimer <= 0 && this.phase !== 'delivery' && this.phase !== 'bowlerAim') {
        this.timingActive = false;
      }
    }

    if (this.phase === 'ready') {
      this.phaseTimer -= sDt;
      this.batter.updateIdle(sDt);
      this.bowler.updateIdle(sDt);
      if (this.phaseTimer <= 0) {
        this.phase = 'runup';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'bowlerAim') {
      this.timingProgress = (this.timingProgress + sDt * 0.85) % 1;
      this.bowler.updateIdle(sDt);
    } else if (this.phase === 'runup') {
      this.phaseTimer += sDt;
      const runupDur = 1.35;
      const t = Math.min(1, this.phaseTimer / runupDur);
      this.bowler.pos.z = THREE.MathUtils.lerp(-hp - 4.4, -hp - 0.1, t);
      this.bowler.updateBowlerAction(sDt, t > 0.78 ? 'deliver' : 'runup', Math.max(0, (t - 0.78) / 0.22));
      this.ball.pos.set(this.bowler.pos.x + 0.1, 1.55 + Math.sin(t * Math.PI) * 0.45, this.bowler.pos.z + 0.25);
      this.ball.syncVisuals();
      if (t >= 1) {
        this.launchCurrentDelivery();
      }
    } else if (this.phase === 'delivery') {
      if (!this.swungThisBall) {
        const startZ = -hp + 0.1;
        const hitZ = hp - 0.45;
        const totalSpan = (hitZ - startZ) / SWEET_SPOT;
        this.timingProgress = THREE.MathUtils.clamp((this.ball.pos.z - startZ) / totalSpan, 0, 1);
      }

      this.batter.updateBatter(sDt);
      this.bowler.updateIdle(sDt);

      if (this.match.innings.battingTeam === 'ai' && !this.swungThisBall && this.timingProgress >= SWEET_SPOT - 0.02) {
        this.swungThisBall = true;
        const aiErr = this.difficulty === 'beginner' ? 0.14 : this.difficulty === 'pro' ? 0.08 : 0.04;
        const aiTiming = SWEET_SPOT + (Math.random() - 0.5) * aiErr * 2;
        this.aimX = (Math.random() - 0.5) * 1.4;
        this.aimY = -0.85 + Math.random() * 0.35;
        this.chosenShot = Math.random() > 0.55 ? 'loft' : 'ground';
        this.batter.triggerBatSwing(this.chosenShot);
        this.evaluateShot(aiTiming);
      }

      if (this.ball.pos.z > hp + 1.15 && !this.ball.hitByBat) {
        const isWide = Math.abs(this.ball.pos.x) > 1.05;
        if (isWide) {
          this.showBanner('WIDE BALL!', '+1 EXTRA RUN', 'blue');
          this.finishBall(true);
        } else {
          this.showBanner('DOT BALL', this.swungThisBall ? 'SWING & MISS' : 'LEFT ALONE', 'neutral');
          this.finishBall(false);
        }
      }
    } else if (this.phase === 'ballInPlay') {
      this.phaseTimer += sDt;
      this.batter.updateBatter(sDt);

      if (this.isRunning && !this.deadBallPending) {
        this.runProgress += sDt * 0.62;
        const zA = THREE.MathUtils.lerp(hp - 0.45, -hp + 0.35, this.runEndFlip ? 1 - this.runProgress : this.runProgress);
        const zB = THREE.MathUtils.lerp(-hp + 0.35, hp - 0.45, this.runEndFlip ? 1 - this.runProgress : this.runProgress);
        this.batter.pos.z = zA;
        this.nonStriker.pos.z = zB;
        this.batter.updateRunAnimation(sDt, 5.2);
        this.nonStriker.updateRunAnimation(sDt, 5.2);

        if (this.runProgress >= 1) {
          this.runsThisBall += 1;
          this.runProgress = 0;
          this.runEndFlip = !this.runEndFlip;
          this.isRunning = false;
          this.showBanner(`${this.runsThisBall} RUN${this.runsThisBall > 1 ? 'S' : ''}!`, 'SAFE AT CREASE', 'green');
        }
      }

      if (this.match.innings.battingTeam === 'ai' && !this.deadBallPending && !this.isRunning && this.runsThisBall < 1 && this.phaseTimer > 0.45) {
        if (this.ball.pos.distanceTo(new THREE.Vector3(0, 0, hp)) > 5.5) {
          this.isRunning = true;
        }
      }

      const fieldRes = this.fieldingAI.update(
        sDt,
        this.ball,
        !this.deadBallPending && !this.ball.isThrow,
        this.difficulty,
        this.rules.oneBounceCatch
      );

      if (fieldRes.type === 'catch') {
        this.wicketThisBall = `c ${fieldRes.fielderName}`;
        this.deadBallPending = true;
        this.audio.playCheer(true);
        this.showBanner('OUT! CAUGHT!', `BRILLIANT CATCH BY ${fieldRes.fielderName}`, 'red');
        this.finishBall(false);
      } else if (fieldRes.type === 'stop' && fieldRes.throwFrom) {
        if (this.isRunning && this.runProgress > 0.15 && this.runProgress < 0.92) {
          this.ball.throwBall(fieldRes.throwFrom, new THREE.Vector3(0, 0.45, hp));
          this.showBanner('DIRECT THROW!', `${fieldRes.fielderName} FIRES AT STUMPS`, 'blue');
        } else {
          this.deadBallPending = true;
          this.showBanner(
            this.runsThisBall > 0 ? `${this.runsThisBall} RUN${this.runsThisBall > 1 ? 'S' : ''}` : 'FIELDED!',
            `STOPPED BY ${fieldRes.fielderName}`,
            this.runsThisBall > 0 ? 'green' : 'neutral'
          );
          this.finishBall(false);
        }
      }

      if (!this.deadBallPending && this.ball.vel.length() < 0.45 && this.phaseTimer > 1.2) {
        this.finishBall(false);
      }
      if (this.phaseTimer > 7.5) {
        this.finishBall(false);
      }
    } else if (this.phase === 'deadBall') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.prepareNextBall();
      }
    }

    this.ball.step(sDt, venue, this.rules, {
      onPitchBounce: (_pos, spd) => {
        this.audio.playBounce(Math.min(1, spd / 20));
      },
      onStumpHit: (end, vel) => {
        this.arena.knockStumps(end, vel);
        this.audio.playStumps();
        this.audio.playCheer(true);
        if (this.ball.isThrow && this.isRunning && this.runProgress > 0.12 && this.runProgress < 0.94) {
          this.wicketThisBall = 'run out';
          this.showBanner('RUN OUT!', 'DIRECT HIT ON THE STUMPS', 'red');
          this.finishBall(false);
        } else if (!this.ball.hitByBat) {
          this.wicketThisBall = 'bowled';
          this.showBanner('BOWLED!', 'TIMBER! STUMPS SHATTERED', 'red');
          this.finishBall(false);
        }
      },
      onWallHit: (ev) => {
        this.audio.playNetHit();
        if (!this.ball.hitByBat || this.deadBallPending) return;

        if (ev.zone === 'straight') {
          this.arena.showImpact(ev.position, ev.normal, '#facc15');
          this.deadBallPending = true;
          if (ev.onTheFull) {
            this.boundaryRuns = this.rules.backNetFullRuns;
            this.audio.playCheer(true);
            this.showBanner('SIX! MAXIMUM!', 'STRAIGHT BACK NET ON THE FULL', 'gold');
          } else {
            this.boundaryRuns = this.rules.backNetBounceRuns;
            this.audio.playCheer(false);
            this.showBanner('FOUR RUNS!', 'STRAIGHT BOUNDARY AFTER BOUNCE', 'green');
          }
          this.finishBall(false);
        } else if (ev.zone === 'side') {
          this.arena.showImpact(ev.position, ev.normal, '#34d399');
          const sideRuns = ev.onTheFull ? this.rules.sideNetFullRuns : this.rules.sideNetBounceRuns;
          if (sideRuns > this.runsThisBall) {
            this.runsThisBall = sideRuns;
            this.showBanner(`+${sideRuns} SIDE NET`, ev.onTheFull ? 'ON THE FULL • LIVE BALL' : 'BOUNCE • LIVE BALL', 'green');
          }
          if (this.rules.sideNetDeadBall) {
            this.deadBallPending = true;
            this.finishBall(false);
          }
        } else if (ev.zone === 'keeper') {
          this.arena.showImpact(ev.position, ev.normal, '#38bdf8');
        }
      },
    });

    this.arena.update(sDt);
    const showWide = this.phase === 'ballInPlay' || (this.phase === 'deadBall' && this.ball.hitByBat);
    this.cam.update(dt, venue, this.ball.pos, showWide);
    this.arena.updateCameraVisibility(this.cam.camera.position, venue);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const frameDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.fpsAccum += frameDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.physicsAccum += frameDt;
    while (this.physicsAccum >= this.fixedDt) {
      this.stepSimulation(this.fixedDt);
      this.physicsAccum -= this.fixedDt;
    }

    this.renderer.render(this.scene, this.cam.camera);

    const uiInterval = this.timingActive ? 0.016 : 0.05;
    this.uiAccum += frameDt;
    if (this.uiAccum >= uiInterval) {
      this.uiAccum = 0;
      this.emitSnapshot();
    }
  };

  private emitSnapshot(): void {
    this.onSnapshot({
      phase: this.phase,
      inningsNumber: this.match.inningsNumber,
      target: this.match.target,
      playerBatting: this.match.innings.battingTeam === 'player',
      innings: {
        ...this.match.innings,
        overBalls: [...this.match.innings.overBalls],
        batters: this.match.innings.batters.map((b) => ({ ...b })),
      },
      firstInningsSummary: this.match.firstInningsSummary,
      venueId: this.venueId,
      graphics: this.graphics,
      cameraMode: this.cam.mode,
      speed: this.speed,
      difficulty: this.difficulty,
      oversPerInnings: this.rules.oversPerInnings,
      timingProgress: this.timingProgress,
      timingActive: this.timingActive,
      canRun: this.isRunEligible(),
      isRunning: this.isRunning,
      runsThisBall: this.runsThisBall,
      ballSpeedKph: this.currentBallSpeedKph,
      eventBanner: this.eventBanner,
      winnerText: this.match.winnerText,
      fps: this.fps,
      usingCustomGLB: this.charLoader.anyCustomLoaded,
    });
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.cam.resize(w, h);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
