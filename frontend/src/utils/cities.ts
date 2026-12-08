import citySlugs from '../data/city_slugs.json';
import type { Restaurant } from '../services/firebase';

export const CITY_SLUG_MAP: Record<string, string> = citySlugs;

export interface IndexedCityInfo {
  city: string;
  slug: string;
  count: number;
  region: string;
  topScore: number;
}

export function getCitySlug(cityHe: string): string {
  const mapped = CITY_SLUG_MAP[cityHe];
  if (mapped) return mapped;
  return encodeURIComponent(cityHe.trim().replace(/\s+/g, '-'));
}

export function getIndexedCities(allRanked: Restaurant[], minCount = 3): IndexedCityInfo[] {
  const byCity = new Map<string, Restaurant[]>();
  for (const r of allRanked) {
    if (!r.city) continue;
    const list = byCity.get(r.city) || [];
    list.push(r);
    byCity.set(r.city, list);
  }

  const cities: IndexedCityInfo[] = [];
  for (const [city, list] of byCity.entries()) {
    if (list.length < minCount) continue;
    const sorted = [...list].sort((a, b) => b.bayesian_average - a.bayesian_average);
    cities.push({
      city,
      slug: getCitySlug(city),
      count: sorted.length,
      region: sorted[0]?.region || 'center',
      topScore: sorted[0]?.bayesian_average || 0,
    });
  }

  return cities.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.topScore - a.topScore;
  });
}

export function getCityBySlug(
  slugParam: string | undefined,
  allRanked: Restaurant[]
): { info: IndexedCityInfo; restaurants: Restaurant[] } | null {
  if (!slugParam) return null;
  const decoded = decodeURIComponent(slugParam).trim().toLowerCase();

  let matchedCityHe = Object.entries(CITY_SLUG_MAP).find(
    ([, slug]) => slug.toLowerCase() === decoded
  )?.[0];

  if (!matchedCityHe) {
    const candidateFromDirect = decodeURIComponent(slugParam).trim();
    matchedCityHe = allRanked.find(
      (r) =>
        r.city === candidateFromDirect ||
        r.city.trim().replace(/\s+/g, '-').toLowerCase() === decoded
    )?.city;
  }

  if (!matchedCityHe) return null;

  const restaurants = allRanked
    .filter((r) => r.city === matchedCityHe)
    .sort((a, b) => b.bayesian_average - a.bayesian_average);

  if (restaurants.length === 0) return null;

  return {
    info: {
      city: matchedCityHe,
      slug: getCitySlug(matchedCityHe),
      count: restaurants.length,
      region: restaurants[0]?.region || 'center',
      topScore: restaurants[0]?.bayesian_average || 0,
    },
    restaurants,
  };
}
