import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { CartProvider } from './contexts/CartContext.jsx';
import { SystemConfigProvider } from './contexts/SystemConfigContext.jsx';
import { ShopChatProvider } from './contexts/ShopChatContext.jsx';
import { ToastProvider } from './contexts/ToastContext.jsx';
import { ModalProvider } from './contexts/ModalContext.jsx';
import './index.css';
import './App.css';

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <BrowserRouter>
        <ToastProvider>
          <ModalProvider>
            <AuthProvider>
              <CartProvider>
                <SystemConfigProvider>
                  <ShopChatProvider>
                    <App />
                  </ShopChatProvider>
                </SystemConfigProvider>
              </CartProvider>
            </AuthProvider>
          </ModalProvider>
        </ToastProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
}
