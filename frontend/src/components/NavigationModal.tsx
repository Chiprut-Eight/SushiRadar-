import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  MapPin,
  Share2,
  Ticket,
  Trophy,
  X,
} from 'lucide-react';
import { getAllRankedRestaurants, type Restaurant } from '../services/firebase';
import { trackUserAction } from '../services/analytics';
import { copySpotLink, getRestaurantStanding, getSpotShareUrl } from '../utils/spotSharing';
import {
  generateSpotShareCard,
  shareOrDownloadSpotCard,
  type GeneratedSpotCard,
} from '../utils/spotShareCardGenerator';
import './NavigationModal.css';
import PlaceGoogleDetails from './PlaceGoogleDetails';
import RateBusinessButton from './RateBusinessButton';
import { useModalBackButton } from '../hooks/useModalBackButton';

interface NavigationModalProps {
  restaurant: Restaurant | null;
  onClose: () => void;
}

export interface CouponCampaign {
  matchName: string;
  couponTextHe: string;
  couponTextEn: string;
}

const ACTIVE_NAVIGATION_COUPONS: CouponCampaign[] = [
  // Example for sushi advertiser coupon campaign:
  // {
  //   matchName: 'סושי בר',
  //   couponTextHe: 'הציגו מסך זה בקופה וקבלו אדממה מתנה בהזמנת רול!',
  //   couponTextEn: 'Show this screen at the register for complimentary edamame with any roll!'
  // }
];

export function getActiveNavigationCoupon(restaurantName: string): CouponCampaign | undefined {
  return ACTIVE_NAVIGATION_COUPONS.find((c) => restaurantName.includes(c.matchName));
}

