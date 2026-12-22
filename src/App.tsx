import React, { useEffect, useRef, useState } from 'react';
import { GameEngine } from './engine/GameEngine';
import { MatchSnapshot } from './types/game';
import { Scorebug } from './ui/Scorebug';
import { BattingHUD } from './ui/BattingHUD';
import { BowlingHUD } from './ui/BowlingHUD';
import { MainMenu } from './ui/MainMenu';
import { ScorecardModal } from './ui/ScorecardModal';

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [snap, setSnap] = useState<MatchSnapshot | null>(null);
  const [showScorecard, setShowScorecard] = useState(false);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, setSnap);
    engineRef.current = engine;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        engine.triggerBatSwing();
        engine.triggerBowlingRelease();
      } else if (e.key.toLowerCase() === 'r') {
        engine.toggleRun();
      } else if (e.key.toLowerCase() === 'a' || e.key === 'ArrowLeft') {
        engine.setAim(-0.85, -0.5);
      } else if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') {
        engine.setAim(0.85, -0.5);
      } else if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') {
        engine.setAim(0, -1);
      } else if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') {
        engine.setAim(0, 0.7);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      engine.dispose();
    };
  }, []);

  const engine = engineRef.current;

  return (
    <div className="game-shell">
      <div ref={mountRef} className="canvas-mount" />

      {snap && snap.phase !== 'menu' && engine && (
        <>
          <Scorebug
            snap={snap}
            onCameraChange={(m) => engine.setCameraMode(m)}
            onSpeedChange={(s) => engine.setSpeed(s)}
            onOpenScorecard={() => setShowScorecard(true)}
            onMenu={() => engine.returnToMenu()}
          />

          {/* Single unified non-overlapping event banner */}
          {snap.eventBanner && (
            <div key={snap.eventBanner.id} className={`event-banner tone-${snap.eventBanner.tone}`}>
              <div className="banner-title">{snap.eventBanner.title}</div>
              <div className="banner-sub">{snap.eventBanner.subtitle}</div>
            </div>
          )}

          {snap.playerBatting ? (
            <BattingHUD
              snap={snap}
              onAim={(x, y) => engine.setAim(x, y)}
              onShotType={(s) => engine.setShotType(s)}
              onSwing={() => engine.triggerBatSwing()}
              onToggleRun={() => engine.toggleRun()}
            />
          ) : (
            <BowlingHUD
              snap={snap}
              onDelivery={(d) => engine.setBowlingDelivery(d)}
              onTarget={(x, z) => engine.setBowlingTarget(x, z)}
              onRelease={() => engine.triggerBowlingRelease()}
            />
          )}
        </>
      )}

      {snap && snap.phase === 'menu' && engine && (
        <MainMenu
          snap={snap}
          onVenue={(v) => engine.setVenue(v)}
          onOvers={(o) => engine.setOvers(o)}
          onDifficulty={(d) => engine.setDifficulty(d)}
          onGraphics={(g) => engine.applyGraphics(g)}
          onStart={(batFirst) => engine.startMatch(batFirst)}
        />
      )}

      {snap && engine && (showScorecard || snap.phase === 'inningsBreak' || snap.phase === 'matchOver') && (
        <ScorecardModal
          snap={snap}
          onClose={() => setShowScorecard(false)}
          onNextInnings={() => engine.continueSecondInnings()}
          onRematch={() => engine.returnToMenu()}
        />
      )}
    </div>
  );
};
