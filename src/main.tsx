import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Фотостудия — служебная страница владельца, поэтому грузим её отдельным куском
const PhotoStudio = lazy(() => import('./pages/PhotoStudio'))

const isStudio = location.pathname.replace(/\/+$/, '') === '/photo-studio'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isStudio ? (
      <Suspense fallback={null}>
        <PhotoStudio />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
