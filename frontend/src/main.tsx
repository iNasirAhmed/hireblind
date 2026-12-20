import React from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import '@fontsource-variable/geist/index.css';
import '@fontsource-variable/newsreader/index.css';
import './index.css';
import App from './App';
import { GOOGLE_CLIENT_ID } from './lib/google';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </React.StrictMode>
);
