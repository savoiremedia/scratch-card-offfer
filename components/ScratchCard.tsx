"use client";

import { useEffect, useRef, useState } from "react";
import { disposeScratchSound, startScratch, stopScratch, updateScratch } from "./scratchSound";

type Prize = { code: string; discount: number };

// weighted so big discounts are rare
const DISCOUNTS: [number, number][] = [
  [10, 35],
  [20, 30],
  [30, 22],
  [40, 9],
  [50, 4],
];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function makePrize(): Prize {
  const total = DISCOUNTS.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  let discount = 5;
  for (const [d, w] of DISCOUNTS) {
    r -= w;
    if (r < 0) {
      discount = d;
      break;
    }
  }
  const code = Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join("");
  return { code, discount };
}

const REVEAL_THRESHOLD = 0.5;

// lifetime persistence — the same prize is returned on every refresh
const PRIZE_STORAGE_KEY = "christmas_scratch_prize_v1";

function loadPrize(): Prize | null {
  try {
    const raw = window.localStorage.getItem(PRIZE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Prize>;
    if (
      typeof parsed.code === "string" &&
      /^\d{6}$/.test(parsed.code) &&
      typeof parsed.discount === "number" &&
      [10, 20, 30, 40, 50].includes(parsed.discount)
    ) {
      return { code: parsed.code, discount: parsed.discount };
    }
  } catch {
    // corrupted / unavailable storage — fall through to a fresh prize
  }
  return null;
}

function savePrize(prize: Prize) {
  try {
    window.localStorage.setItem(PRIZE_STORAGE_KEY, JSON.stringify(prize));
  } catch {
    // storage full or blocked — prize still works for this session
  }
}

const CONFETTI_COLORS = ["#e8b923", "#c21f26", "#157a3c", "#ffffff", "#ffd966"];
const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 100) / 36 + Math.random() * 2}%`,
  size: 6 + Math.random() * 8,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  delay: Math.random() * 0.9,
  dur: 1.7 + Math.random() * 1.3,
  round: Math.random() > 0.5 ? "50%" : "2px",
}));

// TODO: WhatsApp number — digits only with country code (e.g. "919876543210")
const WHATSAPP_NUMBER = "+919588667449";
// TODO: Google Apps Script Web App URL (deployed doPost that logs e.postData.contents)
const LEADS_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbxZ-DqWx4msjD-uCeMyw3qmFJ1AqicGvaGsYeCBzXx-8dMRa2hQFaMR4dTydynr95Vl/exec";

/** Deterministic pseudo-random helper so foil edges look natural and consistent */
function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Paint realistic sandblasted / brushed metallic gold foil */
function paintGoldFoil(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rng = seeded(42);

  // Rich metallic gold horizontal base
  const g = ctx.createLinearGradient(0, 0, w, h * 0.25);
  g.addColorStop(0, "#b97f0e");
  g.addColorStop(0.14, "#df9f1f");
  g.addColorStop(0.36, "#f5cc4b");
  g.addColorStop(0.52, "#fce171");
  g.addColorStop(0.7, "#edc03c");
  g.addColorStop(0.88, "#d4961c");
  g.addColorStop(1, "#ae750d");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical specular band across upper-center
  const v = ctx.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, "rgba(110, 62, 2, 0.35)");
  v.addColorStop(0.18, "rgba(255, 240, 175, 0.14)");
  v.addColorStop(0.5, "rgba(255, 232, 130, 0.05)");
  v.addColorStop(0.84, "rgba(120, 72, 5, 0.12)");
  v.addColorStop(1, "rgba(85, 45, 2, 0.42)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);

  // Soft warm radial glow near center
  const rg = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.05, w * 0.5, h * 0.5, w * 0.62);
  rg.addColorStop(0, "rgba(255, 246, 185, 0.24)");
  rg.addColorStop(0.6, "rgba(255, 215, 90, 0.04)");
  rg.addColorStop(1, "rgba(105, 58, 4, 0.24)");
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);

  // Fine granular embossed foil texture via small offscreen noise tile
  const tileSize = 128;
  const tile = document.createElement("canvas");
  tile.width = tileSize;
  tile.height = tileSize;
  const tctx = tile.getContext("2d");
  if (tctx) {
    const img = tctx.createImageData(tileSize, tileSize);
    const data = img.data;
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const i = (y * tileSize + x) * 4;
        // Slight diagonal brushed correlation
        const n = rng();
        const isLight = n > 0.48;
        if (isLight) {
          data[i] = 255;
          data[i + 1] = 242;
          data[i + 2] = 170;
          data[i + 3] = Math.floor((n - 0.48) * 95);
        } else {
          data[i] = 92;
          data[i + 1] = 52;
          data[i + 2] = 4;
          data[i + 3] = Math.floor((0.48 - n) * 85);
        }
      }
    }
    tctx.putImageData(img, 0, 0);
    const pat = ctx.createPattern(tile, "repeat");
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Fine diagonal metallic brushed micro-streaks
  for (let i = 0; i < 420; i++) {
    const x = rng() * (w + 60) - 30;
    const y = rng() * h;
    const len = 10 + rng() * 38;
    const ang = -0.35 + (rng() - 0.5) * 0.16;
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(255, 248, 200, ${0.04 + rng() * 0.12})`
        : `rgba(110, 65, 6, ${0.04 + rng() * 0.11})`;
    ctx.lineWidth = 0.5 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Darker brushed foil stress marks angled around the outer perimeter
  // (matches the subtle dark diagonal edge scratches on the before-scratch foil)
  ctx.save();
  for (let i = 0; i < 65; i++) {
    const edge = i % 4;
    let x = 0;
    let y = 0;
    let ang = -0.45;
    let len = 18 + rng() * 44;
    if (edge === 0) {
      // left side
      x = -4 + rng() * 14;
      y = rng() * h;
      ang = -0.45 + (rng() - 0.5) * 0.25;
      len = 16 + rng() * 38;
    } else if (edge === 1) {
      // right side
      x = w + 4 - rng() * 14;
      y = rng() * h;
      ang = Math.PI - 0.45 + (rng() - 0.5) * 0.25;
      len = 16 + rng() * 42;
    } else if (edge === 2) {
      // top edge
      x = w * (0.08 + rng() * 0.84);
      y = -2 + rng() * 8;
      ang = 2.68 + (rng() - 0.5) * 0.25;
      len = 18 + rng() * 48;
    } else {
      // bottom edge
      x = w * (0.08 + rng() * 0.84);
      y = h + 2 - rng() * 8;
      ang = -0.42 + (rng() - 0.5) * 0.25;
      len = 18 + rng() * 48;
    }
    ctx.strokeStyle = `rgba(92, 42, 4, ${0.28 + rng() * 0.34})`;
    ctx.lineWidth = 0.9 + rng() * 1.9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();

  // Embossed "SCRATCH COUPON" text stamped directly into the gold foil
  ctx.save();
  const label = "SCRATCH COUPON";
  let fontSize = Math.max(28, Math.min(44, w * 0.084));
  const setFont = (size: number) => {
    ctx.font = `900 ${size}px ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  };
  setFont(fontSize);

  // Measure and clamp so the big text always fits cleanly with breathing room
  let letterGap = Math.max(1.5, fontSize * 0.08);
  const measureTotal = () => {
    const chars = label.split("");
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total =
      widths.reduce((sum, cw) => sum + cw, 0) + letterGap * (chars.length - 1);
    return { chars, widths, total };
  };

  let layout = measureTotal();
  const maxAllowedWidth = w * 0.84;
  if (layout.total > maxAllowedWidth) {
    fontSize = Math.floor(fontSize * (maxAllowedWidth / layout.total));
    letterGap = Math.max(1, fontSize * 0.07);
    setFont(fontSize);
    layout = measureTotal();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const startX = (w - layout.total) / 2;
  const centerY = h / 2;

  const drawSpacedText = (offsetX: number, offsetY: number, fill: string) => {
    ctx.fillStyle = fill;
    let cursorX = startX;
    for (let i = 0; i < layout.chars.length; i++) {
      ctx.fillText(
        layout.chars[i],
        cursorX + layout.widths[i] / 2 + offsetX,
        centerY + offsetY,
      );
      cursorX += layout.widths[i] + letterGap;
    }
  };

  // Soft gold highlight bevel below-right + bold warm bronze-crimson stamped fill
  drawSpacedText(1, 2, "rgba(255, 248, 200, 0.72)");
  drawSpacedText(0, 0, "rgba(96, 30, 4, 0.9)");
  ctx.restore();
}

/**
 * Carves out a wide jagged brushed-foil center window so the revealed state
 * leaves realistic torn gold foil framing the cream prize card.
 */
function carveRevealedFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rng = seeded(99);
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";

  // Build organic jagged polygon tracing around the inner area
  const padXLeft = w * 0.09;
  const padXRight = w * 0.09;
  const padYTop = h * 0.09;
  const padYBottom = h * 0.1;

  const pts: [number, number][] = [];

  // Top edge (left -> right): deeper torn foil near left/right corners, thinner in center
  const topSteps = 22;
  for (let i = 0; i <= topSteps; i++) {
    const t = i / topSteps;
    const x = padXLeft + t * (w - padXLeft - padXRight);
    const cornerBoost = Math.pow(Math.abs(t - 0.5) * 2, 2.2) * (h * 0.16);
    const y = padYTop + cornerBoost * 0.45 + (rng() - 0.5) * 14 - (t > 0.28 && t < 0.72 ? 6 : 0);
    pts.push([x, Math.max(4, y)]);
  }

  // Right edge (top -> bottom)
  const rightSteps = 12;
  for (let i = 1; i < rightSteps; i++) {
    const t = i / rightSteps;
    const y = padYTop + t * (h - padYTop - padYBottom);
    const jitter = (rng() - 0.5) * 32;
    const pinch = t > 0.3 && t < 0.72 ? 8 : 0;
    pts.push([w - padXRight + pinch + jitter, y]);
  }

  // Bottom edge (right -> left)
  const bottomSteps = 22;
  for (let i = bottomSteps; i >= 0; i--) {
    const t = i / bottomSteps;
    const x = padXLeft + t * (w - padXLeft - padXRight);
    const cornerBoost = Math.pow(Math.abs(t - 0.5) * 2, 2.3) * (h * 0.12);
    const y = h - padYBottom - cornerBoost * 0.35 + (rng() - 0.5) * 11 + (t > 0.2 && t < 0.8 ? 6 : 0);
    pts.push([x, Math.min(h - 4, y)]);
  }

  // Left edge (bottom -> top)
  const leftSteps = 12;
  for (let i = leftSteps - 1; i >= 1; i--) {
    const t = i / leftSteps;
    const y = padYTop + t * (h - padYTop - padYBottom);
    const jitter = (rng() - 0.5) * 32;
    const pinch = t > 0.3 && t < 0.72 ? -8 : 0;
    pts.push([padXLeft + pinch + jitter, y]);
  }

  ctx.beginPath();
  pts.forEach(([x, y], idx) => {
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();

  // Extra fine diagonal jagged brush notches shooting outward into the foil edge
  ctx.lineCap = "round";
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[i];
    const cx = w / 2;
    const cy = h / 2;
    const dx = px - cx;
    const dy = py - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    // 2-3 fine angled tear streaks per edge segment
    const streaks = 2 + (i % 2);
    for (let s = 0; s < streaks; s++) {
      const ang = Math.atan2(ny, nx) + (rng() - 0.5) * 0.9;
      const len = 8 + rng() * 24;
      ctx.lineWidth = 1.2 + rng() * 3.8;
      ctx.beginPath();
      ctx.moveTo(px - nx * 8, py - ny * 8);
      ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function BowIcon() {
  return (
    <svg
      width="86"
      height="32"
      viewBox="0 0 86 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-7 w-[76px] sm:h-8 sm:w-[86px]"
    >
      {/* Left bow loop */}
      <path
        d="M42.5 23.5C36 16 26 6 20 10C15 13.5 18 22 28 23.5H42.5Z"
        stroke="#8d0208"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right bow loop */}
      <path
        d="M43.5 23.5C50 16 60 6 66 10C71 13.5 68 22 58 23.5H43.5Z"
        stroke="#8d0208"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Center ribbon horizontal bar */}
      <path
        d="M11 26.5H75"
        stroke="#8d0208"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SnowflakeIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {[0, 60, 120].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 16 16)`}>
          <line x1="16" y1="3" x2="16" y2="29" stroke="#c08e20" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12.5 7L16 10.5L19.5 7" stroke="#c08e20" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12.5 25L16 21.5L19.5 25" stroke="#c08e20" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
    </svg>
  );
}

