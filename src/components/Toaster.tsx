import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { useApp } from '../context/AppContext'

export function Toaster() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone ?? 'default'}`}>
          {toast.tone === 'success' ? (
            <CheckCircle2 size={17} aria-hidden="true" />
          ) : toast.tone === 'warn' ? (
            <TriangleAlert size={17} aria-hidden="true" />
          ) : (
            <Info size={17} aria-hidden="true" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="关闭提示"
            onClick={() => dismissToast(toast.id)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
