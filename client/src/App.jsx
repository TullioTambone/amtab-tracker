import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { trackPage } from './lib/stats.js';
import MapPage from './pages/MapPage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import StopPage from './pages/StopPage.jsx';
import TabBar from './components/TabBar.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';
import InstallPrompt from './components/InstallPrompt.jsx';
import RoutePage from './pages/route/RoutePage.jsx';
import TimetablePage from './pages/TimetablePage.jsx';

export default function App() {
  const location = useLocation();
  const { pathname, search } = location;
  // Niente barra in basso nella pagina fermata, nella ricerca (si apre dalla mappa) e durante la guida del percorso.
  useEffect(() => trackPage(pathname), [pathname]);
  const showTabs = !pathname.startsWith('/fermata/') && pathname !== '/cerca' && !(pathname === '/percorso' && /[?&]vai=1/.test(search));
  return (
    <>
      <Routes>
        <Route path="/" element={<MapPage />} />
        {/* Vecchio indirizzo della mappa: mantiene i parametri (?linea=, ?fermata=) */}
        <Route path="/mappa" element={<Navigate to={{ pathname: '/', search: location.search }} replace />} />
        <Route path="/cerca" element={<SearchPage />} />
        <Route path="/fermata/:id" element={<StopPage />} />
        <Route path="/percorso" element={<RoutePage />} />
        <Route path="/orari" element={<TimetablePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {showTabs && <TabBar />}
      <OfflineBanner />
      {/* Non durante la guida del percorso né nella pagina fermata */}
      <InstallPrompt enabled={showTabs} />
    </>
  );
}
