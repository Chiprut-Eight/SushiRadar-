export type GamePhase = 'intro' | 'playing' | 'results';
export type PlayerGender = 'male' | 'female';
export type PieceGrade = 'bullseye' | 'great' | 'close' | 'miss';

export interface SlicePieceResult {
  index: number;
  startNorm: number;
  endNorm: number;
  widthRatio: number;
  widthMm: number;
  diffMm: number;
  absDiffMm: number;
  accuracy: number;
  grade: PieceGrade;
}

export interface VictoryRank {
  tier: 'legend' | 'master' | 'pro' | 'apprentice' | 'rookie';
  titleHe: string;
  titleEn: string;
  subtitleHe: string;
  subtitleEn: string;
  badgeColor: string;
}

export interface RollEvaluation {
  pieces: SlicePieceResult[];
  cutsMade: number;
  completedAllCuts: boolean;
  overallAccuracy: number;
  avgDeviationMm: number;
  spreadMm: number;
  bullseyeCount: number;
  rank: VictoryRank;
}

export const TARGET_PIECES = 8;
export const REQUIRED_CUTS = 7;
export const ROLL_LENGTH_MM = 200;
export const IDEAL_PIECE_MM = 25;
export const ROUND_DURATION_SEC = 25;
export const MIN_CUT_SPACING = 0.03;
export const BULLSEYE_TOLERANCE_MM = 1.8;

const PLAYER_NAME_KEY = 'su_sushi_game_name_v1';
const PLAYER_GENDER_KEY = 'su_sushi_game_gender_v1';
const PERSONAL_BEST_KEY = 'su_sushi_game_best_v1';

export function getSavedPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(PLAYER_NAME_KEY, name.trim());
  } catch {
    // ignore storage errors
  }
}

export function getSavedPlayerGender(): PlayerGender | null {
  try {
    const val = localStorage.getItem(PLAYER_GENDER_KEY);
    return val === 'male' || val === 'female' ? val : null;
  } catch {
    return null;
  }
}

export function savePlayerGender(gender: PlayerGender): void {
  try {
    localStorage.setItem(PLAYER_GENDER_KEY, gender);
  } catch {
    // ignore storage errors
  }
}

