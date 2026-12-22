import React from 'react';
import { Difficulty, GraphicsTier, MatchSnapshot, VenueId } from '../types/game';
import { VENUES } from '../config/venues';

interface Props {
  snap: MatchSnapshot;
  onVenue: (v: VenueId) => void;
  onOvers: (o: number) => void;
  onDifficulty: (d: Difficulty) => void;
  onGraphics: (g: GraphicsTier) => void;
  onStart: (batFirst: boolean) => void;
}

export const MainMenu: React.FC<Props> = ({
  snap,
  onVenue,
  onOvers,
  onDifficulty,
  onGraphics,
  onStart,
}) => {
  return (
    <div className="overlay-backdrop">
      <div className="menu-card">
        <div className="brand-eyebrow">3D BOX CRICKET SIMULATION</div>
        <h1 className="brand-title">BOX CRICKET – THE ARENA</h1>

        <div className="menu-section">
          <div className="menu-label">VENUE</div>
          <div className="option-row">
            {(Object.keys(VENUES) as VenueId[]).map((id) => (
              <button
                key={id}
                className={`opt-btn ${snap.venueId === id ? 'active' : ''}`}
                onClick={() => onVenue(id)}
              >
                <div>{VENUES[id].name}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="menu-grid">
          <div className="menu-section">
            <div className="menu-label">OVERS</div>
            <div className="option-row">
              {[2, 5, 10].map((ov) => (
                <button
                  key={ov}
                  className={`opt-btn ${snap.oversPerInnings === ov ? 'active' : ''}`}
                  onClick={() => onOvers(ov)}
                >
                  {ov} OV
                </button>
              ))}
            </div>
          </div>

          <div className="menu-section">
            <div className="menu-label">DIFFICULTY</div>
            <div className="option-row">
              {(['beginner', 'pro', 'expert'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  className={`opt-btn ${snap.difficulty === d ? 'active' : ''}`}
                  onClick={() => onDifficulty(d)}
                >
                  {d.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="menu-section">
          <div className="menu-label">GRAPHICS QUALITY</div>
          <div className="option-row">
            {(['low', 'medium', 'high', 'ultra'] as GraphicsTier[]).map((g) => (
              <button
                key={g}
                className={`opt-btn ${snap.graphics === g ? 'active' : ''}`}
                onClick={() => onGraphics(g)}
              >
                {g.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="start-row">
          <button className="primary-btn" onClick={() => onStart(true)}>
            PLAY • BAT FIRST
          </button>
          <button className="secondary-btn" onClick={() => onStart(false)}>
            PLAY • BOWL FIRST
          </button>
        </div>

        <div className="menu-foot">
          RIG MODE: {snap.usingCustomGLB ? 'CUSTOM .GLB HUMANS LOADED' : 'ARTICULATED FALLBACK (SEE docs/ASSETS_GUIDE.md)'}
        </div>
      </div>
    </div>
  );
};
