import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Globe,
  Map,
  Share2,
  Download,
  Info as InfoIcon,
  Activity,
  MessageCircle,
  Navigation,
  Trophy,
  Utensils,
  X,
  ChevronDown,
} from 'lucide-react';
import AdBanner from './AdBanner';
import NavigationModal from './NavigationModal';
import { RateRowChip } from './RateBusinessButton';
import SpotSpotlightModal from './SpotSpotlightModal';
import SeoFooterSection from './SeoFooterSection';
import { BOTTOM_ADVERTISER_BANNERS, TOP_ADVERTISER_BANNERS } from '../data/banners';
import './Layout.css';

import { getAllRankedRestaurants, searchRestaurantLocal, type Restaurant } from '../services/firebase';
import { findRestaurantBySpotParam } from '../utils/spotSharing';
import { trackUserAction } from '../services/analytics';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isGameRoute = location.pathname.startsWith('/play');

  const allRanked = useMemo(() => getAllRankedRestaurants(), []);
  const spotParam = new URLSearchParams(location.search).get('spot');
  const spotlightRestaurant = useMemo(
    () => findRestaurantBySpotParam(spotParam, allRanked),
    [spotParam, allRanked]
  );
  const isSpotlightMode = Boolean(spotlightRestaurant);

  const [activeInfo, setActiveInfo] = useState<string | null>(null);
  const modalHistoryPushedRef = useRef<boolean>(false);
  const welcomeOverlayRef = useRef<HTMLDivElement | null>(null);

  const openInfoModal = (modalKey: string) => {
    setActiveInfo(modalKey);
    if (!modalHistoryPushedRef.current) {
      const prevState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.pushState({ ...prevState, sushiModal: modalKey }, '');
      modalHistoryPushedRef.current = true;
    }
  };

  const closeInfoModal = () => {
    setActiveInfo(null);
    if (modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = false;
      window.history.back();
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      if (modalHistoryPushedRef.current) {
        modalHistoryPushedRef.current = false;
        setActiveInfo(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [showWelcomePopup, setShowWelcomePopup] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sushi_radar_welcome_understood_v1') !== 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (showWelcomePopup && !isAdminRoute && !isGameRoute && !isSpotlightMode) {
      document.body.classList.add('welcome-popup-active');
    } else {
      document.body.classList.remove('welcome-popup-active');
    }
    return () => {
      document.body.classList.remove('welcome-popup-active');
    };
  }, [showWelcomePopup, isAdminRoute, isGameRoute, isSpotlightMode]);

  useEffect(() => {
    if (!showWelcomePopup || isAdminRoute || isGameRoute || isSpotlightMode) return;

    const updatePopupOffset = () => {
      const overlayEl = welcomeOverlayRef.current;
      if (!overlayEl) return;
      const anchor =
        document.querySelector('.king-radar-time') ||
        document.querySelector('.king-radar-title');
      if (anchor) {
        const rect = anchor.getBoundingClientRect();
        if (rect.bottom > 0) {
          const maxTop = Math.floor(window.innerHeight * 0.52);
          const desiredTop = Math.min(Math.max(140, Math.ceil(rect.bottom + 18)), maxTop);
          overlayEl.style.setProperty('--welcome-popup-top', `${desiredTop}px`);
          return;
        }
      }
      const fallbackTop = window.innerWidth <= 768 ? 245 : 265;
      overlayEl.style.setProperty('--welcome-popup-top', `${fallbackTop}px`);
    };

    const rafId = window.requestAnimationFrame(updatePopupOffset);
    const timerId = window.setTimeout(updatePopupOffset, 180);
    window.addEventListener('resize', updatePopupOffset);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', updatePopupOffset);
    };
  }, [showWelcomePopup, isAdminRoute, isGameRoute, isSpotlightMode, location.pathname]);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [menuOpenForPath, setMenuOpenForPath] = useState<string | null>(null);
  const isRegionMenuOpen = menuOpenForPath === location.pathname;
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<{
    message: string;
    isFound: boolean;
    matches?: Restaurant[];
    whatsapp?: string;
  } | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [navRestaurant, setNavRestaurant] = useState<Restaurant | null>(null);

  const whatsappAdUrl = `https://wa.me/972523445081?text=${encodeURIComponent(t('whatsapp_ad_prefill'))}`;

  const topAdvertiserBanners = TOP_ADVERTISER_BANNERS;

  const bottomAdvertiserBanners = BOTTOM_ADVERTISER_BANNERS;

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpenForPath(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SushiRadar',
          text: t('share_text'),
          url: window.location.href,
        });
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      alert(t('share_fallback'));
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      alert(t('install_prompt'));
    }
  };

  const handleSearchBusiness = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    // Secret PWA shortcut: entering admin PIN in search box jumps straight into unlocked /admin
    if (window.crypto?.subtle && /^\d{6,12}$/.test(trimmed)) {
      const digestBuf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(trimmed));
      const hex = Array.from(new Uint8Array(digestBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (hex === '690501f679c5b198f428baca6a7c15771095696e8e096948d83376bf933d55c0') {
        try {
          localStorage.setItem('su_admin_unlocked_v1', hex);
        } catch {
          // ignore
        }
        setSearchQuery('');
        navigate('/admin');
        return;
      }
    }

    setIsSearching(true);
    setSearchResult(null);
    void trackUserAction('search');
    try {
      const result = searchRestaurantLocal(searchQuery);
      if (result.exists) {
        const foundMsg =
          i18n.language === 'he'
            ? `כן! נמצאו ${result.matches.length} תוצאות במעקב הרדאר (לחץ על עסק לניווט):`
            : `Yes! Found ${result.matches.length} matching businesses on the radar (click to navigate):`;
        setSearchResult({
          message: foundMsg,
          isFound: true,
          matches: result.matches,
        });
      } else {
        const notFoundMsg =
          i18n.language === 'he'
            ? 'לא נמצא בסורק, אם זו טעות - צור איתנו קשר'
            : 'Not found in the scanner. If this is a mistake — contact us';
        const whatsappText =
          i18n.language === 'he'
            ? `היי, הסושייה שלי (${searchQuery.trim()}) לא נמצאת בסושי רדאר`
            : `Hi, my sushi place (${searchQuery.trim()}) was not found on SushiRadar`;
        setSearchResult({
          message: notFoundMsg,
          isFound: false,
          whatsapp: `https://wa.me/972523445081?text=${encodeURIComponent(whatsappText)}`,
        });
      }
    } catch {
      setSearchResult({ message: t('search_error'), isFound: false });
    } finally {
      setIsSearching(false);
    }
  };

  const toggleLanguage = () => {
    void i18n.changeLanguage(i18n.language === 'he' ? 'en' : 'he');
  };

  const regions = [
    { id: 'north', label: t('region_north') },
    { id: 'center', label: t('region_center') },
    { id: 'south', label: t('region_south') },
    { id: 'sharon', label: t('region_sharon') },
    { id: 'shfela', label: t('region_shfela') },
  ];

  return (
    <div className="layout">
      <div className="radar-scan"></div>

      <header className="header">
        <div className="header-logo">
          <Link to="/" className="header-logo-link" dir="ltr" aria-label="SushiRadar">
            <span className="header-logo-text">Sushi Radar</span>
            <img src="/logo-icon.png" alt="" className="header-logo-emblem" />
          </Link>
        </div>

        <nav className="header-nav">
          <Link to="/" className={`nav-btn ${location.pathname === '/' ? 'active' : ''}`}>
            <Globe size={16} />
            <span>{t('national_king')}</span>
          </Link>
          <div className="dropdown" ref={dropdownRef}>
            <button
              type="button"
              className={`nav-btn nav-btn-region ${
                location.pathname.includes('/region') || location.pathname === '/near-me' || isRegionMenuOpen
                  ? 'active'
                  : ''
              }`}
              onClick={() => setMenuOpenForPath((prev) => (prev === location.pathname ? null : location.pathname))}
              aria-expanded={isRegionMenuOpen}
            >
              <Map size={16} />
              <span>{t('nav_filter_region')}</span>
              <ChevronDown size={14} className={`nav-chevron ${isRegionMenuOpen ? 'open' : ''}`} />
            </button>
            {isRegionMenuOpen && (
              <div className="dropdown-content open">
                <Link
                  to="/near-me"
                  onClick={() => setMenuOpenForPath(null)}
                  style={{
                    color: '#4ade80',
                    fontWeight: 'bold',
                    borderBottom: '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  {t('nav_near_me')}
                </Link>
                {regions.map((r) => (
                  <Link
                    key={r.id}
                    to={`/region/${r.id}`}
                    onClick={() => setMenuOpenForPath(null)}
                  >
                    {r.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <Link to="/play" className={`nav-btn nav-btn-game ${isGameRoute ? 'active' : ''}`}>
            <Utensils size={16} />
            <span className="hide-mobile">{t('nav_play_game')}</span>
            <span className="show-mobile-inline">{t('nav_play_game_short')}</span>
          </Link>
        </nav>

        <div className="header-utilities">
          <button
            className="info-btn"
            onClick={() => openInfoModal('ai')}
            title={t('nav_info_btn')}
            style={{ width: '36px', height: '36px' }}
          >
            <Activity size={22} />
          </button>
          <button className="lang-toggle" onClick={toggleLanguage}>
            {t('toggle_lang')}
          </button>
        </div>
      </header>

      <main className="main-content">
        {children}

        {!isAdminRoute && (
          <>
            {/* Banner 1 - Above Business Section (shown outside /play since /play renders its own game banner) */}
            {!isGameRoute && <AdBanner banners={topAdvertiserBanners} rotationInterval={5000} />}

            {/* Global Business Section */}
            <div
              className="business-section"
              dir={i18n.language === 'he' ? 'rtl' : 'ltr'}
              style={{ marginTop: '1.5rem', maxWidth: '800px', marginInline: 'auto' }}
            >
              <h3>{t('business_section_title')}</h3>
              <p>{t('business_section_desc')}</p>
              <div className="search-box">
                <input
                  type="text"
                  placeholder={t('business_search_placeholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSearchBusiness();
                  }}
                />
                <button onClick={() => void handleSearchBusiness()} disabled={isSearching}>
                  {isSearching ? t('business_scanning_btn') : t('business_search_btn')}
                </button>
              </div>
              {searchResult && (
                <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ color: searchResult.isFound ? '#fb7185' : '#ef4444', fontWeight: 'bold' }}>
                    {searchResult.message}
                  </div>
                  {searchResult.matches && searchResult.matches.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                      {searchResult.matches.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => setNavRestaurant(item)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#171d2d',
                            border: '1px solid rgba(244, 63, 94, 0.35)',
                            borderRadius: '10px',
                            padding: '10px 14px',
                            cursor: 'pointer',
                            textAlign: i18n.language === 'he' ? 'right' : 'left',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 'bold', color: '#fff7ed', fontSize: '1rem' }}>
                              {item.name}
                              {item.national_rank && (
                                <span style={{ marginInlineStart: '8px', fontSize: '0.78rem', color: '#fb7185' }}>
                                  <Trophy
                                    size={12}
                                    style={{ display: 'inline', verticalAlign: 'middle', marginInlineEnd: '3px' }}
                                  />
                                  #{item.national_rank} {t('in_israel_short')}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.82rem', color: '#9ca3af' }}>
                              {item.city}{' '}
                              {item.address && item.address !== item.city ? `• ${item.address}` : ''}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <span style={{ color: '#4ade80', fontWeight: 'bold', fontFamily: 'monospace' }}>
                              {item.bayesian_average.toFixed(1)}%
                            </span>
                            <RateRowChip restaurant={item} />
                            <span
                              style={{
                                background: '#f43f5e',
                                color: '#fff',
                                padding: '5px 10px',
                                borderRadius: '6px',
                                fontSize: '0.78rem',
                                fontWeight: 'bold',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              <Navigation size={13} /> {t('navigate_btn')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {searchResult.whatsapp && (
                    <a
                      href={searchResult.whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="whatsapp-btn"
                      style={{ marginTop: '5px' }}
                    >
                      <MessageCircle size={20} /> {t('business_contact_btn')}
                    </a>
                  )}
                </div>
              )}

              <div style={{ marginTop: '2rem', borderTop: '1px solid #263048', paddingTop: '1.5rem' }}>
                <h3>{t('ads_section_title')}</h3>
                <p>{t('ads_section_desc')}</p>
                <a
                  href={whatsappAdUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="whatsapp-btn"
                >
                  <MessageCircle size={20} /> {t('ads_contact_btn')}
                </a>
              </div>
            </div>

            {/* Banner 2 - Below Business Section */}
            <AdBanner banners={bottomAdvertiserBanners} rotationInterval={7000} />

            {/* Collapsed Cities & FAQ SEO Accordion (Hidden on /play and /admin) */}
            {!isGameRoute && <SeoFooterSection />}
          </>
        )}
      </main>

      <footer
        className="footer"
        style={{
          marginTop: '2rem',
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button className="nav-btn" onClick={() => openInfoModal('ai')} style={{ background: '#111623' }}>
            <Activity size={18} /> {t('nav_info_btn')}
          </button>
          <button className="nav-btn" onClick={() => openInfoModal('about')} style={{ background: '#111623' }}>
            <InfoIcon size={18} /> {t('footer_about')}
          </button>
          <button className="nav-btn" onClick={() => void handleShare()} style={{ background: '#111623' }}>
            <Share2 size={18} /> {t('footer_share')}
          </button>
          <button className="nav-btn" onClick={() => void handleInstallClick()} style={{ background: '#111623' }}>
            <Download size={18} /> {t('footer_save')}
          </button>
        </div>
        {!isAdminRoute && (
          <div className="radar-network-bar" dir={i18n.language === 'he' ? 'rtl' : 'ltr'}>
            <span className="radar-network-label">{t('radar_network_label')}:</span>
            <a
              href="https://shawarmaradar-app.web.app"
              target="_blank"
              rel="noopener noreferrer"
              className="radar-net-pill sibling-shawarma"
              onClick={() => void trackUserAction('radar_network_click', 'shawarmaradar')}
            >
              🥙 {t('radar_network_shawarma')}
            </a>
            <Link to="/" className="radar-net-pill active-sushi">
              🍣 {t('radar_network_sushi')}
            </Link>
          </div>
        )}
        <p style={{ fontSize: '0.85rem', color: '#9ca3af', textAlign: 'center', maxWidth: '650px', lineHeight: '1.4', margin: '0 10px' }}>
          {t('footer_disclaimer')}
        </p>
        <p style={{ fontSize: '0.8rem', color: '#6b7280', fontWeight: 'bold', margin: '0' }}>
          {t('footer_copyright')}
        </p>
      </footer>

      {activeInfo === 'ai' && (
        <div className="modal-overlay" onClick={closeInfoModal}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            dir={i18n.language === 'he' ? 'rtl' : 'ltr'}
            style={{ textAlign: i18n.language === 'he' ? 'right' : 'left' }}
          >
            <h3>
              <Activity color="#4ade80" /> {t('ai_modal_title')}
            </h3>
            <p>{t('ai_modal_subtitle')}</p>
            <p>
              <strong>{t('ai_modal_history_title')}</strong>
              {t('ai_modal_history_desc')}
            </p>
            <p>
              <strong>{t('ai_modal_live_title')}</strong>
              {t('ai_modal_live_desc')}
            </p>
            <ul>
              <li style={{ marginBottom: '10px' }}>
                <strong>{t('ai_modal_tension_title')}</strong> {t('ai_modal_tension_desc')}
              </li>
              <li>
                <strong>{t('ai_modal_nlp_title')}</strong> {t('ai_modal_nlp_desc')}
              </li>
            </ul>
            <p>{t('ai_modal_summary')}</p>
            <div
              style={{
                marginTop: '1.25rem',
                padding: '1rem 1.15rem',
                background: 'rgba(244, 63, 94, 0.08)',
                border: '1px solid rgba(244, 63, 94, 0.35)',
                borderRadius: '10px',
              }}
            >
              <p style={{ color: '#fb7185', fontWeight: 'bold', margin: '0 0 0.5rem 0', fontSize: '1rem' }}>
                {t('community_boost_title')}
              </p>
              <p style={{ color: '#e5e7eb', margin: 0, lineHeight: '1.6', fontSize: '0.92rem' }}>
                {t('community_boost_body')}
              </p>
            </div>
            <p style={{ fontWeight: 'bold', marginTop: '1rem' }}>{t('ai_modal_footer')}</p>

            <div style={{ marginTop: '2rem', clear: 'both' }}>
              <button
                className="nav-btn"
                onClick={closeInfoModal}
                style={{ background: '#f43f5e', color: '#fff', borderColor: '#f43f5e' }}
              >
                {t('btn_understood')}
              </button>
            </div>
            <p
              style={{
                fontSize: '0.8rem',
                color: '#9ca3af',
                marginTop: '1.2rem',
                lineHeight: '1.4',
                borderTop: '1px solid #263048',
                paddingTop: '0.8rem',
              }}
            >
              {t('footer_disclaimer')}
            </p>
          </div>
        </div>
      )}

      {activeInfo === 'about' && (
        <div className="modal-overlay" onClick={closeInfoModal}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            dir={i18n.language === 'he' ? 'rtl' : 'ltr'}
            style={{ textAlign: i18n.language === 'he' ? 'right' : 'left' }}
          >
            <h3>
              <Globe color="#fb7185" /> {t('about_modal_title')}
            </h3>
            <p>{t('about_modal_desc1')}</p>
            <p>{t('about_modal_desc2')}</p>

            <div style={{ marginTop: '2rem' }}>
              <button className="nav-btn" onClick={closeInfoModal} style={{ border: '1px solid #444' }}>
                {t('btn_close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showWelcomePopup && !isAdminRoute && !isGameRoute && !isSpotlightMode && (
        <div
          ref={welcomeOverlayRef}
          className="modal-overlay welcome-popup-overlay"
          onClick={() => setShowWelcomePopup(false)}
        >
          <div
            className="modal-content welcome-popup-content"
            onClick={(e) => e.stopPropagation()}
            dir={i18n.language === 'he' ? 'rtl' : 'ltr'}
            style={{
              textAlign: i18n.language === 'he' ? 'right' : 'left',
              position: 'relative',
              border: '1px solid rgba(244, 63, 94, 0.45)',
              boxShadow: '0 12px 36px rgba(0, 0, 0, 0.85)',
            }}
          >
            <button
              type="button"
              aria-label={t('btn_close')}
              onClick={() => setShowWelcomePopup(false)}
              style={{
                position: 'absolute',
                top: '14px',
                ...(i18n.language === 'he' ? { left: '14px' } : { right: '14px' }),
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                color: '#d1d5db',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>

            <h3 style={{ paddingInlineEnd: '36px', lineHeight: '1.4', fontSize: '1.2rem' }}>
              {t('community_boost_title')}
            </h3>
            <p style={{ color: '#e5e7eb', lineHeight: '1.7', fontSize: '0.98rem', marginTop: '0.75rem' }}>
              {t('community_boost_body')}
            </p>

            <div style={{ marginTop: '1.5rem', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="nav-btn"
                onClick={() => {
                  try {
                    localStorage.setItem('sushi_radar_welcome_understood_v1', 'true');
                  } catch {
                    // ignore
                  }
                  setShowWelcomePopup(false);
                }}
                style={{
                  background: '#f43f5e',
                  color: '#fff',
                  borderColor: '#f43f5e',
                  fontWeight: 'bold',
                  padding: '0.6rem 1.4rem',
                  cursor: 'pointer',
                }}
              >
                {t('btn_got_it')}
              </button>
              <button
                type="button"
                className="nav-btn"
                onClick={() => setShowWelcomePopup(false)}
                style={{
                  border: '1px solid #555',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#d1d5db',
                  padding: '0.6rem 1.2rem',
                  cursor: 'pointer',
                }}
              >
                {t('btn_close')}
              </button>
            </div>
          </div>
        </div>
      )}

      <NavigationModal
        restaurant={navRestaurant}
        onClose={() => setNavRestaurant(null)}
      />

      {spotlightRestaurant && (
        <SpotSpotlightModal
          restaurant={spotlightRestaurant}
          allRanked={allRanked}
          onCloseToRadar={() => navigate(location.pathname, { replace: true })}
          onGoToGame={() => navigate('/play')}
        />
      )}
    </div>
  );
};

export default Layout;
