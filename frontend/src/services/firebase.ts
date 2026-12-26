import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import localRestaurants from '../data/restaurants_data.json';

// Firebase project configuration for SushiRadar
const firebaseConfig = {
  apiKey: "AIzaSyD0KdCsggAyxQnO5OqVMxrttkwxQM6lCTc",
  authDomain: "sushiradar-app.firebaseapp.com",
  projectId: "sushiradar-app",
  storageBucket: "sushiradar-app.firebasestorage.app",
  messagingSenderId: "952527113380",
  appId: "1:952527113380:web:4d5649d00574050ba86a31",
  measurementId: "G-85E0L8ZFKC",
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);

export interface OpeningHoursPoint {
  day: number;
  hour: number;
  minute: number;
}

export interface OpeningHoursPeriod {
  open: OpeningHoursPoint;
  close?: OpeningHoursPoint;
}

export interface OpeningHoursData {
  periods?: OpeningHoursPeriod[];
  weekday_text?: string[];
}

export interface GoogleMetaData {
  phone?: string;
  website?: string;
  price_level?: string;
  dine_in?: boolean;
  takeout?: boolean;
  delivery?: boolean;
  outdoor_seating?: boolean;
  wheelchair?: boolean;
  summary?: string;
}

export interface Restaurant {
  id: number | string;
  name: string;
  city: string;
  region: string;
  bayesian_average: number;
  last_score: number;
  total_reviews: number;
  address?: string;
  lat?: number;
  lng?: number;
  national_rank?: number;
  distance_km?: number;
  google_rating?: number;
  google_ratings_total?: number;
  wolt_rating?: number | null;
  wolt_slug?: string | null;
  tenbis_rating?: number | null;
  tenbis_id?: number | null;
  google_place_id?: string | null;
  is_vegan_only?: boolean;
  opening_hours?: OpeningHoursData;
  google_meta?: GoogleMetaData;
}

export type DietaryFilter = 'all' | 'classic' | 'vegan';

