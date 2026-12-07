import { Routes, Route, Navigate } from 'react-router-dom';
import MapPage from './pages/MapPage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import StopPage from './pages/StopPage.jsx';
import UpdatePrompt from './components/UpdatePrompt.jsx';

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<MapPage />} />
        <Route path="/cerca" element={<SearchPage />} />
        <Route path="/fermata/:id" element={<StopPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdatePrompt />
    </>
  );
}
