import type { Restaurant } from '../services/firebase';
import type { RestaurantStanding } from './spotSharing';

export interface SpotShareCardParams {
  restaurant: Restaurant;
  standing: RestaurantStanding;
  lang: 'he' | 'en';
  siteHost: string;
}

export interface GeneratedSpotCard {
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
  maxLines = 3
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

export async function generateSpotShareCard(
  params: SpotShareCardParams
): Promise<GeneratedSpotCard> {
  const { restaurant, standing, lang, siteHost } = params;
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

  // 1. Midnight Obsidian + Salmon Coral Radar Backdrop
  const bg = ctx.createRadialGradient(W / 2, 760, 80, W / 2, H / 2, 1180);
  bg.addColorStop(0, '#22101a');
  bg.addColorStop(0.45, '#0d111b');
  bg.addColorStop(1, '#07090e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Concentric coral radar rings centered behind score emblem
  const radarCenterY = 820;
  ctx.save();
  for (let r = 180; r <= 780; r += 150) {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.11)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, radarCenterY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.06)';
  ctx.beginPath();
  ctx.moveTo(W / 2, 90);
  ctx.lineTo(W / 2, 1830);
  ctx.moveTo(60, radarCenterY);
  ctx.lineTo(W - 60, radarCenterY);
  ctx.stroke();
  ctx.restore();

  // Outer card safe-zone frame
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(42, 42, W - 84, H - 84, 42);
  ctx.stroke();
  ctx.restore();

  // 2. Top Brand Header (SushiRadar logo & brand name — no verification/date text)
  ctx.save();
  let topY = 128;
  if (logoImg) {
    const logoSize = 112;
    ctx.drawImage(logoImg, (W - logoSize) / 2, topY, logoSize, logoSize);
    topY += logoSize + 24;
  } else {
    topY += 20;
  }

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fb7185';
  ctx.font = '900 46px Inter, Heebo, sans-serif';
  ctx.fillText('SUSHI RADAR', W / 2, topY);

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 28px Heebo, Inter, sans-serif';
  ctx.fillText(isHe ? 'מכ"ם הסושי של ישראל' : 'Israel Live Sushi Radar', W / 2, topY + 62);
  ctx.restore();

  // 3. Standing Tier Badge Pill
  const tierColors: Record<typeof standing.tier, { border: string; text: string; bg: string }> = {
    king: { border: '#f43f5e', text: '#fff7ed', bg: 'rgba(244, 63, 94, 0.24)' },
    top10: { border: '#fb7185', text: '#fecdd3', bg: 'rgba(244, 63, 94, 0.16)' },
    regional_top: { border: '#4ade80', text: '#bbf7d0', bg: 'rgba(74, 222, 128, 0.15)' },
    featured: { border: '#fb7185', text: '#fecdd3', bg: 'rgba(255, 255, 255, 0.08)' },
  };
  const pal = tierColors[standing.tier];

  ctx.save();
  const badgeText =
    standing.tier === 'king'
      ? `🏆 ${standing.primaryBadge}`
      : standing.tier === 'top10'
      ? `🔥 ${standing.primaryBadge}`
      : `✨ ${standing.primaryBadge}`;

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.font = '900 44px Heebo, Inter, sans-serif';
  const badgeMeasured = ctx.measureText(badgeText).width;
  const pillW = Math.min(W - 140, Math.max(460, badgeMeasured + 120));
  const pillH = 96;
  const pillX = (W - pillW) / 2;
  const pillY = 438;

  ctx.fillStyle = pal.bg;
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 48);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.text;
  ctx.fillText(badgeText, W / 2, pillY + pillH / 2 + 2);

  if (standing.secondaryBadge) {
    ctx.fillStyle = '#86efac';
    ctx.font = '800 30px Heebo, Inter, sans-serif';
    ctx.fillText(standing.secondaryBadge, W / 2, pillY + pillH + 34);
  }
  ctx.restore();

