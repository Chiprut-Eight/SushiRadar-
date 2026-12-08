import type { OpeningHoursData, OpeningHoursPoint } from '../services/firebase';

export type LiveOpeningState = 'open' | 'closing_soon' | 'closed';

export interface LiveOpeningStatus {
  state: LiveOpeningState;
  label: string;
  shortLabel: string;
}

const WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const HEBREW_DAY_SHORT = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
const HEBREW_DAY_PREFIX = [
  'יום ראשון',
  'יום שני',
  'יום שלישי',
  'יום רביעי',
  'יום חמישי',
  'יום שישי',
  'יום שבת',
];
const ENGLISH_DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SCHEMA_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatHm(hour: number, minute: number): string {
  return `${pad2(hour % 24)}:${pad2(minute)}`;
}

function pointToWeekMinute(pt: OpeningHoursPoint): number {
  return ((pt.day % 7) + 7) % 7 * MINUTES_PER_DAY + pt.hour * 60 + pt.minute;
}

export function getIsraelNow(date: Date = new Date()): {
  day: number;
  hour: number;
  minute: number;
  weekMinute: number;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jerusalem',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const weekdayStr = parts.find((p) => p.type === 'weekday')?.value || 'Sun';
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value || '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || '0');
  const day = WEEKDAY_TO_INDEX[weekdayStr] ?? 0;
  const hour = rawHour === 24 ? 0 : rawHour;
  return {
    day,
    hour,
    minute,
    weekMinute: day * MINUTES_PER_DAY + hour * 60 + minute,
  };
}

export function getTodayHebrewWeekdayPrefix(date: Date = new Date()): string {
  const { day } = getIsraelNow(date);
  return HEBREW_DAY_PREFIX[day] || '';
}

function isAlwaysOpen(hours: OpeningHoursData): boolean {
  const periods = hours.periods || [];
  return (
    periods.length === 1 &&
    periods[0].open.day === 0 &&
    periods[0].open.hour === 0 &&
    periods[0].open.minute === 0 &&
    !periods[0].close
  );
}

interface WeekInterval {
  startMin: number;
  endMin: number;
  openDay: number;
  openHour: number;
  openMinute: number;
  closeHour: number;
  closeMinute: number;
}

function expandIntervals(hours: OpeningHoursData): WeekInterval[] {
  const periods = hours.periods || [];
  const intervals: WeekInterval[] = [];

  for (const p of periods) {
    if (!p.open) continue;
    const startMin = pointToWeekMinute(p.open);
    if (!p.close) {
      intervals.push({
        startMin,
        endMin: startMin + MINUTES_PER_DAY,
        openDay: p.open.day,
        openHour: p.open.hour,
        openMinute: p.open.minute,
        closeHour: 0,
        closeMinute: 0,
      });
      continue;
    }

    let endMin = pointToWeekMinute(p.close);
    if (endMin <= startMin) {
      endMin += MINUTES_PER_WEEK;
    }
    intervals.push({
      startMin,
      endMin,
      openDay: p.open.day,
      openHour: p.open.hour,
      openMinute: p.open.minute,
      closeHour: p.close.hour,
      closeMinute: p.close.minute,
    });
  }

  return intervals;
}

/**
 * Computes real-time Israel open/closed status purely from explicit Google Places periods.
 * Strictly returns `null` when opening hours are missing (Zero Fabrication rule).
 */
