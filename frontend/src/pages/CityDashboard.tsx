import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Award, LocateFixed, MapPin, Navigation, Trophy } from 'lucide-react';
import { getAllRankedRestaurants, type Restaurant } from '../services/firebase';
import { getCityBySlug, getIndexedCities } from '../utils/cities';
import { buildRestaurantListJsonLd, usePageSeo } from '../utils/seo';
import NavigationModal from '../components/NavigationModal';
import OpeningHoursLine from '../components/OpeningHoursLine';
import { RateRowChip } from '../components/RateBusinessButton';
import './CityDashboard.css';

const REGION_HE: Record<string, string> = {
  north: 'צפון',
  center: 'מרכז',
  south: 'דרום',
  sharon: 'שרון',
  shfela: 'שפלה',
};

const CityDashboard: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { t, i18n } = useTranslation();
  const isHe = i18n.language === 'he';
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);

  const allRanked = useMemo(() => getAllRankedRestaurants(), []);
  const cityData = useMemo(() => getCityBySlug(slug, allRanked), [slug, allRanked]);

  const regionCities = useMemo(() => {
    if (!cityData) return [];
    return getIndexedCities(allRanked, 3)
      .filter((c) => c.region === cityData.info.region && c.slug !== cityData.info.slug)
      .slice(0, 8);
  }, [allRanked, cityData]);

  const cityName = cityData?.info.city || '';
  const citySlug = cityData?.info.slug || slug || '';
  const restaurants = cityData?.restaurants || [];
  const cityLeader = restaurants[0] || null;
  const regionLabel = cityData ? REGION_HE[cityData.info.region] || cityData.info.region : '';

  usePageSeo({
    title: cityData
      ? isHe
        ? `הסושיות המומלצות ב${cityName} | דירוג חי — SushiRadar`
        : `Best Sushi in ${cityName} | Live Ranking — SushiRadar`
      : 'SushiRadar — הסושי מאסטר של ישראל',
    description: cityData
      ? isHe
        ? `איפה אוכלים סושי מצוין ב${cityName}? גלו את דירוג הסושיות המובילות ב${cityName} — עדכון יומי חי לפי ביקורות אמת וניווט מהיר ב-Waze.`
        : `Looking for great sushi in ${cityName}? Discover the live daily ranking of top sushi bars in ${cityName} with instant Waze & Google Maps navigation.`
      : 'מכ"ם הסושי החי של ישראל.',
    path: cityData ? `/city/${citySlug}` : '/near-me',
    jsonLd: cityData
      ? buildRestaurantListJsonLd({
          name: `הסושיות המומלצות ב${cityName}`,
          description: `טבלת הדירוג היומית של סושיות ומסעדות יפניות ב${cityName} לפי SushiRadar`,
          path: `/city/${citySlug}`,
          restaurants,
        })
      : undefined,
  });

  if (!cityData) {
    return (
      <div className="city-container" dir={isHe ? 'rtl' : 'ltr'}>
        <div className="city-empty-box">
          <h1>{t('no_data')}</h1>
          <Link to="/" className="city-action-pill">
            {t('spot_view_full_radar')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="city-container" dir={isHe ? 'rtl' : 'ltr'}>
      <header className="city-header">
        <h1 className="city-page-title">
          <MapPin size={24} className="city-title-icon" />
          <span>
            {isHe ? `הסושיות המומלצות ב${cityName}` : `Top Sushi in ${cityName}`}
          </span>
        </h1>
        <p className="city-page-subtitle">
          {isHe
            ? `דירוג הסושיות המובילות בעיר ${cityName} (${regionLabel}) לפי שקלול ביקורות אמת ודירוג המכ"ם היומי`
            : `Top ranked sushi venues in ${cityName} updated daily on SushiRadar`}
        </p>
      </header>

      {cityLeader && (
        <div className="king-radar-container">
          <h2 className="king-radar-title">
            {isHe ? `הסושי מאסטר ב${cityName} עכשיו` : `#1 Sushi in ${cityName}`}
          </h2>

          <div
            className="radar-display clickable-radar"
            onClick={() => setSelectedRestaurant(cityLeader)}
            title={t('click_to_navigate')}
          >
            <div className="radar-sweep"></div>
            {cityLeader.national_rank && (
              <div className="nearme-king-badges" style={{ zIndex: 2 }}>
                <span className="national-rank-pill">
                  <Trophy size={13} />
                  {t('national_table_place', { rank: cityLeader.national_rank })}
                </span>
              </div>
            )}
            <div style={{ zIndex: 3, userSelect: 'none' }}>
              <Award size={42} color="#fb7185" />
            </div>
            <div className="king-radar-name">{cityLeader.name}</div>
            {cityLeader.address && cityLeader.address !== cityLeader.city ? (
              <div className="king-radar-address">
                {cityLeader.city} • {cityLeader.address}
              </div>
            ) : (
              <div className="king-radar-address">{cityLeader.city}</div>
            )}
            <OpeningHoursLine openingHours={cityLeader.opening_hours} variant="radar" />
            <div className="king-radar-score">{cityLeader.bayesian_average.toFixed(1)}%</div>
            <div className="radar-nav-cta" style={{ zIndex: 2 }}>
              <Navigation size={14} />
              <span>{t('click_to_navigate')}</span>
            </div>
            <RateRowChip restaurant={cityLeader} variant="radar" />
          </div>
        </div>
      )}

      {restaurants.length > 1 && (
        <div className="signals-panel">
          <h2 className="signals-section-title">
            {isHe ? `כל הסושיות המדורגות ב${cityName}` : `All Ranked Sushi Spots in ${cityName}`}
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
                  {place.national_rank && (
                    <span className="rank-inline-badge">
                      #{place.national_rank} {t('in_israel_short')}
                    </span>
                  )}
                </div>
                <p className="signal-sub">
                  {place.address && place.address !== place.city ? place.address : place.city}
                </p>
                <OpeningHoursLine openingHours={place.opening_hours} variant="card" />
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
        </div>
      )}

      <div className="city-actions-row">
        <Link to="/near-me" className="city-action-pill">
          <LocateFixed size={15} />
          <span>{t('nav_near_me')}</span>
        </Link>
        <Link to={`/region/${cityData.info.region}`} className="city-action-pill">
          <MapPin size={15} />
          <span>
            {isHe ? `מכ"ם אזור ${regionLabel}` : `${cityData.info.region} Radar`}
          </span>
        </Link>
      </div>

      {regionCities.length > 0 && (
        <div className="city-nearby-strip">
          <span className="city-nearby-label">
            {isHe ? `ערים נוספות באזור ${regionLabel}:` : 'More nearby cities:'}
          </span>
          <div className="city-nearby-links">
            {regionCities.map((c) => (
              <Link key={c.slug} to={`/city/${c.slug}`} className="city-nearby-chip">
                {c.city}
              </Link>
            ))}
          </div>
        </div>
      )}

      <NavigationModal
        restaurant={selectedRestaurant}
        onClose={() => setSelectedRestaurant(null)}
      />
    </div>
  );
};

export default CityDashboard;
