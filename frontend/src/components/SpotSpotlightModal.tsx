import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Link2,
  MapPin,
  Share2,
  Ticket,
  Trophy,
  Utensils,
} from 'lucide-react';
import type { Restaurant } from '../services/firebase';
import { trackUserAction } from '../services/analytics';
import { copySpotLink, getRestaurantStanding, getSpotShareUrl } from '../utils/spotSharing';
import {
  generateSpotShareCard,
  shareOrDownloadSpotCard,
  type GeneratedSpotCard,
} from '../utils/spotShareCardGenerator';
import { getActiveNavigationCoupon } from './NavigationModal';
import PlaceGoogleDetails from './PlaceGoogleDetails';
import RateBusinessButton from './RateBusinessButton';
import { useModalBackButton } from '../hooks/useModalBackButton';
import './SpotSpotlightModal.css';

interface SpotSpotlightModalProps {
  restaurant: Restaurant;
  allRanked: Restaurant[];
  onCloseToRadar: () => void;
  onGoToGame: () => void;
}

const SpotSpotlightModal: React.FC<SpotSpotlightModalProps> = ({
  restaurant,
  allRanked,
  onCloseToRadar,
  onGoToGame,
}) => {
  const { t, i18n } = useTranslation();
  const lang: 'he' | 'en' = i18n.language === 'he' ? 'he' : 'en';
  const standing = getRestaurantStanding(restaurant, allRanked, lang);
  const matchedCoupon = getActiveNavigationCoupon(restaurant.name);
  const spotUrl = getSpotShareUrl(restaurant);

  const [copiedLink, setCopiedLink] = useState(false);
  const [showStoryPreview, setShowStoryPreview] = useState(false);
  const [storyCard, setStoryCard] = useState<GeneratedSpotCard | null>(null);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [isSharingStory, setIsSharingStory] = useState(false);

  const handleCloseStoryPreview = useModalBackButton(
    showStoryPreview,
    () => setShowStoryPreview(false),
    'spot-story'
  );

  useEffect(() => {
    setCopiedLink(false);
    setShowStoryPreview(false);
    setStoryCard(null);
    setIsGeneratingStory(false);
  }, [restaurant.id]);

  const fullLocationText =
    restaurant.address && restaurant.address !== restaurant.city
      ? `${restaurant.address}, ${restaurant.city}`
      : restaurant.city;

  const searchAddressQuery = `${restaurant.name} ${restaurant.address || ''} ${restaurant.city}`.trim();
  const wazeAddressQuery =
    restaurant.address && restaurant.address !== restaurant.city
      ? `${restaurant.address}, ${restaurant.city}`
      : `${restaurant.name}, ${restaurant.city}`;

  const wazeUrl = `https://waze.com/ul?q=${encodeURIComponent(wazeAddressQuery)}&navigate=yes`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchAddressQuery)}`;

  const handleOpenStoryCard = async () => {
    setShowStoryPreview(true);
    if (storyCard) return;
    setIsGeneratingStory(true);
    try {
      const host =
        typeof window !== 'undefined' && window.location?.host
          ? window.location.host
          : 'sushiradar-app.web.app';
      const generated = await generateSpotShareCard({
        restaurant,
        standing,
        lang,
        siteHost: host,
      });
      setStoryCard(generated);
    } catch (err) {
      console.error('Failed to generate spot Story card:', err);
    } finally {
      setIsGeneratingStory(false);
    }
  };

  const handleShareStory = async () => {
    if (!storyCard) return;
    setIsSharingStory(true);
    try {
      await shareOrDownloadSpotCard(storyCard.blob, restaurant, spotUrl, lang);
    } finally {
      setIsSharingStory(false);
    }
  };

  const handleDownloadStory = () => {
    if (!storyCard) return;
    const objectUrl = URL.createObjectURL(storyCard.blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `sushiradar-${restaurant.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const handleCopyLink = async () => {
    const ok = await copySpotLink(spotUrl);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  return (
    <div className="spot-spotlight-overlay" dir={lang === 'he' ? 'rtl' : 'ltr'}>
      <div className="spot-spotlight-card">
        <div className="spot-brand-row" dir="ltr">
          <img src="/logo-icon.png" alt="" className="spot-brand-icon" />
          <span className="spot-brand-name">SushiRadar</span>
        </div>

        {showStoryPreview ? (
          <div className="spot-story-pane">
            <h2 className="spot-title">{restaurant.name}</h2>

            <div className="spot-story-preview-box">
              {isGeneratingStory ? (
                <div className="spot-story-loading">{t('spot_story_generating')}</div>
              ) : storyCard ? (
                <img
                  src={storyCard.dataUrl}
                  alt={restaurant.name}
                  className="spot-story-preview-img"
                />
              ) : (
                <div className="spot-story-loading">{t('spot_story_generating')}</div>
              )}
            </div>

            <div className="spot-story-actions">
              <button
                type="button"
                className="spot-story-primary-btn"
                disabled={!storyCard || isSharingStory}
                onClick={() => void handleShareStory()}
              >
                <Share2 size={17} />
                <span>{t('spot_story_share_btn')}</span>
              </button>

              <div className="spot-story-secondary-row">
                <button
                  type="button"
                  className="spot-share-btn"
                  disabled={!storyCard}
                  onClick={handleDownloadStory}
                >
                  <Download size={16} />
                  <span>{t('spot_story_download_btn')}</span>
                </button>
                <button
                  type="button"
                  className="spot-share-btn"
                  onClick={handleCloseStoryPreview}
                >
                  <span>{t('spot_story_back_btn')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="spot-badges-row">
              <span className={`spot-standing-pill tier-${standing.tier}`}>
                <Trophy size={15} />
                <span>{standing.primaryBadge}</span>
              </span>
              {standing.secondaryBadge && (
                <span className="spot-secondary-pill">{standing.secondaryBadge}</span>
              )}
            </div>

            <div className="spot-score-showcase">
              <span className="spot-score-value">{restaurant.bayesian_average.toFixed(1)}%</span>
              <span className="spot-score-label">{t('spot_radar_score_label')}</span>
            </div>

            <h1 className="spot-title">{restaurant.name}</h1>
            <p className="spot-address">
              <MapPin size={16} />
              <span>{fullLocationText}</span>
            </p>

            <PlaceGoogleDetails restaurant={restaurant} />

            {matchedCoupon && (
              <div className="spot-coupon-box">
                <div className="spot-coupon-head">
                  <Ticket size={15} />
                  <span>{t('nav_coupon_badge')}</span>
                </div>
                <p className="spot-coupon-body">
                  {lang === 'he' ? matchedCoupon.couponTextHe : matchedCoupon.couponTextEn}
                </p>
              </div>
            )}

            <div className="spot-nav-actions">
              <a
                href={wazeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="spot-nav-btn spot-waze-btn"
                onClick={() => void trackUserAction('nav_waze')}
              >
                <span className="spot-nav-emoji">🚗</span>
                <div className="spot-nav-text">
                  <strong>Waze</strong>
                  <span>{t('nav_waze_sub')}</span>
                </div>
                <ExternalLink size={17} className="spot-nav-arrow" />
              </a>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="spot-nav-btn spot-gmaps-btn"
                onClick={() => void trackUserAction('nav_gmaps')}
              >
                <span className="spot-nav-emoji">🗺️</span>
                <div className="spot-nav-text">
                  <strong>Google Maps</strong>
                  <span>{t('nav_gmaps_sub')}</span>
                </div>
                <ExternalLink size={17} className="spot-nav-arrow" />
              </a>
            </div>

            <RateBusinessButton restaurant={restaurant} />

            <div className="spot-share-row">
              <button
                type="button"
                className="spot-share-btn"
                onClick={() => void handleOpenStoryCard()}
              >
                <ImageIcon size={16} />
                <span>{t('spot_share_story_btn')}</span>
              </button>

              <button
                type="button"
                className={`spot-share-btn ${copiedLink ? 'copied' : ''}`}
                onClick={() => void handleCopyLink()}
              >
                {copiedLink ? <Check size={16} /> : <Link2 size={16} />}
                <span>{copiedLink ? t('spot_link_copied') : t('spot_copy_link_btn')}</span>
              </button>
            </div>
          </>
        )}

        <div className="spot-footer-links">
          <button type="button" className="spot-footer-link-btn" onClick={onCloseToRadar}>
            <Globe size={14} />
            <span>{t('spot_view_full_radar')}</span>
          </button>

          <button type="button" className="spot-footer-link-btn" onClick={onGoToGame}>
            <Utensils size={14} />
            <span>{t('spot_play_challenge')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SpotSpotlightModal;
