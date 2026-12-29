import { useEffect, useRef } from 'react';
import { playFireworkBurst, playFireworkLaunch } from '../utils/sounds';

interface FireworksCanvasProps {
  active: boolean;
  salvoTrigger: number;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  pan: number;
  intensity: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
}

const PALETTE = [
  '#F2B705',
  '#FFD147',
  '#FF6B35',
  '#EF4444',
  '#22C55E',
  '#F5F2E9',
  '#38BDF8',
];

export function FireworksCanvas({ active, salvoTrigger }: FireworksCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rocketsRef = useRef<Rocket[]>([]);
  const sparksRef = useRef<Spark[]>([]);

  const launchRocket = (width: number, height: number, forceAudio = false) => {
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const x = width * (0.08 + Math.random() * 0.84);
    const y = height + 8;
    const targetY = height * (0.1 + Math.random() * 0.34);
    const speed = 7.5 + Math.random() * 3.8;
    const pan = (x / Math.max(1, width)) * 2 - 1;
    const intensity = 0.72 + Math.random() * 0.38;
    rocketsRef.current.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 1.4,
      vy: -speed,
      targetY,
      color,
      pan,
      intensity,
    });
    playFireworkLaunch(pan, forceAudio);
  };

  const explode = (x: number, y: number, baseColor: string, pan: number, intensity: number) => {
    playFireworkBurst(pan, intensity);
    const count = 34 + Math.floor(Math.random() * 18);
    const altColor = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 1.6 + Math.random() * 4.4;
      sparksRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.014 + Math.random() * 0.016,
        size: 1.6 + Math.random() * 1.8,
        color: i % 3 === 0 ? altColor : baseColor,
      });
    }
  };

  useEffect(() => {
    if (!active || salvoTrigger === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    for (let i = 0; i < 4; i += 1) {
      window.setTimeout(() => {
        launchRocket(width, height, true);
      }, i * 190);
    }
  }, [active, salvoTrigger]);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastAutoLaunch = 0;
    let width = document.documentElement.clientWidth;
    let height = document.documentElement.clientHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = document.documentElement.clientWidth;
      height = document.documentElement.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // Opening festive volley right on landing
    launchRocket(width, height);
    const t1 = window.setTimeout(() => launchRocket(width, height), 320);
    const t2 = window.setTimeout(() => launchRocket(width, height), 700);

    const frame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      if (now - lastAutoLaunch > 1950) {
        lastAutoLaunch = now;
        launchRocket(width, height);
        if (Math.random() > 0.5) {
          window.setTimeout(() => launchRocket(width, height), 280);
        }
      }

      // Update rockets
      const nextRockets: Rocket[] = [];
      for (const r of rocketsRef.current) {
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.045;

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.vx * 3, r.y - r.vy * 2.2);
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();

        if (r.y <= r.targetY || r.vy >= -0.6) {
          explode(r.x, r.y, r.color, r.pan, r.intensity);
        } else {
          nextRockets.push(r);
        }
      }
      rocketsRef.current = nextRockets;

      // Update sparks
      const nextSparks: Spark[] = [];
      for (const s of sparksRef.current) {
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + 0.055;
        s.alpha -= s.decay;

        if (s.alpha > 0.02) {
          ctx.globalAlpha = s.alpha;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fillStyle = s.color;
          ctx.fill();
          nextSparks.push(s);
        }
      }
      ctx.globalAlpha = 1;
      sparksRef.current = nextSparks;

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      rocketsRef.current = [];
      sparksRef.current = [];
      ctx.clearRect(0, 0, width, height);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-30 pointer-events-none"
    />
  );
}
