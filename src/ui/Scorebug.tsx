import React from 'react';
import { CameraMode, GameSpeed, MatchSnapshot } from '../types/game';
import { formatOvers } from '../config/rules';

interface Props {
  snap: MatchSnapshot;
  onCameraChange: (m: CameraMode) => void;
  onSpeedChange: (s: GameSpeed) => void;
  onOpenScorecard: () => void;
  onMenu: () => void;
}

export const Scorebug: React.FC<Props> = ({
  snap,
  onCameraChange,
  onSpeedChange,
  onOpenScorecard,
  onMenu,
}) => {
  const teamLabel = snap.playerBatting ? 'YOUR XI' : 'ARENA XI';
  const nextCam: Record<CameraMode, CameraMode> = {
    broadcast: 'allField',
    allField: 'bowler',
    bowler: 'broadcast',
  };
  const camLabel: Record<CameraMode, string> = {
    broadcast: 'TV CAM',
    allField: 'ALL-FIELD',
    bowler: 'BOWLER',
  };
  const nextSpeed: Record<GameSpeed, GameSpeed> = { 0.75: 1.0, 1.0: 1.2, 1.2: 0.75 };

  return (
    <div className="top-bar">
      <div className="score-pill" onClick={onOpenScorecard} title="View Scorecard">
        <span className="team-tag">{teamLabel}</span>
        <span className="score-main">
          {snap.innings.runs}/{snap.innings.wickets}
        </span>
        <span className="score-meta">
          {formatOvers(snap.innings.ballsBowled)}/{snap.oversPerInnings} OV
        </span>
        {snap.target !== null && (
          <span className="target-badge">TGT {snap.target}</span>
        )}
      </div>

      <div className="top-actions">
        <button className="chip-btn" onClick={() => onCameraChange(nextCam[snap.cameraMode])}>
          {camLabel[snap.cameraMode]}
        </button>
        <button className="chip-btn" onClick={() => onSpeedChange(nextSpeed[snap.speed])}>
          {snap.speed}x
        </button>
        <button className="chip-btn" onClick={onMenu}>
          MENU
        </button>
      </div>
    </div>
  );
};
