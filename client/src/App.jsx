import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import MapPage from './pages/MapPage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import StopPage from './pages/StopPage.jsx';
import TabBar from './components/TabBar.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';
import RoutePage from './pages/RoutePage.jsx';

export default function App() {
  const { pathname } = useLocation();
  const showTabs = !pathname.startsWith('/fermata/');
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/mappa" element={<MapPage />} />
        <Route path="/cerca" element={<SearchPage />} />
        <Route path="/fermata/:id" element={<StopPage />} />
        <Route path="/percorso" element={<RoutePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {showTabs && <TabBar />}
      <OfflineBanner />
    </>
  );
}
