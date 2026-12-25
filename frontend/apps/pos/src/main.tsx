import * as React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration failed gracefully
    });
  });
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root was not found.');
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
