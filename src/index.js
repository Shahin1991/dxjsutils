import React from 'react';
import { createRoot } from 'react-dom/client';
import 'geist/css/sans.css';
import 'geist/css/mono.css';
import './styles/index.css';
import App from './App';
import { pathRouting } from './utils/route';

// Website only: keep a copy of the app's own files so it opens without a connection (public/sw.js).
if (pathRouting() && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

createRoot(document.getElementById('root')).render(<App />);
