import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

if (/^\/(biller|warehouse|delivery)(\/|$)/.test(window.location.pathname)) {
  window.history.replaceState(window.history.state, '', '/');
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