const NavigationModal: React.FC<NavigationModalProps> = ({ restaurant, onClose }) => {
  const { t, i18n } = useTranslation();
  const [copiedLink, setCopiedLink] = useState(false);
  const [showStoryPreview, setShowStoryPreview] = useState(false);
  const [storyCard, setStoryCard] = useState<GeneratedSpotCard | null>(null);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [isSharingStory, setIsSharingStory] = useState(false);

  useEffect(() => {
    setCopiedLink(false);
    setShowStoryPreview(false);
    setStoryCard(null);
    setIsGeneratingStory(false);
  }, [restaurant?.id]);

  const handleRequestClose = useModalBackButton(Boolean(restaurant), onClose, 'nav-modal');

  useEffect(() => {
    if (!restaurant) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleRequestClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [restaurant, handleRequestClose]);

  if (!restaurant) return null;

  const lang: 'he' | 'en' = i18n.language === 'he' ? 'he' : 'en';
  const matchedCoupon = getActiveNavigationCoupon(restaurant.name);
  const spotUrl = getSpotShareUrl(restaurant);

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
      const allRanked = getAllRankedRestaurants();
      const standing = getRestaurantStanding(restaurant, allRanked, lang);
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
      console.error('Failed to generate Story card:', err);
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

  const handleCopySpotLink = async () => {
    const ok = await copySpotLink(spotUrl);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  return (
    <div className="nav-modal-overlay" onClick={handleRequestClose}>
      <div
        className="nav-modal-card"
        onClick={(e) => e.stopPropagation()}
        dir={lang === 'he' ? 'rtl' : 'ltr'}
      >
        <button className="nav-modal-close" onClick={handleRequestClose} aria-label={t('btn_close')}>
          <X size={20} />
        </button>

        <div className="nav-modal-header">
          <div className="nav-modal-badges">
            {restaurant.national_rank && (
              <span className="nav-badge-rank">
                <Trophy size={14} />
                {t('national_table_place', { rank: restaurant.national_rank })}
              </span>
            )}
            <span className="nav-badge-score">{restaurant.bayesian_average.toFixed(1)}%</span>
            {typeof restaurant.distance_km === 'number' && (
              <span className="nav-badge-distance">
                📍 {restaurant.distance_km.toFixed(1)} {t('km_away')}
              </span>
            )}
          </div>

          <h3 className="nav-modal-title">{restaurant.name}</h3>
          <p className="nav-modal-address">
            <MapPin size={16} />
            <span>{fullLocationText}</span>
          </p>
        </div>

        {showStoryPreview ? (
          <div className="nav-story-pane">
            <div className="nav-story-preview-box">
              {isGeneratingStory ? (
                <div className="nav-story-loading">{t('spot_story_generating')}</div>
              ) : storyCard ? (
                <img
                  src={storyCard.dataUrl}
                  alt={restaurant.name}
                  className="nav-story-preview-img"
                />
              ) : (
                <div className="nav-story-loading">{t('spot_story_generating')}</div>
              )}
            </div>

            <div className="nav-story-actions">
              <button
                type="button"
                className="nav-story-primary-btn"
                disabled={!storyCard || isSharingStory}
                onClick={() => void handleShareStory()}
              >
                <Share2 size={17} />
                <span>{t('spot_story_share_btn')}</span>
              </button>
              <div className="nav-share-row">
                <button
                  type="button"
                  className="nav-share-btn"
                  disabled={!storyCard}
                  onClick={handleDownloadStory}
                >
                  <Download size={15} />
                  <span>{t('spot_story_download_btn')}</span>
                </button>
                <button
                  type="button"
                  className="nav-share-btn"
                  onClick={() => setShowStoryPreview(false)}
                >
                  <span>{t('spot_story_back_btn')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <PlaceGoogleDetails restaurant={restaurant} />
            <p className="nav-modal-prompt">{t('nav_choose_app')}</p>

            <div className="nav-modal-actions">
              <a
                href={wazeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nav-app-btn waze-btn"
                onClick={() => {
                  void trackUserAction('nav_waze');
                  handleRequestClose();
                }}
              >
                <div className="nav-app-icon">🚗</div>
                <div className="nav-app-info">
                  <span className="nav-app-name">Waze</span>
                  <span className="nav-app-desc">{t('nav_waze_sub')}</span>
                </div>
                <ExternalLink size={18} className="nav-app-arrow" />
              </a>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nav-app-btn gmaps-btn"
                onClick={() => {
                  void trackUserAction('nav_gmaps');
                  handleRequestClose();
                }}
              >
                <div className="nav-app-icon">🗺️</div>
                <div className="nav-app-info">
                  <span className="nav-app-name">Google Maps</span>
                  <span className="nav-app-desc">{t('nav_gmaps_sub')}</span>
                </div>
                <ExternalLink size={18} className="nav-app-arrow" />
              </a>
            </div>

            <RateBusinessButton restaurant={restaurant} />

            <div className="nav-share-row">
              <button
                type="button"
                className="nav-share-btn"
                onClick={() => void handleOpenStoryCard()}
              >
                <ImageIcon size={15} />
                <span>{t('spot_share_story_btn')}</span>
              </button>

              <button
                type="button"
                className={`nav-share-btn ${copiedLink ? 'copied' : ''}`}
                onClick={() => void handleCopySpotLink()}
              >
                {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
                <span>{copiedLink ? t('spot_link_copied') : t('spot_copy_link_btn')}</span>
              </button>
            </div>
          </>
        )}

        {matchedCoupon ? (
          <div className="nav-coupon-box nav-coupon-active">
            <div className="nav-coupon-header">
              <Ticket size={16} />
              <span>{t('nav_coupon_badge')}</span>
            </div>
            <p className="nav-coupon-text">
              {i18n.language === 'he' ? matchedCoupon.couponTextHe : matchedCoupon.couponTextEn}
            </p>
          </div>
        ) : (
          <a
            href={`https://wa.me/972523445081?text=${encodeURIComponent(t('whatsapp_ad_prefill'))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="nav-coupon-box nav-coupon-placeholder"
          >
            <Ticket size={15} className="nav-coupon-icon" />
            <span>{t('nav_coupon_demo_text')}</span>
          </a>
        )}
      </div>
    </div>
  );
};

export default NavigationModal;
