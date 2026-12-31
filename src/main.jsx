import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './design/atmospheres.css'
import './pwa/install'
import PwaStatus from './pwa/PwaStatus.jsx'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PwaStatus />
    <AuthProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </AuthProvider>
  </StrictMode>,
)
