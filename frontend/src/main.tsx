import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/geist/index.css';
import '@fontsource-variable/newsreader/index.css';
// The italic is used for one word in the headlines of the sign-in pages.
import '@fontsource-variable/newsreader/wght-italic.css';
import './index.css';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
