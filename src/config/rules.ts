import { RulesConfig } from '../types/game';

export const DEFAULT_RULES: RulesConfig = {
  oversPerInnings: 2,
  maxWickets: 5,
  backNetFullRuns: 6,
  backNetBounceRuns: 4,
  sideNetFullRuns: 2,
  sideNetBounceRuns: 1,
  sideNetDeadBall: false,
  oneBounceCatch: false,
  wideRuns: 1,
};

export function formatOvers(balls: number): string {
  const ov = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${ov}.${rem}`;
}
