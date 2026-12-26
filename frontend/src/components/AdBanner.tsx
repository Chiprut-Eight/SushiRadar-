import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { trackUserAction } from '../services/analytics';
import './AdBanner.css';

export interface BannerItem {
  /** URL to the banner image */
  imageUrl?: string;
  /** Alt text for the banner image */
  altText: string;
  /** Link URL (e.g. Google Business page) */
  linkUrl: string;
  /** Optional custom CTA caption below image banner (pass '' to hide) */
  ctaText?: string;
}

interface AdBannerProps {
  /** Array of banners to rotate through */
  banners: BannerItem[];
  /** Rotation interval in milliseconds (default: 5000ms) */
  rotationInterval?: number;
  /** Compact vertical spacing for embedding inside tighter views such as the game page */
  compact?: boolean;
}

const AdBanner: React.FC<AdBannerProps> = ({ banners, rotationInterval = 5000, compact = false }) => {
  const { t, i18n } = useTranslation();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    if (banners.length <= 1) return;

    const interval = setInterval(() => {
      setIsTransitioning(true);
      setTimeout(() => {
        setCurrentIndex((prev) => (prev + 1) % banners.length);
        setIsTransitioning(false);
      }, 400);
    }, rotationInterval);

    return () => clearInterval(interval);
  }, [banners.length, rotationInterval]);

  if (banners.length === 0) return null;

  const safeIndex = currentIndex % banners.length;
  const currentBanner = banners[safeIndex];
  const resolvedCta =
    currentBanner.ctaText !== undefined ? currentBanner.ctaText : t('banner_cta');

  const handleSelectDot = (idx: number) => {
    if (idx === safeIndex) return;
    setIsTransitioning(true);
    setTimeout(() => {
      setCurrentIndex(idx);
      setIsTransitioning(false);
    }, 180);
  };

  return (
    <div
      className={`ad-banner-wrapper ${compact ? 'ad-banner-compact' : ''}`}
      dir={i18n.language === 'he' ? 'rtl' : 'ltr'}
    >
      <a
        href={currentBanner.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`ad-banner-link ${isTransitioning ? 'fade-out' : 'fade-in'}`}
        aria-label={currentBanner.altText}
        onClick={() => {
          if (currentBanner.imageUrl) {
            void trackUserAction('banner_click', currentBanner.altText);
          }
        }}
      >
        {currentBanner.imageUrl ? (
          <img
            src={currentBanner.imageUrl}
            alt={currentBanner.altText}
            className="ad-banner-image"
          />
        ) : (
          <div className="ad-banner-placeholder">
            <span className="ad-banner-placeholder-text">
              {currentBanner.altText}
            </span>
          </div>
        )}
      </a>
      {currentBanner.imageUrl && resolvedCta && <p className="ad-banner-cta">{resolvedCta}</p>}
      {banners.length > 1 && (
        <div className="ad-banner-dots" role="tablist" aria-label="Banners">
          {banners.map((b, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === safeIndex}
              aria-label={b.altText}
              className={`ad-banner-dot ${idx === safeIndex ? 'active' : ''}`}
              onClick={() => handleSelectDot(idx)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default AdBanner;
