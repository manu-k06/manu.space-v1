import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';

// Global Styles
import './styles/base.css';
import './styles/layout.css';
import './styles/hero.css';

if (import.meta.env.MODE === 'profile') performance.mark('opening:mount');
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (new URLSearchParams(location.search).has('fps')) {
  import('./core/frameMeter');
}