function SparkleBurst({ side }: { side: "left" | "right" }) {
  const isLeft = side === "left";
  return (
    <svg
      width="28"
      height="34"
      viewBox="0 0 28 34"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`h-7 w-6 sm:h-8 sm:w-7 ${isLeft ? "" : "-scale-x-100"}`}
    >
      <path d="M6 8L21 15" stroke="#d19822" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M5 24L22 22" stroke="#d19822" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}

export default function ScratchCard() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const foilBufferRef = useRef<HTMLCanvasElement | null>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const revealFrameRef = useRef<(() => void) | null>(null);
  const revealedRef = useRef(false);
  const prizeMadeRef = useRef(false);

  const [prize, setPrize] = useState<Prize | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [name, setName] = useState("");
  const [claiming, setClaiming] = useState(false);

  // scratch overlay
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    let drawing = false;
    let moves = 0;
    let lastX = 0;
    let lastY = 0;
    let lastMoveT = performance.now();
    let stopTimer: ReturnType<typeof setTimeout> | null = null;

    // silence the friction sound if the pointer stops moving
    const scheduleSoundStop = () => {
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        stopTimer = null;
        stopScratch();
      }, 160);
    };

    const setupSize = () => {
      const rect = host.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Render fresh foil onto offscreen buffer so we can restore & carve the revealed frame
      const buffer = document.createElement("canvas");
      buffer.width = canvas.width;
      buffer.height = canvas.height;
      const bctx = buffer.getContext("2d");
      if (bctx) {
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintGoldFoil(bctx, w, h);
      }
      foilBufferRef.current = buffer;
      return { w, h, dpr };
    };

    const drawLayer = () => {
      const { w, h } = setupSize();
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      if (foilBufferRef.current) {
        ctx.drawImage(foilBufferRef.current, 0, 0, w, h);
      }
    };

    const showRevealedFrame = () => {
      const rect = host.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);
      if (foilBufferRef.current) {
        ctx.drawImage(foilBufferRef.current, 0, 0, w, h);
      }
      carveRevealedFrame(ctx, w, h);
    };

    resetRef.current = drawLayer;
    revealFrameRef.current = showRevealedFrame;
    if (revealedRef.current) {
      setupSize();
      showRevealedFrame();
    } else {
      drawLayer();
    }

    const ro = new ResizeObserver(() => {
      if (revealedRef.current) {
        setupSize();
        showRevealedFrame();
      } else {
        drawLayer();
      }
    });
    ro.observe(host);

    const pos = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    // Jagged brushed scratch stroke for authentic torn-foil edges while scratching
    const scratchAt = (x: number, y: number) => {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 36;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(x, y);
      ctx.stroke();

      // Stamp diagonal micro-scratches around the brush tip
      for (let i = 0; i < 4; i++) {
        const ox = rand(-18, 18);
        const oy = rand(-18, 18);
        const len = rand(10, 24);
        const ang = -0.35 + rand(-0.25, 0.25);
        ctx.lineWidth = rand(2, 5.5);
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
        ctx.stroke();
      }

      lastX = x;
      lastY = y;
    };

    const checkProgress = () => {
      const { width, height } = canvas;
      if (width < 4 || height < 4) return;
      const data = ctx.getImageData(0, 0, width, height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < data.length; i += 64) {
        total++;
        if (data[i] < 64) clear++;
      }
      if (total > 0 && clear / total >= REVEAL_THRESHOLD && !revealedRef.current) {
        revealedRef.current = true;
        stopScratch();
        setRevealed(true);
        showRevealedFrame();
      }
    };

    const onDown = (e: PointerEvent) => {
      if (revealedRef.current) return;
      if (!prizeMadeRef.current) {
        prizeMadeRef.current = true;
        // same prize forever: reuse the stored one, or create + persist it
        const stored = loadPrize();
        if (stored) {
          setPrize(stored);
        } else {
          const fresh = makePrize();
          savePrize(fresh);
          setPrize(fresh);
        }
      }
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const { x, y } = pos(e);
      lastX = x;
      lastY = y;
      scratchAt(x, y);
      lastMoveT = performance.now();
      startScratch();
      scheduleSoundStop();
    };
    const onMove = (e: PointerEvent) => {
      if (!drawing || revealedRef.current) return;
      const { x, y } = pos(e);

      // pointer velocity drives the friction texture (before scratchAt
      // overwrites the previous brush position)
      const now = performance.now();
      const dt = Math.max(8, now - lastMoveT);
      const speed = Math.hypot(x - lastX, y - lastY) / dt; // px per ms
      lastMoveT = now;
      scratchAt(x, y);
      updateScratch(Math.min(1, speed / 3));
      scheduleSoundStop();

      if (++moves % 12 === 0) checkProgress();
    };
    const onUp = () => {
      if (!drawing) return;
      drawing = false;
      if (stopTimer) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
      stopScratch();
      if (!revealedRef.current) checkProgress();
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    return () => {
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      if (stopTimer) clearTimeout(stopTimer);
      stopScratch();
      disposeScratchSound();
      resetRef.current = null;
      revealFrameRef.current = null;
    };
  }, []);

  const handleClaim = () => {
    const cleanName = name.trim();
    if (!cleanName || !prize || claiming) return;
    setClaiming(true);

    // 1) log the lead to Google Apps Script (must never block the redirect)
    const payload = {
      name: cleanName,
      code: prize.code,
      discount: prize.discount,
      openedAt: new Date().toISOString(),
      source: "scratch-card",
    };
    if (LEADS_WEBHOOK_URL) {
      fetch(LEADS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
        mode: "no-cors",
      }).catch(() => {
        // ignore — user still gets their WhatsApp redirect
      });
    }

    // 2) open WhatsApp with the coupon details pre-filled
    const message = `Hi! 🎄 I'm ${cleanName}. My Christmas coupon ${prize.code} gives me ${prize.discount}% OFF!`;
    const number = WHATSAPP_NUMBER.replace(/\D/g, "");
    const url = number
      ? `https://wa.me/${number}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    // play the gift animation first, then continue in THIS tab (no new tab)
    setTimeout(() => {
      window.location.assign(url);
    }, 2000);
  };

  return (
    <div className="relative z-20 flex flex-col items-center">
      {/* Beveled glowing gold rim container */}
      <div
        className="relative w-[min(92vw,540px)] rounded-[40px] p-[4px] shadow-[0_0_26px_rgba(255,190,65,0.6),0_12px_36px_rgba(0,0,0,0.55)]"
        style={{
          background:
            "linear-gradient(155deg, #fff5be 0%, #d4961c 22%, #fae082 48%, #b3730e 76%, #fff1a8 100%)",
        }}
      >
        {/* Top-left & bottom-right specular rim glints */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[2px] left-[14%] h-[6px] w-[28%] rounded-full bg-[#fffbe0]/90 blur-[5px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[2px] right-[16%] h-[6px] w-[26%] rounded-full bg-[#ffeb96]/85 blur-[5px]"
        />

        {/* Prize area + scratch foil */}
        <div
          ref={hostRef}
          className="relative h-[205px] overflow-hidden rounded-[36px] sm:h-[225px]"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, #fcfaf6 0%, #f5efe6 65%, #e8dfd2 100%)",
            boxShadow: "inset 0 2px 16px rgba(95, 58, 12, 0.22)",
          }}
        >
          {/* Subtle paper grain overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                "repeating-radial-gradient(circle at 17% 32%, #4a3520 0, #4a3520 1px, transparent 1px, transparent 4px)",
            }}
          />

          {/* Revealed prize content */}
          <div className="relative flex h-full flex-col items-center justify-center px-6 pb-3 pt-2 text-center select-text">
            {/* Ribbon bow */}
            <div className="-mb-1">
              <BowIcon />
            </div>

            {/* Discount headline with golden sparkles */}
            <div className="flex items-center justify-center gap-2 sm:gap-3">
              <SparkleBurst side="left" />
              <p className="flex items-baseline gap-1.5 font-sans font-black leading-none tracking-tight text-[#8f0004] sm:gap-2">
                <span className="text-[56px] sm:text-[72px]">
                  {prize ? `${prize.discount}%` : ""}
                </span>
                <span className="text-[26px] uppercase tracking-tight sm:text-[34px]">
                  {prize ? "OFF" : ""}
                </span>
              </p>
              <SparkleBurst side="right" />
            </div>

            {/* Bottom row: snowflakes + dashed coupon pill */}
            <div className="mt-2.5 flex w-full max-w-[390px] items-center justify-center gap-2 sm:gap-3">
              <SnowflakeIcon className="h-6 w-6 shrink-0 sm:h-8 sm:w-8" />

              <div className="rounded-full bg-gradient-to-b from-[#8b0308] to-[#680004] p-[4px] shadow-[0_3px_10px_rgba(80,0,0,0.3)]">
                <div className="flex items-baseline gap-1.5 rounded-full border border-dashed border-white/80 px-4 py-1 sm:gap-2 sm:px-6 sm:py-1.5">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-white sm:text-[14px]">
                    COUPON CODE:
                  </span>
                  <span className="font-sans text-[17px] font-black tracking-[0.06em] text-[#ffd966] sm:text-[22px]">
                    {prize ? prize.code : ""}
                  </span>
                </div>
              </div>

              <SnowflakeIcon className="h-6 w-6 shrink-0 sm:h-8 sm:w-8" />
            </div>
          </div>

          {/* Interactive gold scratch foil canvas */}
          <canvas
            ref={canvasRef}
            className={`absolute left-0 top-0 touch-none [filter:drop-shadow(0_3px_5px_rgba(70,38,0,0.48))] ${
              revealed ? "pointer-events-none" : "cursor-crosshair"
            }`}
          />
        </div>
      </div>

      {revealed && (
        <div className="mt-5 flex w-[min(92vw,540px)] flex-col items-center gap-3">
          {/* Christmas velvet & gold-stitched name input */}
          <div className="relative w-full rounded-full bg-gradient-to-b from-[#fff3b8] via-[#d99d24] to-[#9e6810] p-[2.5px] shadow-[0_0_18px_rgba(255,195,70,0.4),0_6px_18px_rgba(0,0,0,0.45)] transition focus-within:shadow-[0_0_24px_rgba(255,215,95,0.7),0_6px_18px_rgba(0,0,0,0.45)]">
            <div className="flex items-center rounded-full bg-gradient-to-b from-[#7a0409] to-[#4f0104] p-[3px]">
              <div className="flex w-full items-center gap-2.5 rounded-full border border-dashed border-[#f7d983]/65 px-4 py-1.5 transition focus-within:border-[#fff0b5]">
                <SnowflakeIcon className="h-5 w-5 shrink-0 opacity-90" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name to claim 🎁"
                  maxLength={50}
                  autoComplete="name"
                  className="w-full bg-transparent py-1 text-center text-sm font-bold tracking-wide text-[#fff8e1] placeholder:font-medium placeholder:text-[#f7dfb0]/65 outline-none"
                />
                <SnowflakeIcon className="h-5 w-5 shrink-0 opacity-90" />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClaim}
            disabled={name.trim().length === 0 || claiming}
            
            className="w-full cursor-pointer rounded-full border-2 border-[#ffe08a] bg-gradient-to-r from-[#157a3c] via-[#1a8f48] to-[#0f6231] px-5 py-3 text-sm font-black tracking-wide text-[#fffbe6] shadow-[0_0_20px_rgba(255,200,70,0.4),0_8px_20px_rgba(0,0,0,0.4)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            🎄 Claim your gift on WhatsApp 
          </button>
        </div>
      )}

      {/* Christmas gift-opening animation before the WhatsApp redirect */}
      {claiming && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-black/65 backdrop-blur-sm">
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className="anim-confetti pointer-events-none absolute top-0 block"
              style={{
                left: c.left,
                width: c.size,
                height: c.size * 1.5,
                background: c.color,
                borderRadius: c.round,
                animationDelay: `${c.delay}s`,
                animationDuration: `${c.dur}s`,
              }}
            />
          ))}
          <div className="anim-gift-pop text-[120px] leading-none">
            <span className="anim-gift-shake inline-block">🎁</span>
          </div>
          <p className="mt-5 text-sm font-black tracking-widest text-yellow-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
            Opening WhatsApp…
          </p>
        </div>
      )}
    </div>
  );
}
