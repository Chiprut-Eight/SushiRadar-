import React, { useEffect, useRef } from 'react';
import { REQUIRED_CUTS } from '../../game/sushiGameConfig';

export interface SushiRollCanvasProps {
  cuts: number[];
  disabled: boolean;
  isFinishing: boolean;
  onCommitCut: (normX: number) => boolean;
  sliceTriggerRef: React.MutableRefObject<(() => void) | null>;
  isHe: boolean;
}

interface CutParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  rotation: number;
  vr: number;
}

interface SlashFlash {
  x: number;
  life: number;
}

export const SushiRollCanvas: React.FC<SushiRollCanvasProps> = ({
  cuts,
  disabled,
  isFinishing,
  onCommitCut,
  sliceTriggerRef,
  isHe,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cutsRef = useRef<number[]>(cuts);
  const disabledRef = useRef<boolean>(disabled);
  const isFinishingRef = useRef<boolean>(isFinishing);
  const onCommitCutRef = useRef(onCommitCut);
  const isHeRef = useRef<boolean>(isHe);

  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 680,
    height: 340,
    dpr: 1,
  });

  const aimNormRef = useRef<number>(0.5);
  const chopAnimRef = useRef<number>(0);
  const chopXNormRef = useRef<number>(0.5);
  const rejectAnimRef = useRef<number>(0);
  const finishSpreadRef = useRef<number>(0);
  const particlesRef = useRef<CutParticle[]>([]);
  const slashesRef = useRef<SlashFlash[]>([]);

  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const pointerMovedRef = useRef<boolean>(false);
  const pointerSwipedRef = useRef<boolean>(false);

  useEffect(() => {
    cutsRef.current = cuts;
  }, [cuts]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    isFinishingRef.current = isFinishing;
    if (!isFinishing) {
      finishSpreadRef.current = 0;
    }
  }, [isFinishing]);

  useEffect(() => {
    onCommitCutRef.current = onCommitCut;
  }, [onCommitCut]);

  useEffect(() => {
    isHeRef.current = isHe;
  }, [isHe]);

  const getRollMetrics = (w: number, h: number) => {
    const boardPadX = Math.max(16, w * 0.04);
    const boardW = w - boardPadX * 2;
    const boardH = Math.min(205, Math.max(150, h * 0.6));
    const boardX = boardPadX;
    const boardY = h * 0.34;
    const rollPadX = Math.max(24, boardW * 0.065);
    const rollLeft = boardX + rollPadX;
    const rollWidth = boardW - rollPadX * 2;
    const rollHeight = Math.min(82, Math.max(60, boardH * 0.44));
    const rollTop = boardY + (boardH - rollHeight) * 0.56;
    return {
      boardX,
      boardY,
      boardW,
      boardH,
      rollLeft,
      rollWidth,
      rollTop,
      rollHeight,
    };
  };

  const clientXToNorm = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0.5;
    const rect = canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const { rollLeft, rollWidth } = getRollMetrics(rect.width, rect.height);
    const raw = (localX - rollLeft) / Math.max(1, rollWidth);
    return Math.max(0.035, Math.min(0.965, raw));
  };

  const spawnSliceFx = (normX: number) => {
    const { width, height } = sizeRef.current;
    const { rollLeft, rollWidth, rollTop, rollHeight } = getRollMetrics(width, height);
    const x = rollLeft + normX * rollWidth;
    const cy = rollTop + rollHeight / 2;

    chopXNormRef.current = normX;
    chopAnimRef.current = 1;
    slashesRef.current.push({ x, life: 1 });

    const palette = ['#fef3c7', '#fff8eb', '#fb7185', '#4ade80', '#16241d'];
    for (let i = 0; i < 14; i++) {
      const angle = (Math.random() - 0.5) * Math.PI * 1.4 - Math.PI / 2;
      const speed = 1.6 + Math.random() * 3.8;
      particlesRef.current.push({
        x: x + (Math.random() - 0.5) * 6,
        y: cy + (Math.random() - 0.5) * rollHeight * 0.65,
        vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1),
        vy: Math.sin(angle) * speed - 0.8,
        size: 1.8 + Math.random() * 2.4,
        alpha: 1,
        color: palette[i % palette.length],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
      });
    }
  };

  const attemptCutAt = (normX: number) => {
    if (disabledRef.current) return;
    const clamped = Math.max(0.035, Math.min(0.965, normX));
    aimNormRef.current = clamped;
    const accepted = onCommitCutRef.current(clamped);
    if (accepted) {
      spawnSliceFx(clamped);
    } else {
      rejectAnimRef.current = 1;
    }
  };

  const attemptCutRef = useRef(attemptCutAt);
  useEffect(() => {
    attemptCutRef.current = attemptCutAt;
  });

  useEffect(() => {
    sliceTriggerRef.current = () => {
      attemptCutRef.current(aimNormRef.current);
    };
    return () => {
      sliceTriggerRef.current = null;
    };
  }, [sliceTriggerRef]);

  // ResizeObserver for crisp Retina/DPR sizing
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      sizeRef.current = { width: w, height: h, dpr };
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Main 60fps canvas render loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const drawFutomakiFace = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      rx: number,
      ry: number
    ) => {
      // Dark nori outer rim
      ctx.save();
      ctx.fillStyle = '#0e1713';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Seasoned white sushi rice bed
      ctx.fillStyle = '#fff8eb';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.84, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();

      // Salmon coral core
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.14, cy - ry * 0.12, rx * 0.34, ry * 0.28, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.16, cy - ry * 0.15, rx * 0.2, ry * 0.15, 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Fresh avocado slice (Wasabi green)
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.24, cy - ry * 0.08, rx * 0.22, ry * 0.26, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Crisp cucumber stick
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.16, cy + ry * 0.28, rx * 0.18, ry * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Golden tamago egg accent
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.2, cy + ry * 0.24, rx * 0.2, ry * 0.17, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawYanagibaKnife = (
      ctx: CanvasRenderingContext2D,
      knifeX: number,
      tipY: number,
      chopProgress: number,
      rejectShake: number,
      rollHeight: number
    ) => {
      const plungeOffset = Math.sin(chopProgress * Math.PI) * (rollHeight + 30);
      const shakeX = rejectShake > 0 ? Math.sin(rejectShake * Math.PI * 6) * 8 * rejectShake : 0;

      ctx.save();
      ctx.translate(knifeX + shakeX, tipY + plungeOffset);
      ctx.rotate(-0.14);

      // Blade shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.moveTo(2, 3);
      ctx.lineTo(14, -76);
      ctx.lineTo(-2, -80);
      ctx.quadraticCurveTo(-8, -32, 2, 3);
      ctx.fill();

      // Forged single-bevel steel blade
      const bladeGrad = ctx.createLinearGradient(-8, -75, 16, 0);
      bladeGrad.addColorStop(0, '#f8fafc');
      bladeGrad.addColorStop(0.55, '#cbd5e1');
      bladeGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = bladeGrad;
      ctx.strokeStyle = rejectShake > 0 ? '#ef4444' : '#e2e8f0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-8, -36, -3, -82);
      ctx.lineTo(14, -78);
      ctx.lineTo(6, -12);
      ctx.quadraticCurveTo(3, -3, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright edge gleam
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.quadraticCurveTo(-6, -35, -2, -80);
      ctx.stroke();

      // Coral metallic bolster collar
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(0, -87, 13, 8);

      // Octagonal dark walnut Wa-handle
      const handleGrad = ctx.createLinearGradient(0, -145, 14, -87);
      handleGrad.addColorStop(0, '#78350f');
      handleGrad.addColorStop(0.6, '#451a03');
      handleGrad.addColorStop(1, '#291509');
      ctx.fillStyle = handleGrad;
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-1, -142, 15, 56, 4);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width: w, height: h, dpr } = sizeRef.current;
      const metrics = getRollMetrics(w, h);

      // Advance transient animations
      if (chopAnimRef.current > 0) {
        chopAnimRef.current = Math.max(0, chopAnimRef.current - dt * 5.8);
      }
      if (rejectAnimRef.current > 0) {
        rejectAnimRef.current = Math.max(0, rejectAnimRef.current - dt * 5.2);
      }
      if (isFinishingRef.current) {
        finishSpreadRef.current = Math.min(1, finishSpreadRef.current + dt * 3.2);
      }

      slashesRef.current = slashesRef.current
        .map((s) => ({ ...s, life: s.life - dt * 4.2 }))
        .filter((s) => s.life > 0);

      particlesRef.current = particlesRef.current
        .map((p) => ({
          ...p,
          x: p.x + p.vx,
          y: p.y + p.vy,
          vy: p.vy + 0.14,
          rotation: p.rotation + p.vr,
          alpha: p.alpha - dt * 2.1,
        }))
        .filter((p) => p.alpha > 0);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // 1. Dark Japanese obsidian studio surface
      const studioBg = ctx.createRadialGradient(w / 2, h * 0.52, 20, w / 2, h * 0.52, w * 0.65);
      studioBg.addColorStop(0, '#1d1521');
      studioBg.addColorStop(0.55, '#0c101b');
      studioBg.addColorStop(1, '#07090e');
      ctx.fillStyle = studioBg;
      ctx.fillRect(0, 0, w, h);

      // Subtle dark slate geta board feet shadows
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.roundRect(metrics.boardX + 8, metrics.boardY + 12, metrics.boardW - 16, metrics.boardH, 16);
      ctx.fill();

      // 2. Hinoki Japanese cypress cutting board
      const woodGrad = ctx.createLinearGradient(
        metrics.boardX,
        metrics.boardY,
        metrics.boardX,
        metrics.boardY + metrics.boardH
      );
      woodGrad.addColorStop(0, '#e5c187');
      woodGrad.addColorStop(0.45, '#d4a664');
      woodGrad.addColorStop(0.92, '#c08e4c');
      woodGrad.addColorStop(1, '#98692f');
      ctx.fillStyle = woodGrad;
      ctx.strokeStyle = '#8b5e2b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(metrics.boardX, metrics.boardY, metrics.boardW, metrics.boardH, 14);
      ctx.fill();
      ctx.stroke();

      // Subtle Hinoki wood grain lines
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(metrics.boardX + 2, metrics.boardY + 2, metrics.boardW - 4, metrics.boardH - 4, 12);
      ctx.clip();
      ctx.strokeStyle = 'rgba(130, 82, 28, 0.14)';
      ctx.lineWidth = 1.2;
      for (let gy = metrics.boardY + 14; gy < metrics.boardY + metrics.boardH - 12; gy += 16) {
        ctx.beginPath();
        ctx.moveTo(metrics.boardX, gy);
        ctx.bezierCurveTo(
          metrics.boardX + metrics.boardW * 0.35,
          gy + ((gy % 32) === 0 ? 3 : -3),
          metrics.boardX + metrics.boardW * 0.65,
          gy + ((gy % 32) === 0 ? -2 : 2),
          metrics.boardX + metrics.boardW,
          gy
        );
        ctx.stroke();
      }
      ctx.restore();

      // Top dark nori bamboo mat rim & subtle watermark
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.font = '700 11px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        'SUSHIRADAR HINOKI',
        metrics.boardX + metrics.boardW - 14,
        metrics.boardY + metrics.boardH - 12
      );

      // 3. Futomaki roll pieces (strictly NO 1/8 ruler cheat lines while slicing!)
      const activeCuts = [...cutsRef.current]
        .filter((c) => c > 0.01 && c < 0.99)
        .slice(0, REQUIRED_CUTS)
        .sort((a, b) => a - b);
      const boundaries = [0, ...activeCuts, 1];
      const halfCutGap = 1.5 + finishSpreadRef.current * 4.0;
      const rollCenterY = metrics.rollTop + metrics.rollHeight / 2;
      const faceRx = Math.max(8, Math.min(13, metrics.rollHeight * 0.15));
      const faceRy = metrics.rollHeight / 2;

      // Render right-to-left or left-to-right cleanly; right-to-left lets left faces stay crisp
      for (let i = boundaries.length - 2; i >= 0; i--) {
        const bStart = boundaries[i];
        const bEnd = boundaries[i + 1];
        const isFirst = i === 0;
        const isLast = i === boundaries.length - 2;

        // Visual fan separation on finish so all 8 slices separate nicely on the board
        const pieceMidNorm = (bStart + bEnd) / 2;
        const spreadShift = (pieceMidNorm - 0.5) * finishSpreadRef.current * 24;

        const rawLeft = metrics.rollLeft + bStart * metrics.rollWidth + spreadShift;
        const rawRight = metrics.rollLeft + bEnd * metrics.rollWidth + spreadShift;
        const segLeft = rawLeft + (isFirst ? 0 : halfCutGap);
        const segRight = rawRight - (isLast ? 0 : halfCutGap);
        const segW = Math.max(5, segRight - segLeft);

        // Soft cast shadow onto Hinoki board
        ctx.fillStyle = 'rgba(42, 22, 6, 0.36)';
        ctx.beginPath();
        ctx.roundRect(segLeft + 3, metrics.rollTop + 7, segW, metrics.rollHeight, 8);
        ctx.fill();

        // Dark roasted nori body
        const noriGrad = ctx.createLinearGradient(0, metrics.rollTop, 0, metrics.rollTop + metrics.rollHeight);
        noriGrad.addColorStop(0, '#273a31');
        noriGrad.addColorStop(0.24, '#182620');
        noriGrad.addColorStop(0.68, '#0f1814');
        noriGrad.addColorStop(1, '#080d0b');

        ctx.fillStyle = noriGrad;
        ctx.beginPath();
        ctx.roundRect(segLeft, metrics.rollTop, segW, metrics.rollHeight, [
          isFirst ? faceRx : 3,
          isLast ? faceRx : 3,
          isLast ? faceRx : 3,
          isFirst ? faceRx : 3,
        ]);
        ctx.fill();

        // Specular highlight along top ridge of nori
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.roundRect(segLeft + 2, metrics.rollTop + 6, Math.max(2, segW - 4), metrics.rollHeight * 0.16, 4);
        ctx.fill();

        // Toasted sesame seeds on top curve of roll piece
        const seedStep = 18;
        for (let sx = segLeft + 8; sx < segRight - 6; sx += seedStep) {
          const seedY = metrics.rollTop + 10 + ((Math.round(sx * 7) % 19) / 19) * (metrics.rollHeight * 0.45);
          ctx.fillStyle = Math.round(sx) % 3 === 0 ? 'rgba(15, 23, 42, 0.65)' : 'rgba(254, 243, 199, 0.72)';
          ctx.beginPath();
          ctx.ellipse(sx, seedY, 2.2, 1.2, (sx % 7) * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle exposed cross-section face at right cut edge (and rounded left cap of whole roll)
        if (!isLast) {
          drawFutomakiFace(ctx, segRight - 1, rollCenterY, Math.min(faceRx * 0.72, segW * 0.45), faceRy * 0.96);
        } else {
          drawFutomakiFace(ctx, segRight - faceRx * 0.35, rollCenterY, faceRx * 0.85, faceRy * 0.95);
        }

        if (isFirst) {
          drawFutomakiFace(ctx, segLeft + faceRx * 0.25, rollCenterY, faceRx * 0.85, faceRy * 0.95);
        }

        // Celebratory cut separator glow when finished
        if (isFinishingRef.current && !isLast) {
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(segRight + halfCutGap, metrics.rollTop - 6);
          ctx.lineTo(segRight + halfCutGap, metrics.rollTop + metrics.rollHeight + 6);
          ctx.stroke();
        }
      }

      // 4. Cut slash flashes
      slashesRef.current.forEach((slash) => {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${slash.life * 0.9})`;
        ctx.lineWidth = 3 * slash.life;
        ctx.shadowColor = '#fb7185';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(slash.x, metrics.rollTop - 22);
        ctx.lineTo(slash.x, metrics.rollTop + metrics.rollHeight + 22);
        ctx.stroke();
        ctx.restore();
      });

      // 5. Flying nori & sesame flecks
      particlesRef.current.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 6. Active Yanagiba Chef's Knife + Clean Aim Laser (NO markings)
      if (!isFinishingRef.current) {
        const displayNorm = chopAnimRef.current > 0 ? chopXNormRef.current : aimNormRef.current;
        const aimX = metrics.rollLeft + displayNorm * metrics.rollWidth;

        // Subtle coral vertical cut alignment guide across the roll ONLY
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = rejectAnimRef.current > 0 ? 'rgba(239, 68, 68, 0.78)' : 'rgba(251, 113, 133, 0.6)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(aimX, metrics.rollTop - 16);
        ctx.lineTo(aimX, metrics.rollTop + metrics.rollHeight + 16);
        ctx.stroke();
        ctx.restore();

        drawYanagibaKnife(
          ctx,
          aimX,
          metrics.rollTop - 10,
          chopAnimRef.current,
          rejectAnimRef.current,
          metrics.rollHeight
        );
      }

      // 7. Subtle top micro-instruction without numbers
      if (!isFinishingRef.current && cutsRef.current.length === 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 247, 237, 0.65)';
        ctx.font = '600 12px Heebo, Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          isHeRef.current
            ? 'כוונו את סכין היאנגיבה וחלקו ל-8 חתיכות שוות (ללא סימונים)'
            : 'Aim the Yanagiba blade & cut 8 blind symmetric pieces',
          w / 2,
          24
        );
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabledRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    aimNormRef.current = clientXToNorm(e.clientX);
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    pointerMovedRef.current = false;
    pointerSwipedRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabledRef.current) return;
    aimNormRef.current = clientXToNorm(e.clientX);

    if (pointerDownPosRef.current) {
      const dx = e.clientX - pointerDownPosRef.current.x;
      const dy = e.clientY - pointerDownPosRef.current.y;
      if (Math.hypot(dx, dy) >= 10) {
        pointerMovedRef.current = true;
      }
      // Swipe straight down across the roll triggers a tactile slice immediately
      if (!pointerSwipedRef.current && dy > 24 && dy > Math.abs(dx) * 1.2) {
        pointerSwipedRef.current = true;
        attemptCutAt(aimNormRef.current);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabledRef.current) {
      pointerDownPosRef.current = null;
      return;
    }
    if (pointerDownPosRef.current) {
      const nextNorm = clientXToNorm(e.clientX);
      aimNormRef.current = nextNorm;
      // Clean click/tap without dragging horizontally commits cut directly at aim spot
      if (!pointerSwipedRef.current && !pointerMovedRef.current) {
        attemptCutAt(nextNorm);
      }
    }
    pointerDownPosRef.current = null;
  };

  return (
    <div ref={containerRef} className="sushi-board-wrapper">
      <canvas
        ref={canvasRef}
        className="sushi-board-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerDownPosRef.current = null;
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
};

export default SushiRollCanvas;
