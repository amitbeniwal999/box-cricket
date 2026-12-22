import React, { useState } from 'react';
import { DeliveryType, MatchSnapshot } from '../types/game';

interface Props {
  snap: MatchSnapshot;
  onDelivery: (d: DeliveryType) => void;
  onTarget: (x: number, zNorm: number) => void;
  onRelease: () => void;
}

const DELIVERIES: { id: DeliveryType; label: string }[] = [
  { id: 'fast', label: 'FAST' },
  { id: 'inswing', label: 'IN-SWG' },
  { id: 'outswing', label: 'OUT-SWG' },
  { id: 'yorker', label: 'YORKER' },
  { id: 'offspin', label: 'SPIN' },
];

export const BowlingHUD: React.FC<Props> = ({ snap, onDelivery, onTarget, onRelease }) => {
  const [del, setDel] = useState<DeliveryType>('fast');
  const [line, setLine] = useState(0.05);
  const [length, setLength] = useState(0.58);

  const updateLine = (v: number) => {
    setLine(v);
    onTarget(v, length);
  };
  const updateLength = (v: number) => {
    setLength(v);
    onTarget(line, v);
  };

  return (
    <div className="hud-bottom">
      <div className="bowl-panel">
        <div className="shot-pills">
          {DELIVERIES.map((d) => (
            <button
              key={d.id}
              className={`mini-pill ${del === d.id ? 'selected' : ''}`}
              onClick={() => {
                setDel(d.id);
                onDelivery(d.id);
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="sliders">
          <label>
            LINE
            <input
              type="range"
              min={-0.9}
              max={0.9}
              step={0.05}
              value={line}
              onChange={(e) => updateLine(parseFloat(e.target.value))}
            />
          </label>
          <label>
            LENGTH
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={length}
              onChange={(e) => updateLength(parseFloat(e.target.value))}
            />
          </label>
        </div>
      </div>

      <div className="hud-center">
        <div className={`timing-bar ${snap.timingActive ? 'active' : ''}`}>
          <div className="timing-zone-early" />
          <div className="timing-zone-sweet" />
          <div className="timing-zone-late" />
          <div
            className="timing-cursor"
            style={{ left: `${Math.min(98, snap.timingProgress * 100)}%` }}
          />
        </div>
      </div>

      <div className="swing-wrap">
        <button className="action-btn bowl" onPointerDown={onRelease}>
          BOWL
        </button>
      </div>
    </div>
  );
};