  // 4. Center Glowing Radar Score Ring
  ctx.save();
  const ringR = 178;
  ctx.fillStyle = 'rgba(7, 9, 14, 0.85)';
  ctx.beginPath();
  ctx.arc(W / 2, radarCenterY, ringR + 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(W / 2, radarCenterY, ringR, 0, Math.PI * 2);
  ctx.stroke();

  const scorePct = Math.max(0, Math.min(100, restaurant.bayesian_average));
  const scoreGrad = ctx.createLinearGradient(W / 2 - ringR, radarCenterY, W / 2 + ringR, radarCenterY);
  scoreGrad.addColorStop(0, '#4ade80');
  scoreGrad.addColorStop(1, '#fb7185');
  ctx.strokeStyle = scoreGrad;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(
    W / 2,
    radarCenterY,
    ringR,
    -Math.PI / 2,
    -Math.PI / 2 + (Math.PI * 2 * scorePct) / 100
  );
  ctx.stroke();

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#4ade80';
  ctx.font = '900 104px Inter, monospace';
  ctx.fillText(`${restaurant.bayesian_average.toFixed(1)}%`, W / 2, radarCenterY - 12);

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 30px Heebo, Inter, sans-serif';
  ctx.fillText(isHe ? 'ציון המכ"ם' : 'Radar Score', W / 2, radarCenterY + 72);
  ctx.restore();

  // 5. Business Name & Address Panel (strictly no rating-source proof or date)
  ctx.save();
  const infoPanelX = 96;
  const infoPanelW = W - 192;
  const infoPanelY = 1090;
  const infoPanelH = 385;

  ctx.fillStyle = 'rgba(15, 20, 34, 0.88)';
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(infoPanelX, infoPanelY, infoPanelW, infoPanelH, 30);
  ctx.fill();
  ctx.stroke();

  ctx.direction = isHe ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff7ed';
  ctx.font = '900 66px Heebo, Inter, sans-serif';
  const nameLines = wrapTextLines(ctx, restaurant.name, infoPanelW - 96, 2);
  const nameCenterY = nameLines.length === 1 ? infoPanelY + 138 : infoPanelY + 112;
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, nameCenterY + idx * 82);
  });

  const locationText =
    restaurant.address && restaurant.address !== restaurant.city
      ? `${restaurant.address}, ${restaurant.city}`
      : restaurant.city;
  ctx.fillStyle = '#fda4af';
  ctx.font = '700 36px Heebo, Inter, sans-serif';
  const locLines = wrapTextLines(ctx, `📍 ${locationText}`, infoPanelW - 96, 2);
  const locStartY = infoPanelY + 286;
  locLines.forEach((line, idx) => {
    ctx.fillText(line, W / 2, locStartY + idx * 46);
  });
  ctx.restore();

  // 6. Clean Bottom Site Pill
  ctx.save();
  const ctaPillW = 640;
  const ctaPillX = (W - ctaPillW) / 2;
  const ctaPillY = 1660;
  const ctaGrad = ctx.createLinearGradient(ctaPillX, ctaPillY, ctaPillX + ctaPillW, ctaPillY);
  ctaGrad.addColorStop(0, '#f43f5e');
  ctaGrad.addColorStop(1, '#fb7185');
  ctx.fillStyle = ctaGrad;
  ctx.beginPath();
  ctx.roundRect(ctaPillX, ctaPillY, ctaPillW, 78, 39);
  ctx.fill();

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px Inter, Heebo, sans-serif';
  ctx.fillText(siteHost, W / 2, ctaPillY + 40);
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

export async function shareOrDownloadSpotCard(
  blob: Blob,
  restaurant: Restaurant,
  spotUrl: string,
  lang: 'he' | 'en'
): Promise<'shared' | 'downloaded'> {
  const filename = `sushiradar-${restaurant.id}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: `${restaurant.name} | SushiRadar`,
        text:
          lang === 'he'
            ? `${restaurant.name} — SushiRadar\n${spotUrl}`
            : `${restaurant.name} — SushiRadar\n${spotUrl}`,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return 'downloaded';
}
