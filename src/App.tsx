import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import { useApp } from './context/AppContext'
import { countDue } from './lib/words'
import { AppProvider } from './context/AppContext'
import { BottomNav } from './components/BottomNav'
import { Toaster } from './components/Toaster'
import { Brand } from './components/Brand'
import { HomePage } from './pages/HomePage'
import { PhotosPage } from './pages/PhotosPage'
import { FavoritesPage } from './pages/FavoritesPage'
import { ReviewPage } from './pages/ReviewPage'
import { ReviewSessionPage } from './pages/ReviewSessionPage'
import { PhotoDetailPage } from './pages/PhotoDetailPage'
import { WidgetStudioPage } from './pages/WidgetStudioPage'

function SessionRoute() {
  const location = useLocation()
  // 每次进入新的复习会话（包括从完成页“再练一轮”）都重新初始化
  return <ReviewSessionPage key={location.key} />
}

function Splash() {
  return (
    <div className="app-splash" role="status" aria-label="正在加载 SnapWords">
      <div className="app-splash-inner">
        <Brand />
        <p>正在翻开你的场景单词书…</p>
        <span className="app-splash-bar">
          <i />
        </span>
      </div>
    </div>
  )
}

function AppShell() {
  const location = useLocation()
  const { photos, loading, loadError } = useApp()

  if (loading) return <Splash />
  if (loadError) {
    return (
      <div className="app-splash">
        <div className="app-splash-inner app-splash-inner--error">
          <Brand />
          <p>{loadError}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            <RotateCcw size={17} aria-hidden="true" />
            重新加载
          </button>
        </div>
      </div>
    )
  }

  const hideNav =
    location.pathname.startsWith('/photo/') ||
    location.pathname.startsWith('/review/session/') ||
    location.pathname === '/widget'
  const dueCount = countDue(photos, Date.now())

  return (
    <div className="app-viewport">
      <div className="app-backdrop" aria-hidden="true" />
      <div className={`app-shell ${hideNav ? 'app-shell--focus' : ''}`}>
        <main className="app-main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/photos" element={<PhotosPage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/review/session/:mode" element={<SessionRoute />} />
            <Route path="/photo/:id" element={<PhotoDetailPage />} />
            <Route path="/widget" element={<WidgetStudioPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        {!hideNav && <BottomNav dueCount={dueCount} />}
      </div>
      <Toaster />
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <AppShell />
      </HashRouter>
    </AppProvider>
  )
}