export const ISRAEL_CITY_COORDINATES: Record<string, [number, number]> = {
  "תל אביב": [32.0853, 34.7818],
  "חיפה": [32.7940, 34.9896],
  "נשר": [32.7700, 35.0394],
  "טירת כרמל": [32.7606, 34.9719],
  "עתלית": [32.6872, 34.9422],
  "קרית אתא": [32.8064, 35.1053],
  "קרית מוצקין": [32.8372, 35.0778],
  "קרית ביאליק": [32.8364, 35.0869],
  "קרית ים": [32.8492, 35.0697],
  "קרית טבעון": [32.7208, 35.1275],
  "רמת ישי": [32.7056, 35.1706],
  "יקנעם": [32.6594, 35.1100],
  "ירושלים": [31.7683, 35.2137],
  "מבשרת ציון": [31.8022, 35.1506],
  "אבו גוש": [31.8058, 35.1094],
  "בית שמש": [31.7470, 34.9881],
  "ראשון לציון": [31.9730, 34.7925],
  "פתח תקווה": [32.0840, 34.8878],
  "באר שבע": [31.2529, 34.7915],
  "עומר": [31.2667, 34.8478],
  "נתניה": [32.3215, 34.8532],
  "אשדוד": [31.8044, 34.6553],
  "חולון": [32.0158, 34.7874],
  "בת ים": [32.0197, 34.7500],
  "רמת גן": [32.0684, 34.8248],
  "גבעתיים": [32.0722, 34.8089],
  "בני ברק": [32.0841, 34.8354],
  "גבעת שמואל": [32.0772, 34.8481],
  "גני תקווה": [32.0597, 34.8711],
  "סביון": [32.0497, 34.8764],
  "שוהם": [31.9986, 34.9456],
  "אור יהודה": [32.0294, 34.8572],
  "אזור": [32.0242, 34.8053],
  "אשקלון": [31.6688, 34.5743],
  "הרצליה": [32.1663, 34.8432],
  "רעננה": [32.1848, 34.8713],
  "כפר סבא": [32.1782, 34.9076],
  "הוד השרון": [32.1558, 34.8911],
  "רמת השרון": [32.1469, 34.8394],
  "כפר שמריהו": [32.1869, 34.8211],
  "קדימה צורן": [32.2764, 34.9125],
  "תל מונד": [32.2500, 34.9183],
  "חדרה": [32.4340, 34.9197],
  "אור עקיבא": [32.5072, 34.9200],
  "קיסריה": [32.5008, 34.9044],
  "זכרון יעקב": [32.5700, 34.9519],
  "בנימינה": [32.5214, 34.9456],
  "חריש": [32.4589, 35.0489],
  "פרדס חנה-כרכור": [32.4719, 34.9708],
  "כפר יונה": [32.3167, 34.9358],
  "אבן יהודה": [32.2697, 34.8875],
  "בני דרור": [32.2603, 34.8942],
  "משמר השרון": [32.3611, 34.9044],
  "קרית אונו": [32.0628, 34.8569],
  "יהוד-מונוסון": [32.0331, 34.8894],
  "ראש העין": [32.0956, 34.9567],
  "רחובות": [31.8928, 34.8113],
  "נס ציונה": [31.9314, 34.7981],
  "יבנה": [31.8763, 34.7397],
  "באר יעקב": [31.9369, 34.8322],
  "גדרה": [31.8142, 34.7794],
  "מזכרת בתיה": [31.8539, 34.8467],
  "קרית עקרון": [31.8617, 34.8233],
  "דאלית אל-כרמל": [32.6917, 35.0528],
  "לוד": [31.9514, 34.8881],
  "רמלה": [31.9275, 34.8625],
  "מודיעין": [31.8903, 35.0104],
  "נצרת": [32.6996, 35.3035],
  "נוף הגליל": [32.7050, 35.3333],
  "מגדל העמק": [32.6758, 35.2406],
  "עכו": [32.9278, 35.0818],
  "נהריה": [33.0059, 35.0941],
  "מעלות תרשיחא": [33.0167, 35.2708],
  "כרמיאל": [32.9199, 35.2901],
  "עפולה": [32.6074, 35.2891],
  "טבריה": [32.7959, 35.5312],
  "צפת": [32.9646, 35.4960],
  "ראש פינה": [32.9689, 35.5425],
  "קצרין": [32.9906, 35.6914],
  "קרית שמונה": [33.2073, 35.5701],
  "בית שאן": [32.4972, 35.4975],
  "קרית גת": [31.6100, 34.7642],
  "קרית מלאכי": [31.7294, 34.7469],
  "גן יבנה": [31.7903, 34.7047],
  "שדרות": [31.5244, 34.5961],
  "נתיבות": [31.4194, 34.5886],
  "דימונה": [31.0694, 35.0333],
  "ערד": [31.2589, 35.2128],
  "אופקים": [31.3141, 34.6203],
  "אילת": [29.5577, 34.9519],
};

export function getAvailableCities(): { city: string; count: number }[] {
  const counts: Record<string, number> = {};
  for (const r of localRestaurants as Restaurant[]) {
    if (r.city) {
      counts[r.city] = (counts[r.city] || 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => a.city.localeCompare(b.city, 'he'));
}

export function getAllRankedRestaurants(): Restaurant[] {
  return getRankedLocalRestaurants();
}

function getRankedLocalRestaurants(): Restaurant[] {
  const sorted = [...(localRestaurants as Restaurant[])].sort((a, b) => b.bayesian_average - a.bayesian_average);
  return sorted.map((r, idx) => ({
    ...r,
    national_rank: r.national_rank || idx + 1,
  }));
}

export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function matchesDietaryFilter(r: Restaurant, filter: DietaryFilter = 'all'): boolean {
  if (filter === 'vegan') return Boolean(r.is_vegan_only);
  if (filter === 'classic') return !r.is_vegan_only;
  return true;
}

export function getBundledNationalRankings(
  dietaryFilter: DietaryFilter = 'all'
): { king: Restaurant | null; runnersUp: Restaurant[] } {
  const ranked = getRankedLocalRestaurants().filter((r) => matchesDietaryFilter(r, dietaryFilter));
  return {
    king: ranked[0] || null,
    runnersUp: ranked.slice(1, 10),
  };
}

export function getBundledRegionalRankings(
  regionId: string,
  dietaryFilter: DietaryFilter = 'all'
): Restaurant[] {
  const ranked = getRankedLocalRestaurants().filter(
    (r) => r.region === regionId && matchesDietaryFilter(r, dietaryFilter)
  );
  return ranked.slice(0, 10);
}

export function getNearMeRankings(
  userLat: number,
  userLng: number,
  sortBy: 'distance' | 'national_rank' = 'national_rank',
  filterCity: string = '',
  dietaryFilter: DietaryFilter = 'all'
): { results: Restaurant[] } {
  const ranked = getRankedLocalRestaurants().filter((r) => matchesDietaryFilter(r, dietaryFilter));
  const withDist = ranked.map((r) => {
    const fallbackCoords = ISRAEL_CITY_COORDINATES[r.city] || [32.0853, 34.7818];
    const rLat = r.lat ?? fallbackCoords[0];
    const rLng = r.lng ?? fallbackCoords[1];
    const dist = calculateDistanceKm(userLat, userLng, rLat, rLng);
    return {
      ...r,
      lat: rLat,
      lng: rLng,
      distance_km: dist,
    };
  });

  let candidatePool: Restaurant[];
  if (filterCity) {
    candidatePool = withDist.filter((r) => r.city === filterCity);
  } else {
    candidatePool = [...withDist]
      .sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999))
      .slice(0, 10);
  }

  if (sortBy === 'distance') {
    const sortedByDist = [...candidatePool]
      .sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999))
      .slice(0, 10);
    return { results: sortedByDist };
  }

  const sortedByNationalRank = [...candidatePool]
    .sort((a, b) => {
      const rankA = a.national_rank ?? 9999;
      const rankB = b.national_rank ?? 9999;
      if (rankA !== rankB) return rankA - rankB;
      return (a.distance_km ?? 999) - (b.distance_km ?? 999);
    })
    .slice(0, 10);

  return { results: sortedByNationalRank };
}

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms)),
  ]);
};

