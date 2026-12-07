import type { Restaurant } from '../services/firebase';

export type SpotStandingTier = 'king' | 'top10' | 'regional_top' | 'featured';

export interface RestaurantStanding {
  nationalRank: number | null;
  regionalRank: number | null;
  regionLabel: string;
  primaryBadge: string;
  secondaryBadge: string | null;
  tier: SpotStandingTier;
}

const REGION_LABELS_HE: Record<string, string> = {
  north: 'צפון',
  center: 'מרכז',
  south: 'דרום',
  sharon: 'שרון',
  shfela: 'שפלה',
};

const REGION_LABELS_EN: Record<string, string> = {
  north: 'North',
  center: 'Center',
  south: 'South',
  sharon: 'Sharon',
  shfela: 'Shfela',
};

const DEFAULT_ORIGIN = 'https://sushiradar-app.web.app';

export function getSpotShareUrl(restaurant: Restaurant): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : DEFAULT_ORIGIN;
  return `${origin}/?spot=${encodeURIComponent(String(restaurant.id))}`;
}

export function findRestaurantBySpotParam(
  spotParam: string | null | undefined,
  allRanked: Restaurant[]
): Restaurant | null {
  if (!spotParam) return null;
  const trimmed = spotParam.trim();
  if (!trimmed) return null;

  const byId = allRanked.find((r) => String(r.id) === trimmed);
  if (byId) return byId;

  const lower = trimmed.toLowerCase();
  const byPlatform = allRanked.find((r) => {
    const plat = (r as Restaurant & { platform_id?: string }).platform_id;
    return typeof plat === 'string' && plat.toLowerCase() === lower;
  });
  if (byPlatform) return byPlatform;

  const normalized = lower.replace(/[\s_-]+/g, '');
  return (
    allRanked.find((r) => r.name.toLowerCase().replace(/[\s_-]+/g, '') === normalized) || null
  );
}

export function getRestaurantStanding(
  restaurant: Restaurant,
  allRanked: Restaurant[],
  lang: 'he' | 'en'
): RestaurantStanding {
  const isHe = lang === 'he';
  const nationalIdx = allRanked.findIndex((r) => String(r.id) === String(restaurant.id));
  const nationalRank =
    restaurant.national_rank ?? (nationalIdx >= 0 ? nationalIdx + 1 : null);

  const regionalList = allRanked.filter((r) => r.region === restaurant.region);
  const regionalIdx = regionalList.findIndex((r) => String(r.id) === String(restaurant.id));
  const regionalRank = regionalIdx >= 0 ? regionalIdx + 1 : null;

  const regionLabel = isHe
    ? REGION_LABELS_HE[restaurant.region] || restaurant.region
    : REGION_LABELS_EN[restaurant.region] || restaurant.region;

  if (nationalRank === 1) {
    return {
      nationalRank,
      regionalRank,
      regionLabel,
      primaryBadge: isHe ? 'מקום #1 בישראל' : '#1 in Israel',
      secondaryBadge: regionalRank === 1 ? (isHe ? `מובילה באזור ${regionLabel}` : `#1 in ${regionLabel}`) : null,
      tier: 'king',
    };
  }

  if (nationalRank !== null && nationalRank >= 2 && nationalRank <= 10) {
    return {
      nationalRank,
      regionalRank,
      regionLabel,
      primaryBadge: isHe ? `מקום #${nationalRank} בישראל` : `Rank #${nationalRank} in Israel`,
      secondaryBadge:
        regionalRank !== null && regionalRank <= 3
          ? isHe
            ? `מקום #${regionalRank} באזור ${regionLabel}`
            : `#${regionalRank} in ${regionLabel}`
          : null,
      tier: 'top10',
    };
  }

  if (regionalRank !== null && regionalRank <= 5) {
    return {
      nationalRank,
      regionalRank,
      regionLabel,
      primaryBadge: isHe
        ? `מקום #${regionalRank} באזור ${regionLabel}`
        : `#${regionalRank} in ${regionLabel}`,
      secondaryBadge: null,
      tier: 'regional_top',
    };
  }

  return {
    nationalRank,
    regionalRank,
    regionLabel,
    primaryBadge: isHe ? 'מומלץ במכ"ם הסושי' : 'Featured on SushiRadar',
    secondaryBadge: null,
    tier: 'featured',
  };
}

export async function copySpotLink(url: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      // fall back to textarea copy below
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
