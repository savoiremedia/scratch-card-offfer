"use client";

import { useEffect, useRef } from "react";

type Shape = "dot" | "star" | "diamond" | "cross" | "hex" | "drop";

type Flake = {
  x: number; // base x (sway is applied on top)
  y: number;
  size: number;
  shape: Shape;
  rot: number;
  rotSpeed: number;
  speed: number; // px/s
  swayAmp: number;
  swayPhase: number;
  swayFreq: number;
  opacity: number;
};

const COL_W = 6; // width of one heightmap column (px)
const MAX_FLAKES = 170;
const PILE_MAX_RATIO = 0.42; // pile can never exceed 42% of the viewport height
const WIPE_RADIUS = 46;
const SHAPES: Shape[] = ["dot", "star", "diamond", "cross", "hex", "drop"];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function makeFlake(W: number, H: number, spread: boolean): Flake {
  const size = rand(2, 9);
  return {
    x: rand(-30, W + 30),
    y: spread ? rand(-H * 0.9, -10) : -rand(10, 110),
    size,
    shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
    rot: rand(0, Math.PI * 2),
    rotSpeed: rand(-1.1, 1.1),
    speed: rand(30, 70) * (0.65 + size / 9), // bigger flakes fall faster
    swayAmp: rand(8, 34),
    swayPhase: rand(0, Math.PI * 2),
    swayFreq: rand(0.35, 1.05),
    opacity: rand(0.55, 1),
  };
}

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, r: number) {
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(70, 105, 160, 0.45)";
  ctx.lineWidth = Math.max(0.6, r * 0.14);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (shape) {
    case "dot": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "star": {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        const bx = Math.cos(a) * r * 0.55;
        const by = Math.sin(a) * r * 0.55;
        for (const s of [-1, 1]) {
          const ba = a + s * 0.65;
          ctx.moveTo(bx, by);
          ctx.lineTo(
            bx + Math.cos(ba) * r * 0.35,
            by + Math.sin(ba) * r * 0.35,
          );
        }
      }
      ctx.stroke();
      break;
    }
    case "diamond": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.6, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.6, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "cross": {
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.lineWidth = Math.max(1, r * 0.35);
      ctx.stroke();
      break;
    }
    case "hex": {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(a) * r * 0.8;
        const py = Math.sin(a) * r * 0.8;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "drop": {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.8, -r * 0.1, 0, r * 0.7);
      ctx.quadraticCurveTo(-r * 0.8, -r * 0.1, 0, -r);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

export default function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cleaningRef = useRef(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let W = 0;
    let H = 0;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let heights: number[] = [];
    let scratch: number[] = [];
    const flakes: Flake[] = [];
    let sparkles: { col: number; frac: number; r: number; a: number }[] = [];
    let pointerDown = false;
    let pointerX = 0;
    let pointerY = 0;

    const pileMax = () => H * PILE_MAX_RATIO;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas!.width = Math.round(W * dpr);
      canvas!.height = Math.round(H * dpr);
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const n = Math.ceil(W / COL_W) + 1;
      const old = heights;
      heights = new Array(n).fill(0);
      if (old.length > 0) {
        for (let i = 0; i < n; i++) {
          const j =
            old.length > 1 ? Math.round((i * (old.length - 1)) / (n - 1)) : 0;
          heights[i] = old[j] ?? 0;
        }
      }
      scratch = new Array(n).fill(0);

      sparkles = [];
      const count = Math.round(n * 0.5);
      for (let i = 0; i < count; i++) {
        sparkles.push({
          col: Math.floor(rand(0, n)),
          frac: rand(0.06, 0.97),
          r: rand(0.7, 1.9),
          a: rand(0.25, 0.7),
        });
      }

      if (flakes.length === 0) {
        for (let i = 0; i < MAX_FLAKES; i++) flakes.push(makeFlake(W, H, true));
      } else {
        for (const f of flakes) f.x = Math.max(0, Math.min(W, f.x));
      }
    }

    function respawn(f: Flake) {
      f.y = -rand(10, 110);
      f.x = rand(-30, W + 30);
      f.shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    }

    // spread an amount of snow across a heightmap so piles grow into mounds
    function spread(arr: number[], col: number, amount: number, cap: number) {
      const n = arr.length;
      const half = Math.max(1, Math.round(amount / 4));
      let total = 0;
      for (let d = -half; d <= half; d++) total += half + 1 - Math.abs(d);
      for (let d = -half; d <= half; d++) {
        const i = col + d;
        if (i < 0 || i >= n) continue;
        const w = (half + 1 - Math.abs(d)) / total;
        arr[i] = Math.min(cap, arr[i] + amount * w);
      }
    }

    function deposit(col: number, amount: number) {
      spread(heights, col, amount, pileMax());
    }

    function wipe(px: number, py: number) {
      const n = heights.length;
      const i0 = Math.max(0, Math.floor((px - WIPE_RADIUS) / COL_W));
      const i1 = Math.min(n - 1, Math.ceil((px + WIPE_RADIUS) / COL_W));
      for (let i = i0; i <= i1; i++) {
        const h = heights[i];
        if (h < 1) continue;
        const cx = i * COL_W + COL_W / 2;
        const dx = Math.abs(cx - px);
        if (dx > WIPE_RADIUS) continue;
        // only wipe where the pointer is actually touching the snow surface
        if (py < H - h - 6) continue;
        const falloff = 1 - dx / WIPE_RADIUS;
        heights[i] = Math.max(0, h - h * 0.4 * falloff - 9 * falloff);
      }
    }

    function drawPile() {
      const n = heights.length;
      let maxY = 0;
      for (const h of heights) if (h > maxY) maxY = h;
      if (maxY < 1 || n < 2) return;

      const edgePath = new Path2D();
      edgePath.moveTo(0, H - heights[0]);
      for (let i = 1; i < n; i++) {
        const x0 = (i - 1) * COL_W;
        const x1 = i * COL_W;
        edgePath.quadraticCurveTo(
          x0,
          H - heights[i - 1],
          (x0 + x1) / 2,
          H - (heights[i - 1] + heights[i]) / 2,
        );
      }
      edgePath.lineTo((n - 1) * COL_W, H - heights[n - 1]);

      const fill = new Path2D(edgePath);
      fill.lineTo((n - 1) * COL_W, H);
      fill.lineTo(0, H);
      fill.closePath();

      const g = ctx!.createLinearGradient(0, H - maxY, 0, H);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.35, "#f1f7fc");
      g.addColorStop(1, "#c2d8ee");
      ctx!.fillStyle = g;
      ctx!.fill(fill);

      // soft blue outline so the pile reads against any background
      ctx!.strokeStyle = "rgba(105, 145, 195, 0.55)";
      ctx!.lineWidth = 2.5;
      ctx!.stroke(edgePath);
      // bright top highlight
      ctx!.strokeStyle = "rgba(255, 255, 255, 0.95)";
      ctx!.lineWidth = 1.4;
      ctx!.stroke(edgePath);
    }

    function drawSparkles() {
      for (const s of sparkles) {
        const h = heights[s.col];
        if (h < 6) continue;
        const y = H - h * s.frac;
        const x = s.col * COL_W + COL_W / 2;
        ctx!.beginPath();
        ctx!.arc(x, y, s.r, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(135, 170, 210, ${s.a})`;
        ctx!.fill();
      }
    }

    function frame(now: number) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      const n = heights.length;

      // wipe snow under the dragged pointer
      if (pointerDown) wipe(pointerX, pointerY);

      // "Clean all": melt the pile away
      if (cleaningRef.current) {
        let max = 0;
        for (let i = 0; i < n; i++) {
          heights[i] = Math.max(
            0,
            heights[i] - Math.max(26 * dt, heights[i] * 2.4 * dt),
          );
          if (heights[i] > max) max = heights[i];
        }
        if (max < 0.5) {
          heights.fill(0);
          cleaningRef.current = false;
        }
      }

      // gentle smoothing so the dump settles into organic mounds
      scratch[0] = heights[0];
      scratch[n - 1] = heights[n - 1];
      for (let i = 1; i < n - 1; i++) {
        scratch[i] =
          heights[i] +
          ((heights[i - 1] + heights[i + 1]) / 2 - heights[i]) * 0.07;
      }
      const tmp = heights;
      heights = scratch;
      scratch = tmp;

      // flakes
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.rot += f.rotSpeed * dt;
        const sx = f.x + Math.sin(time * f.swayFreq + f.swayPhase) * f.swayAmp;
        const col = Math.max(0, Math.min(n - 1, Math.floor(sx / COL_W)));
        const top = H - heights[col];
        if (f.y + f.size >= top) {
          if (heights[col] < pileMax() - 0.5) deposit(col, f.size * 0.9);
          respawn(f);
        }
      }

      // draw
      ctx!.clearRect(0, 0, W, H);
      drawPile();
      drawSparkles();

      ctx!.shadowColor = "rgba(45, 75, 125, 0.6)";
      ctx!.shadowBlur = 4;
      for (const f of flakes) {
        const sx = f.x + Math.sin(time * f.swayFreq + f.swayPhase) * f.swayAmp;
        if (sx < -20 || sx > W + 20 || f.y < -20) continue;
        ctx!.save();
        ctx!.translate(sx, f.y);
        ctx!.rotate(f.rot);
        ctx!.globalAlpha = f.opacity;
        drawShape(ctx!, f.shape, f.size);
        ctx!.restore();
      }
      ctx!.shadowBlur = 0;
      ctx!.shadowColor = "transparent";
      ctx!.globalAlpha = 1;

      raf = requestAnimationFrame(frame);
    }

    function onPointerDown(e: PointerEvent) {
      pointerDown = true;
      pointerX = e.clientX;
      pointerY = e.clientY;
    }
    function onPointerMove(e: PointerEvent) {
      if (!pointerDown) return;
      pointerX = e.clientX;
      pointerY = e.clientY;
    }
    function onPointerUp() {
      pointerDown = false;
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-auto fixed inset-0 z-10 touch-none"
      aria-label="Snowfall animation"
    />
  );
}
