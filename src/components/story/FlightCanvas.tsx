"use client";

import { useEffect, useRef } from "react";

const COLOURS = ["#e9e1d0", "#b9b3a6", "#9fb0c0", "#ffb454"];
const FAR = 1100;
const NEAR = 20;
const GATHER_MS = 2400;

type Dust = { x: number; y: number; z: number; colour: number };
type Fleck = { size: number; fromX: number; fromY: number; toX: number; toY: number; delay: number; phase: number; colour: number };

/** Paper dust rushing past in the dark while some of it settles into the username. */
export function FlightCanvas({ login, leaving }: { login: string; leaving: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const leavingRef = useRef(leaving);
  useEffect(() => {
    leavingRef.current = leaving;
  }, [leaving]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let frame = 0;
    let stopped = false;
    let flecks: Fleck[] = [];
    let fleckSize = 2;
    let speed = 9;
    let away = 0;
    const started = performance.now();
    let before = started;

    const dust: Dust[] = Array.from({ length: 900 }, () => ({
      x: (Math.random() - 0.5) * 2400,
      y: (Math.random() - 0.5) * 1800,
      z: NEAR + Math.random() * FAR,
      colour: Math.random() < 0.06 ? 3 : Math.floor(Math.random() * 3),
    }));

    function layout() {
      if (!canvas || !ctx) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      // Draw the name once off screen and keep a grid of the points that land on ink.
      const ink = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      if (!ink || !width || !height) return;
      ink.font = '600 100px Fredoka, sans-serif';
      const size = Math.min(width * 0.17, 240, (width * 0.86 * 100) / ink.measureText(login).width);
      const w = Math.ceil(width);
      const h = Math.ceil(size * 1.5);
      ink.canvas.width = w;
      ink.canvas.height = h;
      ink.font = `600 ${size}px Fredoka, sans-serif`;
      ink.textAlign = "center";
      ink.textBaseline = "middle";
      ink.fillText(login, w / 2, h / 2);
      const pixels = ink.getImageData(0, 0, w, h).data;
      const step = Math.max(1.05, size / 62);
      fleckSize = step;
      const top = height * 0.46 - h / 2;
      flecks = [];
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          if (pixels[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] < 130) continue;
          const angle = Math.random() * Math.PI * 2;
          const reach = Math.max(width, height) * (0.25 + Math.random() * 0.75);
          flecks.push({
            fromX: width / 2 + Math.cos(angle) * reach,
            fromY: height * 0.46 + Math.sin(angle) * reach,
            // Uneven on purpose: torn paper, not a dot matrix.
            toX: x + (Math.random() - 0.5) * step * 0.5,
            toY: top + y + (Math.random() - 0.5) * step * 0.5,
            size: 0.65 + Math.random() * 0.8,
            delay: (x / w) * 0.35 + Math.random() * 0.25,
            phase: Math.random() * Math.PI * 2,
            colour: Math.random() < 0.05 ? 3 : Math.random() < 0.25 ? 1 : 0,
          });
        }
      }
    }

    function draw(now: number) {
      if (!ctx || stopped) return;
      const pace = Math.min(3, (now - before) / 16.7);
      before = now;
      if (leavingRef.current) away = Math.min(1, away + 0.026 * pace);
      speed += ((leavingRef.current ? 60 : 9) - speed) * 0.06 * pace;
      ctx.clearRect(0, 0, width, height);

      const lens = Math.max(width, height) * 0.6;
      const midY = height * 0.46;
      ctx.lineCap = "round";
      for (const d of dust) {
        d.z -= speed * pace;
        if (d.z < NEAR) d.z += FAR;
        const tail = d.z + speed * 2.4;
        const x = width / 2 + (d.x / d.z) * lens;
        const y = midY + (d.y / d.z) * lens;
        if (x < -80 || x > width + 80 || y < -80 || y > height + 80) continue;
        ctx.globalAlpha = Math.min(0.9, (1 - d.z / FAR) * 1.2);
        ctx.strokeStyle = COLOURS[d.colour];
        ctx.lineWidth = Math.min(3.5, 0.5 + 300 / d.z);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(width / 2 + (d.x / tail) * lens, midY + (d.y / tail) * lens);
        ctx.stroke();
      }

      const time = (now - started) / GATHER_MS;
      for (const f of flecks) {
        const t = Math.min(1, Math.max(0, (time - f.delay) / 0.4));
        if (t === 0) continue;
        const settle = 1 - (1 - t) ** 4;
        const drift = Math.sin(now / 900 + f.phase) * 0.7;
        const spread = 1 + away * away * 2.6;
        const x = f.fromX + (f.toX - f.fromX) * settle + drift;
        const y = f.fromY + (f.toY - f.fromY) * settle + drift;
        ctx.globalAlpha = t * (1 - away) * 0.95;
        ctx.fillStyle = COLOURS[f.colour];
        ctx.fillRect(width / 2 + (x - width / 2) * spread, midY + (y - midY) * spread, f.size * fleckSize, f.size * fleckSize);
      }
      frame = requestAnimationFrame(draw);
    }

    // The points must be sampled from the real typeface, not its fallback.
    document.fonts.load('600 100px Fredoka').finally(() => {
      if (stopped) return;
      layout();
      frame = requestAnimationFrame(draw);
    });
    window.addEventListener("resize", layout);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", layout);
    };
  }, [login]);

  return <canvas ref={ref} className="flight-canvas" aria-hidden="true" />;
}
