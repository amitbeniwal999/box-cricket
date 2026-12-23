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
  const [knob, setKnob] = useState({ x: 0, y: -0.75 });
  const padRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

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

  const pct = Math.min(100, Math.max(0, snap.timingProgress * 100));
  const inSweetSpot = snap.timingActive && pct >= 62 && pct <= 80;

  return (
    <>
      {/* Option 3: Slim Vertical Edge Timing Meter (Right Side, Ball-Travel Synced) */}
      <div className={`edge-meter ${snap.timingActive ? 'active' : ''} ${inSweetSpot ? 'sweet' : ''}`}>
        <span className="edge-label early">EARLY</span>
        <div className="edge-track">
          <div className="edge-zone-early" />
          <div className="edge-zone-sweet" />
          <div className="edge-zone-late" />
          <span className="edge-sweet-tag">SWEET</span>
          <div className="edge-ball-marker" style={{ top: `${pct}%` }} />
        </div>
        <span className="edge-label late">LATE</span>
      </div>

      {/* Floating Run Button */}
      {snap.canRun && (
        <div className="run-float-wrap">
          <button
            className={`run-btn ${snap.isRunning ? 'cancel' : ''}`}
            onClick={onToggleRun}
          >
            {snap.isRunning ? 'CANCEL RUN' : 'RUN BETWEEN WICKETS'}
          </button>
        </div>
      )}

      {/* Bottom Split-Thumb Controls */}
      <div className="hud-bottom">
        <div className="stick-wrap">
          <div
            ref={padRef}
            className="joystick"
            onPointerDown={(e) => {
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (draggingRef.current) updateStick(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
          >
            <span className="dir-label dir-top">6 NET</span>
            <span className="dir-label dir-left">LEG</span>
            <span className="dir-label dir-right">OFF</span>
            <div
              className="joystick-knob"
              style={{ transform: `translate(${knob.x * 28}px, ${knob.y * 28}px)` }}
            />
          </div>
        </div>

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
    </>
  );
};
