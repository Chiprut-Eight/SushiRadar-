import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, ExternalLink, Star } from 'lucide-react';
import type { Restaurant } from '../services/firebase';
import { trackUserAction } from '../services/analytics';
import './RateBusinessButton.css';

interface RateBusinessButtonProps {
  restaurant: Restaurant;
}

const RateBusinessButton: React.FC<RateBusinessButtonProps> = ({ restaurant }) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    setIsOpen(false);
  }, [restaurant.id]);

  const lang: 'he' | 'en' = i18n.language === 'he' ? 'he' : 'en';

  const googleUrl = restaurant.google_place_id
    ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(restaurant.google_place_id)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${restaurant.name} ${restaurant.city}`.trim()
      )}`;

  const woltSlug = typeof restaurant.wolt_slug === 'string' ? restaurant.wolt_slug.trim() : '';
  const woltUrl = woltSlug
    ? `https://wolt.com/${lang}/isr/tel-aviv/restaurant/${encodeURIComponent(woltSlug)}`
    : null;

  const tenbisId =
    typeof restaurant.tenbis_id === 'number' && restaurant.tenbis_id > 0
      ? restaurant.tenbis_id
      : null;
  const tenbisUrl = tenbisId
    ? `https://www.10bis.co.il/next/restaurants/menu/delivery/${tenbisId}`
    : null;

  return (
    <div className="rate-biz-wrap">
      <button
        type="button"
        className={`rate-biz-toggle ${isOpen ? 'open' : ''}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <Star size={16} className="rate-biz-star" fill="currentColor" />
        <span>{t('rate_us_btn')}</span>
        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {isOpen && (
        <div className="rate-biz-panel" role="region" aria-label={t('rate_choose_platform')}>
          <p className="rate-biz-prompt">{t('rate_choose_platform')}</p>

          <div className="rate-biz-options">
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rate-biz-option rate-opt-google"
              onClick={() => void trackUserAction('rate_google', restaurant.name)}
            >
              <span className="rate-opt-badge" aria-hidden="true">
                G
              </span>
              <span className="rate-opt-info">
                <strong>{t('rate_google_title')}</strong>
                <small>{t('rate_google_sub')}</small>
              </span>
              <ExternalLink size={15} className="rate-opt-arrow" />
            </a>

            {woltUrl && (
              <a
                href={woltUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rate-biz-option rate-opt-wolt"
                onClick={() => void trackUserAction('rate_wolt', restaurant.name)}
              >
                <span className="rate-opt-badge" aria-hidden="true">
                  W
                </span>
                <span className="rate-opt-info">
                  <strong>{t('rate_wolt_title')}</strong>
                  <small>{t('rate_wolt_sub')}</small>
                </span>
                <ExternalLink size={15} className="rate-opt-arrow" />
              </a>
            )}

            {tenbisUrl && (
              <a
                href={tenbisUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rate-biz-option rate-opt-tenbis"
                onClick={() => void trackUserAction('rate_10bis', restaurant.name)}
              >
                <span className="rate-opt-badge" aria-hidden="true">
                  10
                </span>
                <span className="rate-opt-info">
                  <strong>{t('rate_tenbis_title')}</strong>
                  <small>{t('rate_tenbis_sub')}</small>
                </span>
                <ExternalLink size={15} className="rate-opt-arrow" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default RateBusinessButton;
