export type VenueId = 'indoor' | 'outdoor' | 'commercial';
export type GraphicsTier = 'low' | 'medium' | 'high' | 'ultra';
export type CameraMode = 'broadcast' | 'allField' | 'bowler';
export type GameSpeed = 0.75 | 1.0 | 1.2;
export type ShotType = 'ground' | 'loft' | 'defend';
export type DeliveryType = 'fast' | 'inswing' | 'outswing' | 'yorker' | 'offspin';
export type Difficulty = 'beginner' | 'pro' | 'expert';

export type MatchPhase =
  | 'menu'
  | 'ready'
  | 'bowlerAim'
  | 'runup'
  | 'delivery'
  | 'ballInPlay'
  | 'deadBall'
  | 'inningsBreak'
  | 'matchOver';

export interface VenueConfig {
  id: VenueId;
  name: string;
  subtitle: string;
  length: number;      // Total Z length in meters (e.g. 28m => -14 to +14)
  width: number;       // Total X width in meters (e.g. 19m => -9.5 to +9.5)
  height: number;      // Roof height in meters
  pitchLength: number; // Stump-to-stump distance (e.g. 13m => -6.5 to +6.5)
  isIndoor: boolean;
  skyTop: string;
  skyBottom: string;
  turfPrimary: string;
  turfSecondary: string;
  ambientIntensity: number;
  sunIntensity: number;
}

export interface RulesConfig {
  oversPerInnings: number;
  maxWickets: number;
  backNetFullRuns: number;      // Behind bowler (straight 6)
  backNetBounceRuns: number;    // Behind bowler after bounce (straight 4)
  sideNetFullRuns: number;      // Side nets on the full
  sideNetBounceRuns: number;    // Side nets after bounce
  sideNetDeadBall: boolean;     // Whether side net ends the ball or stays live
  oneBounceCatch: boolean;      // Optional classic box cricket house rule
  wideRuns: number;
}

export interface EventBanner {
  id: number;
  title: string;
  subtitle: string;
  tone: 'gold' | 'green' | 'red' | 'blue' | 'neutral';
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal: string;
}

export interface InningsState {
  battingTeam: 'player' | 'ai';
  runs: number;
  wickets: number;
  ballsBowled: number;
  extras: number;
  overBalls: string[];
  batters: BatterStats[];
  strikerIdx: number;
  nonStrikerIdx: number;
}

export interface MatchSnapshot {
  phase: MatchPhase;
  inningsNumber: 1 | 2;
  target: number | null;
  playerBatting: boolean;
  innings: InningsState;
  firstInningsSummary: { team: string; runs: number; wickets: number; overs: string } | null;
  venueId: VenueId;
  graphics: GraphicsTier;
  cameraMode: CameraMode;
  speed: GameSpeed;
  difficulty: Difficulty;
  oversPerInnings: number;
  timingProgress: number;     // 0..1 active timing bar cursor
  timingActive: boolean;
  canRun: boolean;
  isRunning: boolean;
  runsThisBall: number;
  ballSpeedKph: number;
  eventBanner: EventBanner | null;
  winnerText: string | null;
  fps: number;
  usingCustomGLB: boolean;
}
