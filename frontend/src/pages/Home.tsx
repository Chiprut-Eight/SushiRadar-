import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import './Home.css';
import { Award, Navigation, Utensils } from 'lucide-react';
import {
  getNationalRankings,
  getBundledNationalRankings,
  type DietaryFilter,
  type Restaurant,
} from '../services/firebase';
import NavigationModal from '../components/NavigationModal';

const Home: React.FC = () => {
  const { t, i18n } = useTranslation();
  const initial = getBundledNationalRankings();
  const [liveMaster, setLiveMaster] = useState<Restaurant | null>(initial.king);
  const [liveRunnersUp, setLiveRunnersUp] = useState<Restaurant[]>(initial.runnersUp);
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>('all');

  const [time, setTime] = useState(new Date());
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadData = async () => {
      try {
        const rankData = await getNationalRankings();
        if (!cancelled && rankData.king) {
          setLiveMaster(rankData.king);
          setLiveRunnersUp(rankData.runnersUp || []);
        }
      } catch (error) {
        console.error('Failed to fetch rankings:', error);
      }
    };
    void loadData();
    const dataInterval = setInterval(() => void loadData(), 60000);
    const clockInterval = setInterval(() => setTime(new Date()), 1000);

    return () => {
      cancelled = true;
      clearInterval(dataInterval);
      clearInterval(clockInterval);
    };
  }, []);

  const filteredBundled = getBundledNationalRankings(dietaryFilter);
  const nationalMaster = dietaryFilter === 'all' ? liveMaster : filteredBundled.king;
  const runnersUp = dietaryFilter === 'all' ? liveRunnersUp : filteredBundled.runnersUp;

  const formatDate = (date: Date) => {
    return `${date.getDate().toString().padStart(2, '0')}.${(date.getMonth() + 1).toString().padStart(2, '0')}.${date.getFullYear()}`;
  };

  const formatTime = (date: Date) => {
    return date.toTimeString().split(' ')[0];
  };

  return (
    <div className="home-container" dir={i18n.language === 'he' ? 'rtl' : 'ltr'}>
      {/* Sushi Master Radar Section */}
      <div className="king-radar-container" style={{ position: 'relative' }}>
        <h2 className="king-radar-title">{t('home_king_title')}</h2>
        <div className="king-radar-time">
          {formatTime(time)} • {formatDate(time)}
        </div>

        {nationalMaster ? (
          <div
            className="radar-display clickable-radar"
            onClick={() => setSelectedRestaurant(nationalMaster)}
            title={t('click_to_navigate')}
          >
            <div className="radar-sweep"></div>
            <div style={{ zIndex: 3, userSelect: 'none' }}>
              <Award size={48} color="#fb7185" />
            </div>
            <div className="king-radar-name">{nationalMaster.name}</div>
            {nationalMaster.is_vegan_only && (
              <span className="vegan-tag" style={{ zIndex: 2, marginBottom: '6px' }}>
                {t('vegan_badge')}
              </span>
            )}
            {nationalMaster.address && nationalMaster.address !== nationalMaster.city ? (
              <div className="king-radar-address">
                {nationalMaster.city} • {nationalMaster.address}
              </div>
            ) : (
              <div className="king-radar-address">{nationalMaster.city}</div>
            )}
            <div className="king-radar-score">{nationalMaster.bayesian_average.toFixed(1)}%</div>
            <div className="radar-nav-cta" style={{ zIndex: 2 }}>
              <Navigation size={14} />
              <span>{t('click_to_navigate')}</span>
            </div>
          </div>
        ) : (
          <div className="radar-display">
            <div className="radar-sweep"></div>
            <div>{t('no_data')}</div>
          </div>
        )}
      </div>

      {/* Gamification Promo Card */}
      <Link to="/play" className="game-promo-card">
        <div className="game-promo-content">
          <h3 className="game-promo-title">
            <Utensils size={19} className="game-promo-title-icon" />
            <span>{t('game_promo_title')}</span>
          </h3>
          <p className="game-promo-desc">{t('game_promo_desc')}</p>
        </div>
        <span className="game-promo-cta">{t('game_promo_cta')}</span>
      </Link>

      <div className="signals-panel">
        <div className="dietary-filter-bar" role="group" aria-label="Dietary filter">
          {(['all', 'classic', 'vegan'] as DietaryFilter[]).map((opt) => (
            <button
              key={opt}
              type="button"
              className={`dietary-filter-pill ${dietaryFilter === opt ? 'active' : ''}`}
              onClick={() => setDietaryFilter(opt)}
            >
              {t(`filter_${opt}`)}
            </button>
          ))}
        </div>

        <h2 className="signals-section-title">{t('home_runners_title')}</h2>

        {runnersUp.map((place, idx) => (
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
                <span className="live-tag hide-mobile">LIVE</span>
              </div>
              <p className="signal-sub">
                {place.city} {place.address && place.address !== place.city ? `• ${place.address}` : ''}
              </p>
            </div>

            <div className="signal-graph hide-mobile">
              <svg viewBox="0 0 100 30" className="sparkline green">
                <polyline points="0,20 20,20 30,10 40,25 50,15 60,5 70,15 80,10 90,20 100,10" />
              </svg>
            </div>

            <div className="signal-end-col">
              <div className="signal-score">{place.bayesian_average.toFixed(1)}%</div>
              <span className="nav-chip">
                <Navigation size={12} />
                <span>{t('navigate_btn')}</span>
              </span>
            </div>
          </div>
        ))}

        {!nationalMaster && runnersUp.length === 0 && (
          <div style={{ color: '#888', textAlign: 'center', padding: '2rem' }}>{t('no_data')}</div>
        )}
      </div>

      <NavigationModal
        restaurant={selectedRestaurant}
        onClose={() => setSelectedRestaurant(null)}
      />
    </div>
  );
};

export default Home;
