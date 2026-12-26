import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, ExternalLink, MapPin, Star, X } from 'lucide-react';
import type { Restaurant } from '../services/firebase';
import { trackUserAction } from '../services/analytics';
import { useModalBackButton } from '../hooks/useModalBackButton';
import './RateBusinessButton.css';

interface RateBusinessProps {
  restaurant: Restaurant;
}

const RatePlatformOptions: React.FC<RateBusinessProps> = ({ restaurant }) => {
  const { t, i18n } = useTranslation();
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
    <div className="rate-biz-options">
      <a
        href={googleUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="rate-biz-option rate-opt-google"
        onClick={(e) => {
          e.stopPropagation();
          void trackUserAction('rate_google', restaurant.name);
        }}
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
          onClick={(e) => {
            e.stopPropagation();
            void trackUserAction('rate_wolt', restaurant.name);
          }}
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
          onClick={(e) => {
            e.stopPropagation();
            void trackUserAction('rate_10bis', restaurant.name);
          }}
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
  );
};

const RateBusinessButton: React.FC<RateBusinessProps> = ({ restaurant }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    setIsOpen(false);
  }, [restaurant.id]);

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
          <RatePlatformOptions restaurant={restaurant} />
        </div>
      )}
    </div>
  );
};

export const RateRowChip: React.FC<{ restaurant: Restaurant; variant?: 'row' | 'radar' }> = ({
  restaurant,
  variant = 'row',
}) => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const lang: 'he' | 'en' = i18n.language === 'he' ? 'he' : 'en';

  const handleRequestClose = useModalBackButton(isOpen, () => setIsOpen(false), 'rate-modal');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleRequestClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleRequestClose]);

  const locationText =
    restaurant.address && restaurant.address !== restaurant.city
      ? `${restaurant.address}, ${restaurant.city}`
      : restaurant.city;

  return (
    <>
      <button
        type="button"
        className={variant === 'radar' ? 'rate-chip rate-chip-radar' : 'rate-chip'}
        aria-label={`${t('rate_us_btn')} - ${restaurant.name}`}
        title={t('rate_us_btn')}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
      >
        <Star size={12} className="rate-chip-star" fill="currentColor" />
        <span>{t('rate_us_btn')}</span>
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="rate-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={`${t('rate_us_btn')} - ${restaurant.name}`}
            dir={lang === 'he' ? 'rtl' : 'ltr'}
            onClick={(e) => {
              e.stopPropagation();
              handleRequestClose();
            }}
          >
            <div className="rate-modal-card" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="rate-modal-close"
                aria-label={t('btn_close')}
                onClick={(e) => {
                  e.stopPropagation();
                  handleRequestClose();
                }}
              >
                <X size={18} />
              </button>

              <div className="rate-modal-header">
                <span className="rate-modal-kicker">
                  <Star size={13} className="rate-chip-star" fill="currentColor" />
                  <span>{t('rate_us_btn')}</span>
                </span>
                <h3 className="rate-modal-title">{restaurant.name}</h3>
                {locationText && (
                  <p className="rate-modal-sub">
                    <MapPin size={14} />
                    <span>{locationText}</span>
                  </p>
                )}
              </div>

              <p className="rate-biz-prompt">{t('rate_choose_platform')}</p>
              <RatePlatformOptions restaurant={restaurant} />
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default RateBusinessButton;