export function getPersonalBest(): number | null {
  try {
    const raw = localStorage.getItem(PERSONAL_BEST_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(100, Math.round(parsed)) : null;
  } catch {
    return null;
  }
}

export function savePersonalBestIfHigher(score: number): boolean {
  const clean = Math.max(0, Math.min(100, Math.round(score)));
  const current = getPersonalBest();
  if (current === null || clean > current) {
    try {
      localStorage.setItem(PERSONAL_BEST_KEY, String(clean));
    } catch {
      // ignore storage errors
    }
    return true;
  }
  return false;
}

export function getRoleLabelHe(gender: PlayerGender): string {
  return gender === 'female' ? 'סושי מאסטרית' : 'סושי מאסטר';
}

export function getVictoryRank(accuracy: number, gender: PlayerGender): VictoryRank {
  const isFemale = gender === 'female';

  if (accuracy >= 94) {
    return {
      tier: 'legend',
      titleHe: isFemale
        ? 'סושי מאסטרית על בלתי מעורערת! 🍣'
        : 'סושי מאסטר על בלתי מעורער! 🍣',
      titleEn: 'Undisputed Grand Sushi Master! 🍣',
      subtitleHe: isFemale
        ? 'חיתוך כירורגי עם יאנגיבה! כל 8 החתיכות בפוטומאקי שוות כמו בסרגל יפני.'
        : 'חיתוך כירורגי עם יאנגיבה! כל 8 החתיכות בפוטומאקי שוות כמו בסרגל יפני.',
      subtitleEn: 'Surgical Yanagiba precision! All 8 Futomaki slices balanced like a ruler.',
      badgeColor: '#4ade80',
    };
  }

  if (accuracy >= 84) {
    return {
      tier: 'master',
      titleHe: isFemale ? 'סושי מאסטרית אמיתית! 🔥' : 'סושי מאסטר אמיתי! 🔥',
      titleEn: 'True Sushi Master! 🔥',
      subtitleHe: isFemale
        ? 'עין חדה ויד יציבה על לוח ההינוקי — כמעט אפס סטייה בין החתיכות.'
        : 'עין חדה ויד יציבה על לוח ההינוקי — כמעט אפס סטייה בין החתיכות.',
      subtitleEn: 'Sharp eye and steady blade on the Hinoki board — minimal piece variance.',
      badgeColor: '#fb7185',
    };
  }

  if (accuracy >= 72) {
    return {
      tier: 'pro',
      titleHe: isFemale ? 'שפית סושי עם יד מדויקת! 🔪' : 'שף סושי עם יד מדויקת! 🔪',
      titleEn: 'Precision Sushi Chef! 🔪',
      subtitleHe: 'סימטריה מרשימה על הרול — עוד נגיעת ריכוז והגעת לפסגת האומאקאסה.',
      subtitleEn: 'Impressive roll symmetry — one touch finer for top omakase perfection.',
      badgeColor: '#facc15',
    };
  }

  if (accuracy >= 55) {
    return {
      tier: 'apprentice',
      titleHe: isFemale ? 'סושי מאסטרית בהתהוות 🥢' : 'סושי מאסטר בהתהוות 🥢',
      titleEn: 'Sushi Master in Training 🥢',
      subtitleHe: 'יש פוטנציאל מאחורי הסכין, אבל חלק מהחתיכות יצאו גדולות או דקות מדי.',
      subtitleEn: 'Solid promise with the blade, though a few slices ran noticeably wide or thin.',
      badgeColor: '#38bdf8',
    };
  }

  return {
    tier: 'rookie',
    titleHe: isFemale ? 'הסכין קצת החליקה... נסי שוב! 😅' : 'הסכין קצת החליקה... נסה שוב! 😅',
    titleEn: 'The blade slipped a bit... try again! 😅',
    subtitleHe: isFemale
      ? 'נשמי עמוק, חצי את הרול בעין לחצי, ואז לרבעים ולשמיניות — נסי סיבוב נוסף!'
      : 'נשום עמוק, חלק את הרול בעין לחצי, ואז לרבעים ולשמיניות — נסה סיבוב נוסף!',
    subtitleEn: 'Split by eye into halves, quarters, then eighths — go for another round!',
    badgeColor: '#f87171',
  };
}

export function evaluateRollCuts(
  cutPositionsNormalized: number[],
  gender: PlayerGender = 'male'
): RollEvaluation {
  const sortedCuts = cutPositionsNormalized
    .filter((pos) => Number.isFinite(pos) && pos > 0.01 && pos < 0.99)
    .slice(0, REQUIRED_CUTS)
    .sort((a, b) => a - b);

  const boundaries = [0, ...sortedCuts, 1];
  const pieces: SlicePieceResult[] = [];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const startNorm = boundaries[i];
    const endNorm = boundaries[i + 1];
    const widthRatio = Math.max(0, endNorm - startNorm);
    const widthMm = Math.round(widthRatio * ROLL_LENGTH_MM * 10) / 10;
    const diffMm = Math.round((widthMm - IDEAL_PIECE_MM) * 10) / 10;
    const absDiffMm = Math.round(Math.abs(diffMm) * 10) / 10;

    const accuracy =
      absDiffMm <= 0.4
        ? 100
        : Math.max(0, Math.min(100, Math.round(100 - (absDiffMm / IDEAL_PIECE_MM) * 145)));

    const grade: PieceGrade =
      absDiffMm <= BULLSEYE_TOLERANCE_MM
        ? 'bullseye'
        : accuracy >= 80
        ? 'great'
        : accuracy >= 62
        ? 'close'
        : 'miss';

    pieces.push({
      index: i + 1,
      startNorm,
      endNorm,
      widthRatio,
      widthMm,
      diffMm,
      absDiffMm,
      accuracy,
      grade,
    });
  }

  const cutsMade = sortedCuts.length;
  const completedAllCuts = cutsMade >= REQUIRED_CUTS && pieces.length === TARGET_PIECES;

  const overallAccuracy =
    cutsMade === 0 || pieces.length === 0
      ? 0
      : Math.round(pieces.reduce((sum, p) => sum + p.accuracy, 0) / TARGET_PIECES);

  const avgDeviationMm =
    pieces.length > 0
      ? Math.round((pieces.reduce((sum, p) => sum + p.absDiffMm, 0) / pieces.length) * 10) / 10
      : IDEAL_PIECE_MM;

  const widths = pieces.map((p) => p.widthMm);
  const spreadMm =
    widths.length > 1
      ? Math.round((Math.max(...widths) - Math.min(...widths)) * 10) / 10
      : ROLL_LENGTH_MM;

  const bullseyeCount = pieces.filter((p) => p.grade === 'bullseye').length;

  return {
    pieces,
    cutsMade,
    completedAllCuts,
    overallAccuracy,
    avgDeviationMm,
    spreadMm,
    bullseyeCount,
    rank: getVictoryRank(overallAccuracy, gender),
  };
}