export async function getNationalRankings(): Promise<{ king: Restaurant | null; runnersUp: Restaurant[] }> {
  try {
    const q = query(
      collection(db, 'restaurants'),
      orderBy('bayesian_average', 'desc'),
      limit(10)
    );
    const snap = await withTimeout(getDocs(q), 1500);
    if (!snap.empty) {
      const items: Restaurant[] = snap.docs.map(
        (d, i) => ({ id: d.id, national_rank: i + 1, ...d.data() } as Restaurant)
      );
      return { king: items[0], runnersUp: items.slice(1) };
    }
  } catch {
    // Graceful fallback to bundled static rankings
  }

  return getBundledNationalRankings();
}

export async function getRegionalRankings(regionId: string): Promise<Restaurant[]> {
  try {
    const q = query(
      collection(db, 'restaurants'),
      where('region', '==', regionId),
      orderBy('bayesian_average', 'desc'),
      limit(10)
    );
    const snap = await withTimeout(getDocs(q), 1500);
    if (!snap.empty) {
      return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Restaurant));
    }
  } catch {
    // Graceful fallback to bundled static rankings
  }

  return getBundledRegionalRankings(regionId);
}

function normalizeHebrewSearch(str: string): string {
  return str
    .toLowerCase()
    .replace(/[׳'״"\-–()]/g, ' ')
    .replace(/סושייה|סושיה/g, 'סושי')
    .replace(/ג'פניקה|גפניקה/g, 'גפניקה')
    .replace(/קריית/g, 'קרית')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchRestaurantLocal(queryStr: string): { exists: boolean; name?: string; matches: Restaurant[] } {
  if (!queryStr || queryStr.trim().length < 2) return { exists: false, matches: [] };
  const clean = normalizeHebrewSearch(queryStr);
  const tokens = clean.split(' ').filter((t) => t.length >= 2);
  const ranked = getRankedLocalRestaurants();

  const matches = ranked
    .filter((r) => {
      const normName = normalizeHebrewSearch(r.name);
      const normCity = normalizeHebrewSearch(r.city);
      const normAddr = normalizeHebrewSearch(r.address || '');
      const fullText = `${normName} ${normCity} ${normAddr}`;

      if (normName.includes(clean) || clean.includes(normName) || normCity.includes(clean) || normAddr.includes(clean)) {
        return true;
      }
      if (tokens.length > 0 && tokens.every((tok) => fullText.includes(tok))) {
        return true;
      }
      return false;
    })
    .slice(0, 8);

  if (matches.length > 0) {
    return { exists: true, name: matches[0].name, matches };
  }
  return { exists: false, matches: [] };
}
