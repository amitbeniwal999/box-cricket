import React from 'react';
import { MatchSnapshot } from '../types/game';
import { formatOvers } from '../config/rules';

interface Props {
  snap: MatchSnapshot;
  onClose?: () => void;
  onNextInnings?: () => void;
  onRematch?: () => void;
}

export const ScorecardModal: React.FC<Props> = ({
  snap,
  onClose,
  onNextInnings,
  onRematch,
}) => {
  const isBreak = snap.phase === 'inningsBreak';
  const isOver = snap.phase === 'matchOver';

  return (
    <div className="overlay-backdrop">
      <div className="menu-card">
        <div className="brand-eyebrow">
          {isOver ? 'MATCH RESULT' : isBreak ? 'INNINGS BREAK' : 'LIVE SCORECARD'}
        </div>
        <h2 className="brand-title">
          {isOver
            ? snap.winnerText
            : `${snap.playerBatting ? 'YOUR XI' : 'ARENA XI'} — ${snap.innings.runs}/${snap.innings.wickets} (${formatOvers(snap.innings.ballsBowled)} ov)`}
        </h2>

        {snap.firstInningsSummary && (
          <div className="summary-line">
            1st Innings: {snap.firstInningsSummary.team} {snap.firstInningsSummary.runs}/{snap.firstInningsSummary.wickets} ({snap.firstInningsSummary.overs} ov)
          </div>
        )}

        <table className="score-table">
          <thead>
            <tr>
              <th>BATTER</th>
              <th>STATUS</th>
              <th>R</th>
              <th>B</th>
              <th>4s</th>
              <th>6s</th>
            </tr>
          </thead>
          <tbody>
            {snap.innings.batters.map((b, i) => {
              const isStriker = i === snap.innings.strikerIdx && !b.out;
              return (
                <tr key={i}>
                  <td>
                    {b.name}
                    {isStriker ? ' *' : ''}
                  </td>
                  <td>{b.dismissal}</td>
                  <td>{b.runs}</td>
                  <td>{b.balls}</td>
                  <td>{b.fours}</td>
                  <td>{b.sixes}</td>
                </tr>
              );
            })}
            <tr>
              <td colSpan={2} style={{ color: '#94a3b8', fontWeight: 700 }}>
                Extras (Wides)
              </td>
              <td colSpan={4} style={{ fontWeight: 800 }}>
                {snap.innings.extras}
              </td>
            </tr>
            <tr>
              <td colSpan={2} style={{ color: '#facc15', fontWeight: 900 }}>
                TOTAL ({formatOvers(snap.innings.ballsBowled)} ov)
              </td>
              <td colSpan={4} style={{ color: '#facc15', fontWeight: 900 }}>
                {snap.innings.runs}/{snap.innings.wickets}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="start-row">
          {isBreak && onNextInnings && (
            <button className="primary-btn" onClick={onNextInnings}>
              START 2ND INNINGS
            </button>
          )}
          {isOver && onRematch && (
            <button className="primary-btn" onClick={onRematch}>
              PLAY AGAIN
            </button>
          )}
          {!isBreak && !isOver && onClose && (
            <button className="secondary-btn" onClick={onClose}>
              CLOSE
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
