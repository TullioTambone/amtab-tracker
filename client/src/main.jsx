import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './theme/theme.css';
import '@fontsource/press-start-2p/latin-400.css';
import './styles.css';
import App from './App.jsx';
import { initTheme } from './theme/useTheme.js';
import { applyStyleFromUrl } from './theme/useMapStyle.js';
import { initInstallPrompt } from './lib/installPrompt.js';

initTheme();
applyStyleFromUrl();
initInstallPrompt();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
