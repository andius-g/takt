import React, { useEffect, useRef } from 'react';

interface Props {
  hue: number;
  lightness: number;
  onChangeHue: (hue: number) => void;
}

const WHEEL_SIZE = 165;
const RADIUS = WHEEL_SIZE / 2;

export const ColorWheelCanvas: React.FC<Props> = ({ hue, lightness, onChangeHue }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(WHEEL_SIZE * dpr);
    canvas.height = Math.round(WHEEL_SIZE * dpr);
    canvas.style.width = `${WHEEL_SIZE}px`;
    canvas.style.height = `${WHEEL_SIZE}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);

    const wheelL = Math.min(78, lightness + 12);
    for (let angle = 0; angle < 360; angle++) {
      ctx.beginPath();
      ctx.moveTo(RADIUS, RADIUS);
      ctx.arc(
        RADIUS,
        RADIUS,
        RADIUS,
        ((angle - 0.5) * Math.PI) / 180,
        ((angle + 1.5) * Math.PI) / 180
      );
      ctx.closePath();
      ctx.fillStyle = `oklch(${wheelL}% 0.24 ${angle})`;
      ctx.fill();
    }

    const drawDot = (angleDeg: number, dotR: number) => {
      const rad = (angleDeg * Math.PI) / 180;
      const x = RADIUS + Math.cos(rad) * (RADIUS * 0.7);
      const y = RADIUS + Math.sin(rad) * (RADIUS * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = dotR >= 7 ? 2.5 : 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.stroke();
    };

    drawDot(hue + 120, 4.5);
    drawDot(hue + 240, 4.5);
    drawDot(hue, 8);
  }, [hue, lightness]);

  const pickAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left - rect.width / 2;
    const y = clientY - rect.top - rect.height / 2;
    let angle = (Math.atan2(y, x) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    onChangeHue(Math.round(angle));
  };

  return (
    <canvas
      ref={canvasRef}
      width={WHEEL_SIZE}
      height={WHEEL_SIZE}
      style={{
        borderRadius: '50%',
        cursor: 'crosshair',
        boxShadow: '0 3px 10px rgba(0,0,0,0.15)',
        touchAction: 'none',
      }}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        pickAt(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        pickAt(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
    />
  );
};
