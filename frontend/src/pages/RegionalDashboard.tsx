import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapPin, Navigation, Trophy } from 'lucide-react';
import './RegionalDashboard.css';
import {
  getRegionalRankings,
  getBundledRegionalRankings,
  type Restaurant,
} from '../services/firebase';
import { buildRestaurantListJsonLd, usePageSeo } from '../utils/seo';
import NavigationModal from '../components/NavigationModal';
import OpeningHoursLine from '../components/OpeningHoursLine';
import { RateRowChip } from '../components/RateBusinessButton';
import AdBanner, { type BannerItem } from '../components/AdBanner';
import { REGIONAL_DEFAULT_BANNERS } from '../data/banners';

const RegionalDashboard: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();

  const activeRegionId = id || 'center';
  const [liveData, setLiveData] = useState<{ regionId: string; list: Restaurant[] } | null>(null);
  const restaurants =
    liveData && liveData.regionId === activeRegionId
      ? liveData.list
      : getBundledRegionalRankings(activeRegionId);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);

  const regionalAdvertiserBanners: Record<string, BannerItem[]> = {
    north: [],
    center: [],
    south: [],
    sharon: [],
    shfela: [],
  };

  const defaultRegionalBanner: BannerItem[] = REGIONAL_DEFAULT_BANNERS;

  const activeRegionalBanners =
    id && regionalAdvertiserBanners[id] && regionalAdvertiserBanners[id].length > 0
      ? regionalAdvertiserBanners[id]
      : defaultRegionalBanner;

  const regionNameMap: Record<string, string> = {
    north: t('region_north'),
    center: t('region_center'),
    south: t('region_south'),
    sharon: t('region_sharon'),
    shfela: t('region_shfela'),
  };

  const currentRegionName = id ? regionNameMap[id] : '';

  usePageSeo({
    title:
      i18n.language === 'he'
        ? `הסושיות המומלצות באזור ${currentRegionName} | SushiRadar`
        : `Best Sushi in ${currentRegionName} | SushiRadar`,
    description:
      i18n.language === 'he'
        ? `טבלת דירוג הסושיות המובילות באזור ${currentRegionName} — עדכון יומי חי לפי גוגל, וולט, תן ביס וניתוח ביקורות.`
        : `Daily live ranking of top sushi restaurants in ${currentRegionName}.`,
    path: `/region/${activeRegionId}`,
    jsonLd: buildRestaurantListJsonLd({
      name: `הסושיות המומלצות באזור ${currentRegionName}`,
      description: `דירוג הסושיות באזור ${currentRegionName} לפי SushiRadar`,
      path: `/region/${activeRegionId}`,
      restaurants,
    }),
  });

  useEffect(() => {
    let cancelled = false;
    const loadRegional = async () => {
      try {
        const data = await getRegionalRankings(activeRegionId);
        if (!cancelled && data && data.length > 0) {
          setLiveData({ regionId: activeRegionId, list: data });
        }
      } catch (error) {
        console.error('Failed to fetch regional rankings:', error);
      }
    };
    void loadRegional();
    const interval = setInterval(() => void loadRegional(), 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeRegionId]);

  const regionalMaster = restaurants.length > 0 ? restaurants[0] : null;

  return (
    <div className="regional-container" dir={i18n.language === 'he' ? 'rtl' : 'ltr'}>
      <h2 className="region-title" style={{ textAlign: 'center', marginBottom: '20px', fontSize: '2em', fontWeight: 'bold' }}>
        <MapPin className="region-icon" style={{ display: 'inline-block', verticalAlign: 'middle', marginLeft: '8px' }} />
        {currentRegionName}
      </h2>

      {/* Regional Master Radar Section */}
      <div className="king-radar-container">
        <h2 className="king-radar-title">{t('region_king_title')}</h2>

        {regionalMaster ? (
          <div
            className="radar-display clickable-radar"
            onClick={() => setSelectedRestaurant(regionalMaster)}
            title={t('click_to_navigate')}
          >
            <div className="radar-sweep"></div>
            {regionalMaster.national_rank && (
              <div className="nearme-king-badges" style={{ zIndex: 2 }}>
                <span className="national-rank-pill">
                  <Trophy size={13} />
                  {t('national_table_place', { rank: regionalMaster.national_rank })}
                </span>
              </div>
            )}
            <div className="king-radar-name">{regionalMaster.name}</div>
            {regionalMaster.is_vegan_only && (
              <span className="vegan-tag" style={{ zIndex: 2, marginBottom: '6px' }}>
                {t('vegan_badge')}
              </span>
            )}
            {regionalMaster.address && regionalMaster.address !== regionalMaster.city ? (
              <div className="king-radar-address">
                {regionalMaster.city} • {regionalMaster.address}
              </div>
            ) : (
              <div className="king-radar-address">{regionalMaster.city}</div>
            )}
            <OpeningHoursLine openingHours={regionalMaster.opening_hours} variant="radar" />
            <div className="king-radar-score">{regionalMaster.bayesian_average.toFixed(1)}%</div>
            <div className="radar-nav-cta" style={{ zIndex: 2 }}>
              <Navigation size={14} />
              <span>{t('click_to_navigate')}</span>
            </div>
            <RateRowChip restaurant={regionalMaster} variant="radar" />
          </div>
        ) : (
          <div className="radar-display">
            <div className="radar-sweep"></div>
            <div>{t('region_no_data')}</div>
          </div>
        )}
      </div>

      {/* Regional Dedicated Banner */}
      <AdBanner banners={activeRegionalBanners} rotationInterval={5000} />

      <div className="signals-panel" style={{ marginTop: '30px' }}>
        <h2 className="signals-section-title">
          {t('region_leaders')} {currentRegionName}
        </h2>

        {restaurants.slice(1).map((place, idx) => (
          <div
            className="signal-card clickable-card"
            key={place.id}
            onClick={() => setSelectedRestaurant(place)}
          >
            <div className="signal-icon-box">#{idx + 2}</div>

            <div className="signal-content">
              <div className="signal-title-row">
                <h3>{place.name}</h3>
                {place.is_vegan_only && <span className="vegan-tag">{t('vegan_badge')}</span>}
              </div>
              <p className="signal-sub">
                {place.city} {place.address && place.address !== place.city ? `• ${place.address}` : ''}
              </p>
              <OpeningHoursLine openingHours={place.opening_hours} variant="card" />
              {place.national_rank && (
                <div className="signal-meta-badges">
                  <span className="national-rank-tag">
                    🏆 #{place.national_rank} {t('in_israel_short')}
                  </span>
                </div>
              )}
            </div>

            <div className="signal-graph hide-mobile">
              <svg viewBox="0 0 100 30" className="sparkline green">
                <polyline points="0,20 20,20 30,10 40,25 50,15 60,5 70,15 80,10 90,20 100,10" />
              </svg>
            </div>

            <div className="signal-end-col">
              <div className="signal-score">{place.bayesian_average.toFixed(1)}%</div>
              <div className="signal-row-actions">
                <RateRowChip restaurant={place} />
                <span className="nav-chip">
                  <Navigation size={12} />
                  <span>{t('navigate_btn')}</span>
                </span>
              </div>
            </div>
          </div>
        ))}

        {!regionalMaster && restaurants.length <= 1 && (
          <div style={{ color: '#888', textAlign: 'center', padding: '2rem' }}>
            {t('region_no_more_data')}
          </div>
        )}
      </div>

      <NavigationModal
        restaurant={selectedRestaurant}
        onClose={() => setSelectedRestaurant(null)}
      />
    </div>
  );
};

export default RegionalDashboard;
