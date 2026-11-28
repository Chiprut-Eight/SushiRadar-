import {
  IDEAL_PIECE_MM,
  TARGET_PIECES,
  getRoleLabelHe,
  type PieceGrade,
  type PlayerGender,
  type RollEvaluation,
} from '../game/sushiGameConfig';

export interface SushiShareCardParams {
  playerName: string;
  gender: PlayerGender;
  evaluation: RollEvaluation;
  lang: 'he' | 'en';
  siteHost: string;
}

export interface GeneratedShareCard {
  blob: Blob;
  dataUrl: string;
}

function loadImageWithTimeout(src: string, timeoutMs = 2000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i + 1).join(' ');
        if (rest) current = `${current} ${rest}`;
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function gradeColor(grade: PieceGrade): string {
  if (grade === 'bullseye') return '#4ade80';
  if (grade === 'great') return '#86efac';
  if (grade === 'close') return '#facc15';
  return '#fb7185';
}

export async function generateSushiShareCard(
  params: SushiShareCardParams
): Promise<GeneratedShareCard> {
  const { playerName, gender, evaluation, lang, siteHost } = params;
  const isHe = lang === 'he';

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 900)),
    ]);
  }

  const logoImg = await loadImageWithTimeout('/logo.png', 2000);

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  // 1. Midnight Obsidian + Salmon Coral radar backdrop
  const bg = ctx.createRadialGradient(W / 2, 560, 60, W / 2, H / 2, 1180);
  bg.addColorStop(0, '#1e1019');
  bg.addColorStop(0.45, '#0d111b');
  bg.addColorStop(1, '#07090e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Concentric coral radar rings
  const radarCenterY = 640;
  ctx.save();
  for (let r = 160; r <= 760; r += 150) {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.09)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, radarCenterY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.06)';
  ctx.beginPath();
  ctx.moveTo(W / 2, 120);
  ctx.lineTo(W / 2, 1800);
  ctx.moveTo(60, radarCenterY);
  ctx.lineTo(W - 60, radarCenterY);
  ctx.stroke();
  ctx.restore();

  // Outer card safe-zone border
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(44, 96, W - 88, H - 192, 42);
  ctx.stroke();
  ctx.restore();

  // 2. Top Brand Header: Emblem + SushiRadar wordmark
  ctx.save();
  if (logoImg) {
    const iconSize = 112;
    const totalW = 485;
    const startX = (W - totalW) / 2;
    const yCenter = 172;
    ctx.save();
    ctx.globalCompositeOperation = 'lighten';
    ctx.drawImage(logoImg, startX, yCenter - iconSize / 2, iconSize, iconSize);
    ctx.restore();

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7ed';
    ctx.font = '900 54px Inter, Heebo, sans-serif';
    ctx.fillText('Sushi Radar', startX + iconSize + 20, yCenter + 2);
  } else {
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7ed';
    ctx.font = '900 54px Inter, Heebo, sans-serif';
    ctx.fillText('Sushi Radar', W / 2, 172);
  }
  ctx.restore();

  ctx.save();
  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 28px Heebo, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isHe ? 'אתגר חיתוך הרול • 8 חתיכות שוות' : 'Futomaki 8-Slice Symmetry Challenge',
    W / 2,
    256
  );
  ctx.restore();

  // 3. Player Nameplate Pill
  const roleHe = getRoleLabelHe(gender);
  const cleanName = playerName.trim() || (isHe ? roleHe : 'Sushi Master');
  const nameBadgeText = isHe ? `${roleHe}: ${cleanName}` : `Sushi Master: ${cleanName}`;
  ctx.save();
  ctx.font = '800 38px Heebo, Inter, sans-serif';
  ctx.direction = isHe ? 'rtl' : 'ltr';
  const nameW = Math.min(860, ctx.measureText(nameBadgeText).width + 90);
  const nameX = (W - nameW) / 2;
  const nameY = 296;
  ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(nameX, nameY, nameW, 76, 38);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fecdd3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameBadgeText, W / 2, nameY + 39);
  ctx.restore();

  // 4. Victory Rank Title & Subtitle
  const rankTitle = isHe ? evaluation.rank.titleHe : evaluation.rank.titleEn;
  const rankSubtitle = isHe ? evaluation.rank.subtitleHe : evaluation.rank.subtitleEn;

  ctx.save();
  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff7ed';
  ctx.font = '900 50px Heebo, Inter, sans-serif';
  const titleLines = wrapTextLines(ctx, rankTitle, 900, 2);
  let textY = 398;
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, textY);
    textY += 60;
  }

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 26px Heebo, Inter, sans-serif';
  const subLines = wrapTextLines(ctx, rankSubtitle, 860, 2);
  textY += 8;
  for (const line of subLines) {
    ctx.fillText(line, W / 2, textY);
    textY += 35;
  }
  ctx.restore();

  // 5. Circular Overall Symmetry Gauge
  const gaugeY = 668;
  const gaugeR = 96;
  ctx.save();
  const glow = ctx.createRadialGradient(W / 2, gaugeY, 40, W / 2, gaugeY, 152);
  glow.addColorStop(0, 'rgba(244, 63, 94, 0.25)');
  glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(W / 2, gaugeY, 152, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(W / 2, gaugeY, gaugeR, 0, Math.PI * 2);
  ctx.stroke();

  const pct = Math.max(0.02, evaluation.overallAccuracy / 100);
  ctx.strokeStyle = evaluation.rank.badgeColor;
  ctx.lineCap = 'round';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(W / 2, gaugeY, gaugeR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
  ctx.stroke();

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff7ed';
  ctx.font = '900 58px Inter, Heebo, sans-serif';
  ctx.fillText(`${evaluation.overallAccuracy}%`, W / 2, gaugeY - 8);

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.fillStyle = '#86efac';
  ctx.font = '700 23px Heebo, Inter, sans-serif';
  ctx.fillText(isHe ? 'דיוק סימטריה' : 'SYMMETRY', W / 2, gaugeY + 38);
  ctx.restore();

  // 6. Visual Futomaki Roll Diagram Panel (y = 810..1120)
  const panelX = 86;
  const panelW = W - 172;
  const boardPanelY = 812;
  const boardPanelH = 290;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 20, 32, 0.94)';
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(panelX, boardPanelY, panelW, boardPanelH, 26);
  ctx.fill();
  ctx.stroke();

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fda4af';
  ctx.font = '700 25px Heebo, Inter, sans-serif';
  ctx.fillText(
    isHe
      ? `חלוקת רול הפוטומאקי (${evaluation.pieces.length} מתוך ${TARGET_PIECES} חתיכות • יעד ${IDEAL_PIECE_MM} מ"מ לחתיכה)`
      : `Futomaki Cut Breakdown (${evaluation.pieces.length}/${TARGET_PIECES} slices • ${IDEAL_PIECE_MM}mm target)`,
    W / 2,
    boardPanelY + 24
  );

  // Mini Hinoki strip inside card
  const hinokiX = panelX + 36;
  const hinokiW = panelW - 72;
  const hinokiY = boardPanelY + 76;
  const hinokiH = 160;
  const hinokiGrad = ctx.createLinearGradient(hinokiX, hinokiY, hinokiX, hinokiY + hinokiH);
  hinokiGrad.addColorStop(0, '#e3be85');
  hinokiGrad.addColorStop(1, '#bd8b4a');
  ctx.fillStyle = hinokiGrad;
  ctx.beginPath();
  ctx.roundRect(hinokiX, hinokiY, hinokiW, hinokiH, 16);
  ctx.fill();

  const rollLeft = hinokiX + 24;
  const rollW = hinokiW - 48;
  const rollY = hinokiY + 34;
  const rollH = 92;

  // Draw pieces in proportional widths
  evaluation.pieces.forEach((piece, idx) => {
    const segLeft = rollLeft + piece.startNorm * rollW + (idx === 0 ? 0 : 2.5);
    const segRight =
      rollLeft + piece.endNorm * rollW - (idx === evaluation.pieces.length - 1 ? 0 : 2.5);
    const segW = Math.max(8, segRight - segLeft);
    const color = gradeColor(piece.grade);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.roundRect(segLeft + 2, rollY + 6, segW, rollH, 6);
    ctx.fill();

    // Nori body
    const nori = ctx.createLinearGradient(0, rollY, 0, rollY + rollH);
    nori.addColorStop(0, '#24362d');
    nori.addColorStop(1, '#0b120f');
    ctx.fillStyle = nori;
    ctx.beginPath();
    ctx.roundRect(segLeft, rollY, segW, rollH, 6);
    ctx.fill();

    // Grade color top highlight strip
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(segLeft + 2, rollY, Math.max(4, segW - 4), 7, 3);
    ctx.fill();

    // Small salmon center accent dot
    if (segW >= 26) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc((segLeft + segRight) / 2, rollY + rollH * 0.54, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc((segLeft + segRight) / 2 + 6, rollY + rollH * 0.48, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Ideal 1/8 dashed reference ticks above & below roll
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < TARGET_PIECES; i++) {
    const idealX = rollLeft + (i / TARGET_PIECES) * rollW;
    ctx.beginPath();
    ctx.moveTo(idealX, rollY - 12);
    ctx.lineTo(idealX, rollY + rollH + 12);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // 7. 2x4 Grid of All 8 Slices + Metrics Summary (y = 1126..1535)
  const cols = 4;
  const gapX = 16;
  const gapY = 16;
  const cellW = Math.floor((panelW - gapX * (cols - 1)) / cols);
  const cellH = 148;
  const gridY = 1126;

  for (let i = 0; i < TARGET_PIECES; i++) {
    const piece = evaluation.pieces[i];
    const col = isHe ? cols - 1 - (i % cols) : i % cols;
    const row = Math.floor(i / cols);
    const cx = panelX + col * (cellW + gapX);
    const cy = gridY + row * (cellH + gapY);
    const accent = piece ? gradeColor(piece.grade) : '#64748b';

    ctx.save();
    ctx.fillStyle = 'rgba(15, 20, 32, 0.94)';
    ctx.strokeStyle = piece ? accent : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cellW, cellH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.direction = isHe ? 'rtl' : 'ltr';
    ctx.fillStyle = '#9ca3af';
    ctx.font = '700 21px Heebo, Inter, sans-serif';
    ctx.fillText(isHe ? `חתיכה #${i + 1}` : `Slice #${i + 1}`, cx + cellW / 2, cy + 28);

    if (piece) {
      ctx.direction = 'ltr';
      ctx.fillStyle = accent;
      ctx.font = '900 34px Inter, Heebo, sans-serif';
      ctx.fillText(`${piece.accuracy}%`, cx + cellW / 2, cy + 72);

      ctx.fillStyle = '#fff7ed';
      ctx.font = '700 21px Inter, monospace';
      ctx.fillText(`${piece.widthMm.toFixed(1)}mm`, cx + cellW / 2, cy + 114);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '800 30px Inter, sans-serif';
      ctx.fillText('—', cx + cellW / 2, cy + 76);
    }
    ctx.restore();
  }

  // Metrics Strip below grid
  ctx.save();
  const stripY = gridY + cellH * 2 + gapY + 18;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(panelX, stripY, panelW, 64, 16);
  ctx.fill();
  ctx.stroke();

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 24px Heebo, Inter, sans-serif';
  ctx.fillText(
    isHe
      ? `סטייה ממוצעת: ${evaluation.avgDeviationMm} מ"מ   •   פער מקסימלי: ${evaluation.spreadMm} מ"מ   •   פגיעות בול: ${evaluation.bullseyeCount}/8`
      : `Avg Variance: ${evaluation.avgDeviationMm}mm   •   Max Spread: ${evaluation.spreadMm}mm   •   Bullseyes: ${evaluation.bullseyeCount}/8`,
    W / 2,
    stripY + 33
  );
  ctx.restore();

  // 8. Bottom Viral Challenge CTA
  ctx.save();
  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fda4af';
  ctx.font = '800 32px Heebo, Inter, sans-serif';
  ctx.fillText(
    isHe
      ? 'חושבים שיש לכם יד של סושי מאסטר? בואו לחתוך 8 חתיכות שוות!'
      : 'Think you can cut 8 symmetric pieces? Play now!',
    W / 2,
    1574
  );

  const ctaPillW = 620;
  const ctaPillX = (W - ctaPillW) / 2;
  const ctaPillY = 1640;
  const ctaGrad = ctx.createLinearGradient(ctaPillX, ctaPillY, ctaPillX + ctaPillW, ctaPillY);
  ctaGrad.addColorStop(0, '#f43f5e');
  ctaGrad.addColorStop(1, '#fb7185');
  ctx.fillStyle = ctaGrad;
  ctx.beginPath();
  ctx.roundRect(ctaPillX, ctaPillY, ctaPillW, 74, 37);
  ctx.fill();

  ctx.direction = 'ltr';
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.font = '900 30px Inter, Heebo, sans-serif';
  ctx.fillText(siteHost, W / 2, ctaPillY + 38);
  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Failed to export PNG image'));
      },
      'image/png',
      0.95
    );
  });

  const dataUrl = canvas.toDataURL('image/png', 0.95);
  return { blob, dataUrl };
}
