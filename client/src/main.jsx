import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { I18nProvider } from './shared/i18n/index.jsx';
import { SessionProvider } from './shared/lib/session.jsx';
import { ToastProvider } from './shared/components/ui.jsx';
import App from './App.jsx';
import './shared/styles/base.css';
import './website/website.css';
import './shared/styles/card.css';
import './business/business.css';
import './customer/customer.css';
import './admin/admin.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <SessionProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </SessionProvider>
      </I18nProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
