import { BatterStats, InningsState, RulesConfig } from '../types/game';
import { formatOvers } from '../config/rules';

const PLAYER_NAMES = ['A. Beniwal', 'R. Sharma', 'V. Verma', 'S. Gill', 'H. Pandya', 'R. Jadeja'];
const AI_NAMES = ['M. Marsh', 'T. Head', 'G. Maxwell', 'S. Smith', 'P. Cummins', 'M. Starc'];

export class MatchController {
  public inningsNumber: 1 | 2 = 1;
  public target: number | null = null;
  public innings: InningsState;
  public firstInningsSummary: { team: string; runs: number; wickets: number; overs: string } | null = null;
  public winnerText: string | null = null;

  constructor(private rules: RulesConfig) {
    this.innings = this.createInnings('player');
  }

  public startNewMatch(rules: RulesConfig, playerBatsFirst = true): void {
    this.rules = rules;
    this.inningsNumber = 1;
    this.target = null;
    this.firstInningsSummary = null;
    this.winnerText = null;
    this.innings = this.createInnings(playerBatsFirst ? 'player' : 'ai');
  }

  public startSecondInnings(): void {
    const prev = this.innings;
    this.firstInningsSummary = {
      team: prev.battingTeam === 'player' ? 'YOUR XI' : 'ARENA XI',
      runs: prev.runs,
      wickets: prev.wickets,
      overs: formatOvers(prev.ballsBowled),
    };
    this.target = prev.runs + 1;
    this.inningsNumber = 2;
    this.innings = this.createInnings(prev.battingTeam === 'player' ? 'ai' : 'player');
  }

  private createInnings(team: 'player' | 'ai'): InningsState {
    const names = team === 'player' ? PLAYER_NAMES : AI_NAMES;
    const batters: BatterStats[] = names.map((name) => ({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
      dismissal: 'not out',
    }));
    return {
      battingTeam: team,
      runs: 0,
      wickets: 0,
      ballsBowled: 0,
      extras: 0,
      overBalls: [],
      batters,
      strikerIdx: 0,
      nonStrikerIdx: 1,
    };
  }

  public recordWide(): 'continue' | 'inningsOver' | 'matchOver' {
    this.innings.runs += this.rules.wideRuns;
    this.innings.extras += this.rules.wideRuns;
    this.innings.overBalls.push('WD');
    return this.checkCompletion();
  }

  public recordLegalDelivery(
    runsScored: number,
    isBoundary: boolean,
    wicketType: string | null
  ): 'continue' | 'inningsOver' | 'matchOver' {
    const striker = this.innings.batters[this.innings.strikerIdx];
    striker.balls += 1;
    this.innings.ballsBowled += 1;

    if (runsScored > 0) {
      this.innings.runs += runsScored;
      striker.runs += runsScored;
      if (isBoundary && runsScored === 4) striker.fours += 1;
      if (isBoundary && runsScored === 6) striker.sixes += 1;
    }

    if (wicketType) {
      this.innings.wickets += 1;
      striker.out = true;
      striker.dismissal = wicketType;
      this.innings.overBalls.push('W');
      const nextIdx = Math.max(this.innings.strikerIdx, this.innings.nonStrikerIdx) + 1;
      if (nextIdx < this.innings.batters.length) {
        this.innings.strikerIdx = nextIdx;
      }
    } else {
      this.innings.overBalls.push(runsScored === 0 ? '•' : String(runsScored));
      if (runsScored % 2 === 1) this.swapStrike();
    }

    if (this.innings.ballsBowled % 6 === 0) {
      this.swapStrike();
      this.innings.overBalls = [];
    }

    return this.checkCompletion();
  }

  private swapStrike(): void {
    const tmp = this.innings.strikerIdx;
    this.innings.strikerIdx = this.innings.nonStrikerIdx;
    this.innings.nonStrikerIdx = tmp;
  }

  private checkCompletion(): 'continue' | 'inningsOver' | 'matchOver' {
    const maxBalls = this.rules.oversPerInnings * 6;
    const chased = this.inningsNumber === 2 && this.target !== null && this.innings.runs >= this.target;
    const allOut = this.innings.wickets >= this.rules.maxWickets;
    const oversDone = this.innings.ballsBowled >= maxBalls;

    if (chased) {
      const wktsLeft = this.rules.maxWickets - this.innings.wickets;
      const winner = this.innings.battingTeam === 'player' ? 'YOUR XI' : 'ARENA XI';
      this.winnerText = `${winner} WON BY ${wktsLeft} WICKET${wktsLeft === 1 ? '' : 'S'}`;
      return 'matchOver';
    }

    if (allOut || oversDone) {
      if (this.inningsNumber === 1) return 'inningsOver';
      if (this.target !== null) {
        const diff = this.target - 1 - this.innings.runs;
        if (diff === 0) {
          this.winnerText = 'MATCH TIED!';
        } else {
          const defending = this.innings.battingTeam === 'player' ? 'ARENA XI' : 'YOUR XI';
          this.winnerText = `${defending} WON BY ${diff} RUN${diff === 1 ? '' : 'S'}`;
        }
      }
      return 'matchOver';
    }

    return 'continue';
  }
}
