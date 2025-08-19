"use client";
import { useEffect, useRef, useState } from "react";

/**
 * GLASS RUNNER — Minimalistisches Dodge-&-Collect Game
 * - Steuerung: Maus ziehen / Touch bewegen (der Spieler folgt sanft)
 * - Sammle ORBS (blau) für Punkte
 * - Weiche HAZARDS (rot) aus
 * - Score & Bestscore (LocalStorage)
 * - Glassmorphism HUD, Parallax-Background
 */
export default function Game() {
  const canvasRef = useRef(null);
  const bgRef = useRef(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [hint, setHint] = useState("Tippe/Klicke zum Starten");
  const targetRef = useRef({ x: 0, y: 0 });
  const audioRef = useRef({ ctx: null, enabled: false });

  // Game state (in Refs, damit RAF schnell bleibt)
  const state = useRef({
    t: 0,
    last: 0,
    w: 0,
    h: 0,
    dpr: 1,
    player: { x: 0, y: 0, r: 14, vx: 0, vy: 0 },
    orbs: [],
    hazards: [],
    particles: [],
    orbTimer: 0,
    hazardTimer: 0,
    speed: 1,
    alive: true,
  });

  // Init sizes and listeners
  useEffect(() => {
    const cvs = canvasRef.current;
    const bg = bgRef.current;
    const ctx = cvs.getContext("2d");
    const bctx = bg.getContext("2d", { alpha: false });

    const loadBest = () => {
      try {
        const b = Number(localStorage.getItem("glassrunner_best") || "0");
        setBest(isNaN(b) ? 0 : b);
      } catch {}
    };
    loadBest();

    const resize = () => {
      const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      const rect = cvs.getBoundingClientRect();
      state.current.w = Math.floor(rect.width);
      state.current.h = Math.floor(rect.height);
      state.current.dpr = dpr;
      // Game canvas
      cvs.width = Math.floor(state.current.w * dpr);
      cvs.height = Math.floor(state.current.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // BG canvas
      bg.width = Math.floor(state.current.w * dpr);
      bg.height = Math.floor(state.current.h * dpr);
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBackground(bctx, state.current.w, state.current.h, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // Initial positions
    state.current.player.x = state.current.w / 2;
    state.current.player.y = state.current.h * 0.75;
    targetRef.current.x = state.current.player.x;
    targetRef.current.y = state.current.player.y;

    // Pointer handling (smooth follow)
    // Pointer handling (smooth follow)
    const onMove = (x, y) => {
      const rect = cvs.getBoundingClientRect();
      targetRef.current.x = Math.min(Math.max(0, x - rect.left), state.current.w);
      targetRef.current.y = Math.min(Math.max(0, y - rect.top), state.current.h);
    };
    const pmove = (e) => onMove(e.clientX, e.clientY);
    const tmove = (e) => {
      if (!e.touches?.length) return;
      const t = e.touches[0];
      onMove(t.clientX, t.clientY);
      e.preventDefault(); // <<< verhindert Scroll
    };

    cvs.addEventListener("mousemove", pmove);
    cvs.addEventListener("touchmove", tmove, { passive: false }); // <<< wichtig
    // Optional: Rad-Scroll blocken (Desktop)
    const wheelBlock = (e) => e.preventDefault();
    cvs.addEventListener("wheel", wheelBlock, { passive: false });


    // Start audio on first gesture
    const enableAudio = () => {
      if (!audioRef.current.enabled) {
        audioRef.current.ctx = new (window.AudioContext || window.webkitAudioContext)();
        audioRef.current.enabled = true;
      }
    };
    const gesture = () => enableAudio();
    window.addEventListener("pointerdown", gesture, { once: true });

    // RAF loop
    let raf = 0;
    const loop = (t) => {
      if (!running || paused) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.032, (t - state.current.last) / 1000 || 0.016);
      state.current.last = t;
      state.current.t += dt;

      // Parallax background
      drawBackground(bctx, state.current.w, state.current.h, state.current.t);

      // Update & draw
      updateGame(dt);
      drawGame(ctx);

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      cvs.removeEventListener("mousemove", pmove);
      cvs.removeEventListener("touchmove", tmove);
      cvs.removeEventListener("wheel", wheelBlock);

    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused]);

  // Helpers
  const playBeep = (freq = 880, dur = 0.06, vol = 0.05) => {
    const A = audioRef.current;
    if (!A.enabled || !A.ctx) return;
    const ctx = A.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    o.type = "sine";
    g.gain.value = vol;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  };

  const gameOver = () => {
    state.current.alive = false;
    setHint("Game Over — tippe für Neustart");
    setPaused(true);
    setRunning(false);
    setBest((prev) => {
      const nb = Math.max(prev, score);
      try {
        localStorage.setItem("glassrunner_best", String(nb));
      } catch {}
      return nb;
    });
    playBeep(180, 0.2, 0.07);
  };

  const startGame = () => {
    // Reset state
    const s = state.current;
    s.t = 0;
    s.last = 0;
    s.speed = 1;
    s.player = { x: s.w / 2, y: s.h * 0.75, r: 14, vx: 0, vy: 0 };
    targetRef.current.x = s.player.x;
    targetRef.current.y = s.player.y;
    s.orbs = [];
    s.hazards = [];
    s.particles = [];
    s.orbTimer = 0;
    s.hazardTimer = 0;
    s.alive = true;
    setScore(0);
    setPaused(false);
    setRunning(true);
    setHint("");
    playBeep(660, 0.08, 0.06);
    playBeep(990, 0.08, 0.05);
  };

  const togglePause = () => {
    if (!running) return;
    setPaused((p) => !p);
  };

  // GAME LOOP FUNCTIONS
  const updateGame = (dt) => {
    const s = state.current;
    if (!s.alive) return;

    // Difficulty ramp
    s.speed += dt * 0.05;

    // Move player smoothly towards target
    const p = s.player;
    p.vx += (targetRef.current.x - p.x) * 7 * dt;
    p.vy += (targetRef.current.y - p.y) * 7 * dt;
    p.vx *= 0.88;
    p.vy *= 0.88;
    p.x += p.vx * dt * 60;
    p.y += p.vy * dt * 60;

    // Spawn orbs
    s.orbTimer -= dt;
    if (s.orbTimer <= 0) {
      s.orbTimer = 0.6 + Math.random() * 0.6;
      s.orbs.push(spawnOrb(s.w, s.h));
    }

    // Spawn hazards
    s.hazardTimer -= dt;
    if (s.hazardTimer <= 0) {
      s.hazardTimer = Math.max(0.35, 0.9 - s.speed * 0.07);
      for (let i = 0; i < (Math.random() < 0.25 ? 2 : 1); i++) {
        s.hazards.push(spawnHazard(s.w, s.h, s.speed));
      }
    }

    // Update orbs
    for (let i = s.orbs.length - 1; i >= 0; i--) {
      const o = s.orbs[i];
      o.y += o.vy * dt;
      o.x += Math.sin((s.t + o.phase) * 2) * 10 * dt;
      if (o.y > s.h + 20) s.orbs.splice(i, 1);
      // collect
      if (dist(p.x, p.y, o.x, o.y) < p.r + o.r) {
        s.orbs.splice(i, 1);
        setScore((v) => v + 1);
        emitBurst(s, o.x, o.y, "#60a5fa");
        playBeep(840, 0.06, 0.05);
      }
    }

    // Update hazards
    for (let i = s.hazards.length - 1; i >= 0; i--) {
      const h = s.hazards[i];
      h.y += h.vy * dt;
      h.rot += h.vr * dt;
      if (h.y > s.h + h.size) s.hazards.splice(i, 1);
      // hit?
      if (circleRectOverlap(p.x, p.y, p.r, h.x - h.size / 2, h.y - h.size / 2, h.size, h.size, h.rot)) {
        s.hazards.splice(i, 1);
        emitBurst(s, p.x, p.y, "#ef4444");
        gameOver();
        return;
      }
    }

    // Particles
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const q = s.particles[i];
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.life -= dt;
      if (q.life <= 0) s.particles.splice(i, 1);
    }
  };

  const drawGame = (ctx) => {
    const s = state.current;
    ctx.clearRect(0, 0, s.w, s.h);

    // Decorative grid
    drawSoftGrid(ctx, s.w, s.h);

    // Orbs
    for (const o of s.orbs) {
      ctx.beginPath();
      const g = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, o.r + 4);
      g.addColorStop(0, "rgba(96,165,250,0.95)");
      g.addColorStop(1, "rgba(96,165,250,0.05)");
      ctx.fillStyle = g;
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
      // glow ring
      ctx.strokeStyle = "rgba(147,197,253,0.6)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Hazards (rotierende Rauten)
    for (const h of state.current.hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.fillStyle = "rgba(239,68,68,0.85)";
      ctx.strokeStyle = "rgba(239,68,68,0.35)";
      roundedRect(ctx, -h.size / 2, -h.size / 2, h.size, h.size, 6);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Player (glass ring)
    const p = s.player;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.stroke();

    // Particles
    for (const q of s.particles) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.col;
      ctx.fillRect(q.x, q.y, 2, 2);
      ctx.globalAlpha = 1;
    }
  };

  // Render
  return (
    <div className="game-root">
      {/* Parallax background canvas */}
      <canvas ref={bgRef} className="bg" />
      {/* Game canvas */}
      <div className="wrap">
        <header className="hud glass">
          <div className="brand">GLASS<span>RUNNER</span></div>
          <div className="score">
            <span>Score</span>
            <strong>{score}</strong>
          </div>
          <div className="best">
            <span>Best</span>
            <strong>{best}</strong>
          </div>
          <button className="btn" onClick={togglePause} disabled={!running}>
            {paused ? "Weiter" : "Pause"}
          </button>
        </header>

        <div className="stage glass">
          <canvas
            ref={canvasRef}
            className="cvs"
            onClick={() => {
              if (!running) startGame();
            }}
            onTouchStart={() => {
              if (!running) startGame();
            }}
          />
          {!running && (
            <div className="overlay">
              <h1>GLASSRUNNER</h1>
              <p>{hint}</p>
              <button className="cta" onClick={startGame}>Start</button>
            </div>
          )}
          {running && paused && (
            <div className="overlay paused">
              <h2>Pause</h2>
              <button className="cta" onClick={togglePause}>Weiter</button>
              <button className="ghost" onClick={() => { setRunning(false); setHint("Tippe/Klicke zum Starten"); }}>
                Beenden
              </button>
            </div>
          )}
        </div>

        <footer className="foot glass">
          <div className="tip">Zieh den Kreis zu den blauen Orbs, vermeide Rot. Viel Spaß!</div>
          <div className="links">
            <a href="/" className="ghost">Home</a>
          </div>
        </footer>
      </div>

      {/* Styles (alles in einer Datei) */}
      <style jsx>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;800&display=swap');
        .game-root {
          position: fixed;       /* <<< fixiert, kein Dokument-Scroll */
          inset: 0;              /* volle Viewportfläche */
          overflow: hidden;      /* keine Scrollbars */
          background: radial-gradient(1200px 800px at 10% -10%, #4f46e5 0%, transparent 50%),
                      radial-gradient(900px 600px at 110% 10%, #06b6d4 0%, transparent 45%),
                      radial-gradient(1000px 700px at 50% 120%, #a855f7 0%, transparent 45%), #0b1020;
          color: #fff;
          -webkit-tap-highlight-color: transparent;
          touch-action: none;     /* <<< keine Gesten → Canvas bekommt die Events */
        }
        .wrap {
          position: relative;
          z-index: 2;
          max-width: 920px;
          margin: 0 auto;
          padding: 16px;
          display: grid;
          grid-template-rows: auto 1fr auto;
          gap: 12px;
          height: 100svh;        /* <<< garantiert volle Höhe inkl. mobiler Chrome */
          width: 100%;
          box-sizing: border-box;
        }
        .stage {
          position: relative;
          display: grid;
          place-items: stretch;
          padding: 8px;
          min-height: 0; /* verhindert Grid-Overflow */
        }
        .cvs {
          width: 100%;
          height: 100%;          /* <<< füllt die Stage vollständig */
          border-radius: 16px;
          background: radial-gradient(600px 320px at 30% 40%, rgba(255,255,255,0.08), transparent 60%),
                      radial-gradient(600px 320px at 70% 60%, rgba(255,255,255,0.08), transparent 60%),
                      rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.14);
        }
        .bg {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100%;
          z-index: 0;
          filter: blur(18px) saturate(1.1) brightness(0.9);
          opacity: 0.8;
        }

        .glass {
          background: linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.06));
          border: 1px solid rgba(255,255,255,0.2);
          border-radius: 20px;
          box-shadow: 0 10px 30px rgba(0,0,0,0.25);
          backdrop-filter: blur(14px) saturate(140%);
        }
        .hud {
          display: grid;
          grid-template-columns: 1fr auto auto auto;
          align-items: center;
          padding: 10px 14px;
          gap: 12px;
        }
        .brand {
          font-weight: 800;
          letter-spacing: 1px;
          opacity: 0.95;
        }
        .brand span { color: #93c5fd; }
        .score, .best {
          display: grid;
          grid-auto-flow: row;
          text-align: right;
          padding: 8px 10px;
          border-radius: 14px;
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(255,255,255,0.14);
        }
        .score span, .best span {
          font-size: 11px;
          opacity: 0.75;
        }
        .score strong, .best strong {
          font-size: 18px;
          line-height: 1.1;
        }
        .btn {
          padding: 10px 14px;
          border-radius: 12px;
          border: 1px solid rgba(255,255,255,0.18);
          background: rgba(255,255,255,0.10);
          color: #fff;
          cursor: pointer;
        }
        .btn:disabled { opacity: 0.5; cursor: default; }

        .overlay {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          text-align: center;
          padding: 16px;
          background: linear-gradient(180deg, rgba(11,16,32,0.35), rgba(11,16,32,0.65));
          border-radius: 20px;
        }
        .overlay h1 {
          font-size: 34px;
          margin: 0 0 8px;
          letter-spacing: 1px;
        }
        .overlay p { opacity: 0.85; margin-bottom: 14px; }
        .overlay.paused h2 { margin: 0 0 10px; }

        .cta {
          padding: 12px 18px;
          border-radius: 14px;
          background: linear-gradient(90deg, #60a5fa, #a78bfa);
          border: 0;
          color: #0b1020;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 10px 20px rgba(99,102,241,0.35);
        }
        .ghost {
          margin-top: 10px;
          padding: 10px 14px;
          border-radius: 12px;
          background: transparent;
          color: #fff;
          border: 1px solid rgba(255,255,255,0.18);
          cursor: pointer;
        }

        .foot {
          display: grid;
          grid-template-columns: 1fr auto;
          align-items: center;
          padding: 10px 14px;
        }
        .tip { opacity: 0.85; font-size: 14px; }
        .links a {
          color: #c7d2fe;
          text-decoration: none;
          padding: 8px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255,255,255,0.18);
          background: rgba(255,255,255,0.06);
        }

        @media (max-width: 640px) {
          .score strong, .best strong { font-size: 16px; }
          .stage .cvs { height: 64vh; }
        }
      `}</style>
    </div>
  );

  // ───────────────────────── helpers ─────────────────────────
  function drawBackground(ctx, w, h, t) {
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(0, 0, w, h);

    // Parallax blobs
    const blobs = [
      { x: w * 0.2 + Math.sin(t * 0.2) * 20, y: h * 0.2, r: 220, c: "#1f2a67" },
      { x: w * 0.8 + Math.cos(t * 0.25) * 30, y: h * 0.3, r: 260, c: "#0d3b46" },
      { x: w * 0.5, y: h * 0.9 + Math.sin(t * 0.15) * 20, r: 300, c: "#2a1150" }
    ];
    for (const b of blobs) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, hexToRgba(b.c, 0.35));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    }

    // Small stars
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let i = 0; i < 40; i++) {
      const x = ((i * 89.42) % w) + ((Math.sin(t * 0.2 + i) + 1) * 0.5) * 8;
      const y = ((i * 53.77) % h);
      ctx.fillRect(x, (y + t * 12) % h, 1, 1);
    }
  }
  function drawSoftGrid(ctx, w, h) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = step; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.restore();
  }
  function spawnOrb(w, h) {
    return {
      x: 30 + Math.random() * (w - 60),
      y: -10,
      r: 9 + Math.random() * 5,
      vy: 45 + Math.random() * 35,
      phase: Math.random() * Math.PI * 2,
    };
  }
  function spawnHazard(w, h, speed) {
    return {
      x: 30 + Math.random() * (w - 60),
      y: -20,
      size: 24 + Math.random() * 18,
      vy: (80 + Math.random() * 40) * (0.8 + speed * 0.35),
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 2,
    };
  }
  function emitBurst(s, x, y, col) {
    for (let i = 0; i < 26; i++) {
      s.particles.push({
        x, y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90,
        life: 0.6 + Math.random() * 0.4, max: 1, col
      });
    }
  }
  function dist(ax, ay, bx, by) {
    const dx = ax - bx, dy = ay - by;
    return Math.hypot(dx, dy);
  }
  function roundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  function circleRectOverlap(cx, cy, cr, rx, ry, rw, rh, rotRad) {
    // rotate circle center inverse of rect rotation
    const s = Math.sin(-rotRad), c = Math.cos(-rotRad);
    const dx = cx - (rx + rw / 2), dy = cy - (ry + rh / 2);
    const rxp = dx * c - dy * s, ryp = dx * s + dy * c;
    const nx = Math.max(-rw / 2, Math.min(rw / 2, rxp));
    const ny = Math.max(-rh / 2, Math.min(rh / 2, ryp));
    return (rxp - nx) ** 2 + (ryp - ny) ** 2 <= cr ** 2;
  }
  function hexToRgba(hex, a) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!m) return `rgba(255,255,255,${a})`;
    const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
    return `rgba(${r},${g},${b},${a})`;
  }
}
