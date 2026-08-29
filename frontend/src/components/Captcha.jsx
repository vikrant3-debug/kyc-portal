// frontend/src/components/Captcha.jsx
// Renders the server-generated captcha text on a distorted <canvas>,
// so it can't be trivially copy-pasted, and exposes a refresh handler.

import { useEffect, useRef } from 'react';

export default function Captcha({ captchaText, onRefresh }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!captchaText || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(0, 0, width, height);

    // noise lines
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = `rgba(45, 95, 158, ${0.15 + Math.random() * 0.2})`;
      ctx.beginPath();
      ctx.moveTo(Math.random() * width, Math.random() * height);
      ctx.lineTo(Math.random() * width, Math.random() * height);
      ctx.stroke();
    }

    const charWidth = width / captchaText.length;
    ctx.font = 'bold 22px Segoe UI, sans-serif';
    ctx.textBaseline = 'middle';

    [...captchaText].forEach((ch, idx) => {
      ctx.save();
      const x = charWidth * idx + charWidth / 2;
      const y = height / 2 + (Math.random() * 6 - 3);
      const angle = (Math.random() * 30 - 15) * (Math.PI / 180);
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = idx % 2 === 0 ? '#2D5F9E' : '#234a7d';
      ctx.fillText(ch, -8, 0);
      ctx.restore();
    });
  }, [captchaText]);

  return (
    <div className="captcha-canvas-wrap">
      <canvas ref={canvasRef} width={160} height={48} className="captcha-canvas" />
      <button type="button" className="captcha-refresh" onClick={onRefresh}>
        Try another
      </button>
    </div>
  );
}