export function getLiveOpeningStatus(
  hours: OpeningHoursData | undefined,
  lang: 'he' | 'en',
  nowDate: Date = new Date()
): LiveOpeningStatus | null {
  if (!hours?.periods || hours.periods.length === 0) return null;

  if (isAlwaysOpen(hours)) {
    return lang === 'he'
      ? { state: 'open', label: 'פתוח 24 שעות', shortLabel: 'פתוח 24/7' }
      : { state: 'open', label: 'Open 24 hours', shortLabel: 'Open 24/7' };
  }

  const intervals = expandIntervals(hours);
  if (intervals.length === 0) return null;

  const { day, weekMinute } = getIsraelNow(nowDate);
  const candidateTimes = [weekMinute, weekMinute + MINUTES_PER_WEEK];

  for (const iv of intervals) {
    for (const nowMin of candidateTimes) {
      if (nowMin >= iv.startMin && nowMin < iv.endMin) {
        const minsLeft = iv.endMin - nowMin;
        const closeTimeStr = formatHm(iv.closeHour, iv.closeMinute);
        if (minsLeft <= 45) {
          return lang === 'he'
            ? {
                state: 'closing_soon',
                label: `נסגר בקרוב • עד ${closeTimeStr}`,
                shortLabel: `נסגר ב-${closeTimeStr}`,
              }
            : {
                state: 'closing_soon',
                label: `Closing soon • until ${closeTimeStr}`,
                shortLabel: `Closes ${closeTimeStr}`,
              };
        }
        return lang === 'he'
          ? {
              state: 'open',
              label: `פתוח עכשיו • עד ${closeTimeStr}`,
              shortLabel: `פתוח עד ${closeTimeStr}`,
            }
          : {
              state: 'open',
              label: `Open now • until ${closeTimeStr}`,
              shortLabel: `Open until ${closeTimeStr}`,
            };
      }
    }
  }

  // Currently closed: find the earliest next opening shift
  let bestDelta = Infinity;
  let nextIv: WeekInterval | null = null;
  for (const iv of intervals) {
    let delta = iv.startMin - weekMinute;
    if (delta <= 0) delta += MINUTES_PER_WEEK;
    if (delta < bestDelta) {
      bestDelta = delta;
      nextIv = iv;
    }
  }

  if (!nextIv) return null;
  const openStr = formatHm(nextIv.openHour, nextIv.openMinute);
  const nextDay = nextIv.openDay;

  if (nextDay === day && bestDelta < MINUTES_PER_DAY) {
    return lang === 'he'
      ? {
          state: 'closed',
          label: `סגור עכשיו • נפתח היום ב-${openStr}`,
          shortLabel: `סגור • נפתח ב-${openStr}`,
        }
      : {
          state: 'closed',
          label: `Closed • Opens today at ${openStr}`,
          shortLabel: `Closed • Opens ${openStr}`,
        };
  }

  if (nextDay === (day + 1) % 7 && bestDelta < MINUTES_PER_DAY * 2) {
    return lang === 'he'
      ? {
          state: 'closed',
          label: `סגור עכשיו • נפתח מחר ב-${openStr}`,
          shortLabel: `סגור • נפתח מחר ${openStr}`,
        }
      : {
          state: 'closed',
          label: `Closed • Opens tomorrow at ${openStr}`,
          shortLabel: `Closed • Opens tomorrow`,
        };
  }

  const dayHe = HEBREW_DAY_SHORT[nextDay] || '';
  const dayEn = ENGLISH_DAY_SHORT[nextDay] || '';
  return lang === 'he'
    ? {
        state: 'closed',
        label: `סגור עכשיו • נפתח ב${dayHe} ב-${openStr}`,
        shortLabel: `סגור • ${dayHe} ${openStr}`,
      }
    : {
        state: 'closed',
        label: `Closed • Opens ${dayEn} at ${openStr}`,
        shortLabel: `Closed • ${dayEn} ${openStr}`,
      };
}

/**
 * Strictly checks explicit Google opening hours for Saturday daytime activity (11:00–15:00).
 * Never guesses kosher status or guesses from missing hours.
 */
export function isOpenOnSaturdayDaytime(hours?: OpeningHoursData): boolean {
  if (!hours?.periods || hours.periods.length === 0) return false;
  if (isAlwaysOpen(hours)) return true;

  const satDayStart = 6 * MINUTES_PER_DAY + 11 * 60;
  const satDayEnd = 6 * MINUTES_PER_DAY + 15 * 60;
  const intervals = expandIntervals(hours);
  return intervals.some((iv) => iv.startMin < satDayEnd && iv.endMin > satDayStart);
}

/**
 * Converts Google Places periods into Schema.org OpeningHoursSpecification objects.
 */
export function buildOpeningHoursSchema(hours?: OpeningHoursData) {
  if (!hours?.periods || hours.periods.length === 0) return undefined;
  if (isAlwaysOpen(hours)) {
    return SCHEMA_DAYS.map((dayOfWeek) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek,
      opens: '00:00',
      closes: '23:59',
    }));
  }

  const specs = hours.periods
    .filter((p) => p.open && p.close)
    .map((p) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: SCHEMA_DAYS[p.open.day] || 'Sunday',
      opens: formatHm(p.open.hour, p.open.minute),
      closes: formatHm(p.close!.hour, p.close!.minute),
    }));

  return specs.length > 0 ? specs : undefined;
}
