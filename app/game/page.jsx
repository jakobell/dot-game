"use client";
import { useEffect, useRef, useState } from "react";

export default function Game() {
  const canvasRef = useRef(null);
  const [score, setScore] = useState(0);
  const [speed, setSpeed] = useState(1);
  const dot = useRef({ x: 100, y: 100, r: 18 });

  useEffect(() => {
    const cvs = canvasRef.current;
    const ctx = cvs.getContext("2d");
    let raf = 0, t = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      // CSS size
      const cssW = cvs.clientWidth || 360;
      const cssH = cvs.clientHeight || 600;
      // Buffer size
      cvs.width = Math.floor(cssW * dpr);
      cvs.height = Math.floor(cssH * dpr);
      // Draw at CSS pixels
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const loop = (time) => {
      const dt = (time - t) / 1000; t = time;

      // move dot
      dot.current.x += (Math.random() - 0.5) * 60 * speed * dt;
      dot.current.y += (Math.random() - 0.5) * 60 * speed * dt;

      // clamp within visible canvas (CSS pixels)
      const cssW = cvs.clientWidth;
      const cssH = cvs.clientHeight;
      const pad = dot.current.r + 6;
      dot.current.x = Math.max(pad, Math.min(cssW - pad, dot.current.x));
      dot.current.y = Math.max(pad, Math.min(cssH - pad, dot.current.y));

      // draw
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = "black";
      ctx.font = "16px system-ui, sans-serif";
      ctx.fillText(`Score: ${score}`, 12, 22);
      ctx.fillText(`Speed: ${speed.toFixed(1)}x`, 12, 42);

      ctx.beginPath();
      ctx.arc(dot.current.x, dot.current.y, dot.current.r, 0, Math.PI * 2);
      ctx.fillStyle = "#4f46e5";
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [score, speed]);

  const onClick = (e) => {
    const rect = e.target.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const dx = x - dot.current.x;
    const dy = y - dot.current.y;
    const d = Math.hypot(dx, dy);
    if (d <= dot.current.r) {
      setScore((s) => s + 1);
      setSpeed((s) => Math.min(s + 0.15, 4));
    }
  };

  return (
    <div className="mx-auto flex h-[80vh] max-w-md flex-col items-stretch gap-3 p-4">
      <h1 className="text-center text-2xl font-semibold">Tap the Dot</h1>
      <canvas
        ref={canvasRef}
        onClick={onClick}
        className="h-full w-full rounded-2xl border"
      />
      <p className="text-center text-sm text-gray-500">
        Tippe den Punkt. Wird immer schneller. Viel Spaß!
      </p>
    </div>
  );
}
