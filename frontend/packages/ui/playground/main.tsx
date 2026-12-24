import * as React from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles/index.css';
import { AccountingUiProvider } from '../src/providers/AccountingUiProvider';
import { PlaygroundApp } from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element in playground/index.html');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light">
      <PlaygroundApp />
    </AccountingUiProvider>
  </React.StrictMode>
);
