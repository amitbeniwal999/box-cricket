import React, { useRef, useState } from 'react';
import { MatchSnapshot, ShotType } from '../types/game';

interface Props {
  snap: MatchSnapshot;
  onAim: (x: number, y: number) => void;
  onShotType: (s: ShotType) => void;
  onSwing: () => void;
  onToggleRun: () => void;
}

export const BattingHUD: React.FC<Props> = ({
  snap,
  onAim,
  onShotType,
  onSwing,
  onToggleRun,
}) => {
  const [shot, setShot] = useState<ShotType>('ground');
  const [knob, setKnob] = useState({ x: 0, y: -0.7 });
  const padRef = useRef<HTMLDivElement>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = rect.width / 2 - 12;
    let dx = (clientX - cx) / r;
    let dy = (clientY - cy) / r;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    setKnob({ x: dx, y: dy });
    onAim(dx, dy);
  };

  const selectShot = (s: ShotType) => {
    setShot(s);
    onShotType(s);
  };

  return (
    <div className="hud-bottom">
      {/* Left: Shot Direction Joystick */}
      <div className="stick-wrap">
        <div
          ref={padRef}
          className="joystick"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0) updateStick(e.clientX, e.clientY);
          }}
        >
          <span className="dir-label dir-top">6 NET</span>
          <span className="dir-label dir-left">OFF</span>
          <span className="dir-label dir-right">LEG</span>
          <div
            className="joystick-knob"
            style={{ transform: `translate(${knob.x * 28}px, ${knob.y * 28}px)` }}
          />
        </div>
      </div>

      {/* Center: Persistent RUN button when ball is live OR Timing Bar during delivery */}
      <div className="hud-center">
        {snap.canRun ? (
          <button
            className={`run-btn ${snap.isRunning ? 'cancel' : ''}`}
            onClick={onToggleRun}
          >
            {snap.isRunning ? 'CANCEL RUN' : 'RUN BETWEEN WICKETS'}
          </button>
        ) : (
          <div className={`timing-bar ${snap.timingActive ? 'active' : ''}`}>
            <div className="timing-zone-early" />
            <div className="timing-zone-sweet" />
            <div className="timing-zone-late" />
            <div
              className="timing-cursor"
              style={{ left: `${Math.min(98, snap.timingProgress * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Right: Shot Type + Big SWING button */}
      <div className="swing-wrap">
        <div className="shot-pills">
          {(['defend', 'ground', 'loft'] as ShotType[]).map((s) => (
            <button
              key={s}
              className={`mini-pill ${shot === s ? 'selected' : ''}`}
              onClick={() => selectShot(s)}
            >
              {s.toUpperCase()}
            </button>
          ))}
        </div>
        <button className="action-btn swing" onPointerDown={onSwing}>
          SWING
        </button>
      </div>
    </div>
  );
};
