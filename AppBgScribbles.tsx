import React, { useEffect, useMemo, useState } from 'react';
import { SCRIBBLE_MAP, ScribbleIconDef } from './scribbles';

interface Props {
  selectedScribbles: string[];
  scribbleSizePct: number;
  dateKey: string;
  variant: 'app' | 'welcome';
  modeOffset?: number;
  orbActive?: boolean;
  paused?: boolean;
}

interface PlacedScribble {
  x: number;
  y: number;
  rotDeg: number;
  sizePx: number;
  alpha: string;
  strokeW: string;
  icon: ScribbleIconDef;
}

function createSeededRng(seedNum: number): () => number {
  let s = seedNum % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ANIMS = ['anim-pixel-spin', 'anim-pixel-pop', 'anim-pixel-wiggle'] as const;

export const AppBgScribbles: React.FC<Props> = ({
  selectedScribbles,
  scribbleSizePct,
  dateKey,
  variant,
  modeOffset = 0,
  orbActive = false,
  paused = false,
}) => {
  const [activeAnimMap, setActiveAnimMap] = useState<Record<number, string>>({});

  const items = useMemo<PlacedScribble[]>(() => {
    const activeIcons = selectedScribbles.map((id) => SCRIBBLE_MAP[id]).filter(Boolean);
    if (activeIcons.length === 0) return [];

    const dateNum = parseInt(dateKey.replace(/-/g, ''), 10) || 20261214;
    const seed =
      variant === 'welcome'
        ? dateNum + selectedScribbles.join('').length * 131 + modeOffset
        : dateNum + selectedScribbles.join('').length * 197 + 4219;

    const rng = createSeededRng(seed);
    const sizeNorm = scribbleSizePct / 100;
    const scaleFactor = 0.58 + Math.pow(sizeNorm, 1.15) * 1.78;
    const basePx = Math.round(54 * scaleFactor);
    const minDistPct = Math.max(7.2, 6.2 + sizeNorm * 7.5);
    const targetCount =
      variant === 'welcome'
        ? Math.max(10, Math.round(32 - sizeNorm * 16))
        : Math.max(10, Math.round(30 - sizeNorm * 15));

    const placed: Array<{ x: number; y: number }> = [];
    let attempts = 0;
    const maxAttempts = variant === 'welcome' ? 700 : 600;

    while (placed.length < targetCount && attempts < maxAttempts) {
      attempts++;
      const x = variant === 'welcome' ? 6 + rng() * 88 : 4 + rng() * 92;
      const y = variant === 'welcome' ? 5 + rng() * 90 : 4 + rng() * 92;
      if (variant === 'welcome' && y > 6 && y < 28 && x > 14 && x < 86) continue;

      let tooClose = false;
      for (const pt of placed) {
        const dx = (pt.x - x) * 0.65;
        const dy = pt.y - y;
        if (Math.hypot(dx, dy) < minDistPct) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      placed.push({ x, y });
    }

    return placed.map((pt, idx) => {
      const icon = activeIcons[idx % activeIcons.length];
      const rotDeg = Math.round((rng() - 0.5) * 90);
      const sizeJitter = 0.55 + rng() * 0.95;
      const sizePx = Math.round(basePx * sizeJitter);
      const alpha =
        variant === 'welcome'
          ? (0.25 + rng() * 0.25).toFixed(2)
          : (0.52 + rng() * 0.26).toFixed(2);
      const svgScale = Math.max(0.5, sizePx / 36);
      const strokeW = (2.05 / Math.pow(svgScale, 0.55)).toFixed(2);
      return { x: pt.x, y: pt.y, rotDeg, sizePx, alpha, strokeW, icon };
    });
  }, [selectedScribbles, scribbleSizePct, dateKey, variant, modeOffset]);

  useEffect(() => {
    if (variant !== 'welcome' || paused || orbActive || items.length === 0) return;
    const id = window.setInterval(() => {
      const idx = Math.floor(Math.random() * items.length);
      const anim = ANIMS[Math.floor(Math.random() * ANIMS.length)];
      setActiveAnimMap((prev) => ({ ...prev, [idx]: anim }));
      window.setTimeout(() => {
        setActiveAnimMap((prev) => {
          const next = { ...prev };
          delete next[idx];
          return next;
        });
      }, 900);
    }, 2200);
    return () => window.clearInterval(id);
  }, [variant, paused, orbActive, items.length]);

  const triggerIdx = (idx: number) => {
    if (orbActive) return;
    const anim = ANIMS[Math.floor(Math.random() * ANIMS.length)];
    setActiveAnimMap((prev) => ({ ...prev, [idx]: anim }));
    window.setTimeout(() => {
      setActiveAnimMap((prev) => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    }, 900);
  };

  if (items.length === 0) return null;

  if (variant === 'app') {
    return (
      <div className="app-bg-scribbles" aria-hidden="true">
        {items.map((item, idx) => (
          <div
            key={`${item.icon.id}-${idx}`}
            className="app-bg-scribble-node"
            style={
              {
                left: `${item.x.toFixed(1)}%`,
                top: `${item.y.toFixed(1)}%`,
                '--base-rot': `${item.rotDeg}deg`,
                '--icon-size': `${item.sizePx}px`,
                '--icon-alpha': item.alpha,
                '--scribble-stroke': item.strokeW,
              } as React.CSSProperties
            }
          >
            <svg viewBox="0 0 36 36" dangerouslySetInnerHTML={{ __html: item.icon.inner }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="welcome-scatter-field">
      {items.map((item, idx) => {
        const animClass = activeAnimMap[idx] || '';
        return (
          <div
            key={`${item.icon.id}-${idx}`}
            className={`scatter-node${animClass ? ' is-animating' : ''}`}
            style={
              {
                left: `${item.x.toFixed(1)}%`,
                top: `${item.y.toFixed(1)}%`,
                '--base-rot': `${item.rotDeg}deg`,
                '--icon-size': `${item.sizePx}px`,
                '--icon-alpha': item.alpha,
                '--scribble-stroke': item.strokeW,
              } as React.CSSProperties
            }
            onClick={(e) => {
              e.stopPropagation();
              triggerIdx(idx);
            }}
          >
            <div className="scatter-rot-wrap">
              <div className={`scatter-anim-wrap ${animClass}`}>
                <svg viewBox="0 0 36 36" dangerouslySetInnerHTML={{ __html: item.icon.inner }} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
