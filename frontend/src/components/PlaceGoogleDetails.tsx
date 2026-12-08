import React from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Globe, Phone, ChevronDown } from 'lucide-react';
import type { Restaurant } from '../services/firebase';
import {
  getLiveOpeningStatus,
  getTodayHebrewWeekdayPrefix,
  isOpenOnSaturdayDaytime,
} from '../utils/openingHours';
import './PlaceGoogleDetails.css';

interface PlaceGoogleDetailsProps {
  restaurant: Restaurant;
}

const PlaceGoogleDetails: React.FC<PlaceGoogleDetailsProps> = ({ restaurant }) => {
  const { i18n } = useTranslation();
  const isHe = i18n.language === 'he';
  const lang: 'he' | 'en' = isHe ? 'he' : 'en';

  const hours = restaurant.opening_hours;
  const meta = restaurant.google_meta;
  const status = getLiveOpeningStatus(hours, lang);
  const weekdayLines = hours?.weekday_text || [];
  const openSaturday = isOpenOnSaturdayDaytime(hours);
  const todayHePrefix = getTodayHebrewWeekdayPrefix();

  const pills: string[] = [];
  if (meta?.price_level) pills.push(meta.price_level);
  if (openSaturday) pills.push(isHe ? 'פתוח בשבת' : 'Open Saturday');
  if (meta?.dine_in) pills.push(isHe ? '🪑 ישיבה' : '🪑 Dine-in');
  if (meta?.takeout) pills.push(isHe ? '🥡 איסוף' : '🥡 Takeout');
  if (meta?.delivery) pills.push(isHe ? '🛵 משלוח' : '🛵 Delivery');
  if (meta?.outdoor_seating) pills.push(isHe ? '🌿 חוץ' : '🌿 Outdoor');
  if (meta?.wheelchair) pills.push(isHe ? '♿ נגיש' : '♿ Accessible');

  const hasPhone = Boolean(meta?.phone);
  const hasWebsite = Boolean(meta?.website);
  const hasSummary = Boolean(meta?.summary);

  if (!status && weekdayLines.length === 0 && pills.length === 0 && !hasPhone && !hasWebsite && !hasSummary) {
    return null;
  }

  return (
    <div className="place-google-details" dir={isHe ? 'rtl' : 'ltr'}>
      {(status || weekdayLines.length > 0) && (
        <div className="pgd-hours-block">
          {weekdayLines.length > 0 ? (
            <details className="pgd-hours-details">
              <summary className="pgd-hours-summary">
                <span className={`pgd-status-wrap state-${status?.state || 'open'}`}>
                  {status && <span className="hours-dot" />}
                  <Clock size={14} />
                  <span>{status ? status.label : isHe ? 'שעות פעילות מגוגל' : 'Opening hours'}</span>
                </span>
                <ChevronDown size={15} className="pgd-chevron" />
              </summary>
              <ul className="pgd-week-list">
                {weekdayLines.map((line, i) => {
                  const isToday = todayHePrefix && line.startsWith(todayHePrefix);
                  return (
                    <li key={i} className={isToday ? 'pgd-day-today' : undefined}>
                      {line}
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : (
            status && (
              <div className={`pgd-status-static state-${status.state}`}>
                <span className="hours-dot" />
                <Clock size={14} />
                <span>{status.label}</span>
              </div>
            )
          )}
        </div>
      )}

      {hasSummary && <p className="pgd-summary">{meta!.summary}</p>}

      {pills.length > 0 && (
        <div className="pgd-pills">
          {pills.map((label, idx) => (
            <span key={idx} className="pgd-pill">
              {label}
            </span>
          ))}
        </div>
      )}

      {(hasPhone || hasWebsite) && (
        <div className="pgd-actions">
          {hasPhone && (
            <a href={`tel:${meta!.phone!.replace(/\s+/g, '')}`} className="pgd-action-btn">
              <Phone size={13} />
              <span dir="ltr">{meta!.phone}</span>
            </a>
          )}
          {hasWebsite && (
            <a
              href={meta!.website}
              target="_blank"
              rel="noopener noreferrer"
              className="pgd-action-btn"
            >
              <Globe size={13} />
              <span>{isHe ? 'אתר / תפריט' : 'Website'}</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};

export default PlaceGoogleDetails;
