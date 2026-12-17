import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ConfigProvider, theme } from 'antd'
import { MotionConfig } from 'framer-motion'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import AppErrorBoundary from './components/AppErrorBoundary.jsx'
import './pwa.js'
import './index.css'
import './theme/tactical.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: '#3ce4d0',
          colorInfo: '#3ce4d0',
          colorSuccess: '#9afc55',
          colorWarning: '#ffba5a',
          colorError: '#f45adb',
          colorBgBase: '#080e17',
          colorBgContainer: '#111a26',
          colorBorder: 'rgba(98, 144, 169, 0.24)',
          borderRadius: 12,
          fontFamily: '"Inter", "Segoe UI", sans-serif',
        },
      }}
    >
      <MotionConfig reducedMotion="user">
        <AppErrorBoundary>
          <BrowserRouter>
            <AuthProvider>
              <App />
            </AuthProvider>
          </BrowserRouter>
        </AppErrorBoundary>
      </MotionConfig>
    </ConfigProvider>
  </StrictMode>,
)
