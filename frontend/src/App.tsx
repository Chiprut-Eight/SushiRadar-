import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Layout from './components/Layout';
import Home from './pages/Home';
import { initAnalyticsLifecycle, trackPageView } from './services/analytics';

const RegionalDashboard = lazy(() => import('./pages/RegionalDashboard'));
const NearMe = lazy(() => import('./pages/NearMe'));
const CityDashboard = lazy(() => import('./pages/CityDashboard'));
const SushiGame = lazy(() => import('./pages/SushiGame'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));

function RouteAnalyticsObserver() {
  const location = useLocation();

  useEffect(() => {
    initAnalyticsLifecycle();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    void trackPageView(location.pathname);
  }, [location.pathname]);

  return null;
}

function App() {
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const isHe = i18n.language === 'he';
    document.dir = isHe ? 'rtl' : 'ltr';
    document.documentElement.lang = isHe ? 'he' : 'en';
  }, [i18n.language]);

  return (
    <Router>
      <RouteAnalyticsObserver />
      <Layout>
        <Suspense fallback={<div className="loading-scan">{t('loading')}</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/near-me" element={<NearMe />} />
            <Route path="/region/:id" element={<RegionalDashboard />} />
            <Route path="/city/:slug" element={<CityDashboard />} />
            <Route path="/play" element={<SushiGame />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </Suspense>
      </Layout>
    </Router>
  );
}

export default App;
