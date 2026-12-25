import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/manrope'
import './styles/base.css'
import './styles/widget.css'
import { WidgetView } from './components/WidgetView'
import { getAllPhotos } from './lib/db'
import { subscribeDataChanged } from './lib/sync'
import { computeWidgetData, parseWidgetSize, type WidgetData, type WidgetSize } from './lib/widget'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
  })
}

function WidgetApp() {
  const [size] = useState<WidgetSize>(() => parseWidgetSize(new URLSearchParams(window.location.search).get('size')))
  const [data, setData] = useState<WidgetData | null>(null)
  const [failed, setFailed] = useState(false)

  const reload = useCallback(() => {
    getAllPhotos()
      .then((photos) => {
        setData(computeWidgetData(photos, Date.now()))
        setFailed(false)
      })
      .catch((error) => {
        console.error('Failed to load widget data', error)
        setFailed(true)
      })
  }, [])

  useEffect(() => {
    reload()
    const unsubscribe = subscribeDataChanged(reload)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', reload)
    const timer = window.setInterval(reload, 30_000)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', reload)
      window.clearInterval(timer)
    }
  }, [reload])

  useEffect(() => {
    if (data) {
      document.title = `SnapWords 小组件 · 今天该复习 ${data.dueCount} 个词`
    }
  }, [data])

  if (!data) {
    return (
      <main className={`widget-standalone widget-standalone--${size}`}>
        <div className="widget-loading">
          <span className="widget-loading-mark">S</span>
          <p>{failed ? '读取学习数据失败，请重新打开小组件。' : '正在同步学习数据…'}</p>
        </div>
      </main>
    )
  }

  const openApp = () => {
    const base = import.meta.env.BASE_URL || '/'
    window.open(`${base}#/`, '_blank')
  }

  return (
    <main className={`widget-standalone widget-standalone--${size}`}>
      <WidgetView size={size} data={data} onOpen={openApp} />
    </main>
  )
}

createRoot(document.getElementById('widget-root')!).render(
  <StrictMode>
    <WidgetApp />
  </StrictMode>,
)
