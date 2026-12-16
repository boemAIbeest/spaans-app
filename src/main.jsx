import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { progress } from './hooks/useProgress.js';
import { readMirror, keepStoragePersistent } from './utils/storageEngine.js';
import './index.css';

keepStoragePersistent();
const loading = progress.hydrate();
// Staat de spiegel in localStorage er, dan kan het scherm meteen open. Anders heel even wachten op IndexedDB.
if (!readMirror('spaans-leren:progress')) await Promise.race([loading, new Promise((r) => setTimeout(r, 1500))]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
